"""Vercel Queues consumer for durable campaign execution."""
from vercel.queue import Message, subscribe

if __package__:
    from . import main, store
else:
    import main
    import store

@subscribe(topic='switchboard-campaigns', max_concurrency=1, retry_after=60)
async def run_campaign(message: Message[dict[str, str]]) -> None:
    campaign_id = message.payload['campaign_id']
    store.init()
    token = store.claim_run(campaign_id)
    if not token:
        raise RuntimeError('Campaign is already running')
    try:
        await main.run(campaign_id)
    finally:
        store.release_run(campaign_id, token)
