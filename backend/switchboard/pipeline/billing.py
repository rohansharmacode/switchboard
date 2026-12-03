"""Credit checks and charges during a run, including the pause for a top-up."""
import asyncio

from .. import db, events, ledger, payments
from ..config import settings

BALANCE_POLL_SECONDS = 2


class RunPaused(Exception):
    """The run returned control to the queue until the wallet is topped up (Vercel only)."""


async def wait_for_funds(campaign_id, required):
    """Pause the campaign and ask for a top-up until the balance covers `required`."""
    while True:
        with db.connect() as c:
            if ledger.balance(c, ledger.account_for(c, campaign_id)) >= required:
                c.execute("UPDATE campaigns SET status='running' WHERE id=?", (campaign_id,))
                return
            c.execute("UPDATE campaigns SET status='paused_payment' WHERE id=?", (campaign_id,))
        body = await payments.payment_required(required, campaign_id)
        events.emit(campaign_id, 'prospects', 'payment_required', 'Add credits to continue', event='payment_required', payment=body)
        if settings().on_vercel:
            raise RunPaused()
        # Poll the durable balance so a webhook handled by another worker can resume this run.
        while True:
            await asyncio.sleep(BALANCE_POLL_SECONDS)
            with db.connect() as c:
                if ledger.balance(c, ledger.account_for(c, campaign_id)) >= required:
                    break


async def charge(campaign_id, required, key, apply):
    """Check funds and run `apply(c)` (which writes the charge) in one wallet-locked transaction.

    Returns False when `key` was already charged, so replays never charge twice.
    """
    while True:
        with db.connect() as c:
            db.lock_wallet(c)
            already = ledger.has(c, key)
            if already or ledger.balance(c, ledger.account_for(c, campaign_id)) >= required:
                if not already:
                    apply(c)
                c.execute("UPDATE campaigns SET status='running' WHERE id=? AND status='paused_payment'", (campaign_id,))
                return not already
        await wait_for_funds(campaign_id, required)
