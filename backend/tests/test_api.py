import hashlib
import hmac
import json
import os
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import store
from backend.main import app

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
        self.assertEqual(response.json()['required'], 1)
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
