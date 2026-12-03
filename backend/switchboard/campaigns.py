"""Campaign records and the competitors and prospects a run stores against them."""
import json
import uuid
from urllib.parse import urlparse

from . import db, events, ledger, payments, scheduler
from .config import settings
from .errors import ApiError, ConfigurationError, NotFound, PaymentRequired

TERMINAL = ('done', 'failed')


def product_name(url):
    host = (urlparse(url).hostname or '').removeprefix('www.')
    return host.split('.')[0].title()


def get(c, campaign_id):
    row = c.execute('SELECT * FROM campaigns WHERE id=?', (campaign_id,)).fetchone()
    if not row:
        raise NotFound(f'Campaign {campaign_id} not found')
    return row


def find(c, campaign_id):
    return c.execute('SELECT * FROM campaigns WHERE id=?', (campaign_id,)).fetchone()


def ids_with_status(c, *statuses):
    marks = ','.join('?' * len(statuses))
    return [r[0] for r in c.execute(f'SELECT id FROM campaigns WHERE status IN ({marks})', statuses)]


def summary(campaign_id):
    with db.connect() as c:
        return _summary(c, get(c, campaign_id))


def recent(limit):
    """The web wallet's campaigns, newest first. Agent API campaigns belong to their key and are not listed."""
    with db.connect() as c:
        rows = c.execute('SELECT c.* FROM campaigns c LEFT JOIN campaign_accounts a ON a.campaign_id=c.id WHERE a.campaign_id IS NULL ORDER BY c.created_at DESC LIMIT ?', (limit,)).fetchall()
        return [_summary(c, row) for row in rows]


def _summary(c, row):
    counts = events.counters(c, row['id'])
    # ROI is net of refunds; the stream counters keep credits_spent gross and credits_refunded apart.
    net = counts['credits_spent'] - counts['credits_refunded']
    qualified = sum(bool(p.get('qualified')) for p in prospects(c, row['id']))
    return {
        'id': row['id'], 'product_name': row['product_name'], 'product_url': row['product_url'], 'status': row['status'], 'created_at': row['created_at'],
        'roi': {
            'credits_spent': net, 'qualified_leads': qualified, 'cost_per_qualified_lead': round(net / qualified, 2) if qualified else None,
            'offers_sent': 0, 'pipeline_value': None, 'pipeline_value_is_estimate': True, 'llm_calls': counts['llm_calls'], 'llm_cost_usd': counts['llm_cost_usd'],
        },
    }


def estimate():
    config = settings()
    return {'credits_min': config.run_credits, 'credits_max': config.run_credits + config.max_leads * config.lead_credits, 'basis': f'one run plus up to {config.max_leads} leads; unqualified leads are refunded'}


async def start(product_url, region=None, icp=None, account_id=ledger.DEMO_ACCOUNT):
    """Create a campaign billed to `account_id` and queue its run. Returns the summary, or raises a 402/503 ApiError."""
    config = settings()
    if missing := config.missing_provider_keys():
        raise ConfigurationError('Missing provider configuration: ' + ', '.join(missing))
    with db.connect() as c:
        funded = ledger.balance(c, account_id) >= config.run_credits
    if not funded:
        raise PaymentRequired(await payments.payment_required(config.run_credits, account_id=account_id))
    campaign_id = db.uid('cmp')
    with db.connect() as c:
        c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', (campaign_id, product_name(product_url), product_url, region, icp, 'running', db.now()))
        if account_id != ledger.DEMO_ACCOUNT:
            c.execute('INSERT INTO campaign_accounts VALUES(?,?)', (campaign_id, account_id))
    try:
        await scheduler.schedule(campaign_id)
    except Exception as exc:
        with db.connect() as c:
            c.execute("UPDATE campaigns SET status='failed' WHERE id=?", (campaign_id,))
        raise ApiError(503, 'queue_unavailable', 'Campaign queue is unavailable') from exc
    return summary(campaign_id)


async def rerun(campaign_id, account_id=ledger.DEMO_ACCOUNT):
    """Start a new campaign with the same product, region and ICP, billed to the same wallet.

    The old campaign and its results stay as they were. Cached provider answers make the new
    run fast and cheap; only its own run and lead charges are billed.
    """
    with db.connect() as c:
        row = get(c, campaign_id)
        # Another wallet's campaign is reported as missing, not forbidden.
        if ledger.account_for(c, campaign_id) != account_id:
            raise NotFound(f'Campaign {campaign_id} not found')
    if row['status'] not in TERMINAL:
        raise ApiError(409, 'campaign_running', f'Campaign {campaign_id} is still running')
    return await start(row['product_url'], row['region'], row['icp'], account_id)


def competitors(c, campaign_id):
    return [json.loads(r[0]) for r in c.execute('SELECT data FROM competitors WHERE campaign_id=?', (campaign_id,))]


def find_competitor(c, campaign_id, domain):
    return next((item for item in competitors(c, campaign_id) if item.get('domain') == domain), None)


def add_competitor(c, campaign_id, competitor):
    c.execute('INSERT INTO competitors VALUES(?,?,?)', (db.uid('com'), campaign_id, json.dumps(competitor)))


def prospects(c, campaign_id):
    return [json.loads(r[0]) for r in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,))]


def prospect_count(c, campaign_id):
    return c.execute('SELECT COUNT(*) FROM prospects WHERE campaign_id=?', (campaign_id,)).fetchone()[0]


def has_prospect(c, prospect_id):
    return c.execute('SELECT 1 FROM prospects WHERE id=?', (prospect_id,)).fetchone() is not None


def add_prospect(c, campaign_id, prospect):
    c.execute('INSERT OR IGNORE INTO prospects VALUES(?,?,?)', (prospect['id'], campaign_id, json.dumps(prospect)))


def prospect_id(campaign_id, domain):
    """Stable per campaign and domain, so a replayed run cannot charge a lead twice."""
    return 'pro_' + uuid.uuid5(uuid.NAMESPACE_URL, campaign_id + ':' + domain).hex[:16]
