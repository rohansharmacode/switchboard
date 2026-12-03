"""Wallet, top-ups and the price list."""
from fastapi import APIRouter

from .. import payments
from .schemas import PriceItem, TopupInput, TopupResponse, Wallet, errors

router = APIRouter(prefix='/api', tags=['wallet'])


@router.get('/wallet', response_model=Wallet, summary='Balance and ledger; settles paid test checkouts')
async def wallet():
    return await payments.wallet()


@router.post('/wallet/topup', response_model=TopupResponse, responses=errors(404, 502, 503), summary='Create a Creem checkout for a credit pack')
async def topup(body: TopupInput):
    return await payments.topup(body.pack_id)


@router.get('/pricing', response_model=list[PriceItem])
async def pricing():
    return payments.prices()
