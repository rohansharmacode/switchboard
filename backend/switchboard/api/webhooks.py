"""Creem webhook. Optional in test mode, where GET /api/wallet polls Creem instead."""
from fastapi import APIRouter, Header, Request

from .. import payments
from .schemas import Ok, errors

router = APIRouter(prefix='/api/webhooks', tags=['webhooks'])


@router.post('/creem', response_model=Ok, responses=errors(400, 401, 404))
async def creem(request: Request, creem_signature: str = Header('', alias='creem-signature')):
    await payments.handle_webhook(await request.body(), creem_signature)
    return {'ok': True}
