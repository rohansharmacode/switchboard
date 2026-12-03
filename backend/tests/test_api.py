import asyncio
import hashlib
import hmac
import json
import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import store
from backend.main import app, run

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        store.DB_PATH = self.temp.name + '/test.sqlite3'
        self.env = patch.dict(os.environ, {'CREEM_WEBHOOK_SECRET': 'test-secret', 'CREEM_TOPUP_PRODUCT_ID': 'prod_topup', 'CREEM_TEST_MODE': 'true'})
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
        self.assertEqual(response.json()['required'], 40)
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

    def test_runner_uses_captured_evidence_and_refunds_stale_lead(self):
        from datetime import datetime, timezone
        os.environ['CREEM_OFFER_PRODUCT_ID'] = 'prod_offer'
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
        async def changes(*args, **kwargs):
            return {'Results': [{'Lookup': 'rival.com', 'Changes': {'events': [{'type': 'technology_removed', 'technology': 'Legacy CRM', 'last_seen_utc': '2026-11-01T00:00:00Z'}]}}]}
        async def discount(*args, **kwargs):
            return {'code': 'SWITCH40'}
        async def checkout(*args, **kwargs):
            return {'id': 'ch_run', 'checkout_url': 'https://checkout.creem.io/ch_run'}
        async def builtwith(*args, **kwargs):
            return {'Results': {'R11': [{'D': 'recent.com', 'FD': current_epoch - 86400, 'LD': current_epoch}, {'D': 'stale.com', 'FD': 1, 'LD': 1}]}}
        with patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.creem_discount', discount), patch('backend.providers.creem_checkout', checkout):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/campaigns/cmp_run').json()['status'], 'done')
        prospects = self.client.get('/api/campaigns/cmp_run/prospects').json()
        self.assertEqual(len(prospects), 2)
        drafts = self.client.get('/api/campaigns/cmp_run/outreach').json()
        self.assertEqual(len(drafts), 1)
        self.assertEqual(self.client.get('/api/campaigns/cmp_run/prospects').json()[0]['status'], 'offered')
        self.assertEqual(self.client.get('/api/campaigns/cmp_run/pipeline').json()['funnel']['offered'], 1)
        self.assertFalse(drafts[0]['checks']['not_on_dnc_list'])
        draft_id = drafts[0]['id']
        edited = self.client.patch(f'/api/outreach/{draft_id}', json={'subject': 'New subject', 'body': 'Plain text'}).json()
        self.assertFalse(edited['checks']['evidence_linked'])
        self.assertEqual(self.client.post(f'/api/outreach/{draft_id}/approve').json()['status'], 'approved')
        self.assertEqual(self.client.post(f'/api/outreach/{draft_id}/reject').json()['status'], 'rejected')
        self.assertEqual({p['status'] for p in prospects}, {'offered', 'unqualified'})
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 160)
        competitor = self.client.get('/api/campaigns/cmp_run/competitors').json()[0]
        self.assertEqual({t['type'] for t in competitor['triggers']}, {'price_change', 'tech_removed'})
        self.assertIsNone(competitor['triggers'][1]['before_quote'])
        with store.db() as c:
            self.assertEqual(store.counters(c, 'cmp_run')['credits_refunded'], 40)
        # Replaying the run cannot charge a lead twice.
        with patch('backend.providers.keenable_search', search), patch('backend.providers.keenable_fetch', fetch), patch('backend.providers.builtwith_list', builtwith), patch('backend.providers.builtwith_changes', changes), patch('backend.providers.creem_discount', discount), patch('backend.providers.creem_checkout', checkout):
            asyncio.run(run('cmp_run'))
        self.assertEqual(self.client.get('/api/wallet').json()['balance'], 160)

    def test_offer_payment_updates_pipeline_and_simulated_fallback(self):
        prospect = {'id': 'pro_one', 'company': 'One', 'domain': 'one.com', 'competitor_used': 'rival.com', 'tech': [], 'intent_score': 80, 'evidence': [], 'status': 'offered', 'qualified': True, 'credits_refunded': 0}
        with store.db() as c:
            c.execute("INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)", ('cmp_paid', 'Demo', 'https://demo.com', None, None, 'running', store.now()))
            c.execute('INSERT INTO prospects VALUES(?,?,?)', ('pro_one', 'cmp_paid', json.dumps(prospect)))
            c.execute('INSERT INTO offers VALUES(?,?,?)', ('off_one', 'pro_one', json.dumps({'id': 'off_one'})))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_offer', 'offer', 'cmp_paid', 'pro_one', 'demo', 0, 'https://checkout.creem.io/ch_offer'))
        event = {'id': 'evt_paid', 'eventType': 'checkout.completed', 'object': {'id': 'ch_offer', 'order': {'id': 'ord_paid', 'amount': 2940, 'currency': 'EUR'}}}
        raw = json.dumps(event).encode()
        headers = {'creem-signature': hmac.new(b'test-secret', raw, hashlib.sha256).hexdigest()}
        self.assertEqual(self.client.post('/api/webhooks/creem', content=raw, headers=headers).status_code, 200)
        pipeline = self.client.get('/api/campaigns/cmp_paid/pipeline').json()
        self.assertEqual(pipeline['funnel']['paid'], 1)
        self.assertEqual(pipeline['events'][0]['offer_id'], 'off_one')
        self.assertEqual(pipeline['events'][0]['amount']['amount'], 2940)
        self.assertEqual(self.client.get('/api/campaigns/cmp_paid/prospects').json()[0]['status'], 'won')
        # A simulated fallback cannot duplicate an already verified payment.
        fallback = self.client.post('/api/dev/simulate-paid', json={'checkout_id': 'ch_offer'}).json()
        self.assertFalse(fallback['simulated'])
        self.assertEqual(self.client.get('/api/campaigns/cmp_paid/pipeline').json()['funnel']['paid'], 1)
        with store.db() as c:
            prospect['id'] = 'pro_two'
            prospect['domain'] = 'two.com'
            c.execute('INSERT INTO prospects VALUES(?,?,?)', ('pro_two', 'cmp_paid', json.dumps(prospect)))
            c.execute("INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)", ('ch_two', 'offer', 'cmp_paid', 'pro_two', 'demo', 0, 'https://checkout.creem.io/ch_two'))
        self.assertTrue(self.client.post('/api/dev/simulate-paid', json={'checkout_id': 'ch_two'}).json()['simulated'])
        self.assertEqual(self.client.get('/api/campaigns/cmp_paid/pipeline').json()['funnel']['paid'], 2)
        event['id'] = 'evt_two'
        event['object']['id'] = 'ch_two'
        event['object']['order']['id'] = 'ord_two'
        raw = json.dumps(event).encode()
        headers['creem-signature'] = hmac.new(b'test-secret', raw, hashlib.sha256).hexdigest()
        self.assertEqual(self.client.post('/api/webhooks/creem', content=raw, headers=headers).status_code, 200)
        self.assertEqual(self.client.get('/api/campaigns/cmp_paid/pipeline').json()['funnel']['paid'], 2)
        self.assertFalse(self.client.get('/api/campaigns/cmp_paid/pipeline').json()['events'][1]['simulated'])
        with store.db() as c:
            events = [json.loads(r[0]) for r in c.execute("SELECT data FROM stream_events WHERE campaign_id='cmp_paid' ORDER BY seq")]
        self.assertEqual(events[0]['step'], 'paid')
        self.assertTrue(events[1]['simulated'])
        self.assertFalse(events[2].get('simulated', False))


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

if __name__ == '__main__':
    unittest.main()
