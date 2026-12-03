"""SQLite persistence for the demo's single workspace. All credits and webhooks are durable."""
import json
import os
import sqlite3
from contextlib import contextmanager
import uuid
from datetime import datetime, timedelta, timezone

DB_PATH = os.getenv('SWITCHBOARD_DB', 'backend/switchboard.sqlite3')

def now():
    return datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z')

def uid(prefix):
    return f'{prefix}_{uuid.uuid4().hex[:16]}'

@contextmanager
def db():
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
    os.makedirs(os.path.dirname(DB_PATH) or '.', exist_ok=True)
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, product_name TEXT NOT NULL, product_url TEXT NOT NULL, region TEXT, icp TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS competitors(id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS prospects(id TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, data TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY, account_id TEXT NOT NULL, campaign_id TEXT, prospect_id TEXT, action TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0), ref_id TEXT, idempotency_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS checkout_links(id TEXT PRIMARY KEY, kind TEXT NOT NULL, campaign_id TEXT, prospect_id TEXT, account_id TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, url TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS processed_webhooks(event_id TEXT PRIMARY KEY, received_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS purchases(purchase_id TEXT PRIMARY KEY, received_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS settled_checkouts(checkout_id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL, settled_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS provider_cache(cache_key TEXT PRIMARY KEY, response TEXT NOT NULL, expires_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS stream_events(campaign_id TEXT NOT NULL, seq INTEGER NOT NULL, event TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(campaign_id, seq));
        CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
        CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
        ''')

def balance(c):
    return c.execute("SELECT COALESCE(SUM(CASE WHEN kind='charge' THEN -amount ELSE amount END),0) FROM ledger WHERE account_id='demo'").fetchone()[0]

def counters(c, campaign_id):
    charges = c.execute("SELECT COALESCE(SUM(amount),0) FROM ledger WHERE campaign_id=? AND kind='charge'", (campaign_id,)).fetchone()[0]
    refunds = c.execute("SELECT COALESCE(SUM(amount),0) FROM ledger WHERE campaign_id=? AND kind='refund'", (campaign_id,)).fetchone()[0]
    # Integration counters are derived from persisted step events.
    rows = c.execute('SELECT data FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchall()
    steps = [json.loads(r[0]).get('step') for r in rows]
    return {'keenable_calls': sum(s in ('search', 'fetch', 'timemachine_snapshot', 'evidence_search') for s in steps), 'builtwith_lookups': steps.count('builtwith_lookup') + steps.count('builtwith_change_lookup'), 'credits_spent': charges, 'credits_refunded': refunds}

def ledger(c, kind, amount, key, campaign_id=None, prospect_id=None, action=None, ref_id=None):
    c.execute('INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?,?,?,?,?,?)', (uid('led'), 'demo', campaign_id, prospect_id, action or kind, kind, amount, ref_id, key, now()))

def publish(c, campaign_id, event, data):
    seq = c.execute('SELECT COALESCE(MAX(seq),0)+1 FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchone()[0]
    data['id'] = str(seq)
    c.execute('INSERT INTO stream_events VALUES(?,?,?,?,?)', (campaign_id, seq, event, json.dumps(data), now()))
    return seq


def cache_get(cache_key):
    with db() as c:
        row = c.execute('SELECT response FROM provider_cache WHERE cache_key=? AND expires_at>?', (cache_key, now())).fetchone()
    return json.loads(row['response']) if row else None

def cache_put(cache_key, response, hours):
    expires = (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat().replace('+00:00', 'Z')
    with db() as c:
        c.execute('INSERT OR REPLACE INTO provider_cache VALUES(?,?,?)', (cache_key, json.dumps(response), expires))
