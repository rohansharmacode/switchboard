"""Durable demo storage: local SQLite or a hosted PostgreSQL database."""
import json
import os
import sqlite3
from contextlib import contextmanager
import uuid
from datetime import datetime, timedelta, timezone

DB_PATH = os.getenv('SWITCHBOARD_DB', 'backend/switchboard.sqlite3')

TABLES = (
    'CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, product_name TEXT NOT NULL, product_url TEXT NOT NULL, region TEXT, icp TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS competitors(id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS prospects(id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, data TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY, account_id TEXT NOT NULL, campaign_id TEXT, prospect_id TEXT, action TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0), ref_id TEXT, idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS checkout_links(id TEXT PRIMARY KEY, kind TEXT NOT NULL, campaign_id TEXT, prospect_id TEXT, account_id TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, url TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS processed_webhooks(event_id TEXT PRIMARY KEY, received_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS purchases(purchase_id TEXT PRIMARY KEY, received_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS settled_checkouts(checkout_id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL, settled_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS provider_cache(cache_key TEXT PRIMARY KEY, response TEXT NOT NULL, expires_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS stream_events(campaign_id TEXT NOT NULL, seq INTEGER NOT NULL, event TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(campaign_id, seq))',
    'CREATE TABLE IF NOT EXISTS run_leases(campaign_id TEXT PRIMARY KEY, token TEXT NOT NULL, expires_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS agent_keys(id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS campaign_accounts(campaign_id TEXT PRIMARY KEY, account_id TEXT NOT NULL)',
)

DEMO_ACCOUNT = 'demo'

class HybridRow(dict):
    """Keep SQLite Row's name and index access on PostgreSQL results."""
    def __init__(self, names, values):
        super().__init__(zip(names, values))
        self.values_by_index = values

    def __getitem__(self, key):
        return self.values_by_index[key] if isinstance(key, int) else super().__getitem__(key)

def hybrid_row(cursor):
    names = [column.name for column in cursor.description] if cursor.description else []
    return lambda values: HybridRow(names, values)

class PostgresConnection:
    def __init__(self, raw):
        self.raw = raw

    def execute(self, sql, params=()):
        statement = sql.replace('?', '%s')
        if statement.startswith('INSERT OR IGNORE INTO '):
            statement = statement.replace('INSERT OR IGNORE INTO ', 'INSERT INTO ', 1) + ' ON CONFLICT DO NOTHING'
        return self.raw.execute(statement, params)

    def commit(self):
        self.raw.commit()

    def rollback(self):
        self.raw.rollback()

    def close(self):
        self.raw.close()

def is_postgres():
    return bool(os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL'))

def database_url():
    return os.getenv('DATABASE_URL') or os.environ['POSTGRES_URL']

def now():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')

def uid(prefix):
    return f'{prefix}_{uuid.uuid4().hex[:16]}'

@contextmanager
def db():
    if is_postgres():
        import psycopg
        options = {'row_factory': hybrid_row, 'prepare_threshold': None}
        if os.getenv('VERCEL') == '1':
            options['sslmode'] = 'require'
        conn = PostgresConnection(psycopg.connect(database_url(), **options))
    else:
        conn = sqlite3.connect(DB_PATH, timeout=30)
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys=ON')
        conn.execute('PRAGMA journal_mode=WAL')
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def init():
    if not is_postgres():
        os.makedirs(os.path.dirname(DB_PATH) or '.', exist_ok=True)
    with db() as c:
        if is_postgres():
            c.execute('SELECT pg_advisory_xact_lock(84712031)')
        for statement in TABLES:
            c.execute(statement)
        if is_postgres():
            c.execute("CREATE OR REPLACE FUNCTION prevent_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ledger is append-only'; END $$")
            c.execute("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='ledger_no_update') THEN CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='ledger_no_delete') THEN CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation(); END IF; END $$")
        else:
            c.execute("CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END")
            c.execute("CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END")

def balance(c, account_id=DEMO_ACCOUNT):
    return c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN -amount ELSE amount END),0) FROM ledger WHERE account_id=?", (account_id,)).fetchone()[0]

def account_for(c, campaign_id):
    """The wallet a campaign bills: an agent key's wallet, or the shared demo wallet."""
    if not campaign_id:
        return DEMO_ACCOUNT
    row = c.execute('SELECT account_id FROM campaign_accounts WHERE campaign_id=?', (campaign_id,)).fetchone()
    return row[0] if row else DEMO_ACCOUNT

def lock_wallet(c):
    if is_postgres():
        c.execute('SELECT pg_advisory_xact_lock(84712032)')

def counters(c, campaign_id):
    charges = c.execute("SELECT COALESCE(SUM(amount),0) FROM ledger WHERE campaign_id=? AND kind='charge'", (campaign_id,)).fetchone()[0]
    refunds = c.execute("SELECT COALESCE(SUM(amount),0) FROM ledger WHERE campaign_id=? AND kind='refund'", (campaign_id,)).fetchone()[0]
    # Integration counters are derived from persisted step events.
    rows = c.execute('SELECT data FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchall()
    events = [json.loads(r[0]) for r in rows]
    steps = [e.get('step') for e in events]
    llm = [e['llm'] for e in events if isinstance(e.get('llm'), dict)]
    return {'llm_calls': len(llm), 'llm_cost_usd': round(sum(m.get('cost_usd') or 0 for m in llm), 8), 'keenable_calls': sum(s in ('search', 'fetch', 'timemachine_snapshot', 'evidence_search') for s in steps), 'builtwith_lookups': sum(s in ('builtwith_lookup', 'builtwith_change_lookup', 'builtwith_cache_hit', 'builtwith_change_cache_hit') for s in steps), 'credits_spent': charges, 'credits_refunded': refunds}

def ledger(c, kind, amount, key, campaign_id=None, prospect_id=None, action=None, ref_id=None, account_id=None):
    account_id = account_id or account_for(c, campaign_id)
    c.execute('INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?,?,?,?,?)', (uid('led'), account_id, campaign_id, prospect_id, action or kind, kind, amount, ref_id, key, now()))

def publish(c, campaign_id, event, data):
    if is_postgres():
        c.execute('SELECT id FROM campaigns WHERE id=? FOR UPDATE', (campaign_id,))
    seq = c.execute('SELECT COALESCE(MAX(seq),0)+1 FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchone()[0]
    data['id'] = str(seq)
    c.execute('INSERT INTO stream_events VALUES(?,?,?,?,?)', (campaign_id, seq, event, json.dumps(data), now()))
    return seq

def claim_run(campaign_id):
    """Lease one campaign across queue deliveries and Vercel instances."""
    token = uid('lease')
    if not is_postgres():
        return token
    expires = (datetime.now(timezone.utc) + timedelta(seconds=360)).isoformat().replace('+00:00', 'Z')
    with db() as c:
        row = c.execute('INSERT INTO run_leases VALUES(?,?,?) ON CONFLICT(campaign_id) DO UPDATE SET token=EXCLUDED.token, expires_at=EXCLUDED.expires_at WHERE run_leases.expires_at<? RETURNING token', (campaign_id, token, expires, now())).fetchone()
    return token if row else None

def lease_active(campaign_id):
    if not is_postgres():
        return False
    with db() as c:
        return c.execute('SELECT 1 FROM run_leases WHERE campaign_id=? AND expires_at>?', (campaign_id, now())).fetchone() is not None

def release_run(campaign_id, token):
    if is_postgres() and token:
        with db() as c:
            c.execute('DELETE FROM run_leases WHERE campaign_id=? AND token=?', (campaign_id, token))


def cache_get(cache_key):
    with db() as c:
        row = c.execute('SELECT response FROM provider_cache WHERE cache_key=? AND expires_at>?', (cache_key, now())).fetchone()
    return json.loads(row['response']) if row else None

def cache_put(cache_key, response, hours):
    expires = (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat().replace('+00:00', 'Z')
    with db() as c:
        if is_postgres():
            c.execute('INSERT INTO provider_cache(cache_key,response,expires_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET response=EXCLUDED.response, expires_at=EXCLUDED.expires_at', (cache_key, json.dumps(response), expires))
        else:
            c.execute('INSERT OR REPLACE INTO provider_cache VALUES(?,?,?)', (cache_key, json.dumps(response), expires))
