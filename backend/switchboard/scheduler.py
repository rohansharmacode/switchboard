"""Where campaign runs execute: Vercel Queues when deployed, asyncio tasks locally."""
import asyncio

from . import db
from .config import settings

QUEUE_TOPIC = 'switchboard-campaigns'
LEASE_SECONDS = 360

_tasks: dict[str, asyncio.Task] = {}


def _start_local(campaign_id):
    from .pipeline.runner import run
    if campaign_id not in _tasks or _tasks[campaign_id].done():
        _tasks[campaign_id] = asyncio.create_task(run(campaign_id))


async def schedule(campaign_id, reason='start'):
    """Queue a run. The reason makes the queue message idempotent per trigger."""
    if settings().on_vercel:
        from vercel.queue import send
        await send(QUEUE_TOPIC, {'campaign_id': campaign_id}, idempotency_key=f'{campaign_id}:{reason}')
    else:
        _start_local(campaign_id)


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
    """Lease one campaign across queue deliveries and Vercel instances; None if another holds it."""
    token = db.uid('lease')
    if not db.is_postgres():
        return token
    with db.connect() as c:
        row = c.execute('INSERT INTO run_leases VALUES(?,?,?) ON CONFLICT(campaign_id) DO UPDATE SET token=EXCLUDED.token, expires_at=EXCLUDED.expires_at WHERE run_leases.expires_at<? RETURNING token', (campaign_id, token, db.later(seconds=LEASE_SECONDS), db.now())).fetchone()
    return token if row else None


def release(campaign_id, token):
    if db.is_postgres() and token:
        with db.connect() as c:
            c.execute('DELETE FROM run_leases WHERE campaign_id=? AND token=?', (campaign_id, token))
