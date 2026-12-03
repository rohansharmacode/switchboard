"""Run one campaign end to end.

Safe to call again for the same campaign (queue redelivery, resume after a
top-up, process restart): charges are idempotent and saved results are reused.
"""
import asyncio
import logging

from .. import campaigns, db, events, ledger
from ..config import settings
from ..errors import ApiError
from ..providers import ProviderError
from . import billing, competitors, prospects

log = logging.getLogger(__name__)


async def run(campaign_id):
    with db.connect() as c:
        campaign = campaigns.find(c, campaign_id)
    if not campaign:
        log.warning('Campaign %s does not exist', campaign_id)
        return
    campaign = dict(campaign)
    if campaign['status'] in campaigns.TERMINAL:
        return
    try:
        await _charge_run(campaign_id)
        for candidate in await competitors.find(campaign_id, campaign['product_url']):
            competitor = await competitors.load_or_analyze(campaign_id, candidate)
            await prospects.qualify(campaign, competitor)
        events.emit(campaign_id, 'done', 'done', 'Campaign complete', event='done', status='done')
    except billing.RunPaused:
        return
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        _fail(campaign_id, exc)


async def _charge_run(campaign_id):
    credits, key = settings().run_credits, f'charge:run:{campaign_id}'
    if await billing.charge(campaign_id, credits, key, lambda c: ledger.record(c, 'charge', credits, key, campaign_id, action='run')):
        events.emit(campaign_id, 'competitors', 'counters', 'Run credits charged', 'system', -credits)


def _fail(campaign_id, exc):
    """Refund the run charge once and end the stream with a single error event."""
    log.error('Campaign %s failed', campaign_id, exc_info=exc)
    credits = settings().run_credits
    with db.connect() as c:
        charged = ledger.has(c, f'charge:run:{campaign_id}')

    def refund(c):
        if charged:
            ledger.record(c, 'refund', credits, f'refund:run:{campaign_id}', campaign_id, action='run_refund')

    # Provider and API errors carry safe messages; anything else may leak internals.
    message = str(exc) if isinstance(exc, (ProviderError, ApiError)) else 'Campaign failed unexpectedly'
    events.emit(campaign_id, 'done', 'error', message + ('; run credits refunded' if charged else ''), delta=credits if charged else 0, event='error', status='failed', apply=refund)
