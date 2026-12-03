"""Operational endpoints."""
import logging

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from .. import db
from .schemas import Health

log = logging.getLogger(__name__)

router = APIRouter(prefix='/api', tags=['system'])


@router.get('/health', response_model=Health, responses={503: {'model': Health}}, summary='Liveness and database reachability')
async def health():
    try:
        db.ping()
    except Exception:
        log.warning('Health check could not reach the database', exc_info=True)
        return JSONResponse({'status': 'degraded', 'database': 'unavailable'}, status_code=503)
    return {'status': 'ok', 'database': 'ok'}
