"""Agent API accounts: outside AI agents run Switchboard with their own key and prepaid wallet.

Each key is its own wallet (ledger.account_id is the key's id). Runs charge it through the
same ledger, prices and Creem top-ups as the web app. Only a SHA-256 hash of the key is stored.
"""
import hashlib
import json
import secrets

from . import campaigns, db, ledger, payments
from .config import settings
from .errors import ApiError, NotFound

KEY_PREFIX = 'sb_agent_'


def _hash(key):
    return hashlib.sha256(key.encode()).hexdigest()


def issue_key(name):
    """A new key with an empty wallet. The plain key is returned once and never stored."""
    agent_id, key = db.uid('agt'), KEY_PREFIX + secrets.token_urlsafe(24)
    with db.connect() as c:
        c.execute('INSERT INTO agent_keys VALUES(?,?,?,?)', (agent_id, _hash(key), name, db.now()))
    return {'agent_id': agent_id, 'name': name, 'api_key': key, 'balance': 0}


def authenticate(authorization):
    """The agent id for an `Authorization: Bearer <key>` header, else a 401."""
    if not authorization or not authorization.lower().startswith('bearer '):
        raise ApiError(401, 'unauthorized', 'Send Authorization: Bearer <agent key>')
    with db.connect() as c:
        row = c.execute('SELECT id FROM agent_keys WHERE key_hash=?', (_hash(authorization.split(' ', 1)[1].strip()),)).fetchone()
    if not row:
        raise ApiError(401, 'unauthorized', 'Unknown agent key')
    return row[0]


def require_test_mode():
    """Agent payments are only offered against Creem test mode."""
    if not settings().creem_test_mode:
        raise ApiError(503, 'test_mode_only', 'Agent payments run in CREEM test mode only')


def pricing():
    return {'pricing': payments.prices(), 'packs': payments.PACKS, 'currency': 'credits'}


async def wallet(agent_id):
    await payments.reconcile_test_checkouts()
    with db.connect() as c:
        return {'agent_id': agent_id, 'balance': ledger.balance(c, agent_id), 'pricing': payments.prices(), 'packs': payments.PACKS, 'ledger': ledger.entries(c, agent_id)}


async def campaign_report(agent_id, campaign_id):
    """Status, results so far, ROI and balance in one poll; `paused` is True when the run waits for credits."""
    await payments.reconcile_test_checkouts()
    with db.connect() as c:
        campaigns.get(c, campaign_id)
        # Another key's campaign is reported as missing, not forbidden.
        if ledger.account_for(c, campaign_id) != agent_id:
            raise NotFound(f'Campaign {campaign_id} not found')
        competitors, prospects = campaigns.competitors(c, campaign_id), campaigns.prospects(c, campaign_id)
        pause = c.execute("SELECT data FROM stream_events WHERE campaign_id=? AND event='payment_required' ORDER BY seq DESC LIMIT 1", (campaign_id,)).fetchone()
        current = ledger.balance(c, agent_id)
    body = {**campaigns.summary(campaign_id), 'competitors': competitors, 'prospects': prospects, 'balance': current}
    paused = body['status'] == 'paused_payment' and pause is not None
    if paused:
        body['payment_required'] = {'checkout_url': json.loads(pause[0]).get('checkout_url'), 'balance': current}
    return body, paused
