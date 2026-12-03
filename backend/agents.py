"""Agent API: outside AI agents run Switchboard with their own key and prepaid credit wallet.

Every agent key is its own wallet (ledger.account_id = the key id). The runner charges
that wallet per step through the same ledger, pricing and CREEM top-up code as the web app.
An empty wallet returns 402 with a CREEM test-mode checkout URL. Live CREEM is refused.
"""
import hashlib
import json
import os
import secrets

from fastapi import Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

if __package__:
    from . import main, store
else:
    import main
    import store

PREFIX = '/api/agent/v1'
KEY_PREFIX = 'sb_agent_'


class AgentInput(BaseModel):
    name: str = Field(default='agent', min_length=1, max_length=64)


def key_hash(key):
    return hashlib.sha256(key.encode()).hexdigest()


def require_test_mode():
    if os.getenv('CREEM_TEST_MODE') != 'true':
        raise HTTPException(503, detail={'error': 'test_mode_only', 'message': 'Agent payments run in CREEM test mode only'})


def require_agent(authorization):
    if not authorization or not authorization.lower().startswith('bearer '):
        raise HTTPException(401, detail={'error': 'unauthorized', 'message': 'Send Authorization: Bearer <agent key>'})
    key = authorization.split(' ', 1)[1].strip()
    with store.db() as c:
        row = c.execute('SELECT id FROM agent_keys WHERE key_hash=?', (key_hash(key),)).fetchone()
    if not row:
        raise HTTPException(401, detail={'error': 'unauthorized', 'message': 'Unknown agent key'})
    return row[0]


def require_own_campaign(c, campaign_id, account_id):
    main.require_campaign(c, campaign_id)
    if store.account_for(c, campaign_id) != account_id:
        raise HTTPException(404, detail={'error': 'not_found', 'message': f'Campaign {campaign_id} not found'})


def wallet_body(account_id):
    with store.db() as c:
        entries = [dict(r) for r in c.execute('SELECT * FROM ledger WHERE account_id=? ORDER BY created_at DESC', (account_id,))]
        current = store.balance(c, account_id)
    return {'agent_id': account_id, 'balance': current, 'pricing': main.PRICES, 'packs': main.PACKS, 'ledger': [main.ledger_entry(e) for e in entries]}


@main.app.post(PREFIX + '/keys', status_code=201)
async def create_key(body: AgentInput):
    """Issue a key. The plain key is shown once; only its hash is stored. New wallets start at 0 credits."""
    agent_id = store.uid('agt')
    key = KEY_PREFIX + secrets.token_urlsafe(24)
    with store.db() as c:
        c.execute('INSERT INTO agent_keys VALUES(?,?,?,?)', (agent_id, key_hash(key), body.name, store.now()))
    return {'agent_id': agent_id, 'name': body.name, 'api_key': key, 'balance': 0}


@main.app.get(PREFIX + '/wallet')
async def agent_wallet(authorization: str | None = Header(default=None)):
    account_id = require_agent(authorization)
    await main.reconcile_test_checkouts()
    return wallet_body(account_id)


@main.app.get(PREFIX + '/pricing')
async def agent_pricing():
    return {'pricing': main.PRICES, 'packs': main.PACKS, 'currency': 'credits'}


@main.app.post(PREFIX + '/topup')
async def agent_topup(body: main.TopupInput, authorization: str | None = Header(default=None)):
    account_id = require_agent(authorization)
    require_test_mode()
    pack = next((p for p in main.PACKS if p['id'] == body.pack_id), None)
    if not pack:
        raise HTTPException(404, detail={'error': 'not_found', 'message': 'Unknown pack'})
    return {'checkout_url': await main.checkout(pack['credits'], account_id=account_id), 'credits': pack['credits']}


@main.app.post(PREFIX + '/campaigns', status_code=201)
async def agent_start(body: main.CampaignInput, authorization: str | None = Header(default=None)):
    account_id = require_agent(authorization)
    require_test_mode()
    return await main.start_campaign(body, account_id)


@main.app.get(PREFIX + '/campaigns/{campaign_id}')
async def agent_campaign(campaign_id: str, authorization: str | None = Header(default=None)):
    """One poll returns status, results so far, credits spent and, when paused, the top-up link."""
    account_id = require_agent(authorization)
    await main.reconcile_test_checkouts()
    with store.db() as c:
        require_own_campaign(c, campaign_id, account_id)
        competitors = [json.loads(r[0]) for r in c.execute('SELECT data FROM competitors WHERE campaign_id=?', (campaign_id,))]
        prospects = [json.loads(r[0]) for r in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,))]
        paused = c.execute("SELECT data FROM stream_events WHERE campaign_id=? AND event='payment_required' ORDER BY seq DESC LIMIT 1", (campaign_id,)).fetchone()
        current = store.balance(c, account_id)
    body = main.campaign_response(campaign_id)
    body.update({'competitors': competitors, 'prospects': prospects, 'balance': current})
    if body['status'] == 'paused_payment' and paused:
        body['payment_required'] = {'checkout_url': json.loads(paused[0]).get('checkout_url'), 'balance': current}
        return JSONResponse(body, status_code=402)
    return body
