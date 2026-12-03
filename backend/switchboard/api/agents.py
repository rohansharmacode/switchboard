"""Agent API v1 (docs/AGENT_API.md): key-authenticated campaigns billed to the key's own wallet."""
from fastapi import APIRouter, Depends, Header
from fastapi.responses import JSONResponse

from .. import agents, campaigns, payments
from .schemas import AgentInput, CampaignInput, TopupInput, errors

router = APIRouter(prefix='/api/agent/v1', tags=['agents'])


def agent_id(authorization: str | None = Header(None)):
    return agents.authenticate(authorization)


@router.post('/keys', status_code=201, summary='Issue a key with an empty wallet (shown once)')
async def create_key(body: AgentInput):
    return agents.issue_key(body.name)


@router.get('/wallet', responses=errors(401), summary="This key's balance, ledger, prices and packs")
async def wallet(agent: str = Depends(agent_id)):
    return await agents.wallet(agent)


@router.get('/pricing')
async def pricing():
    return agents.pricing()


@router.post('/topup', responses=errors(401, 404, 503), summary="Creem test checkout; paid credits go to this key")
async def topup(body: TopupInput, agent: str = Depends(agent_id)):
    agents.require_test_mode()
    return await payments.topup(body.pack_id, agent)


@router.post('/campaigns', status_code=201, responses=errors(401, 402, 503), summary="Start a campaign billed to this key")
async def start(body: CampaignInput, agent: str = Depends(agent_id)):
    agents.require_test_mode()
    return await campaigns.start(str(body.product_url), body.region, body.icp, agent)


@router.post('/campaigns/{campaign_id}/rerun', status_code=201, responses=errors(401, 402, 404, 409, 503), summary="Run one of this key's campaigns again")
async def rerun(campaign_id: str, agent: str = Depends(agent_id)):
    agents.require_test_mode()
    return await campaigns.rerun(campaign_id, agent)


@router.get('/campaigns/{campaign_id}', responses={402: {'description': 'Run paused for credits; body includes payment_required.checkout_url'}, **errors(401, 404)})
async def report(campaign_id: str, agent: str = Depends(agent_id)):
    body, paused = await agents.campaign_report(agent, campaign_id)
    return JSONResponse(body, status_code=402) if paused else body
