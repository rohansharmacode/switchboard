"""Wallet, top-ups and the price list."""
from fastapi import APIRouter

from .. import payments
from .schemas import TopupInput

router = APIRouter(prefix='/api', tags=['wallet'])


@router.get('/wallet')
async def wallet():
    return await payments.wallet()


@router.post('/wallet/topup')
async def topup(body: TopupInput):
    return await payments.topup(body.pack_id)


@router.get('/pricing')
async def pricing():
    return payments.prices()
