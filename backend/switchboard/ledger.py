"""The append-only credit ledger. Each row belongs to one wallet: the shared web demo or an agent key."""
from . import db

DEMO_ACCOUNT = 'demo'


def account_for(c, campaign_id):
    """The wallet a campaign bills: the agent key that started it, else the shared demo wallet."""
    if not campaign_id:
        return DEMO_ACCOUNT
    row = c.execute('SELECT account_id FROM campaign_accounts WHERE campaign_id=?', (campaign_id,)).fetchone()
    return row[0] if row else DEMO_ACCOUNT


def balance(c, account_id=DEMO_ACCOUNT):
    return c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN -amount ELSE amount END),0) FROM ledger WHERE account_id=?", (account_id,)).fetchone()[0]


def record(c, kind, amount, key, campaign_id=None, prospect_id=None, action=None, ref_id=None, account_id=None):
    """Write one entry (to the campaign's wallet unless `account_id` is given); a repeated idempotency key is ignored."""
    account_id = account_id or account_for(c, campaign_id)
    c.execute('INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?,?,?,?,?)', (db.uid('led'), account_id, campaign_id, prospect_id, action or kind, kind, amount, ref_id, key, db.now()))


def has(c, key):
    return c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (key,)).fetchone() is not None


def campaign_totals(c, campaign_id):
    """(credits charged, credits refunded) for one campaign."""
    row = c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN amount ELSE 0 END),0), COALESCE(SUM(CASE WHEN kind='refund' THEN amount ELSE 0 END),0) FROM ledger WHERE campaign_id=?", (campaign_id,)).fetchone()
    return row[0], row[1]


def entries(c, account_id=DEMO_ACCOUNT):
    rows = c.execute('SELECT * FROM ledger WHERE account_id=? ORDER BY created_at DESC', (account_id,)).fetchall()
    return [{'id': r['id'], 'ts': r['created_at'], 'action': r['action'], 'credits': -r['amount'] if r['kind'] == 'charge' else r['amount'], 'kind': 'debit' if r['kind'] == 'charge' else r['kind'], 'campaign_id': r['campaign_id'], 'prospect_id': r['prospect_id']} for r in rows]
