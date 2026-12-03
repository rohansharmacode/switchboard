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
            # Each named competitor gets one slot: its own site's pricing page when the search found it.
            hits = pricing_candidates(parsing.results(result), own)
            key = parsing.brand_key(name)
            on_own_site = [h for h in hits if key and key in parsing.brand_key(parsing.host(h.get('url')))]
            targeted.extend((on_own_site or hits)[:1])
        candidates = pricing_candidates(targeted, own)
        selected = await llm.select_competitors(product_url, candidates) if candidates else []
    events.emit(campaign_id, 'competitors', 'llm_step', 'Selected direct competitors from pricing results', 'llm')
    chosen = [candidates[i] for i in selected[:settings().max_competitors]]
    if not chosen:
        raise ProviderError('No direct competitor pricing page was verified')
    return chosen


def pricing_url(candidate):
    url = candidate.get('url') or candidate.get('link')
    if not parsing.host(url):
        raise ProviderError('Keenable result has no pricing URL')
    return url


def name_for(url):
    return parsing.host(url).split('.')[0].title()


async def fetch_pages(url):
    """The live pricing page and its earlier capture, fetched together."""
    return await asyncio.gather(keenable.fetch(url), history(url))


async def history(url):
    """The page as captured KEENABLE_HISTORY_DAYS ago: Time Machine first, then a dated search. None if neither has it."""
    try:
        page = parsing.first_result(await keenable.historical_fetch(url, parsing.historical_as_of()))
        if isinstance(page, dict) and page.get('status', 'ok') == 'ok' and page.get('content') and parsing.capture(page) and parsing.same_page(page.get('url') or url, url):
            return page
    except ProviderError:
        pass  # Time Machine is Early Access; a missing capture never fails a run.
    try:
        found = parsing.first_result(await keenable.search(url, query_time=parsing.dated_search_time()))
    except ProviderError:
        return None
    if isinstance(found, dict) and parsing.same_page(found.get('url', ''), url) and parsing.capture(found):
        return found
    return None


async def load_or_analyze(campaign_id, candidate, pages=None):
    """The saved competitor for this pricing page, or a new analysis saved for later resumes.

    `pages` is an already started fetch_pages() task for this URL.
    """
    url = pricing_url(candidate)
    domain = parsing.host(url)
    with db.connect() as c:
        saved = campaigns.find_competitor(c, campaign_id, domain)
    if saved:
        return saved
    competitor = await analyze(campaign_id, url, domain, name_for(url), pages)
    with db.connect() as c:
        campaigns.add_competitor(c, campaign_id, competitor)
    return competitor


async def analyze(campaign_id, pricing_url, domain, name, pages=None):
    current_response, historical = await (pages or fetch_pages(pricing_url))
    current = parsing.first_result(current_response)
    if not isinstance(current, dict) or current.get('error'):
        raise ProviderError('Keenable could not fetch the pricing page')
    events.provider_step(campaign_id, 'triggers', 'fetch', 'fetch_cache_hit', f'Fetched {pricing_url}', 'keenable', current_response)
    captured = parsing.capture(historical)
    events.emit(campaign_id, 'triggers', 'timemachine_snapshot', f'Time Machine: {pricing_url} as of {captured[:10]}' if captured else f'Time Machine: no earlier capture of {pricing_url}', 'keenable')
    events.emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
    after_text = current.get('content') or current.get('text')
    # Live fetch time is a real acquisition time when the page has no capture date.
    after_at = parsing.capture(current) or current_response.get('_switchboard_fetched_at') or db.now()
    triggers = await _price_triggers(campaign_id, pricing_url, historical, current, after_text, after_at)
    triggers += await _tech_triggers(campaign_id, domain)
    return {'name': name, 'domain': domain, 'pricing_summary': parsing.plain_summary(after_text), 'triggers': triggers, 'history_available': bool(captured)}


async def _price_triggers(campaign_id, pricing_url, historical, current, after_text, after_at):
    before_at = parsing.capture(historical)
    before_text = (historical.get('content') or historical.get('snippet')) if historical else None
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
