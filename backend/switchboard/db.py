"""Durable storage: local SQLite or hosted PostgreSQL behind one connection API.

SQL is written for SQLite (`?` placeholders, `INSERT OR IGNORE`); the PostgreSQL
wrapper translates both, so the rest of the code never branches on the engine.
"""
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from .config import settings

SCHEMA = (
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

INDEXES = (
    'CREATE INDEX IF NOT EXISTS ledger_campaign ON ledger(campaign_id)',
    'CREATE INDEX IF NOT EXISTS ledger_account ON ledger(account_id)',
    'CREATE INDEX IF NOT EXISTS competitors_campaign ON competitors(campaign_id)',
    'CREATE INDEX IF NOT EXISTS prospects_campaign ON prospects(campaign_id)',
    'CREATE INDEX IF NOT EXISTS campaigns_status ON campaigns(status)',
    'CREATE INDEX IF NOT EXISTS campaigns_created ON campaigns(created_at)',
)

SQLITE_LEDGER_GUARDS = (
    "CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END",
    "CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END",
)

POSTGRES_LEDGER_GUARDS = (
    "CREATE OR REPLACE FUNCTION prevent_ledger_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ledger is append-only'; END $$",
    "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='ledger_no_update') THEN CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation(); END IF; IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='ledger_no_delete') THEN CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation(); END IF; END $$",
)

SCHEMA_LOCK = 84712031
WALLET_LOCK = 84712032


class Row(dict):
    """A PostgreSQL row with SQLite Row's name and index access."""
    def __init__(self, names, values):
        super().__init__(zip(names, values))
        self._values = values

    def __getitem__(self, key):
        return self._values[key] if isinstance(key, int) else super().__getitem__(key)


def _row_factory(cursor):
    names = [column.name for column in cursor.description] if cursor.description else []
    return lambda values: Row(names, values)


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
    return bool(settings().database_url)


def now():
    return iso(datetime.now(timezone.utc))


def iso(value):
    return value.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')


def later(**delta):
    return iso(datetime.now(timezone.utc) + timedelta(**delta))


def uid(prefix):
    return f'{prefix}_{uuid.uuid4().hex[:16]}'


def _open():
    config = settings()
    if config.database_url:
        import psycopg
        # prepare_threshold=None: the Supabase transaction pooler cannot keep prepared statements.
        options = {'row_factory': _row_factory, 'prepare_threshold': None}
        if config.on_vercel:
            options['sslmode'] = 'require'
        return PostgresConnection(psycopg.connect(config.database_url, **options))
    conn = sqlite3.connect(config.sqlite_path, timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys=ON')
    conn.execute('PRAGMA journal_mode=WAL')
    return conn


@contextmanager
def connect():
    """One transaction: committed on success, rolled back on error."""
    conn = _open()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init():
    postgres = is_postgres()
    if not postgres:
        os.makedirs(os.path.dirname(settings().sqlite_path) or '.', exist_ok=True)
    with connect() as c:
        if postgres:
            c.execute(f'SELECT pg_advisory_xact_lock({SCHEMA_LOCK})')
        for statement in SCHEMA + INDEXES + (POSTGRES_LEDGER_GUARDS if postgres else SQLITE_LEDGER_GUARDS):
            c.execute(statement)


def lock_wallet(c):
    """Serialise balance checks and charges across PostgreSQL connections (SQLite already serialises writers)."""
    if is_postgres():
        c.execute(f'SELECT pg_advisory_xact_lock({WALLET_LOCK})')


def ping():
    with connect() as c:
        c.execute('SELECT 1').fetchone()
