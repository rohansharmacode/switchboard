"""Find direct competitors' pricing pages and the switch triggers on them."""
import asyncio

from .. import campaigns, db, events
from ..config import settings
from ..providers import ProviderError, builtwith, keenable, llm
from . import parsing

MAX_CANDIDATES = 10
CHANGE_TYPES = {'technology_added': 'tech_installed', 'technology_removed': 'tech_removed'}


def pricing_candidates(items, own_host):
    """Pricing-page results, one per host, excluding the product's own site."""
    candidates, hosts = [], set()
    for item in items:
        if not isinstance(item, dict):
            continue
        url = item.get('url', '')
        site = parsing.host(url)
        if not site or site == own_host or 'pricing' not in url.lower() or site in hosts:
            continue
        hosts.add(site)
        candidates.append(item)
        if len(candidates) == MAX_CANDIDATES:
            break
    return candidates


async def find(campaign_id, product_url):
    """Up to MAX_COMPETITORS verified pricing-page results for direct competitors."""
    own = parsing.host(product_url) or ''
    search = await keenable.search(f'{own} competitors pricing')
    events.provider_step(campaign_id, 'competitors', 'search', 'search_cache_hit', 'Searched competitor pricing pages', 'keenable', search)
    found = parsing.results(search)
    candidates = pricing_candidates(found, own)
    selected = await llm.select_competitors(product_url, candidates) if candidates else []
    if not selected:
        # Comparison articles name competitors without linking their pricing: search for each by name.
        names = await llm.discover_competitors(product_url, found)
        events.emit(campaign_id, 'competitors', 'llm_step', 'Identified competitor names from search evidence', 'llm')
        targeted = []
        # Independent searches run together; their events keep the names' order.
        found_by_name = await asyncio.gather(*(keenable.search(f'{name} official pricing') for name in names))
        for name, result in zip(names, found_by_name):
            events.provider_step(campaign_id, 'competitors', 'search', 'search_cache_hit', f'Searched official pricing for {name}', 'keenable', result)
            targeted.extend(parsing.results(result))
        candidates = pricing_candidates(targeted, own)
        selected = await llm.select_competitors(product_url, candidates) if candidates else []
    events.emit(campaign_id, 'competitors', 'llm_step', 'Selected direct competitors from pricing results', 'llm')
    chosen = [candidates[i] for i in selected[:settings().max_competitors]]
    if not chosen:
        raise ProviderError('No direct competitor pricing page was verified')
    return chosen


async def load_or_analyze(campaign_id, candidate):
    """The saved competitor for this pricing page, or a new analysis saved for later resumes."""
    pricing_url = candidate.get('url') or candidate.get('link')
    domain = parsing.host(pricing_url)
    if not domain:
        raise ProviderError('Keenable result has no pricing URL')
    with db.connect() as c:
        saved = campaigns.find_competitor(c, campaign_id, domain)
    if saved:
        return saved
    competitor = await analyze(campaign_id, pricing_url, domain, domain.split('.')[0].title())
    with db.connect() as c:
        campaigns.add_competitor(c, campaign_id, competitor)
    return competitor


async def analyze(campaign_id, pricing_url, domain, name):
    # The live page and its Time Machine copy are fetched together.
    current_response, prior = await asyncio.gather(keenable.fetch(pricing_url), _fetch_history(pricing_url))
    current = parsing.first_result(current_response)
    if not isinstance(current, dict) or current.get('error'):
        raise ProviderError('Keenable could not fetch the pricing page')
    events.provider_step(campaign_id, 'triggers', 'fetch', 'fetch_cache_hit', f'Fetched {pricing_url}', 'keenable', current_response)
    historical = _historical(campaign_id, pricing_url, prior)
    after_text = current.get('content') or current.get('text')
    # Live fetch time is a real acquisition time when the page has no capture date.
    after_at = parsing.capture(current) or current_response.get('_switchboard_fetched_at') or db.now()
    triggers = await _price_triggers(campaign_id, pricing_url, historical, current, after_text, after_at)
    triggers += await _tech_triggers(campaign_id, domain)
    return {'name': name, 'domain': domain, 'pricing_summary': str(after_text or '')[:160], 'triggers': triggers, 'history_available': bool(parsing.capture(historical))}


async def _fetch_history(pricing_url):
    """The Time Machine response, or the ProviderError explaining why there is none."""
    try:
        return await keenable.historical_fetch(pricing_url, parsing.historical_as_of())
    except ProviderError as exc:
        return exc


def _historical(campaign_id, pricing_url, prior):
    """The Time Machine capture of the same page, or None. Missing history never fails a run."""
    if isinstance(prior, ProviderError):
        events.emit(campaign_id, 'triggers', 'timemachine_unavailable', f'No Time Machine capture available for {pricing_url}')
        return None
    events.provider_step(campaign_id, 'triggers', 'timemachine_snapshot', 'timemachine_cache_hit', f'Read historical capture of {pricing_url}', 'keenable', prior)
    item = parsing.first_result(prior)
    if isinstance(item, dict) and item.get('status') == 'ok' and parsing.same_page(item.get('url', ''), pricing_url):
        return item
    return None


async def _price_triggers(campaign_id, pricing_url, historical, current, after_text, after_at):
    before_at = parsing.capture(historical)
    before_text = historical.get('content') if historical else None
    if not (before_text and after_text and before_at) or before_text == after_text:
        return []
    analysis = await llm.analyze_price_change(before_text, after_text)
    events.emit(campaign_id, 'triggers', 'llm_step', 'Compared historical and current prices', 'llm')
    if not analysis:
        return []
    trigger = {
        'id': db.uid('trg'), 'type': 'price_change', 'magnitude_text': analysis['summary'][:160], 'effective_date': None,
        'before_quote': analysis['before_quote'], 'after_quote': analysis['after_quote'], 'before_acquired_at': before_at, 'after_acquired_at': after_at,
        'source_url': pricing_url, 'before_snapshot_url': historical.get('snapshot_url'), 'after_snapshot_url': current.get('snapshot_url'),
    }
    events.emit(campaign_id, 'triggers', 'trigger', trigger['magnitude_text'], 'llm', event='trigger')
    return [trigger]


async def _tech_triggers(campaign_id, domain):
    """Technology added or removed on the competitor's site (BuiltWith Change API, separately funded)."""
    if not settings().builtwith_changes_enabled:
        events.emit(campaign_id, 'triggers', 'builtwith_changes_skipped', 'BuiltWith Change API disabled; using Lists data')
        return []
    try:
        changes = await builtwith.changes(domain)
    except ProviderError:
        events.emit(campaign_id, 'triggers', 'builtwith_changes_skipped', 'BuiltWith Change API unavailable; using Lists data')
        return []
    events.provider_step(campaign_id, 'triggers', 'builtwith_change_lookup', 'builtwith_change_cache_hit', f'Checked technology changes for {domain}', 'builtwith', changes)
    triggers = []
    for result in changes.get('Results', []):
        if not isinstance(result, dict) or result.get('Lookup') != domain:
            continue
        for change in (result.get('Changes') or {}).get('events', []):
            kind = CHANGE_TYPES.get(change.get('type'))
            observed = change.get('first_seen_utc') if kind == 'tech_installed' else change.get('last_seen_utc')
            if not kind or not change.get('technology') or not observed:
                continue
            trigger = {
                'id': db.uid('trg'), 'type': kind, 'magnitude_text': f"{change['technology']} {kind.removeprefix('tech_')}", 'effective_date': observed[:10],
                'before_quote': None, 'after_quote': None, 'before_acquired_at': None, 'after_acquired_at': None,
                'source_url': f'https://builtwith.com/{domain}', 'before_snapshot_url': None, 'after_snapshot_url': None,
            }
            triggers.append(trigger)
            events.emit(campaign_id, 'triggers', 'trigger', trigger['magnitude_text'], 'builtwith', event='trigger')
    return triggers
