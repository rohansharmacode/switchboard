"""Where campaign runs execute.

On Vercel a run starts with a signed request to this backend's internal run endpoint, which
runs the campaign in its own function invocation (maxDuration 300 s) under a database lease.
The deployment registers no Vercel Queues consumer, so queued messages would never run.
Locally, runs are asyncio tasks in the single Uvicorn process.
"""
import asyncio
import contextvars
import hashlib
import hmac
import logging

import httpx

from . import db
from .config import settings

log = logging.getLogger(__name__)

LEASE_SECONDS = 360
# Only long enough for the run request to be accepted; the run continues in its own request.
START_TIMEOUT = httpx.Timeout(3, connect=5)

_tasks: dict[str, asyncio.Task] = {}

# A preview deployment sits behind Vercel login, and its run must start on that same deployment:
# call it back on the host the person is using, with their own cookie (see app.remember_preview_caller).
preview_caller = contextvars.ContextVar('switchboard_preview_caller', default=None)


def _start_local(campaign_id):
    from .pipeline.runner import run
    if campaign_id not in _tasks or _tasks[campaign_id].done():
        _tasks[campaign_id] = asyncio.create_task(run(campaign_id))


def run_token(campaign_id):
    """HMAC that lets only this backend start a run through the internal endpoint."""
    return hmac.new(settings().run_secret.encode(), campaign_id.encode(), hashlib.sha256).hexdigest()


def valid_token(campaign_id, token):
    return hmac.compare_digest(token or '', run_token(campaign_id))


async def schedule(campaign_id, reason='start'):
    """Start a run in the background. `reason` is logged to explain why a run was (re)started."""
    if not settings().on_vercel:
        _start_local(campaign_id)
        return
    log.info('Starting campaign %s (%s)', campaign_id, reason)
    base, headers = settings().self_base_url, {'X-Run-Token': run_token(campaign_id)}
    if caller := preview_caller.get():
        base = caller['base']
        if caller.get('cookie'):
            headers['Cookie'] = caller['cookie']
    try:
        async with httpx.AsyncClient(timeout=START_TIMEOUT) as client:
            await client.post(f'{base}/api/internal/run/{campaign_id}', headers=headers)
    except httpx.TimeoutException:
        pass  # Expected: the run keeps going in its own request.


async def run_leased(campaign_id):
    """Run a campaign unless another instance holds its lease. Returns 'finished' or 'already_running'."""
    from .pipeline.runner import run
    token = claim(campaign_id)
    if not token:
        return 'already_running'
    try:
        await run(campaign_id)
    finally:
        release(campaign_id, token)
    return 'finished'


async def recover(summary):
    """Restart a run that never started or whose function was stopped: still running, no live lease."""
    if settings().on_vercel and summary['status'] == 'running' and not lease_active(summary['id']):
        await schedule(summary['id'], 'recover')


def resume_local():
    """Restart unfinished runs after a local process restart (one Uvicorn worker)."""
    if settings().on_vercel:
        return
    with db.connect() as c:
        pending = [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status IN ('running','paused_payment')")]
    for campaign_id in pending:
        _start_local(campaign_id)


def shutdown():
    for task in _tasks.values():
        task.cancel()


def claim(campaign_id):
    """Lease one campaign across requests and Vercel instances; None if another holds it."""
    token = db.uid('lease')
    if not db.is_postgres():
        return token
    with db.connect() as c:
        row = c.execute('INSERT INTO run_leases VALUES(?,?,?) ON CONFLICT(campaign_id) DO UPDATE SET token=EXCLUDED.token, expires_at=EXCLUDED.expires_at WHERE run_leases.expires_at<? RETURNING token', (campaign_id, token, db.later(seconds=LEASE_SECONDS), db.now())).fetchone()
    return token if row else None


def lease_active(campaign_id):
    if not db.is_postgres():
        return False
    with db.connect() as c:
        return c.execute('SELECT 1 FROM run_leases WHERE campaign_id=? AND expires_at>?', (campaign_id, db.now())).fetchone() is not None


def release(campaign_id, token):
    if db.is_postgres() and token:
        with db.connect() as c:
            c.execute('DELETE FROM run_leases WHERE campaign_id=? AND token=?', (campaign_id, token))
