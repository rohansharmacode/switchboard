"""Regenerate lib/api/__tests__/fixtures/backend-live.json from the real backend.

Runs one campaign through the FastAPI app with every provider patched (no keys,
no network): a competitor with a price change and a removed technology, one
qualified and one stale lead, and a mid-run top-up. Run from the repository root:

    .venv/bin/python scripts/capture-backend-fixture.py
"""
import asyncio
import hashlib
import hmac
import json
import os
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / 'lib/api/__tests__/fixtures/backend-live.json'
WEBHOOK_SECRET = 'capture-secret'
LLM_CALL = {'provider': 'verda', 'region': 'DE', 'model': 'deepseek-4-1-flash-1017', 'fallback': False, 'latency_ms': 850, 'input_tokens': 1200, 'output_tokens': 90, 'cache_read_tokens': 0, 'tokens': 1290, 'cost_usd': 0.000117}

sys.path.insert(0, str(ROOT))
temp = tempfile.TemporaryDirectory()
os.environ.update({
    'SWITCHBOARD_DB': temp.name + '/capture.sqlite3', 'DATABASE_URL': '', 'POSTGRES_URL': '', 'VERCEL': '',
    'CREEM_API_KEY': 'capture', 'CREEM_WEBHOOK_SECRET': WEBHOOK_SECRET, 'CREEM_TOPUP_PRODUCT_ID': 'prod_capture', 'CREEM_TEST_MODE': 'true',
    'KEENABLE_API_KEY': 'capture', 'BUILTWITH_API_KEY': 'capture', 'VERDA_API_KEY': 'capture', 'BUILTWITH_CHANGES_ENABLED': 'true',
    'KEENABLE_QUERY_TIME': '2026-01-01', 'MAX_COMPETITORS': '3', 'MAX_LEADS': '10',
})

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402
from backend.switchboard import db, ledger  # noqa: E402
from backend.switchboard.providers import verda  # noqa: E402

NOW = int(datetime.now(timezone.utc).timestamp())
CHECKOUTS = []


def llm(answer):
    async def call(*args, **kwargs):
        verda._record(dict(LLM_CALL))
        return answer(*args) if callable(answer) else answer
    return call


async def search(query):
    if 'competitors' in query:
        return {'results': [{'url': 'https://rival.com/pricing', 'title': 'Rival pricing', 'snippet': 'Rival pricing'}]}
    return {'results': [{'url': 'https://news.example/review', 'title': 'Recent.com reviews Rival', 'snippet': 'recent.com says Rival is expensive', 'acquired_at': '2026-12-01T00:00:00Z'}]}


async def fetch(url):
    return {'results': [{'url': url, 'content': 'Plan $20'}]}


async def history(url, as_of):
    return {'results': [{'url': url, 'status': 'ok', 'content': 'Plan $10', 'acquired_at': '2026-01-01T00:00:00Z'}]}


async def changes(domain):
    return {'Results': [{'Lookup': domain, 'Changes': {'events': [{'type': 'technology_removed', 'technology': 'Legacy CRM', 'last_seen_utc': '2026-11-01T00:00:00Z'}]}}]}


async def lists(technology):
    return {'Results': {'R11': [{'D': 'recent.com', 'FD': NOW - 86400, 'LD': NOW}, {'D': 'stale.com', 'FD': 1, 'LD': 1}]}}


async def checkout(*args, **kwargs):
    CHECKOUTS.append(f'ch_capture_{len(CHECKOUTS) + 1}')
    return {'id': CHECKOUTS[-1], 'checkout_url': f'https://checkout.creem.io/{CHECKOUTS[-1]}'}


async def get_checkout(checkout_id):
    # The webhook settles the checkout; the test-mode poll must not reach Creem.
    return {'id': checkout_id, 'status': 'pending', 'mode': 'test'}


PATCHES = {
    'keenable.search': search, 'keenable.fetch': fetch, 'keenable.historical_fetch': history,
    'builtwith.lists': lists, 'builtwith.changes': changes, 'creem.create_checkout': checkout, 'creem.get_checkout': get_checkout,
    # Fail loudly if anything else would reach the network.
    'http.request': None,
    'llm.select_competitors': llm(lambda url, candidates: list(range(len(candidates)))),
    'llm.analyze_price_change': llm({'changed': True, 'before_quote': '$10', 'after_quote': '$20', 'summary': '$10 to $20'}),
    'llm.select_prospects': llm(lambda url, icp, region, competitor, candidates, limit: list(range(min(len(candidates), limit)))),
    'llm.assess_prospect': llm({'qualified': True, 'intent_score': 72, 'reason': 'Cited Keenable evidence names the account and a pricing complaint.'}),
}


def pay(client, checkout_id):
    raw = json.dumps({'id': 'evt_' + checkout_id, 'eventType': 'checkout.completed', 'object': {'id': checkout_id, 'order': {'id': 'ord_' + checkout_id}}}).encode()
    signature = hmac.new(WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    assert client.post('/api/webhooks/creem', content=raw, headers={'creem-signature': signature}).status_code == 200


def sse(body):
    frames = []
    for block in body.strip().split('\n\n'):
        fields = dict(line.split(': ', 1) for line in block.splitlines() if not line.startswith(':'))
        if 'data' in fields:
            frames.append({'sse_id': fields['id'], 'event': fields['event'], 'data': json.loads(fields['data'])})
    return frames


async def run_with_mid_run_topup(client, campaign_id):
    from backend.switchboard.pipeline.runner import run
    task = asyncio.create_task(run(campaign_id))
    while not task.done():
        await asyncio.sleep(0.05)
        with db.connect() as c:
            if c.execute("SELECT 1 FROM stream_events WHERE campaign_id=? AND event='payment_required'", (campaign_id,)).fetchone():
                pay(client, CHECKOUTS[-1])
                break
    await asyncio.wait_for(task, timeout=10)


def main():
    async def no_network(method, url, **kwargs):
        raise AssertionError(f'Network call during capture: {method} {url}')
    stack = [patch('backend.switchboard.providers.' + name, fake or no_network) for name, fake in PATCHES.items()]
    for p in stack:
        p.start()
    capture = {'_note': 'Captured from the backend by scripts/capture-backend-fixture.py (FastAPI TestClient, providers patched, no keys). Regenerate, do not hand edit.'}
    with TestClient(app) as client:
        body = {'product_url': 'https://demo.com'}
        capture['estimate'] = client.post('/api/campaigns/estimate', json=body).json()
        capture['pricing'] = client.get('/api/pricing').json()
        response = client.post('/api/campaigns', json=body)
        assert response.status_code == 402, response.text
        capture['payment_required_402'] = response.json()
        capture['topup'] = client.post('/api/wallet/topup', json={'pack_id': 'pack_500'}).json()
        capture['error_404'] = client.get('/api/campaigns/cmp_missing').json()
        capture['error_422'] = client.post('/api/campaigns/estimate', json={'product_url': 'not a url'}).json()
        # Enough for the run and one lead, so the second lead pauses the run for a top-up.
        with db.connect() as c:
            c.execute("INSERT INTO campaigns VALUES('cmp_run','Demo','https://demo.com/',NULL,NULL,'running',?)", (db.now(),))
            ledger.record(c, 'topup', 60, 'topup:capture-seed', action='topup')
        asyncio.run(run_with_mid_run_topup(client, 'cmp_run'))
        capture['campaign'] = client.get('/api/campaigns/cmp_run').json()
        capture['campaigns'] = client.get('/api/campaigns?limit=100').json()
        capture['competitors'] = client.get('/api/campaigns/cmp_run/competitors').json()
        capture['prospects'] = client.get('/api/campaigns/cmp_run/prospects').json()
        capture['outreach'] = client.get('/api/campaigns/cmp_run/outreach').json()
        capture['wallet'] = client.get('/api/wallet').json()
        with client.stream('GET', '/api/campaigns/cmp_run/events') as stream:
            capture['events'] = sse(''.join(stream.iter_text()))
    for p in stack:
        p.stop()
    FIXTURE.write_text(json.dumps(capture, indent=2) + '\n')
    print(f'Wrote {FIXTURE.relative_to(ROOT)}: {len(capture["events"])} events')


if __name__ == '__main__':
    main()
