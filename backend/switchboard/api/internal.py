"""Backend-to-backend endpoints. Not part of the public API."""
from fastapi import APIRouter, Header

from .. import campaigns, db, scheduler
from ..errors import ApiError

router = APIRouter(prefix='/api/internal', include_in_schema=False)


@router.post('/run/{campaign_id}')
async def run(campaign_id: str, x_run_token: str = Header('', alias='X-Run-Token')):
    """Run one campaign to completion in this request; only scheduler.schedule() can sign the call."""
    if not scheduler.valid_token(campaign_id, x_run_token):
        raise ApiError(403, 'forbidden', 'Invalid run token')
    with db.connect() as c:
        campaigns.get(c, campaign_id)
    return {'status': await scheduler.run_leased(campaign_id)}
