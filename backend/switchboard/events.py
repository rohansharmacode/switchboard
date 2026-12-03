"""Campaign run events: persisted with a per-campaign sequence and streamed over SSE."""
import asyncio
import json
from time import monotonic

from . import db, ledger
from .config import settings
from .providers import verda

# The named SSE events the frontend subscribes to; the step name travels in the payload.
STREAM_EVENTS = ('step', 'counters', 'trigger', 'prospect', 'payment_required', 'paid', 'error', 'done')
# Cached answers count too: the counters show the steps a run took, while cost lives in the ledger and llm_cost_usd.
KEENABLE_STEPS = ('search', 'fetch', 'timemachine_snapshot', 'evidence_search', 'search_cache_hit', 'fetch_cache_hit', 'evidence_cache_hit')
BUILTWITH_STEPS = ('builtwith_lookup', 'builtwith_change_lookup', 'builtwith_cache_hit', 'builtwith_change_cache_hit')
HEARTBEAT_SECONDS = 15
VERCEL_POLL_SECONDS = 2
VERCEL_STREAM_SECONDS = 240

_waiters: dict[str, set[asyncio.Event]] = {}


INTEGRATION_COUNTERS = {'keenable_calls': int, 'builtwith_lookups': int, 'llm_calls': int, 'llm_cost_usd': (int, float)}


def _integration_counts(c, campaign_id):
    """Provider-call totals so far: carried on the latest event, recounted only if it has none."""
    last = c.execute('SELECT data FROM stream_events WHERE campaign_id=? ORDER BY seq DESC LIMIT 1', (campaign_id,)).fetchone()
    carried = (json.loads(last[0]).get('counters') or {}) if last else {name: 0 for name in INTEGRATION_COUNTERS}
    if all(type(carried.get(name)) in (kind if isinstance(kind, tuple) else (kind,)) for name, kind in INTEGRATION_COUNTERS.items()):
        return {name: carried[name] for name in INTEGRATION_COUNTERS}
    rows = [json.loads(r[0]) for r in c.execute('SELECT data FROM stream_events WHERE campaign_id=?', (campaign_id,))]
    steps = [row.get('step') for row in rows]
    calls = [row['llm'] for row in rows if isinstance(row.get('llm'), dict)]
    return {
        'keenable_calls': sum(s in KEENABLE_STEPS for s in steps), 'builtwith_lookups': sum(s in BUILTWITH_STEPS for s in steps),
        'llm_calls': len(calls), 'llm_cost_usd': round(sum(call.get('cost_usd') or 0 for call in calls), 8),
    }


def counters(c, campaign_id):
    spent, refunded = ledger.campaign_totals(c, campaign_id)
    return {**_integration_counts(c, campaign_id), 'credits_spent': spent, 'credits_refunded': refunded}


def publish(c, campaign_id, event, data):
    """Append one event; its id is the next per-campaign sequence number."""
    if db.is_postgres():
        c.execute('SELECT id FROM campaigns WHERE id=? FOR UPDATE', (campaign_id,))
    seq = c.execute('SELECT COALESCE(MAX(seq),0)+1 FROM stream_events WHERE campaign_id=?', (campaign_id,)).fetchone()[0]
    data['id'] = str(seq)
    c.execute('INSERT INTO stream_events VALUES(?,?,?,?,?)', (campaign_id, seq, event, json.dumps(data), db.now()))
    return seq


def emit(campaign_id, stage, step, message, source='system', delta=0, *, event=None, payment=None, status=None, apply=None):
    """Persist one run event. `apply(c)` and the status change commit in the same transaction."""
    event = event or ('counters' if step == 'counters' else 'step')
    if event not in STREAM_EVENTS:
        raise ValueError(f'Unknown stream event {event}')
    with db.connect() as c:
        if apply:
            apply(c)
        if status:
            c.execute('UPDATE campaigns SET status=? WHERE id=?', (status, campaign_id))
        counts = counters(c, campaign_id)
        counts['keenable_calls'] += step in KEENABLE_STEPS
        counts['builtwith_lookups'] += step in BUILTWITH_STEPS
        data = {'id': '', 'ts': db.now(), 'stage': stage, 'step': step, 'message': message, 'source': source, 'credits_delta': delta, 'counters': counts}
        if source == 'llm' and (calls := verda.take_calls()):
            # Every call since the last LLM event is counted; the event shows the latest one.
            data['llm'] = calls[-1]
            counts['llm_calls'] += len(calls)
            counts['llm_cost_usd'] = round(counts['llm_cost_usd'] + sum(call['cost_usd'] for call in calls), 8)
        if payment:
            data.update(payment=payment, checkout_url=payment['checkout_url'], reason='insufficient_credits')
        publish(c, campaign_id, event, data)
    for waiter in _waiters.get(campaign_id, ()):
        waiter.set()
    return data


def provider_step(campaign_id, stage, step, cached_step, message, source, response):
    """Record one provider call; a cache hit gets its own step name."""
    cached = isinstance(response, dict) and response.get('_switchboard_cache_hit', False)
    emit(campaign_id, stage, cached_step if cached else step, message, source)
    emit(campaign_id, stage, 'counters', 'Integration counters updated')


async def stream(campaign_id, after, is_disconnected):
    """Yield SSE frames after sequence `after` until the campaign finishes."""
    on_vercel = settings().on_vercel
    wake = asyncio.Event()
    started = last_heartbeat = monotonic()
    _waiters.setdefault(campaign_id, set()).add(wake)
    try:
        while not await is_disconnected():
            wake.clear()
            with db.connect() as c:
                # Status first: terminal events commit with the status, so they are in the rows read next.
                row = c.execute('SELECT status FROM campaigns WHERE id=?', (campaign_id,)).fetchone()
                rows = c.execute('SELECT seq,event,data FROM stream_events WHERE campaign_id=? AND seq>? ORDER BY seq', (campaign_id, after)).fetchall()
            for r in rows:
                after = r['seq']
                yield f"id: {after}\nevent: {r['event']}\ndata: {r['data']}\n\n"
            # A serverless function has a time limit; the client reconnects with Last-Event-ID.
            if not row or row['status'] in ('done', 'failed') or (on_vercel and monotonic() - started > VERCEL_STREAM_SECONDS):
                return
            try:
                await asyncio.wait_for(wake.wait(), timeout=VERCEL_POLL_SECONDS if on_vercel else HEARTBEAT_SECONDS)
            except TimeoutError:
                if monotonic() - last_heartbeat >= HEARTBEAT_SECONDS:
                    last_heartbeat = monotonic()
                    yield ': heartbeat\n\n'
    finally:
        _waiters[campaign_id].discard(wake)
        if not _waiters[campaign_id]:
            del _waiters[campaign_id]
