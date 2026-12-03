"""Vercel Queues consumer. Unused while the deployment starts runs by direct call (see scheduler.py)."""
from vercel.queue import Message, subscribe

if __package__:
    from .switchboard import db, scheduler
else:
    from switchboard import db, scheduler


@subscribe(topic='switchboard-campaigns', max_concurrency=1, retry_after=60)
async def run_campaign(message: Message[dict[str, str]]) -> None:
    campaign_id = message.payload['campaign_id']
    db.init()
    if await scheduler.run_leased(campaign_id) == 'already_running':
        # Raising makes the queue redeliver later, after the other holder's lease.
        raise RuntimeError('Campaign is already running')
