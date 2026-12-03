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

from backend import store
from backend.main import app, run, ensure_balance, max_competitors, RunPaused

async def select_all(product_url, candidates):
    return list(range(min(3, len(candidates))))

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        store.DB_PATH = self.temp.name + '/test.sqlite3'
        self.env = patch.dict(os.environ, {'CREEM_API_KEY': 'test', 'CREEM_WEBHOOK_SECRET': 'test-secret', 'CREEM_TOPUP_PRODUCT_ID': 'prod_topup', 'CREEM_TEST_MODE': 'true', 'KEENABLE_API_KEY': 'test', 'BUILTWITH_API_KEY': 'test', 'VERDA_API_KEY': 'test', 'BUILTWITH_CHANGES_ENABLED': 'true', 'MAX_COMPETITORS': '3', 'MAX_LEADS': '10'})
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
        with patch('backend.providers.creem_checkout', fake_checkout):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://example.com'})
        self.assertEqual(response.status_code, 402)
        self.assertEqual(response.json()['balance'], 0)
        self.assertEqual(response.json()['required'], 20)
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_paused', 'Demo', 'https://demo.com', None, None, 'paused_payment', store.now()))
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
        with store.db() as c:
            paid = c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_paused' AND event='paid'").fetchone()[0]
        self.assertEqual(paid, 1)

    def test_vercel_campaign_starts_run_by_direct_call_not_in_request(self):
        sent = []
        async def fake_schedule(campaign_id, reason='start'):
            sent.append((campaign_id, reason))
        with store.db() as c:
            store.ledger(c, 'topup', 100, 'topup:vercel')
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.main.schedule_run', fake_schedule):
            response = self.client.post('/api/campaigns', json={'product_url': 'https://example.com'})
        self.assertEqual(response.status_code, 201)
        campaign_id = response.json()['id']
        self.assertEqual(sent, [(campaign_id, 'start')])
        with store.db() as c:
            self.assertEqual(c.execute('SELECT COUNT(*) FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchone()[0], 0)

    def test_vercel_payment_pause_returns_control_to_queue(self):
        async def fake_checkout(*args, **kwargs):
            return {'id': 'ch_pause', 'checkout_url': 'https://checkout.creem.io/ch_pause'}
        with store.db() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_vercel_pause', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
        with patch.dict(os.environ, {'VERCEL': '1'}), patch('backend.providers.creem_checkout', fake_checkout):
            with self.assertRaises(RunPaused):
                asyncio.run(ensure_balance('cmp_vercel_pause', 20))
        with store.db() as c:
            self.assertEqual(c.execute('SELECT status FROM campaigns WHERE id=?', ('cmp_vercel_pause',)).fetchone()[0], 'paused_payment')
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id=? AND event='payment_required'", ('cmp_vercel_pause',)).fetchone()[0], 1)

    def test_runner_uses_captured_evidence_and_refunds_stale_lead(self):
        from datetime import datetime, timezone
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_run', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 200, 'topup:seed')
        current_epoch = int(datetime.now(timezone.utc).timestamp())
        searches = [
            {'results': [{'url': 'https://rival.com/pricing', 'snippet': 'Rival pricing'}]},
            {'results': [{'url': 'https://rival.com/pricing', 'snippet': 'Plan $10', 'acquired_at': '2026-01-01T00:00:00Z'}]},
            {'results': [{'url': 'https://news.example/review', 'snippet': 'Rival is expensive', 'acquired_at': '2026-12-01T00:00:00Z'}]},
            {'results': []},
        ]
        async def search(*args, **kwargs):
            return searches.pop(0)
        async def fetch(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'content': 'Plan $20'}]}
        async def analyze(*args, **kwargs):
            return {'changed': True, 'before_quote': '$10', 'after_quote': '$20', 'summary': '$10 to $20'}
        async def changes(*args, **kwargs):
            return {'Results': [{'Lookup': 'rival.com', 'Changes': {'events': [{'type': 'technology_removed', 'technology': 'Legacy CRM', 'last_seen_utc': '2026-11-01T00:00:00Z'}]}}]}
        async def builtwith(*args, **kwargs):
            return {'Results': {'R11': [{'D': 'recent.com', 'FD': current_epoch - 86400, 'LD': current_epoch}, {'D': 'stale.com', 'FD': 1, 'LD': 1}]}}
        with patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.analyze_price_change', analyze):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_run').json()['status'], 'done')
        prospects = self.client.get('/api/campaigns/cmp_run/prospects').json()
        self.assertEqual(len(prospects), 2)
        self.assertEqual(self.client.get('/api/campaigns/cmp_run/outreach').json(), [])
        self.assertEqual({p['status'] for p in prospects}, {'qualified', 'unqualified'})
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 140)
        competitor = self.client.get('/api/campaigns/cmp_run/competitors').json()[0]
        self.assertEqual({t['type'] for t in competitor['triggers']}, {'price_change', 'tech_removed'})
        self.assertIsNone(competitor['triggers'][1]['before_quote'])
        self.assertIsNone(competitor['triggers'][0]['before_snapshot_url'])
        with store.db() as c:
            self.assertEqual(store.counters(c, 'cmp_run')['credits_refunded'], 40)
            self.assertEqual(store.counters(c, 'cmp_run')['credits_spent'], 100)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='charge:run:cmp_run'").fetchone()[0], 1)
        # Replaying the run cannot charge a lead twice.
        with patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.analyze_price_change', analyze):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 140)

    def test_agent_names_known_competitors_but_not_the_product(self):
        # Names may come from the model's knowledge; each is checked later by a pricing-page search.
        from backend import providers
        calls = []
        async def fake_request(*args, **kwargs):
            calls.append(1)
            return {'content': [{'type': 'text', 'text': '{"names":["Paddle","Stripe","Creem","Paddle"]}'}]}
        results = [{'title': 'Paddle vs Creem', 'snippet': 'Compare merchant of record fees'}]
        with patch.dict(os.environ, {'VERDA_API_KEY': 'test'}), patch('backend.providers.verda_messages', fake_request):
            first = asyncio.run(providers.discover_competitors('https://creem.io', results))
            second = asyncio.run(providers.discover_competitors('https://creem.io', results))
        self.assertEqual(first, ['Paddle', 'Stripe'])
        self.assertEqual(second, first)
        self.assertEqual(len(calls), 1)

    def test_agent_competitor_selection_is_validated_and_cached(self):
        from backend import providers
        calls = []
        async def fake_request(*args, **kwargs):
            calls.append(1)
            return {'content': [{'type': 'text', 'text': '{"indices":[1,0,1,99]}'}]}
        candidates = [{'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]
        with patch.dict(os.environ, {'VERDA_API_KEY': 'test'}), patch('backend.providers.verda_messages', fake_request):
            first = asyncio.run(providers.select_competitors('https://demo.com', candidates))
            second = asyncio.run(providers.select_competitors('https://demo.com', candidates))
        self.assertEqual(first, [1, 0])
        self.assertEqual(second, first)
        self.assertEqual(len(calls), 1)

    def test_builtwith_responses_are_cached_without_extra_provider_calls(self):
        from backend import providers
        calls = []
        async def fake_request(method, url, **kwargs):
            calls.append(url)
            return {'Results': []}
        with patch('backend.providers.request', fake_request):
            first = asyncio.run(providers.builtwith_list('Rival'))
            second = asyncio.run(providers.builtwith_list('Rival'))
            third = asyncio.run(providers.builtwith_changes('rival.com'))
            fourth = asyncio.run(providers.builtwith_changes('rival.com'))
        self.assertEqual(len(calls), 2)
        self.assertFalse(first.get('_switchboard_cache_hit', False))
        self.assertTrue(second['_switchboard_cache_hit'])
        self.assertFalse(third.get('_switchboard_cache_hit', False))
        self.assertTrue(fourth['_switchboard_cache_hit'])

    def test_llm_analysis_rejects_ungrounded_price_claim(self):
        from backend import providers
        async def fake_request(*args, **kwargs):
            value = {'changed': True, 'before_quote': '$5', 'after_quote': '$20', 'summary': 'Price rose'}
            return {'content': [{'type': 'text', 'text': json.dumps(value)}]}
        with patch.dict(os.environ, {'VERDA_API_KEY': 'test'}), patch('backend.providers.verda_messages', fake_request):
            with self.assertRaises(providers.ProviderError):
                asyncio.run(providers.analyze_price_change('Plan $10', 'Plan $20'))

    def test_creem_checkout_returns_to_frontend_wallet(self):
        from backend import providers
        captured = {}
        async def fake_request(method, url, **kwargs):
            captured.update(kwargs['payload'])
            return {'id': 'ch_test', 'checkout_url': 'https://checkout.creem.io/ch_test'}
        with patch.dict(os.environ, {'FRONTEND_ORIGINS': 'https://frontend.example,http://localhost:3000', 'PUBLIC_BASE_URL': 'https://api.example', 'FRONTEND_SUCCESS_URL': ''}), patch('backend.providers.request', fake_request):
            asyncio.run(providers.creem_checkout('prod_test', 'req_test', {'kind': 'topup'}))
        self.assertEqual(captured['success_url'], 'https://frontend.example/wallet')
        with patch.dict(os.environ, {'FRONTEND_SUCCESS_URL': 'https://switchboard-five-iota.vercel.app/wallet'}), patch('backend.providers.request', fake_request):
            asyncio.run(providers.creem_checkout('prod_test', 'req_test', {'kind': 'topup'}))
        self.assertEqual(captured['success_url'], 'https://switchboard-five-iota.vercel.app/wallet')

    def test_run_skips_unfunded_change_api(self):
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_no_changes', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 100, 'topup:no-changes')
        async def search(query, query_time=None):
            return {'results': [{'url': 'https://rival.com/pricing'}]} if 'competitors' in query else {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def builtwith(name):
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith), patch('backend.providers.builtwith_changes') as changes:
            asyncio.run(run('cmp_no_changes'))
        changes.assert_not_called()
        self.assertEqual(self.client.get('/api/campaigns/cmp_no_changes').json()['status'], 'done')
        with store.db() as c:
            self.assertEqual(store.counters(c, 'cmp_no_changes')['builtwith_lookups'], 1)

    def test_competitor_names_trigger_targeted_keenable_pricing_search(self):
        queries = []
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_discovery', 'Demo', 'https://creem.io', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 100, 'topup:discovery')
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
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.providers.keenable_search', search), patch('backend.providers.discover_competitors', discover), patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith):
            asyncio.run(run('cmp_discovery'))
        self.assertIn('Paddle official pricing', queries)
        self.assertEqual(self.client.get('/api/campaigns/cmp_discovery/competitors').json()[0]['domain'], 'paddle.com')
        self.assertEqual(self.client.get('/api/campaigns/cmp_discovery').json()['status'], 'done')

    def test_low_credit_limits_adjust_estimate(self):
        with patch.dict(os.environ, {'MAX_COMPETITORS': '1', 'MAX_LEADS': '3'}):
            self.assertEqual(max_competitors(), 1)
            estimate = self.client.post('/api/campaigns/estimate', json={'product_url': 'https://demo.com'}).json()
        self.assertEqual(estimate['credits_min'], 20)
        self.assertEqual(estimate['credits_max'], 140)

    def test_runner_processes_multiple_competitors(self):
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_multi', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 100, 'topup:multi')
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
        with patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.builtwith_list', builtwith):
            asyncio.run(run('cmp_multi'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_multi').json()['status'], 'done')
        self.assertEqual({c['domain'] for c in self.client.get('/api/campaigns/cmp_multi/competitors').json()}, {'rival.com', 'other.com'})

    def test_builtwith_error_for_one_competitor_does_not_fail_the_run(self):
        from backend import providers
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_bwfail', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 100, 'topup:bwfail')
        async def search(query, query_time=None):
            if 'competitors' in query:
                return {'results': [{'url': 'https://rival.com/pricing'}, {'url': 'https://other.com/pricing'}]}
            return {'results': []}
        async def fetch(url):
            return {'results': [{'url': url, 'content': 'Current price'}]}
        async def builtwith(name):
            if name == 'Rival':
                raise providers.ProviderError('BuiltWith list lookup returned an error')
            return {'Results': {'R11': []}}
        with patch.dict(os.environ, {'BUILTWITH_CHANGES_ENABLED': 'false'}), patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith):
            asyncio.run(run('cmp_bwfail'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_bwfail').json()['status'], 'done')
        self.assertEqual({c['domain'] for c in self.client.get('/api/campaigns/cmp_bwfail/competitors').json()}, {'rival.com', 'other.com'})
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 80)

    def test_provider_failure_refunds_run_once(self):
        from backend import providers
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_fail', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            store.ledger(c, 'topup', 100, 'topup:fail')
        async def fail_search(*args, **kwargs):
            raise providers.ProviderError('Search unavailable')
        with patch('backend.providers.keenable_search', fail_search):
            asyncio.run(run('cmp_fail'))
            asyncio.run(run('cmp_fail'))
        with store.db() as c:
            self.assertEqual(store.balance(c), 100)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='refund:run:cmp_fail'").fetchone()[0], 1)
            self.assertEqual(store.counters(c, 'cmp_fail')['credits_spent'], 20)
            self.assertEqual(store.counters(c, 'cmp_fail')['credits_refunded'], 20)

    def test_resume_reuses_persisted_trigger_ids(self):
        from datetime import datetime, timezone
        current_epoch = int(datetime.now(timezone.utc).timestamp())
        competitor = {'name': 'Rival', 'domain': 'rival.com', 'pricing_summary': '', 'history_available': True, 'triggers': [{'id': 'trg_saved', 'type': 'price_change'}]}
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_restart', 'Demo', 'https://demo.com', None, None, 'paused_payment', store.now()))
            c.execute('INSERT INTO competitors VALUES(?,?,?)', ('com_saved', 'cmp_restart', json.dumps(competitor)))
            store.ledger(c, 'topup', 100, 'topup:restart')
            store.ledger(c, 'charge', 20, 'charge:run:cmp_restart', 'cmp_restart', action='run')
        async def search(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'snippet': 'Rival plan'}]} if 'competitors' in args[0] else {'results': []}
        async def fetch(*args, **kwargs):
            return {'results': [{'url': 'https://rival.com/pricing', 'content': 'Rival plan'}]}
        async def changes(*args, **kwargs):
            return {'Results': []}
        async def builtwith(*args, **kwargs):
            return {'Results': {'R11': [{'D': 'lead.com', 'FD': current_epoch, 'LD': current_epoch}]}}
        with patch('backend.providers.select_competitors', select_all), patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.builtwith_list', builtwith):
            asyncio.run(run('cmp_restart'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_restart/prospects').json()[0]['trigger_id'], 'trg_saved')
        with store.db() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='charge:run:cmp_restart'").fetchone()[0], 1)

    def test_test_mode_wallet_reconciles_paid_checkout_without_webhook(self):
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_poll', 'Demo', 'https://demo.com', None, None, 'paused_payment', store.now()))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_poll', 'topup', 'cmp_poll', None, 'demo', 500, 'https://creem.io/test/checkout/ch_poll'))
        async def paid_checkout(checkout_id):
            return {'id': checkout_id, 'status': 'completed', 'mode': 'test', 'order': {'id': 'ord_poll'}}
        with patch.dict(os.environ, {'CREEM_WEBHOOK_SECRET': ''}), patch('backend.providers.creem_get_checkout', paid_checkout) as lookup:
            self.assertEqual(self.client.get('/api/wallet').json()['balance'], 500)
            self.assertEqual(self.client.get('/api/wallet').json()['balance'], 500)
        with store.db() as c:
            self.assertEqual(c.execute("SELECT COUNT(*) FROM ledger WHERE idempotency_key='topup:ord_poll'").fetchone()[0], 1)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_poll' AND event='paid'").fetchone()[0], 1)
            self.assertEqual(c.execute("SELECT COUNT(*) FROM settled_checkouts").fetchone()[0], 1)

    def test_mid_run_payment_webhook_resumes_paused_campaign(self):
        from unittest.mock import AsyncMock
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_resume', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_resume', 'topup', 'cmp_resume', None, 'demo', 500, 'https://checkout.creem.io/ch_resume'))
        async def exercise():
            with patch('backend.main.payment', AsyncMock(return_value={'error': 'payment_required', 'balance': 0, 'required': 40, 'checkout_url': 'https://checkout.creem.io/ch_resume', 'packs': []})):
                task = asyncio.create_task(ensure_balance('cmp_resume', 40))
                for _ in range(50):
                    await asyncio.sleep(.01)
                    with store.db() as c:
                        if c.execute("SELECT 1 FROM stream_events WHERE campaign_id='cmp_resume' AND event='payment_required'").fetchone():
                            break
                with store.db() as c:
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
        with store.db() as c:
            self.assertEqual(c.execute("SELECT status FROM campaigns WHERE id='cmp_resume'").fetchone()[0], 'running')
            self.assertEqual(c.execute("SELECT COUNT(*) FROM stream_events WHERE campaign_id='cmp_resume' AND event='paid'").fetchone()[0], 1)
            self.assertEqual(store.balance(c), 500)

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

    def test_ledger_is_append_only_at_database_layer(self):
        mutation_error = psycopg.DatabaseError if store.is_postgres() else sqlite3.IntegrityError
        with store.db() as c:
            store.ledger(c, 'topup', 10, 'topup:locked')
        with self.assertRaises(mutation_error):
            with store.db() as c:
                c.execute("UPDATE ledger SET amount=100 WHERE idempotency_key='topup:locked'")
        with self.assertRaises(mutation_error):
            with store.db() as c:
                c.execute("DELETE FROM ledger WHERE idempotency_key='topup:locked'")
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 10)

    def test_webhook_rejects_bad_signature(self):
        response = self.client.post('/api/webhooks/creem', content=b'{}', headers={'creem-signature': 'bad'})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 0)

    def test_ledger_refund_and_replay_sequence(self):
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_test', 'Test', 'https://example.com', None, None, 'done', store.now()))
            store.ledger(c, 'topup', 100, 'topup:one')
            store.ledger(c, 'charge', 40, 'charge:one', 'cmp_test')
            store.ledger(c, 'refund', 40, 'refund:one', 'cmp_test')
            store.ledger(c, 'charge', 40, 'charge:one', 'cmp_test')
            a = store.publish(c, 'cmp_test', 'step', {'message': 'first'})
            b = store.publish(c, 'cmp_test', 'done', {'message': 'last'})
            self.assertEqual((a,b), (1,2))
            self.assertEqual(store.balance(c), 100)
            self.assertEqual(store.counters(c, 'cmp_test')['credits_refunded'], 40)
        with self.client.stream('GET', '/api/campaigns/cmp_test/events?last_event_id=1') as response:
            body = ''.join(response.iter_text())
        self.assertIn('id: 2', body)
        self.assertNotIn('id: 1', body)

class LlmEventTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        store.DB_PATH = self.temp.name + '/test.sqlite3'

    def tearDown(self):
        self.temp.cleanup()

    def test_llm_step_event_carries_verda_meta_and_counters(self):
        from backend import main, providers
        meta = {'provider': 'verda', 'region': 'DE', 'model': 'deepseek-4-1-flash-1017', 'fallback': False, 'latency_ms': 900, 'input_tokens': 100, 'output_tokens': 20, 'cache_read_tokens': 0, 'tokens': 120, 'cost_usd': 0.0000135}
        with TestClient(app):
            providers.LAST_LLM.set(meta)
            first = main.emit('cmp_x', 'competitors', 'llm_step', 'Selected', 'llm')
            plain = main.emit('cmp_x', 'competitors', 'llm_step', 'Selected again', 'llm')
            providers.LAST_LLM.set(dict(meta))
            second = main.emit('cmp_x', 'triggers', 'llm_step', 'Compared', 'llm')
        self.assertEqual(first['llm']['model'], 'deepseek-4-1-flash-1017')
        self.assertNotIn('llm', plain)
        self.assertEqual(first['counters']['llm_calls'], 1)
        self.assertEqual(second['counters']['llm_calls'], 2)
        self.assertAlmostEqual(second['counters']['llm_cost_usd'], 0.000027)

if __name__ == '__main__':
    unittest.main()


class DirectRunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        store.DB_PATH = self.temp.name + '/test.sqlite3'

    def tearDown(self):
        self.temp.cleanup()

    def test_internal_run_rejects_a_bad_token(self):
        with TestClient(app) as client:
            response = client.post('/api/internal/run/cmp_x', headers={'X-Run-Token': 'nope'})
        self.assertEqual(response.status_code, 403)

    def test_schedule_run_on_vercel_calls_the_internal_endpoint(self):
        from backend import main
        sent = {}
        class FakeClient:
            def __init__(self, *a, **k): pass
            async def __aenter__(self): return self
            async def __aexit__(self, *a): return False
            async def post(self, url, headers=None):
                sent['url'] = url
                sent['token'] = headers['X-Run-Token']
        with patch.dict(os.environ, {'VERCEL': '1', 'FRONTEND_ORIGINS': 'https://sb.example', 'RUN_SECRET': 's'}), patch('httpx.AsyncClient', FakeClient):
            asyncio.run(main.schedule_run('cmp_abc'))
            expected = main.run_token('cmp_abc')
        self.assertEqual(sent['url'], 'https://sb.example/api/internal/run/cmp_abc')
        self.assertEqual(sent['token'], expected)

    def test_preview_run_calls_back_its_own_host_with_the_callers_cookie(self):
        from backend import main
        sent = {}
        class FakeClient:
            def __init__(self, *a, **k): pass
            async def __aenter__(self): return self
            async def __aexit__(self, *a): return False
            async def post(self, url, headers=None):
                sent['url'] = url
                sent['cookie'] = headers.get('Cookie')
        async def from_preview():
            main.PREVIEW_CALLER.set({'base': 'https://sb-git-branch.vercel.app', 'cookie': '_vercel_jwt=x'})
            await main.schedule_run('cmp_abc')
        with patch.dict(os.environ, {'VERCEL': '1', 'FRONTEND_ORIGINS': 'https://sb.example', 'RUN_SECRET': 's'}), patch('httpx.AsyncClient', FakeClient):
            asyncio.run(from_preview())
        self.assertEqual(sent['url'], 'https://sb-git-branch.vercel.app/api/internal/run/cmp_abc')
        self.assertEqual(sent['cookie'], '_vercel_jwt=x')
