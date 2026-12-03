"""The append-only credit ledger of the single demo account."""
from . import db

ACCOUNT = 'demo'


def balance(c):
    return c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN -amount ELSE amount END),0) FROM ledger WHERE account_id=?", (ACCOUNT,)).fetchone()[0]


def record(c, kind, amount, key, campaign_id=None, prospect_id=None, action=None, ref_id=None):
    """Write one entry; a repeated idempotency key is ignored."""
    c.execute('INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?,?,?,?,?)', (db.uid('led'), ACCOUNT, campaign_id, prospect_id, action or kind, kind, amount, ref_id, key, db.now()))


def has(c, key):
    return c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (key,)).fetchone() is not None


def campaign_totals(c, campaign_id):
    """(credits charged, credits refunded) for one campaign."""
    row = c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN amount ELSE 0 END),0), COALESCE(SUM(CASE WHEN kind='refund' THEN amount ELSE 0 END),0) FROM ledger WHERE campaign_id=?", (campaign_id,)).fetchone()
    return row[0], row[1]


def entries(c):
    rows = c.execute('SELECT * FROM ledger WHERE account_id=? ORDER BY created_at DESC', (ACCOUNT,)).fetchall()
    return [{'id': r['id'], 'ts': r['created_at'], 'action': r['action'], 'credits': -r['amount'] if r['kind'] == 'charge' else r['amount'], 'kind': 'debit' if r['kind'] == 'charge' else r['kind'], 'campaign_id': r['campaign_id'], 'prospect_id': r['prospect_id']} for r in rows]
