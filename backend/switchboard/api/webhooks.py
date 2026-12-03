"""Creem webhook. Optional in test mode, where GET /api/wallet polls Creem instead."""
from fastapi import APIRouter, Header, Request

from .. import payments

router = APIRouter(prefix='/api/webhooks', tags=['webhooks'])


@router.post('/creem')
async def creem(request: Request, creem_signature: str = Header('', alias='creem-signature')):
    await payments.handle_webhook(await request.body(), creem_signature)
    return {'ok': True}
