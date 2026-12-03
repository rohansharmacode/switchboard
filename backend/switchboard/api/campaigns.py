"""Campaign endpoints: start, read, results and the live run stream."""
from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import StreamingResponse

from .. import campaigns, db, events, scheduler
from .schemas import Campaign, CampaignInput, Competitor, Estimate, Prospect, errors

router = APIRouter(prefix='/api/campaigns', tags=['campaigns'])


@router.get('', response_model=list[Campaign], summary='Recent campaigns, newest first')
async def recent(limit: int = Query(20, ge=1, le=100)):
    return campaigns.recent(limit)


@router.post('/estimate', response_model=Estimate, summary='Credit range for one run')
async def estimate(body: CampaignInput):
    return campaigns.estimate()


@router.post('', status_code=201, response_model=Campaign, responses=errors(402, 503), summary='Start a campaign run')
async def create(body: CampaignInput):
    return await campaigns.start(str(body.product_url), body.region, body.icp)


@router.post('/{campaign_id}/rerun', status_code=201, response_model=Campaign, responses=errors(402, 404, 409, 503), summary='Run a finished or failed campaign again as a new campaign')
async def rerun(campaign_id: str):
    return await campaigns.rerun(campaign_id)


@router.get('/{campaign_id}', response_model=Campaign, responses=errors(404))
async def get(campaign_id: str):
    summary = campaigns.summary(campaign_id)
    # The frontend polls this route, so it is where a stalled run is noticed and restarted.
    await scheduler.recover(summary)
    return summary


@router.get('/{campaign_id}/events', response_class=StreamingResponse, responses={200: {'content': {'text/event-stream': {}}}, **errors(404)}, summary='Run events (Server-Sent Events)')
async def stream(campaign_id: str, request: Request, last_event_id: str | None = None, last_event_header: str | None = Header(None, alias='Last-Event-ID')):
    """Replays events after `last_event_id` (or the `Last-Event-ID` header), then streams new ones until the run ends."""
    with db.connect() as c:
        campaigns.get(c, campaign_id)
    raw = last_event_id or last_event_header or '0'
    after = int(raw) if raw.isdigit() else 0
    return StreamingResponse(events.stream(campaign_id, after, request.is_disconnected), media_type='text/event-stream', headers={'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'})


@router.get('/{campaign_id}/competitors', response_model=list[Competitor], response_model_exclude_unset=True, responses=errors(404))
async def competitors(campaign_id: str):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
        return campaigns.competitors(c, campaign_id)


@router.get('/{campaign_id}/prospects', response_model=list[Prospect], response_model_exclude_unset=True, responses=errors(404))
async def prospects(campaign_id: str, competitor: str | None = Query(None, description='Competitor domain'), min_score: int = Query(0, ge=0, le=100)):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
        items = campaigns.prospects(c, campaign_id)
    return [p for p in items if (not competitor or p['competitor_used'] == competitor) and p['intent_score'] >= min_score]


@router.get('/{campaign_id}/outreach', response_model=list[dict], responses=errors(404), summary='Outreach drafts (deferred: always empty)')
async def outreach(campaign_id: str):
    with db.connect() as c:
        campaigns.get(c, campaign_id)
    return []
