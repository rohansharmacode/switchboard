"""Vercel Queues consumer for durable campaign execution."""
from vercel.queue import Message, subscribe

if __package__:
    from .switchboard import db, scheduler
    from .switchboard.pipeline.runner import run
else:
    from switchboard import db, scheduler
    from switchboard.pipeline.runner import run


@subscribe(topic='switchboard-campaigns', max_concurrency=1, retry_after=60)
async def run_campaign(message: Message[dict[str, str]]) -> None:
    campaign_id = message.payload['campaign_id']
    db.init()
    token = scheduler.claim(campaign_id)
    if not token:
        # Raising makes the queue redeliver later, after the other holder's lease.
        raise RuntimeError('Campaign is already running')
    try:
        await run(campaign_id)
    finally:
        scheduler.release(campaign_id, token)
