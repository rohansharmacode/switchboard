"""Campaign endpoints: start, read, results and the live run stream."""
from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import StreamingResponse

from .. import campaigns, db, events
from .schemas import CampaignInput

router = APIRouter(prefix='/api/campaigns', tags=['campaigns'])


@router.post('/estimate')
async def estimate(body: CampaignInput):
    return campaigns.estimate()


@router.post('', status_code=201)
async def create(body: CampaignInput):
    return await campaigns.start(str(body.product_url), body.region, body.icp)


@router.get('/{campaign_id}')
async def get(campaign_id: str):
    return campaigns.summary(campaign_id)


@router.get('/{campaign_id}/events')
async def stream(campaign_id: str, request: Request, last_event_id: str | None = None, last_event_header: str | None = Header(None, alias='Last-Event-ID')):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
    raw = last_event_id or last_event_header or '0'
    after = int(raw) if raw.isdigit() else 0
    return StreamingResponse(events.stream(campaign_id, after, request.is_disconnected), media_type='text/event-stream', headers={'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'})


@router.get('/{campaign_id}/competitors')
async def competitors(campaign_id: str):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
        return campaigns.competitors(c, campaign_id)


@router.get('/{campaign_id}/prospects')
async def prospects(campaign_id: str, competitor: str | None = None, min_score: int = Query(0, ge=0, le=100)):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
        items = campaigns.prospects(c, campaign_id)
    return [p for p in items if (not competitor or p['competitor_used'] == competitor) and p['intent_score'] >= min_score]


@router.get('/{campaign_id}/outreach')
async def outreach(campaign_id: str):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
    return []  # Outreach is deferred.
