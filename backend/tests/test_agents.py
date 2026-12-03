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
from backend.main import app, charge_with, RUN_CREDITS


class AgentApiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        store.DB_PATH = self.temp.name + '/test.sqlite3'
        self.env = patch.dict(os.environ, {'CREEM_API_KEY': 'test', 'CREEM_WEBHOOK_SECRET': 'test-secret', 'CREEM_TOPUP_PRODUCT_ID': 'prod_topup', 'CREEM_TEST_MODE': 'true', 'KEENABLE_API_KEY': 'test', 'BUILTWITH_API_KEY': 'test', 'ANTHROPIC_API_KEY': 'test'})
        self.env.start()
        self.client = TestClient(app)
        self.client.__enter__()
        self.checkouts = 0
        async def fake_checkout(*args, **kwargs):
            self.checkouts += 1
            return {'id': f'ch_{self.checkouts}', 'checkout_url': f'https://checkout.creem.io/ch_{self.checkouts}'}
        self.creem = patch('backend.providers.creem_checkout', fake_checkout)
        self.creem.start()

    def tearDown(self):
        self.creem.stop()
        self.client.__exit__(None, None, None)
        self.env.stop()
        self.temp.cleanup()

    def new_agent(self, name='bot'):
        body = self.client.post('/api/agent/v1/keys', json={'name': name}).json()
        return body['agent_id'], {'Authorization': f"Bearer {body['api_key']}"}

    def pay(self, checkout_id, event_id):
        raw = json.dumps({'id': event_id, 'eventType': 'checkout.completed', 'object': {'id': checkout_id, 'order': {'id': 'ord_' + event_id}}}).encode()
        sig = hmac.new(b'test-secret', raw, hashlib.sha256).hexdigest()
        return self.client.post('/api/webhooks/creem', content=raw, headers={'creem-signature': sig, 'content-type': 'application/json'})

    def test_requires_a_valid_key(self):
        self.assertEqual(self.client.get('/api/agent/v1/wallet').status_code, 401)
        self.assertEqual(self.client.get('/api/agent/v1/wallet', headers={'Authorization': 'Bearer sb_agent_wrong'}).status_code, 401)
        with store.db() as c:
            stored = c.execute('SELECT key_hash FROM agent_keys').fetchall()
        self.assertEqual(stored, [])
        agent_id, headers = self.new_agent()
        with store.db() as c:
            self.assertNotIn(headers['Authorization'].split()[1], c.execute('SELECT key_hash FROM agent_keys').fetchone()[0])
        self.assertEqual(self.client.get('/api/agent/v1/wallet', headers=headers).json()['balance'], 0)

    def test_empty_wallet_returns_402_then_topup_credits_only_that_agent(self):
        agent_id, headers = self.new_agent()
        _, other = self.new_agent('other')
        scheduled = []
        async def fake_schedule(campaign_id, reason='start'):
            scheduled.append(campaign_id)
        with patch('backend.main.schedule_run', fake_schedule):
            response = self.client.post('/api/agent/v1/campaigns', json={'product_url': 'https://example.com'}, headers=headers)
            self.assertEqual(response.status_code, 402)
            self.assertEqual(response.json()['required'], RUN_CREDITS)
            self.assertTrue(response.json()['checkout_url'].startswith('https://checkout.creem.io/'))
            self.assertEqual(self.pay('ch_1', 'evt_a').status_code, 200)
            self.assertEqual(self.client.get('/api/agent/v1/wallet', headers=headers).json()['balance'], 500)
            self.assertEqual(self.client.get('/api/agent/v1/wallet', headers=other).json()['balance'], 0)
            self.assertEqual(self.client.get('/api/wallet').json()['balance'], 0)
            started = self.client.post('/api/agent/v1/campaigns', json={'product_url': 'https://example.com'}, headers=headers)
        self.assertEqual(started.status_code, 201)
        campaign_id = started.json()['id']
        self.assertEqual(scheduled, [campaign_id])
        # The runner charges the agent's own wallet, not the shared demo wallet.
        key = f'charge:run:{campaign_id}'
        asyncio.run(charge_with(campaign_id, RUN_CREDITS, key, lambda c: store.ledger(c, 'charge', RUN_CREDITS, key, campaign_id, action='run')))
        wallet = self.client.get('/api/agent/v1/wallet', headers=headers).json()
        self.assertEqual(wallet['balance'], 500 - RUN_CREDITS)
        self.assertEqual(wallet['ledger'][0]['campaign_id'], campaign_id)
        self.assertEqual(self.client.get('/api/wallet').json()['ledger'], [])
        # Other agents cannot read this campaign.
        self.assertEqual(self.client.get(f'/api/agent/v1/campaigns/{campaign_id}', headers=other).status_code, 404)
        result = self.client.get(f'/api/agent/v1/campaigns/{campaign_id}', headers=headers).json()
        self.assertEqual(result['roi']['credits_spent'], RUN_CREDITS)
        self.assertEqual(result['competitors'], [])

    def test_paused_campaign_returns_402_with_checkout_link(self):
        agent_id, headers = self.new_agent()
        with store.db() as c:
            c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', ('cmp_agent', 'Demo', 'https://demo.com', None, None, 'paused_payment', store.now()))
            c.execute('INSERT INTO campaign_accounts VALUES(?,?)', ('cmp_agent', agent_id))
            store.publish(c, 'cmp_agent', 'payment_required', {'checkout_url': 'https://checkout.creem.io/ch_x'})
        response = self.client.get('/api/agent/v1/campaigns/cmp_agent', headers=headers)
        self.assertEqual(response.status_code, 402)
        self.assertEqual(response.json()['payment_required']['checkout_url'], 'https://checkout.creem.io/ch_x')

    def test_live_creem_is_refused(self):
        _, headers = self.new_agent()
        with patch.dict(os.environ, {'CREEM_TEST_MODE': 'false'}):
            self.assertEqual(self.client.post('/api/agent/v1/topup', json={'pack_id': 'pack_500'}, headers=headers).status_code, 503)
            self.assertEqual(self.client.post('/api/agent/v1/campaigns', json={'product_url': 'https://example.com'}, headers=headers).status_code, 503)
        self.assertEqual(self.checkouts, 0)

    def test_topup_checkout_is_tied_to_the_agent(self):
        agent_id, headers = self.new_agent()
        response = self.client.post('/api/agent/v1/topup', json={'pack_id': 'pack_500'}, headers=headers)
        self.assertEqual(response.status_code, 200)
        with store.db() as c:
            self.assertEqual(c.execute("SELECT account_id FROM checkout_links WHERE id='ch_1'").fetchone()[0], agent_id)


if __name__ == '__main__':
    unittest.main()
