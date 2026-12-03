"""Provider response cache, stored in the database so it survives serverless instances."""
import hashlib
import json

from . import db


def key(namespace, payload):
    return namespace + ':' + hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def get(cache_key):
    with db.connect() as c:
        row = c.execute('SELECT response FROM provider_cache WHERE cache_key=? AND expires_at>?', (cache_key, db.now())).fetchone()
    return json.loads(row['response']) if row else None


def put(cache_key, response, hours):
    with db.connect() as c:
        if db.is_postgres():
            c.execute('INSERT INTO provider_cache(cache_key,response,expires_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET response=EXCLUDED.response, expires_at=EXCLUDED.expires_at', (cache_key, json.dumps(response), db.later(hours=hours)))
        else:
            c.execute('INSERT OR REPLACE INTO provider_cache VALUES(?,?,?)', (cache_key, json.dumps(response), db.later(hours=hours)))
