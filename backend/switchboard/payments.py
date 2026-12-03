"""Credit top-ups through Creem: checkouts, settlement and the webhook."""
import hashlib
import hmac
import json
import logging

from . import db, events, ledger, scheduler
from .config import settings
from .errors import ApiError, ConfigurationError
from .providers import ProviderError, creem

log = logging.getLogger(__name__)

PACKS = [{'id': 'pack_500', 'credits': 500, 'price': {'amount': 900, 'currency': 'EUR'}}]


def pack(pack_id):
    return next((p for p in PACKS if p['id'] == pack_id), None)


def prices():
    config = settings()
    return [{'action': 'run', 'label': 'Campaign run', 'credits': config.run_credits}, {'action': 'lead', 'label': 'Lead qualification', 'credits': config.lead_credits}]


async def create_checkout(credits, campaign_id=None, account_id=None):
    """A Creem checkout whose credits go to `account_id` (default: the campaign's wallet)."""
    product_id = settings().creem_topup_product_id
    if not product_id:
        raise ConfigurationError('Creem top-up product is required')
    try:
        result = await creem.create_checkout(product_id, db.uid('req'), {'kind': 'topup', 'campaign_id': campaign_id or ''})
    except ProviderError as exc:
        raise ApiError(502, 'provider_error', str(exc)) from exc
    with db.connect() as c:
        account_id = account_id or ledger.account_for(c, campaign_id)
        c.execute('INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)', (result['id'], 'topup', campaign_id, None, account_id, credits, result['checkout_url']))
    return result['checkout_url']


async def payment_required(required, campaign_id=None, account_id=None):
    """The 402 body: current balance, what is needed and a checkout to cover it."""
    with db.connect() as c:
        account_id = account_id or ledger.account_for(c, campaign_id)
        current = ledger.balance(c, account_id)
    url = await create_checkout(PACKS[0]['credits'], campaign_id, account_id)
    return {'error': 'payment_required', 'balance': current, 'required': required, 'checkout_url': url, 'packs': PACKS}


def settle(c, link, purchase_id):
    """Credit one paid checkout exactly once. Returns the campaigns waiting on it."""
    if c.execute('SELECT 1 FROM settled_checkouts WHERE checkout_id=?', (link['id'],)).fetchone():
        return []
    inserted = c.execute('INSERT OR IGNORE INTO purchases VALUES(?,?)', (purchase_id, db.now())).rowcount
    c.execute('INSERT OR IGNORE INTO settled_checkouts VALUES(?,?,?)', (link['id'], purchase_id, db.now()))
    if not inserted:
        return []
    ledger.record(c, 'topup', link['credits'], f'topup:{purchase_id}', link['campaign_id'], action='topup', ref_id=purchase_id, account_id=link['account_id'])
    return [link['campaign_id']] if link['campaign_id'] else paused_campaigns(c, link['account_id'])


def paused_campaigns(c, account_id):
    return [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'") if ledger.account_for(c, r[0]) == account_id]


async def _announce_paid(campaign_ids, reason):
    for campaign_id in campaign_ids:
        events.emit(campaign_id, 'prospects', 'paid', 'Top-up paid', 'creem', event='paid')
        # Locally the paused run polls the balance itself; on Vercel it has returned to the queue.
        if settings().on_vercel:
            await scheduler.schedule(campaign_id, reason)


def _purchase_id(checkout):
    order = checkout.get('order') or {}
    return (order.get('id') if isinstance(order, dict) else order) or checkout.get('id')


async def reconcile_test_checkouts():
    """Test mode needs no webhook: ask Creem about each unsettled checkout."""
    if not settings().creem_test_mode:
        return
    with db.connect() as c:
        pending = [dict(r) for r in c.execute("SELECT cl.* FROM checkout_links cl LEFT JOIN settled_checkouts sc ON sc.checkout_id=cl.id WHERE cl.kind='topup' AND sc.checkout_id IS NULL")]
    for link in pending:
        try:
            checkout = await creem.get_checkout(link['id'])
        except ProviderError:
            # The wallet stays readable; the checkout is checked again on the next poll.
            log.warning('Could not reconcile Creem checkout %s', link['id'], exc_info=True)
            continue
        if checkout.get('status') != 'completed' or checkout.get('mode') != 'test':
            continue
        purchase_id = _purchase_id(checkout) or link['id']
        with db.connect() as c:
            targets = settle(c, link, purchase_id)
        await _announce_paid(targets, f'resume:{purchase_id}')


async def wallet():
    await reconcile_test_checkouts()
    config = settings()
    with db.connect() as c:
        current = ledger.balance(c)
        entries = ledger.entries(c)
        paused = paused_campaigns(c, ledger.DEMO_ACCOUNT) if config.on_vercel and current >= config.run_credits else []
    for campaign_id in paused:
        await scheduler.schedule(campaign_id, f'balance:{current}')
    return {'balance': current, 'packs': PACKS, 'ledger': entries}


async def topup(pack_id, account_id=ledger.DEMO_ACCOUNT):
    chosen = pack(pack_id)
    if not chosen:
        raise ApiError(404, 'not_found', 'Unknown pack')
    return {'checkout_url': await create_checkout(chosen['credits'], account_id=account_id), 'credits': chosen['credits']}


def _verify(raw, signature):
    secret = settings().creem_webhook_secret or ''
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    if not secret or not hmac.compare_digest(signature, expected):
        raise ApiError(401, 'invalid_signature')


async def handle_webhook(raw, signature):
    _verify(raw, signature)
    try:
        event = json.loads(raw)
        event_id, event_type, obj = event['id'], event['eventType'], event['object']
    except (ValueError, KeyError, TypeError):
        raise ApiError(400, 'invalid_event')
    targets = []
    with db.connect() as c:
        if c.execute('SELECT 1 FROM processed_webhooks WHERE event_id=?', (event_id,)).fetchone():
            return
        if event_type == 'checkout.completed':
            checkout_id = obj.get('id')
            link = c.execute("SELECT * FROM checkout_links WHERE id=? AND kind='topup'", (checkout_id,)).fetchone() if checkout_id else None
            if not link:
                raise ApiError(404, 'unknown_checkout', 'Top-up checkout not found')
            targets = settle(c, link, _purchase_id(obj))
        c.execute('INSERT INTO processed_webhooks VALUES(?,?)', (event_id, db.now()))
    await _announce_paid(targets, f'webhook:{event_id}')
