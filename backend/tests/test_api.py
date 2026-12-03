import asyncio
import hashlib
import hmac
import json
import os
import sqlite3
import tempfile
import unittest
from unittest.mock import patch
import psycopg

from fastapi.testclient import TestClient

from backend.main import app
from backend.switchboard import db, events, ledger, scheduler
from backend.switchboard.config import settings
from backend.switchboard.pipeline.billing import RunPaused, wait_for_funds as ensure_balance
from backend.switchboard.pipeline.parsing import historical_as_of, real_company_domain, relevant_evidence_result
from backend.switchboard.pipeline.runner import run
from backend.switchboard.providers import ProviderError, builtwith, creem, http, keenable, llm, verda

# Never touch the database in backend/.env (production Supabase): tests use a temp SQLite
# file unless SWITCHBOARD_TEST_DATABASE_URL names a disposable PostgreSQL database.
TEST_DATABASE = {'DATABASE_URL': os.getenv('SWITCHBOARD_TEST_DATABASE_URL', ''), 'POSTGRES_URL': ''}

async def select_all(product_url, candidates):
    return list(range(min(3, len(candidates))))

async def no_history(*args, **kwargs):
    return {'results': [{'status': 'not_captured'}]}

async def assess_fit(*args, **kwargs):
    return {'qualified': True, 'intent_score': 58, 'reason': 'Recent competitor technology use fits the target account profile.'}

async def select_all_prospects(product_url, icp, region, competitor, candidates, limit):
    return list(range(min(len(candidates), limit)))

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {**TEST_DATABASE, 'SWITCHBOARD_DB': self.temp.name + '/test.sqlite3', 'CREEM_API_KEY': 'test', 'CREEM_WEBHOOK_SECRET': 'test-secret', 'CREEM_TOPUP_PRODUCT_ID': 'prod_topup', 'CREEM_TEST_MODE': 'true', 'KEENABLE_API_KEY': 'test', 'BUILTWITH_API_KEY': 'test', 'VERDA_API_KEY': 'test', 'BUILTWITH_CHANGES_ENABLED': 'true', 'MAX_COMPETITORS': '3', 'MAX_LEADS': '10'})
        self.env.start()
        self.client = TestClient(app)
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.env.stop()
        self.temp.cleanup()

    def test_start_payment_and_idempotent_topup(self):
        async def fake_checkout(*args, **kwargs):
            return {'id': 'ch_topup', 'checkout_url': 'https://checkout.creem.io/ch_topup'}
        with patch('backend.switchboard.providers.creem.create_checkout', fake_checkout):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://example.com'})
        self.assertEqual(response.status_code, 402)
        self.assertEqual(response.json()['balance'], 0)
        self.assertEqual(response.json()['required'], 20)
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_paused', 'Demo', 'https://demo.com', None, None, 'paused_payment', db.now()))
        event = {'id': 'evt_1', 'eventType': 'checkout.completed', 'object': {'id': 'ch_topup', 'order': {'id': 'ord_1'}}}
        raw = json.dumps(event).encode()
        signature = hmac.new(b'test-secret', raw, hashlib.sha256).hexdigest()
        headers = {'creem-signature': signature, 'content-type': 'application/json'}
        self.assertEqual(self.client.post('/api/webhooks/creem', content=raw, headers=headers).status_code, 200)
        self.assertEqual(self.client.post('/api/webhooks/creem', content=raw, headers=headers).status_code, 200)
        event['id'] = 'evt_2'
        raw2 = json.dumps(event).encode()
        headers['creem-signature'] = hmac.new(b'test-secret', raw2, hashlib.sha256).hexdigest()
        self.assertEqual(self.client.post('/api/webhooks/creem', content=raw2, headers=headers).status_code, 200)
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 500)
        self.assertEqual(len(self.client.get('/api/wallet').json()['ledger']), 1)
        with db.connect() as c:
            paid = c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_paused' AND event='paid'").fetchone()[0]
        self.assertEqual(paid, 1)

    def test_vercel_campaign_starts_run_by_direct_call_not_in_request(self):
        sent = []
        async def fake_schedule(campaign_id, reason='start'):
            sent.append((campaign_id, reason))
        with db.connect() as c:
            ledger.record(c, 'topup', 100, 'topup:vercel')
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.switchboard.scheduler.schedule', fake_schedule):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://example.com'})
        self.assertEqual(response.status_code, 201)
        campaign_id = response.json()['id']
        self.assertEqual(sent, [(campaign_id, 'start')])
        with db.connect() as c:
            self.assertEqual(c.execute('SELECT COUNT(*) FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchone()[0], 0)

    def test_vercel_payment_pause_returns_control_to_queue(self):
        async def fake_checkout(*args, **kwargs):
            return {'id': 'ch_pause', 'checkout_url': 'https://checkout.creem.io/ch_pause'}
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_vercel_pause', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.switchboard.providers.creem.create_checkout', fake_checkout):
            with self.assertRaises(RunPaused):
                asyncio.run(ensure_balance('cmp_vercel_pause', 20))
        with db.connect() as c:
            self.assertEqual(c.execute('SELECT status FROM campaigns WHERE id=?', ('cmp_vercel_pause',)).fetchone()[0], 'paused_payment')
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id=? AND event='payment_required'", ('cmp_vercel_pause',)).fetchone()[0], 1)

    def test_runner_uses_captured_evidence_and_refunds_stale_lead(self):
        from datetime import datetime, timezone
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_run', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 200, 'topup:seed')
        current_epoch = int(datetime.now(timezone.utc).timestamp())
        searches = [
            {'results': [{'url': 'https://rival.com/pricing', 'snippet': 'Rival pricing'}]},
            {'results': [{'url': 'https://news.example/review', 'snippet': 'Rival is expensive', 'acquired_at': '2026-12-01T00:00:00Z'}]},
            {'results': []},
        ]
        async def search(*args, **kwargs):
            return searches.pop(0)
        async def fetch(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'content': 'Plan $20'}]}
        async def history(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'status': 'ok', 'content': 'Plan $10', 'acquired_at': '2026-01-01T00:00:00Z'}]}
        async def analyze(*args, **kwargs):
            return {'changed': True, 'before_quote': '$10', 'after_quote': '$20', 'summary': '$10 to $20'}
        async def changes(*args, **kwargs):
            return {'Results': [{'Lookup': 'rival.com', 'Changes': {'events': [{'type': 'technology_removed', 'technology': 'Legacy CRM', 'last_seen_utc': '2026-11-01T00:00:00Z'}]}}]}
        async def builtwith(*args, **kwargs):
            return {'Results': {'R11': [{'D': 'recent.com', 'FD': current_epoch - 86400, 'LD': current_epoch}, {'D': 'stale.com', 'FD': 1, 'LD': 1}]}}
        with patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', history), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.builtwith.changes', changes), patch('backend.switchboard.providers.llm.analyze_price_change', analyze), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess_fit):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_run').json()['status'], 'done')
        prospects = self.client.get('/api/campaigns/cmp_run/prospects').json()
        self.assertEqual(len(prospects), 2)
        self.assertEqual(self.client.get('/api/campaigns/cmp_run/outreach').json(), [])
        self.assertEqual({p['status'] for p in prospects}, {'qualified', 'unqualified'})
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 140)
        # The UI counts refunds from events with a positive credits_delta: the stale lead's
        # charge and refund arrive as two events, and the stage totals add up to the ledger.
        with db.connect() as c:
            stream = [json.loads(r[0]) for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_run' ORDER BY seq")]
        refunds = [e for e in stream if e['credits_delta'] > 0]
        self.assertEqual([(e['step'], e['credits_delta']) for e in refunds], [('refund_unqualified', 40)])
        self.assertEqual(sum(-e['credits_delta'] for e in stream if e['credits_delta'] < 0), 100)
        # ROI is net of refunds (the frontend labels it so); the stream counters stay gross.
        roi = self.client.get('/api/campaigns/cmp_run').json()['roi']
        self.assertEqual((roi['credits_spent'], roi['qualified_leads'], roi['cost_per_qualified_lead']), (60, 1, 60.0))
        self.assertEqual(stream[-1]['counters']['credits_spent'], 100)
        self.assertEqual(roi['llm_calls'], stream[-1]['counters']['llm_calls'])
        competitor = self.client.get('/api/campaigns/cmp_run/competitors').json()[0]
        self.assertEqual({t['type'] for t in competitor['triggers']}, {'price_change', 'tech_removed'})
        self.assertIsNone(competitor['triggers'][1]['before_quote'])
        self.assertIsNone(competitor['triggers'][0]['before_snapshot_url'])
        with db.connect() as c:
            self.assertEqual(events.counters(c, 'cmp_run')['credits_refunded'], 40)
            self.assertEqual(events.counters(c, 'cmp_run')['credits_spent'], 100)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='charge:run:cmp_run'").fetchone()[0], 1)
            # Carried-forward integration counters equal a full recount of the steps.
            steps = [json.loads(r[0])['step'] for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_run'")]
            self.assertEqual(events.counters(c, 'cmp_run')['keenable_calls'], sum(s in events.KEENABLE_STEPS for s in steps))
            self.assertEqual(events.counters(c, 'cmp_run')['builtwith_lookups'], sum(s in events.BUILTWITH_STEPS for s in steps))
            self.assertGreater(events.counters(c, 'cmp_run')['keenable_calls'], 0)
            # Every SSE event name must be one the frontend subscribes to.
            names = {r[0] for r in c.execute("SELECT DISTINCT event FROM stream_events WHERE campaign_id='cmp_run'")}
        self.assertLessEqual(names, {'step', 'counters', 'trigger', 'prospect', 'payment_required', 'paid', 'error', 'done'})
        # Replaying the run cannot charge a lead twice.
        with patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', history), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.builtwith.changes', changes), patch('backend.switchboard.providers.llm.analyze_price_change', analyze), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess_fit):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 140)

    def test_agent_names_known_competitors_but_not_the_product(self):
        # Names may come from the model's knowledge; each is checked later by a pricing-page search.
        calls = []
        async def fake_request(*args, **kwargs):
            calls.append(1)
            return {'content': [{'type': 'text', 'text': '{"names":["Paddle","Stripe","Creem","Paddle"]}'}]}
        results = [{'title': 'Paddle vs Creem', 'snippet': 'Compare merchant of record fees'}]
        with patch('backend.switchboard.providers.verda.messages', fake_request):
            first = asyncio.run(llm.discover_competitors('https://creem.io', results))
            second = asyncio.run(llm.discover_competitors('https://creem.io', results))
        self.assertEqual(first, ['Paddle', 'Stripe'])
        self.assertEqual(second, first)
        self.assertEqual(len(calls), 1)

    def test_agent_competitor_selection_is_validated_and_cached(self):
        calls = []
        async def fake_request(*args, **kwargs):
            calls.append(1)
            return {'content': [{'type': 'text', 'text': '{"indices":[1,0,1,99]}'}]}
        candidates = [{'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]
        with patch('backend.switchboard.providers.verda.messages', fake_request):
            first = asyncio.run(llm.select_competitors('https://demo.com', candidates))
            second = asyncio.run(llm.select_competitors('https://demo.com', candidates))
        self.assertEqual(first, [1, 0])
        self.assertEqual(second, first)
        self.assertEqual(len(calls), 1)

    def test_builtwith_responses_are_cached_without_extra_provider_calls(self):
        calls = []
        async def fake_request(method, url, **kwargs):
            calls.append(url)
            return {'Results': []}
        with patch('backend.switchboard.providers.http.request', fake_request):
            first = asyncio.run(builtwith.lists('Rival'))
            second = asyncio.run(builtwith.lists('Rival'))
            third = asyncio.run(builtwith.changes('rival.com'))
            fourth = asyncio.run(builtwith.changes('rival.com'))
        self.assertEqual(len(calls), 2)
        self.assertFalse(first.get('_switchboard_cache_hit', False))
        self.assertTrue(second['_switchboard_cache_hit'])
        self.assertFalse(third.get('_switchboard_cache_hit', False))
        self.assertTrue(fourth['_switchboard_cache_hit'])

    def test_keenable_time_machine_fetch_uses_as_of_and_cache(self):
        calls = []
        async def fake_request(method, url, **kwargs):
            calls.append((method, url, kwargs['payload']))
            return {'results': [{'url': 'https://rival.com/pricing', 'status': 'ok', 'content': 'Old price', 'acquired_at': '2026-01-01T00:00:00Z'}]}
        with patch.dict(os.environ, {'KEENABLE_HISTORY_DAYS': ''}), patch('backend.switchboard.providers.http.request', fake_request):
            as_of = historical_as_of()
            first = asyncio.run(keenable.historical_fetch('https://rival.com/pricing', as_of))
            second = asyncio.run(keenable.historical_fetch('https://rival.com/pricing', as_of))
        from datetime import datetime, timedelta, timezone
        # Midnight UTC a year ago by default: the key stays the same all day, so the cache is reused.
        self.assertEqual(as_of, (datetime.now(timezone.utc) - timedelta(days=365)).strftime('%Y-%m-%dT00:00:00Z'))
        self.assertEqual(calls, [('POST', 'https://api.keenable.ai/v1/time-machine/fetch', {'urls': ['https://rival.com/pricing'], 'as_of': as_of, 'content': {'max_chars': 12000}})])
        self.assertFalse(first.get('_switchboard_cache_hit', False))
        self.assertTrue(second['_switchboard_cache_hit'])

    def test_evidence_must_name_the_prospect_and_rejects_placeholder_domains(self):
        now = db.now()
        results = {'results': [
            {'url': 'https://trustpilot.com/review/paddle.com', 'title': 'Paddle review', 'snippet': 'Paddle fees are high', 'acquired_at': now},
            {'url': 'https://reddit.com/r/saas/fit', 'title': 'Fit.com considers alternatives', 'snippet': 'Fit.com is evaluating Paddle alternatives', 'acquired_at': now},
        ]}
        self.assertEqual(relevant_evidence_result(results, 'fit.com')['url'], 'https://reddit.com/r/saas/fit')
        self.assertIsNone(relevant_evidence_result({'results': results['results'][:1]}, 'fit.com'))
        self.assertIsNone(real_company_domain('fake.example.com'))
        self.assertEqual(real_company_domain('Fit.com'), 'fit.com')

    def test_llm_prospect_assessment_is_cached_and_limits_uncited_intent(self):
        calls = []
        async def fake_messages(payload):
            calls.append(payload)
            return {'content': [{'type': 'text', 'text': '{"qualified":true,"intent_score":89,"reason":"Detected competitor use fits the ICP."}'}]}
        candidate = {'domain': 'fit.com', 'company_name': 'Fit Inc', 'technology': 'Paddle', 'last_seen': '2026-12-01'}
        evidence = [{'source': 'builtwith', 'url': 'https://builtwith.com/fit.com', 'quote': None, 'acquired_at': db.now()}]
        with patch('backend.switchboard.providers.verda.messages', fake_messages):
            first = asyncio.run(llm.assess_prospect('https://creem.io', 'B2B SaaS', 'US', 'Paddle', candidate, evidence))
            second = asyncio.run(llm.assess_prospect('https://creem.io', 'B2B SaaS', 'US', 'Paddle', candidate, evidence))
        self.assertEqual(first['intent_score'], 60)
        self.assertTrue(first['qualified'])
        self.assertTrue(second['_switchboard_cache_hit'])
        self.assertEqual(len(calls), 1)
        self.assertIn('B2B SaaS', calls[0]['messages'][0]['content'])
        self.assertIn('fit.com', calls[0]['messages'][0]['content'])
        self.assertEqual(calls[0]['tools'][0]['input_schema']['properties']['intent_score'], {'type': 'integer'})

    def test_llm_shortlist_uses_only_source_indices_and_cache(self):
        calls = []
        async def fake_messages(payload):
            calls.append(payload)
            return {'content': [{'type': 'text', 'text': '{"indices":[2,2,99,-1,true,0]}'}]}
        candidates = [{'domain': 'first.com', 'last_seen': '2026-12-01'}, {'domain': 'second.com', 'last_seen': '2026-12-01'}, {'domain': 'third.com', 'last_seen': '2026-12-01'}]
        with patch('backend.switchboard.providers.verda.messages', fake_messages):
            first = asyncio.run(llm.select_prospects('https://creem.io', 'SaaS', 'US', 'Paddle', candidates, 2))
            second = asyncio.run(llm.select_prospects('https://creem.io', 'SaaS', 'US', 'Paddle', candidates, 2))
        self.assertEqual(first, [2, 0])
        self.assertEqual(second, first)
        self.assertEqual(len(calls), 1)
        self.assertIn('third.com', calls[0]['messages'][0]['content'])

    def test_agentic_leads_use_real_metadata_and_relevant_keenable_evidence(self):
        from datetime import datetime, timezone
        epoch = int(datetime.now(timezone.utc).timestamp())
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_gtm', 'Creem', 'https://creem.io', 'US', 'B2B SaaS', 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:gtm')
        seen = []
        async def search(query, query_time=None):
            if 'competitors pricing' in query:
                return {'results': [{'url': 'https://paddle.com/pricing', 'snippet': 'Paddle pricing'}]}
            if query.startswith('fit.com'):
                return {'results': [
                    {'url': 'https://trustpilot.com/review/paddle.com', 'title': 'Paddle review', 'snippet': 'Paddle is expensive', 'acquired_at': db.now()},
                    {'url': 'https://reddit.com/r/saas/fit', 'title': 'Fit.com considers Paddle alternatives', 'snippet': 'Fit.com is comparing payment providers', 'acquired_at': db.now()},
                ]}
            return {'results': [{'url': 'https://trustpilot.com/review/paddle.com', 'title': 'Paddle review', 'snippet': 'Paddle is expensive', 'acquired_at': db.now()}]}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Paddle pricing'}]}
        async def builtwith(name):
            return {'Results': {'R11': [
                {'D': 'fit.com', 'FD': epoch - 86400, 'LD': epoch, 'META': {'CompanyName': 'Fit Inc', 'Country': 'US', 'Vertical': 'Software'}},
                {'D': 'unfit.com', 'FD': epoch - 86400, 'LD': epoch, 'META': {'CompanyName': 'Unfit Ltd', 'Country': 'GB'}},
                {'D': 'fake.example.com', 'FD': epoch - 86400, 'LD': epoch},
            ]}}
        async def assess(product_url, icp, region, competitor, candidate, evidence):
            seen.append((icp, region, candidate['company_name'], [e['url'] for e in evidence]))
            return {'qualified': candidate['domain'] == 'fit.com', 'intent_score': 82 if candidate['domain'] == 'fit.com' else 18, 'reason': 'Fit judged from cited facts.'}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess):
            asyncio.run(run('cmp_gtm'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_gtm').json()['status'], 'done')
        prospects = {p['domain']: p for p in self.client.get('/api/campaigns/cmp_gtm/prospects').json()}
        self.assertEqual(set(prospects), {'fit.com', 'unfit.com'})
        self.assertEqual(prospects['fit.com']['company'], 'Fit Inc')
        self.assertEqual(prospects['fit.com']['evidence'][1]['url'], 'https://reddit.com/r/saas/fit')
        self.assertEqual(len(prospects['unfit.com']['evidence']), 1)
        self.assertEqual(prospects['unfit.com']['credits_refunded'], 40)
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 40)
        self.assertEqual([x[:3] for x in seen], [('B2B SaaS', 'US', 'Fit Inc'), ('B2B SaaS', 'US', 'Unfit Ltd')])

    def test_llm_analysis_rejects_ungrounded_price_claim(self):
        async def fake_request(*args, **kwargs):
            value = {'changed': True, 'before_quote': '$5', 'after_quote': '$20', 'summary': 'Price rose'}
            return {'content': [{'type': 'text', 'text': json.dumps(value)}]}
        with patch('backend.switchboard.providers.verda.messages', fake_request):
            with self.assertRaises(ProviderError):
                asyncio.run(llm.analyze_price_change('Plan $10', 'Plan $20'))

    def test_llm_price_change_with_identical_quotes_is_no_change(self):
        # Seen in production: "5% + 50¢" to "5% + 50¢" passed the substring check.
        async def fake_messages(payload):
            value = {'changed': True, 'before_quote': '5% + 50¢', 'after_quote': ' 5% + 50¢ ', 'summary': 'Fee changed'}
            return {'content': [{'type': 'text', 'text': json.dumps(value)}]}
        with patch('backend.switchboard.providers.verda.messages', fake_messages):
            self.assertIsNone(asyncio.run(llm.analyze_price_change('Plan 5% + 50¢ per sale', 'Plan 5% + 50¢ per checkout')))

    def test_llm_price_analysis_is_cached_so_reruns_agree(self):
        calls = []
        async def fake_messages(payload):
            calls.append(1)
            value = {'changed': True, 'before_quote': '$10', 'after_quote': '$20', 'summary': f'Price rose (answer {len(calls)})'}
            return {'content': [{'type': 'text', 'text': json.dumps(value)}]}
        with patch('backend.switchboard.providers.verda.messages', fake_messages):
            first = asyncio.run(llm.analyze_price_change('Plan $10', 'Plan $20'))
            second = asyncio.run(llm.analyze_price_change('Plan $10', 'Plan $20'))
        self.assertEqual(len(calls), 1)
        self.assertEqual(first['summary'], second['summary'])

    def test_creem_checkout_returns_to_frontend_wallet(self):
        captured = {}
        async def fake_request(method, url, **kwargs):
            captured.update(kwargs['payload'])
            return {'id': 'ch_test', 'checkout_url': 'https://checkout.creem.io/ch_test'}
        with patch.dict(os.environ, {'FRONTEND_ORIGINS': 'https://frontend.example,http://localhost:3000', 'PUBLIC_BASE_URL': 'https://api.example', 'FRONTEND_SUCCESS_URL': ''}), patch('backend.switchboard.providers.http.request', fake_request):
            asyncio.run(creem.create_checkout('prod_test', 'req_test', {'kind': 'topup'}))
        self.assertEqual(captured['success_url'], 'https://frontend.example/wallet')
        with patch.dict(os.environ, {'FRONTEND_SUCCESS_URL': 'https://switchboard-five-iota.vercel.app/wallet'}), patch('backend.switchboard.providers.http.request', fake_request):
            asyncio.run(creem.create_checkout('prod_test', 'req_test', {'kind': 'topup'}))
        self.assertEqual(captured['success_url'], 'https://switchboard-five-iota.vercel.app/wallet')

    def test_run_skips_unfunded_change_api(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_no_changes', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:no-changes')
        async def search(query, query_time=None):
            return {'results': [{'url': 'https://rival.com/pricing'}]} if 'competitors' in query else {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def builtwith(name):
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.builtwith.changes') as changes:
            asyncio.run(run('cmp_no_changes'))
        changes.assert_not_called()
        self.assertEqual(self.client.get('/api/campaigns/cmp_no_changes').json()['status'], 'done')
        with db.connect() as c:
            self.assertEqual(events.counters(c, 'cmp_no_changes')['builtwith_lookups'], 1)

    def test_competitor_names_trigger_targeted_keenable_pricing_search(self):
        queries = []
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_discovery', 'Demo', 'https://creem.io', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:discovery')
        async def search(query, query_time=None):
            queries.append(query)
            if 'competitors pricing' in query:
                return {'results': [{'url': 'https://creem.io/blog/paddle-vs-creem', 'title': 'Paddle vs Creem', 'snippet': 'Merchant of record alternatives'}]}
            if 'Paddle official pricing' in query:
                return {'results': [{'url': 'https://paddle.com/pricing', 'title': 'Paddle pricing'}]}
            return {'results': []}
        async def discover(*args, **kwargs):
            return ['Paddle']
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def builtwith(name):
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.llm.discover_competitors', discover), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.lists', builtwith):
            asyncio.run(run('cmp_discovery'))
        self.assertIn('Paddle official pricing', queries)
        self.assertEqual(self.client.get('/api/campaigns/cmp_discovery/competitors').json()[0]['domain'], 'paddle.com')
        self.assertEqual(self.client.get('/api/campaigns/cmp_discovery').json()['status'], 'done')

    def test_low_credit_limits_adjust_estimate(self):
        with patch.dict(os.environ, {'MAX_COMPETITORS': '1', 'MAX_LEADS': '3'}):
            self.assertEqual(settings().max_competitors, 1)
            estimate = self.client.post('/api/campaigns/estimate', json={'product_url': 'https://demo.com'}).json()
        self.assertEqual(estimate['credits_min'], 20)
        self.assertEqual(estimate['credits_max'], 140)

    def test_runner_processes_multiple_competitors(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_multi', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:multi')
        async def search(query, query_time=None):
            if 'competitors' in query:
                return {'results': [{'url': 'https://demo.com/pricing'}, {'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]}
            return {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def changes(domain):
            return {'Results': []}
        async def builtwith(name):
            return {'Results': {'R11': []}}
        with patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.changes', changes), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess_fit):
            asyncio.run(run('cmp_multi'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_multi').json()['status'], 'done')
        self.assertEqual({c['domain'] for c in self.client.get('/api/campaigns/cmp_multi/competitors').json()}, {'rival.com', 'other.com'})
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 80)

    def test_builtwith_error_for_one_competitor_does_not_fail_the_run(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_bwfail', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:bwfail')
        async def search(query, query_time=None):
            return {'results': [{'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]} if 'competitors' in query else {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def lists(name):
            if name == 'Rival':
                raise ProviderError('BuiltWith list lookup returned an error')
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.lists', lists):
            asyncio.run(run('cmp_bwfail'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_bwfail').json()['status'], 'done')
        self.assertEqual({c['domain'] for c in self.client.get('/api/campaigns/cmp_bwfail/competitors').json()}, {'rival.com', 'other.com'})
        with db.connect() as c:
            steps = [json.loads(r[0])['step'] for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_bwfail'")]
        self.assertIn('builtwith_unavailable', steps)

    def test_provider_failure_refunds_run_once(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_fail', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:fail')
        async def fail_search(*args, **kwargs):
            raise ProviderError('Search unavailable')
        with patch('backend.switchboard.providers.keenable.search', fail_search):
            asyncio.run(run('cmp_fail'))
            asyncio.run(run('cmp_fail'))
        with db.connect() as c:
            self.assertEqual(ledger.balance(c), 100)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='refund:run:cmp_fail'").fetchone()[0], 1)
            self.assertEqual(events.counters(c, 'cmp_fail')['credits_spent'], 20)
            self.assertEqual(events.counters(c, 'cmp_fail')['credits_refunded'], 20)
            final = [json.loads(r[0]) for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_fail' ORDER BY seq")]
        # The frontend closes the stream on the first stage=done event, so it must be the error itself.
        terminal = [e for e in final if e['stage'] == 'done']
        self.assertEqual([e['step'] for e in terminal], ['error'])
        self.assertEqual(terminal[0]['credits_delta'], 20)
        self.assertEqual(terminal[0]['counters']['credits_refunded'], 20)
        with self.client.stream('GET', '/api/campaigns/cmp_fail/events') as response:
            self.assertIn('event: error', ''.join(response.iter_text()))

    def test_resume_reuses_persisted_trigger_ids(self):
        from datetime import datetime, timezone
        current_epoch = int(datetime.now(timezone.utc).timestamp())
        competitor = {'name': 'Rival', 'domain': 'rival.com', 'pricing_summary': '', 'history_available': True, 'triggers': [{'id': 'trg_saved', 'type': 'price_change'}]}
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_restart', 'Demo', 'https://demo.com', None, None, 'paused_payment', db.now()))
            c.execute('INSERT INTO competitors VALUES(?,?,?)', ('com_saved', 'cmp_restart', json.dumps(competitor)))
            ledger.record(c, 'topup', 100, 'topup:restart')
            ledger.record(c, 'charge', 20, 'charge:run:cmp_restart', 'cmp_restart', action='run')
        async def search(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'snippet': 'Rival plan'}]} if 'competitors' in args[0] else {'results': []}
        fetched = []
        async def fetch(*args, **kwargs):
            fetched.append(args)
            return {'results': [{'url': 'https://rival.com/pricing', 'content': 'Rival plan'}]}
        async def changes(*args, **kwargs):
            return {'Results': []}
        async def builtwith(*args, **kwargs):
            return {'Results': {'R11': [{'D': 'lead.com', 'FD': current_epoch, 'LD': current_epoch}]}}
        with patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.changes', changes), patch('backend.switchboard.providers.builtwith.lists', builtwith), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess_fit):
            asyncio.run(run('cmp_restart'))
        with db.connect() as c:
            errors = [r[0] for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_restart' AND event='error'")]
        self.assertEqual(self.client.get('/api/campaigns/cmp_restart').json()['status'], 'done', errors)
        self.assertEqual(self.client.get('/api/campaigns/cmp_restart/prospects').json()[0]['trigger_id'], 'trg_saved')
        # A saved competitor is not fetched or analysed again on resume.
        self.assertEqual(fetched, [])
        with db.connect() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='charge:run:cmp_restart'").fetchone()[0], 1)

    def test_test_mode_wallet_reconciles_paid_checkout_without_webhook(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_poll', 'Demo', 'https://demo.com', None, None, 'paused_payment', db.now()))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_poll', 'topup', 'cmp_poll', None, 'demo', 500, 'https://creem.io/test/checkout/ch_poll'))
        async def paid_checkout(checkout_id):
            return {'id': checkout_id, 'status': 'completed', 'mode': 'test', 'order': {'id': 'ord_poll'}}
        with patch.dict(os.environ, {'CREEM_WEBHOOK_SECRET': ''}), patch('backend.switchboard.providers.creem.get_checkout', paid_checkout) as lookup:
            self.assertEqual(self.client.get('/api/wallet').json()['balance'], 500)
            self.assertEqual(self.client.get('/api/wallet').json()['balance'], 500)
        with db.connect() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='topup:ord_poll'").fetchone()[0], 1)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_poll' AND event='paid'").fetchone()[0], 1)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM settled_checkouts").fetchone()[0], 1)

    def test_mid_run_payment_webhook_resumes_paused_campaign(self):
        from unittest.mock import AsyncMock
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_resume', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_resume', 'topup', 'cmp_resume', None, 'demo', 500, 'https://checkout.creem.io/ch_resume'))
        async def exercise():
            with patch('backend.switchboard.payments.payment_required', AsyncMock(return_value={'error': 'payment_required', 'balance': 0, 'required': 40, 'checkout_url': 'https://checkout.creem.io/ch_resume', 'packs': []})):
                task = asyncio.create_task(ensure_balance('cmp_resume', 40))
                for _ in range(50):
                    await asyncio.sleep(.01)
                    with db.connect() as c:
                        if c.execute("SELECT 1 FROM stream_events WHERE campaign_id='cmp_resume' AND event='payment_required'").fetchone():
                            break
                with db.connect() as c:
                    self.assertEqual(c.execute("SELECT status FROM campaigns WHERE id='cmp_resume'").fetchone()[0], 'paused_payment')
                    payment_event = json.loads(c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_resume' AND event='payment_required'").fetchone()[0])
                    self.assertEqual(payment_event['reason'], 'insufficient_credits')
                    self.assertEqual(payment_event['checkout_url'], 'https://checkout.creem.io/ch_resume')
                event = {'id': 'evt_resume', 'eventType': 'checkout.completed', 'object': {'id': 'ch_resume', 'order': {'id': 'ord_resume'}}}
                raw = json.dumps(event).encode()
                headers = {'creem-signature': hmac.new(b'test-secret', raw, hashlib.sha256).hexdigest()}
                self.assertEqual(self.client.post('/api/webhooks/creem', content=raw, headers=headers).status_code, 200)
                await asyncio.wait_for(task, timeout=4)
        asyncio.run(exercise())
        with db.connect() as c:
            self.assertEqual(c.execute("SELECT status FROM campaigns WHERE id='cmp_resume'").fetchone()[0], 'running')
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_resume' AND event='paid'").fetchone()[0], 1)
            self.assertEqual(ledger.balance(c), 500)

    def test_missing_provider_configuration_does_not_charge(self):
        with patch.dict(os.environ, {'BUILTWITH_API_KEY': ''}):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://example.com'})
        self.assertEqual(response.status_code, 503)
        self.assertIn('BUILTWITH_API_KEY', response.json()['message'])
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 0)

    def test_validation_errors_use_contract_shape(self):
        response = self.client.post('/api/campaigns', json={'product_url': 'not a URL'})
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()['error'], 'validation_error')

    def test_independent_keenable_calls_overlap(self):
        # Each fake waits until its sibling call has started: run one after the other, they would time out.
        from datetime import datetime, timezone
        epoch = int(datetime.now(timezone.utc).timestamp())
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_fast', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 200, 'topup:fast')
        started = {}
        async def both(name, *expected):
            started.setdefault(name, asyncio.Event()).set()
            for other in expected:
                await asyncio.wait_for(started.setdefault(other, asyncio.Event()).wait(), timeout=2)
        async def fetch(url):
            await both('fetch', 'history')
            return {'results': [{'url': url, 'content': 'Plan $20'}]}
        async def history(url, as_of):
            await both('history', 'fetch')
            return {'results': [{'status': 'not_captured'}]}
        async def search(query, query_time=None):
            if 'competitors' in query:
                return {'results': [{'url': 'https://rival.com/pricing'}]}
            if query_time:
                return {'results': []}
            domain = query.split()[0]
            await both(domain, 'one.com', 'two.com')
            return {'results': []}
        async def lists(name):
            return {'Results': {'R11': [{'D': 'one.com', 'FD': epoch - 86400, 'LD': epoch}, {'D': 'two.com', 'FD': epoch - 86400, 'LD': epoch}]}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', history), patch('backend.switchboard.providers.builtwith.lists', lists), patch('backend.switchboard.providers.llm.select_prospects', select_all_prospects), patch('backend.switchboard.providers.llm.assess_prospect', assess_fit):
            asyncio.run(run('cmp_fast'))
        with db.connect() as c:
            errors = [r[0] for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_fast' AND event='error'")]
            steps = [json.loads(r[0])['step'] for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_fast' ORDER BY seq")]
        self.assertEqual(errors, [])
        self.assertEqual(self.client.get('/api/campaigns/cmp_fast').json()['status'], 'done')
        # Events still come out in pipeline order.
        self.assertLess(steps.index('fetch'), steps.index('timemachine_snapshot'))
        self.assertEqual(steps.count('evidence_search'), 2)

    def test_each_named_competitor_gets_one_pricing_slot_on_its_own_site(self):
        from backend.switchboard.pipeline import competitors
        async def search(query, query_time=None):
            if 'competitors pricing' in query:
                return {'results': [{'url': 'https://creem.io/blog/vs', 'title': 'Creem alternatives'}]}
            if query.startswith('Stripe'):
                return {'results': [{'url': 'https://review.example/stripe-pricing'}, {'url': 'https://stripe.com/pricing'}, {'url': 'https://stripe.com/de/pricing'}]}
            return {'results': [{'url': 'https://lemonsqueezy.com/pricing'}]}
        async def discover(*args):
            return ['Stripe', 'Lemon Squeezy']
        chosen = []
        async def select(product_url, candidates):
            chosen.extend(c['url'] for c in candidates)
            return list(range(len(candidates)))
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_slots', 'Creem', 'https://creem.io', None, None, 'running', db.now()))
        with patch.dict(os.environ, {'MAX_COMPETITORS': '5'}), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.llm.discover_competitors', discover), patch('backend.switchboard.providers.llm.select_competitors', select):
            found = asyncio.run(competitors.find('cmp_slots', 'https://creem.io'))
        self.assertEqual(chosen, ['https://stripe.com/pricing', 'https://lemonsqueezy.com/pricing'])
        self.assertEqual([f['url'] for f in found], chosen)

    def test_history_prefers_time_machine_and_falls_back_to_a_dated_search(self):
        from backend.switchboard.pipeline import competitors
        url = 'https://rival.com/pricing'
        dated = {'results': [{'url': url + '/', 'snippet': 'Plan $10', 'acquired_at': '2026-01-02T00:00:00Z'}]}
        captured = {'results': [{'url': url, 'status': 'ok', 'content': 'Plan $10', 'acquired_at': '2026-09-01T00:00:00Z'}]}
        searches = []
        async def search(query, query_time=None):
            searches.append(query_time)
            return dated
        async def no_capture(*args):
            return {'results': [{'url': url, 'status': 'not_captured'}]}
        async def unavailable(*args):
            raise ProviderError('Early Access only')
        async def capture(*args):
            return captured
        with patch('backend.switchboard.providers.keenable.search', search):
            with patch('backend.switchboard.providers.keenable.historical_fetch', capture):
                self.assertEqual(asyncio.run(competitors.history(url))['acquired_at'], '2026-09-01T00:00:00Z')
            self.assertEqual(searches, [])
            for missing in (no_capture, unavailable):
                with patch('backend.switchboard.providers.keenable.historical_fetch', missing):
                    self.assertEqual(asyncio.run(competitors.history(url))['snippet'], 'Plan $10')
        self.assertEqual(searches, ['2026-01-01', '2026-01-01'])

    def test_pricing_summary_is_plain_text_cut_at_a_word(self):
        from backend.switchboard.pipeline.parsing import plain_summary
        self.assertEqual(plain_summary('## Pricing\n**Pro**: [details](https://x.com) $29 | yearly'), 'Pricing Pro: details $29 yearly')
        long = plain_summary('word ' * 100)
        self.assertTrue(long.endswith('word…'))
        self.assertLessEqual(len(long), 201)

    def test_cached_llm_answer_is_reported_with_its_model_and_no_cost(self):
        calls = []
        async def fake_messages(payload):
            calls.append(1)
            return {'model': 'deepseek-4-1-flash-1017', 'usage': {'input_tokens': 100, 'output_tokens': 10}, 'content': [{'type': 'text', 'text': '{"indices":[0]}'}]}
        candidates = [{'url': 'https://paddle.com/pricing', 'title': 'Paddle', 'snippet': 'Pricing'}]
        async def twice():
            first = await llm.select_competitors('https://creem.io/', candidates)
            paid = verda.take_calls()
            second = await llm.select_competitors('https://creem.io/', candidates)
            return first, second, paid, verda.take_calls()
        with patch('backend.switchboard.providers.verda.messages', fake_messages):
            first, second, paid, reused = asyncio.run(twice())
        self.assertEqual((first, second, len(calls)), ([0], [0], 1))
        self.assertGreater(paid[0]['cost_usd'], 0)
        self.assertEqual((reused[0]['model'], reused[0]['cost_usd'], reused[0]['cached']), ('deepseek-4-1-flash-1017', 0, True))

    def test_preview_run_calls_back_its_own_host_with_the_callers_cookie(self):
        sent = {}
        class FakeClient:
            def __init__(self, *args, **kwargs):
                pass
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                return False
            async def post(self, url, headers=None):
                sent.update(url=url, cookie=headers.get('Cookie'))
        with db.connect() as c:
            ledger.record(c, 'topup', 100, 'topup:preview')
        env = {'VERCEL': '1', 'VERCEL_ENV': 'preview', 'FRONTEND_ORIGINS': 'https://sb.example', 'RUN_SECRET': 's'}
        with patch.dict(os.environ, env), patch('backend.switchboard.scheduler.httpx.AsyncClient', FakeClient):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://demo.com'}, headers={'x-forwarded-host': 'sb-git-branch.vercel.app', 'cookie': '_vercel_jwt=x'})
            self.assertEqual(response.status_code, 201)
            self.assertEqual(sent, {'url': f"https://sb-git-branch.vercel.app/api/internal/run/{response.json()['id']}", 'cookie': '_vercel_jwt=x'})
            # Any other host is ignored: the token and cookie only go back to Vercel preview hosts.
            sent.clear()
            response = self.client.post('/api/campaigns', json={'product_url': 'https://demo.com'}, headers={'x-forwarded-host': 'attacker.example', 'cookie': '_vercel_jwt=x'})
            self.assertEqual(sent, {'url': f"https://sb.example/api/internal/run/{response.json()['id']}", 'cookie': None})

    def test_every_competitors_lookups_start_at_once(self):
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_prefetch', 'Demo', 'https://demo.com', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:prefetch')
        started = {}
        async def wait_for(name, other):
            started.setdefault(name, asyncio.Event()).set()
            await asyncio.wait_for(started.setdefault(other, asyncio.Event()).wait(), timeout=2)
        async def search(query, query_time=None):
            return {'results': [{'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]} if 'competitors' in query else {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def lists(name):
            # Rival's listing is only answered once Other's has started too.
            await wait_for(name, 'Other' if name == 'Rival' else 'Rival')
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.switchboard.providers.llm.select_competitors', select_all), patch('backend.switchboard.providers.keenable.search', search), patch('backend.switchboard.providers.keenable.fetch', fetch), patch('backend.switchboard.providers.keenable.historical_fetch', no_history), patch('backend.switchboard.providers.builtwith.lists', lists):
            asyncio.run(run('cmp_prefetch'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_prefetch').json()['status'], 'done')
        self.assertEqual([c['domain'] for c in self.client.get('/api/campaigns/cmp_prefetch/competitors').json()], ['rival.com', 'other.com'])

    def test_rerun_starts_a_fresh_campaign_with_the_same_inputs(self):
        scheduled = []
        async def fake_schedule(campaign_id, reason='start'):
            scheduled.append(campaign_id)
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_broken', 'Creem', 'https://creem.io/', 'EU', 'B2B SaaS', 'failed', db.now()))
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_busy', 'Creem', 'https://creem.io/', None, None, 'running', db.now()))
            ledger.record(c, 'topup', 100, 'topup:rerun')
        with patch('backend.switchboard.scheduler.schedule', fake_schedule):
            response = self.client.post('/api/campaigns/cmp_broken/rerun')
            self.assertEqual(response.status_code, 201)
            fresh = response.json()
            self.assertNotEqual(fresh['id'], 'cmp_broken')
            self.assertEqual((fresh['product_url'], fresh['status']), ('https://creem.io/', 'running'))
            with db.connect() as c:
                row = c.execute('SELECT region, icp FROM campaigns WHERE id=?', (fresh['id'],)).fetchone()
                old = c.execute("SELECT status FROM campaigns WHERE id='cmp_broken'").fetchone()[0]
            self.assertEqual((row[0], row[1], old), ('EU', 'B2B SaaS', 'failed'))
            self.assertEqual(scheduled, [fresh['id']])
            # A campaign that is still running is not started twice.
            busy = self.client.post('/api/campaigns/cmp_busy/rerun')
            self.assertEqual((busy.status_code, busy.json()['error']), (409, 'campaign_running'))
            self.assertEqual(self.client.post('/api/campaigns/cmp_missing/rerun').status_code, 404)

    def test_rerun_without_credits_returns_402(self):
        async def fake_checkout(*args, **kwargs):
            return {'id': 'ch_rerun', 'checkout_url': 'https://checkout.creem.io/ch_rerun'}
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_poor', 'Creem', 'https://creem.io/', None, None, 'failed', db.now()))
        with patch('backend.switchboard.providers.creem.create_checkout', fake_checkout):
            response = self.client.post('/api/campaigns/cmp_poor/rerun')
        self.assertEqual(response.status_code, 402)
        self.assertEqual(response.json()['checkout_url'], 'https://checkout.creem.io/ch_rerun')

    def test_health_reports_database(self):
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok', 'database': 'ok'})
        with patch('backend.switchboard.db.ping', side_effect=OSError('down')):
            response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()['database'], 'unavailable')

    def test_campaign_list_is_newest_first_and_bounded(self):
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_old', 'Old', 'https://old.com', None, None, 'done', '2026-01-01T00:00:00Z'))
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_new', 'New', 'https://new.com', None, None, 'running', '2026-02-01T00:00:00Z'))
        self.assertEqual([c['id'] for c in self.client.get('/api/campaigns').json()], ['cmp_new', 'cmp_old'])
        self.assertEqual([c['id'] for c in self.client.get('/api/campaigns?limit=1').json()], ['cmp_new'])
        self.assertIn('roi', self.client.get('/api/campaigns').json()[0])
        self.assertEqual(self.client.get('/api/campaigns?limit=0').status_code, 422)

    def test_openapi_is_served_under_api_prefix(self):
        spec = self.client.get('/api/openapi.json').json()
        self.assertIn('/api/campaigns/{campaign_id}/prospects', spec['paths'])
        self.assertIn('Prospect', spec['components']['schemas'])
        self.assertEqual(self.client.get('/api/docs').status_code, 200)

    def test_prospect_without_optional_fields_is_not_padded_with_nulls(self):
        # Optional (non-nullable) contract fields must be omitted, not sent as null.
        prospect = {'id': 'pro_min', 'company': 'Min', 'domain': 'min.com', 'competitor_used': 'rival.com', 'tech': [], 'intent_score': 10, 'evidence': [], 'status': 'unqualified', 'qualified': False}
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_min', 'Min', 'https://min.com', None, None, 'done', db.now()))
            c.execute('INSERT INTO prospects VALUES(?,?,?)', ('pro_min', 'cmp_min', json.dumps(prospect)))
        body = self.client.get('/api/campaigns/cmp_min/prospects').json()[0]
        self.assertNotIn('qualification_reason', body)
        self.assertFalse(body['qualified'])

    def test_internal_run_rejects_a_bad_token(self):
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_x', 'X', 'https://x.com', None, None, 'running', db.now()))
        response = self.client.post('/api/internal/run/cmp_x', headers={'X-Run-Token': 'nope'})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()['error'], 'forbidden')

    def test_internal_run_with_a_signed_token_runs_the_campaign(self):
        from unittest.mock import AsyncMock
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_signed', 'X', 'https://x.com', None, None, 'running', db.now()))
        with patch.dict(os.environ, {'RUN_SECRET': 's'}), patch('backend.switchboard.pipeline.runner.run', AsyncMock()) as run_mock:
            response = self.client.post('/api/internal/run/cmp_signed', headers={'X-Run-Token': scheduler.run_token('cmp_signed')})
        self.assertEqual(response.json(), {'status': 'finished'})
        run_mock.assert_awaited_once_with('cmp_signed')

    def test_schedule_on_vercel_posts_a_signed_run_request(self):
        sent = {}
        class FakeClient:
            def __init__(self, *args, **kwargs):
                pass
            async def __aenter__(self):
                return self
            async def __aexit__(self, *args):
                return False
            async def post(self, url, headers=None):
                sent.update(url=url, token=headers['X-Run-Token'])
        with patch.dict(os.environ, {'VERCEL': '1', 'FRONTEND_ORIGINS': 'https://sb.example', 'RUN_SECRET': 's'}), patch('backend.switchboard.scheduler.httpx.AsyncClient', FakeClient):
            asyncio.run(scheduler.schedule('cmp_abc'))
            expected = scheduler.run_token('cmp_abc')
        self.assertEqual(sent, {'url': 'https://sb.example/api/internal/run/cmp_abc', 'token': expected})

    def test_polling_a_running_campaign_without_a_lease_restarts_it(self):
        scheduled = []
        async def fake_schedule(campaign_id, reason='start'):
            scheduled.append((campaign_id, reason))
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_stalled', 'X', 'https://x.com', None, None, 'running', db.now()))
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_finished', 'X', 'https://x.com', None, None, 'done', db.now()))
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.switchboard.scheduler.schedule', fake_schedule):
            self.client.get('/api/campaigns/cmp_stalled')
            self.client.get('/api/campaigns/cmp_finished')
            with patch('backend.switchboard.scheduler.lease_active', return_value=True):
                self.client.get('/api/campaigns/cmp_stalled')
        self.assertEqual(scheduled, [('cmp_stalled', 'recover')])

    def test_unknown_route_uses_contract_error_shape(self):
        response = self.client.post('/api/outreach/drf_1/approve')
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()['error'], 'not_found')

    def test_oversized_campaign_input_is_rejected(self):
        response = self.client.post('/api/campaigns/estimate', json={'product_url': 'https://demo.com', 'icp': 'x' * 5000})
        self.assertEqual(response.status_code, 422)
        response = self.client.post('/api/campaigns/estimate', json={'product_url': 'https://demo.com', 'preset': 'unknown'})
        self.assertEqual(response.status_code, 422)

    def test_product_name_ignores_www(self):
        async def fake_schedule(campaign_id, reason='start'):
            pass
        with db.connect() as c:
            ledger.record(c, 'topup', 100, 'topup:name')
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.switchboard.scheduler.schedule', fake_schedule):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://www.creem.io/'})
        self.assertEqual(response.json()['product_name'], 'Creem')

    def test_wallet_survives_creem_lookup_failure(self):
        with db.connect() as c:
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_down', 'topup', None, None, 'demo', 500, 'https://creem.io/test/checkout/ch_down'))
            ledger.record(c, 'topup', 30, 'topup:existing')
        async def down(checkout_id):
            raise ProviderError('Creem unavailable')
        with patch('backend.switchboard.providers.creem.get_checkout', down):
            response = self.client.get('/api/wallet')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['balance'], 30)

    def test_failed_keenable_fetch_is_not_cached(self):
        calls = []
        async def fake_request(*args, **kwargs):
            calls.append(1)
            return {'results': [{'url': 'https://rival.com/pricing', 'error': 'timeout'}]}
        with patch('backend.switchboard.providers.http.request', fake_request):
            asyncio.run(keenable.fetch('https://rival.com/pricing'))
            asyncio.run(keenable.fetch('https://rival.com/pricing'))
        self.assertEqual(len(calls), 2)

    def test_invalid_history_settings_are_provider_errors(self):
        from backend.switchboard.pipeline.parsing import dated_search_time
        with patch.dict(os.environ, {'KEENABLE_QUERY_TIME': 'last spring'}), self.assertRaises(ProviderError):
            dated_search_time()
        with patch.dict(os.environ, {'KEENABLE_HISTORY_DAYS': '-1'}), self.assertRaises(ProviderError):
            historical_as_of()

    def test_ledger_is_append_only_at_database_layer(self):
        mutation_error = psycopg.DatabaseError if db.is_postgres() else sqlite3.IntegrityError
        with db.connect() as c:
            ledger.record(c, 'topup', 10, 'topup:locked')
        with self.assertRaises(mutation_error):
            with db.connect() as c:
                c.execute("UPDATE ledger SET amount=100 WHERE idempotency_key='topup:locked'")
        with self.assertRaises(mutation_error):
            with db.connect() as c:
                c.execute("DELETE FROM ledger WHERE idempotency_key='topup:locked'")
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 10)

    def test_webhook_rejects_bad_signature(self):
        response = self.client.post('/api/webhooks/creem', content=b'{}', headers={'creem-signature': 'bad'})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 0)

    def test_ledger_refund_and_replay_sequence(self):
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_test', 'Test', 'https://example.com', None, None, 'done', db.now()))
            ledger.record(c, 'topup', 100, 'topup:one')
            ledger.record(c, 'charge', 40, 'charge:one', 'cmp_test')
            ledger.record(c, 'refund', 40, 'refund:one', 'cmp_test')
            ledger.record(c, 'charge', 40, 'charge:one', 'cmp_test')
            a = events.publish(c, 'cmp_test', 'step', {'message': 'first'})
            b = events.publish(c, 'cmp_test', 'done', {'message': 'last'})
            self.assertEqual((a,b), (1,2))
            self.assertEqual(ledger.balance(c), 100)
            self.assertEqual(events.counters(c, 'cmp_test')['credits_refunded'], 40)
        with self.client.stream('GET', '/api/campaigns/cmp_test/events?last_event_id=1') as response:
            body = ''.join(response.iter_text())
        self.assertIn('id: 2', body)
        self.assertNotIn('id: 1', body)

class LlmEventTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {**TEST_DATABASE, 'SWITCHBOARD_DB': self.temp.name + '/test.sqlite3'})
        self.env.start()
        db.init()
        with db.connect() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_x', 'X', 'https://x.com', None, None, 'running', db.now()))
        verda.take_calls()

    def tearDown(self):
        self.env.stop()
        self.temp.cleanup()

    def test_llm_events_carry_verda_meta_and_count_every_call(self):
        meta = {'provider': 'verda', 'region': 'DE', 'model': 'deepseek-4-1-flash-1017', 'fallback': False, 'latency_ms': 900, 'input_tokens': 100, 'output_tokens': 20, 'cache_read_tokens': 0, 'tokens': 120, 'cost_usd': 0.0000135}
        verda._record(meta)
        first = events.emit('cmp_x', 'competitors', 'llm_step', 'Selected', 'llm')
        plain = events.emit('cmp_x', 'competitors', 'llm_step', 'Selected again', 'llm')
        # Two calls before one LLM event (a retry with other candidates) are both counted.
        verda._record(dict(meta))
        verda._record({**meta, 'model': 'glm-5-4'})
        second = events.emit('cmp_x', 'triggers', 'llm_step', 'Compared', 'llm')
        self.assertEqual(first['llm']['model'], 'deepseek-4-1-flash-1017')
        self.assertNotIn('llm', plain)
        self.assertEqual(first['counters']['llm_calls'], 1)
        self.assertEqual(second['llm']['model'], 'glm-5-4')
        self.assertEqual(second['counters']['llm_calls'], 3)
        self.assertAlmostEqual(second['counters']['llm_cost_usd'], 0.0000405)
        with db.connect() as c:
            self.assertEqual(events.counters(c, 'cmp_x')['llm_calls'], 3)

if __name__ == '__main__':
    unittest.main()
