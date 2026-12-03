"""Turn a competitor's BuiltWith installations into charged leads: qualified, or refunded."""
import asyncio
from dataclasses import dataclass
from datetime import date, datetime, timezone

from .. import campaigns, db, events, ledger
from ..config import settings
from ..providers import ProviderError, builtwith, keenable, llm
from . import billing, parsing

MAX_RECORDS = 50
SHORTLIST_SIZE = 25
STALE_REASON = 'Competitor technology was last detected outside the recency window.'


@dataclass(frozen=True)
class Account:
    """One BuiltWith detection of the competitor's technology on a real company domain."""
    domain: str
    first_epoch: int
    last_epoch: int
    employees: object
    metadata: dict

    @property
    def company(self):
        name = self.metadata.get('CompanyName')
        return name if isinstance(name, str) and name.strip() else self.domain.split('.')[0].replace('-', ' ').title()

    @property
    def first_seen(self):
        return parsing.day(self.first_epoch)

    @property
    def last_seen(self):
        return parsing.day(self.last_epoch)

    def summary(self):
        return {'domain': self.domain, 'company_name': self.metadata.get('CompanyName'), 'country': self.metadata.get('Country'), 'industry': self.metadata.get('Vertical'), 'employees': self.employees, 'first_seen': self.first_seen, 'last_seen': self.last_seen}


def detections(listing):
    """Valid (last_seen, first_seen, record) rows from a BuiltWith Lists response, newest first."""
    records = listing.get('Results') or []
    if isinstance(records, dict):
        records = records.get('R11') or records.get('R9') or []
    tomorrow = int(datetime.now(timezone.utc).timestamp()) + 86400
    rows = []
    for item in records[:MAX_RECORDS] if isinstance(records, list) else []:
        if not isinstance(item, dict):
            continue
        try:
            first, last = int(item.get('FD')), int(item.get('LD'))
        except (TypeError, ValueError):
            continue
        if 0 < first <= last <= tomorrow:
            rows.append((last, first, item))
    return sorted(rows, reverse=True, key=lambda row: row[0])


def shortlist(rows, exclude):
    accounts, seen = [], set()
    for last, first, item in rows:
        domain = parsing.real_company_domain(item.get('D'))
        if not domain or domain in seen or domain in exclude:
            continue
        seen.add(domain)
        accounts.append(Account(domain, first, last, item.get('E'), item.get('META') if isinstance(item.get('META'), dict) else {}))
        if len(accounts) >= SHORTLIST_SIZE:
            break
    return accounts


async def qualify(campaign, competitor, listing=None):
    """Research and charge up to the remaining lead budget from this competitor's installations.

    `listing` is an already started BuiltWith Lists task for this competitor.
    """
    config = settings()
    campaign_id, name = campaign['id'], competitor['name']
    try:
        listing = await (listing or builtwith.lists(name))
    except ProviderError:
        # One competitor without BuiltWith data must not fail the whole run.
        events.emit(campaign_id, 'prospects', 'builtwith_unavailable', f'BuiltWith has no install list for {name}', 'builtwith')
        return
    events.provider_step(campaign_id, 'prospects', 'builtwith_lookup', 'builtwith_cache_hit', f'Looked up {name} installations', 'builtwith', listing)
    with db.connect() as c:
        remaining = config.max_leads - campaigns.prospect_count(c, campaign_id)
        known = {p.get('domain') for p in campaigns.prospects(c, campaign_id)}
    own = (parsing.host(campaign['product_url']) or '').removeprefix('www.')
    accounts = shortlist(detections(listing), known | {own, competitor['domain']})
    if remaining <= 0 or not accounts:
        return
    picks = await llm.select_prospects(campaign['product_url'], campaign['icp'], campaign['region'], name, [a.summary() for a in accounts], remaining)
    events.emit(campaign_id, 'prospects', 'llm_step', f'Selected {len(picks)} accounts from {len(accounts)} BuiltWith detections', 'llm')
    chosen = [accounts[index] for index in picks]
    # Start the evidence searches for every recent pick at once; each lead still bills in order.
    searches = {a.domain: asyncio.ensure_future(keenable.search(_evidence_query(a, name))) for a in chosen if _recent(a)}
    try:
        for account in chosen:
            with db.connect() as c:
                if campaigns.prospect_count(c, campaign_id) >= config.max_leads:
                    return
                if campaigns.has_prospect(c, campaigns.prospect_id(campaign_id, account.domain)):
                    continue
            await _research(campaign, competitor, account, searches.pop(account.domain, None))
    finally:
        for task in searches.values():
            task.cancel()


def _evidence_query(account, technology):
    return f'{account.domain} {technology} alternative complaint'


def _recent(account):
    age_days = (datetime.now(timezone.utc).date() - date.fromisoformat(account.last_seen)).days
    return 0 <= age_days <= settings().tech_recency_days


async def _assess(campaign, competitor, account, evidence, search_task=None):
    """Search for a switching signal, then ask for a fit assessment of the cited facts."""
    campaign_id, domain, name = campaign['id'], account.domain, competitor['name']
    search = await (search_task or keenable.search(_evidence_query(account, name)))
    events.provider_step(campaign_id, 'evidence', 'evidence_search', 'evidence_cache_hit', f'Searched evidence for {domain}', 'keenable', search)
    if found := parsing.relevant_evidence_result(search, domain):
        evidence.append({'id': db.uid('evd'), 'kind': 'other', 'source': 'keenable', 'quote': found['snippet'], 'url': found['url'], 'acquired_at': parsing.capture(found)})
    price_change = next((t.get('magnitude_text') for t in competitor['triggers'] if t.get('type') == 'price_change'), None)
    candidate = {'domain': domain, 'company_name': account.company, 'country': account.metadata.get('Country'), 'industry': account.metadata.get('Vertical'), 'employees': account.employees, 'technology': name, 'first_seen': account.first_seen, 'last_seen': account.last_seen, 'price_change': price_change}
    assessment = await llm.assess_prospect(campaign['product_url'], campaign['icp'], campaign['region'], name, candidate, evidence)
    events.emit(campaign_id, 'prospects', 'llm_cache_hit' if assessment.get('_switchboard_cache_hit') else 'llm_step', f'Assessed fit for {domain}', 'llm')
    return assessment['qualified'], assessment['intent_score'], assessment['reason']


async def _research(campaign, competitor, account, search_task=None):
    config = settings()
    campaign_id, domain = campaign['id'], account.domain
    prospect_id = campaigns.prospect_id(campaign_id, domain)
    evidence = [{'id': db.uid('evd'), 'kind': 'other', 'source': 'builtwith', 'quote': None, 'url': f'https://builtwith.com/{domain}', 'acquired_at': parsing.timestamp(account.last_epoch)}]
    if _recent(account):
        qualified, score, reason = await _assess(campaign, competitor, account, evidence, search_task)
    else:
        qualified, score, reason = False, 0, STALE_REASON
    triggers = competitor['triggers']
    prospect = {
        'id': prospect_id, 'company': account.company, 'domain': domain, 'competitor_used': competitor['domain'], 'trigger_id': triggers[0]['id'] if triggers else None,
        'tech': [{'name': competitor['name'], 'first_seen': account.first_seen, 'last_seen': account.last_seen}], 'intent_score': score, 'evidence': evidence,
        'status': 'qualified' if qualified else 'unqualified', 'qualified': qualified, 'qualification_reason': reason, 'disqualify_reason': None if qualified else reason,
        'credits_refunded': 0 if qualified else config.lead_credits,
    }

    def record(c):
        # Charge, refund and the prospect land together, so a lead is never half-billed.
        ledger.record(c, 'charge', config.lead_credits, f'charge:{prospect_id}', campaign_id, prospect_id, 'lead')
        if not qualified:
            ledger.record(c, 'refund', config.lead_credits, f'refund:{prospect_id}', campaign_id, prospect_id, 'lead_refund')
        campaigns.add_prospect(c, campaign_id, prospect)

    await billing.charge(campaign_id, config.lead_credits, f'charge:{prospect_id}', record)
    # The ledger writes charge and refund together; the stream shows them as two events,
    # because the UI counts refunds (and toasts them) from events with a positive credits_delta.
    events.emit(campaign_id, 'prospects', 'prospect', f'Qualified {domain}' if qualified else f'Not qualified: {domain}', 'builtwith', -config.lead_credits, event='prospect')
    if not qualified:
        events.emit(campaign_id, 'prospects', 'refund_unqualified', f'Refunded {config.lead_credits} credits, {account.company} is unqualified', 'system', config.lead_credits)
    events.emit(campaign_id, 'prospects', 'counters', 'Credit ledger updated')
