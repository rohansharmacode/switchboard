import asyncio
import hashlib
import hmac
import json
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from time import monotonic
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, HttpUrl
from starlette.exceptions import HTTPException as StarletteHTTPException
from typing import Literal

if __package__:
    from . import providers, store
else:
    import providers
    import store

PACKS = [{'id': 'pack_500', 'credits': 500, 'price': {'amount': 900, 'currency': 'EUR'}}]
RUN_CREDITS = int(os.getenv('CREDITS_PER_RUN', '20'))
LEAD_CREDITS = int(os.getenv('CREDITS_PER_LEAD', '40'))
def max_competitors():
    return max(1, int(os.getenv('MAX_COMPETITORS', '3')))

def max_leads():
    return max(1, int(os.getenv('MAX_LEADS', '10')))
PRICES = [{'action': 'run', 'label': 'Campaign run', 'credits': RUN_CREDITS}, {'action': 'lead', 'label': 'Lead qualification', 'credits': LEAD_CREDITS}]
RUNS = {}
log = logging.getLogger('switchboard')
SUBSCRIBERS: dict[str, set[asyncio.Event]] = {}

class RunPaused(Exception):
    pass

def on_vercel():
    return os.getenv('VERCEL') == '1'

async def schedule_run(campaign_id, reason='start'):
    if on_vercel():
        from vercel.queue import send
        await send('switchboard-campaigns', {'campaign_id': campaign_id}, idempotency_key=f'{campaign_id}:{reason}')
    elif campaign_id not in RUNS or RUNS[campaign_id].done():
        RUNS[campaign_id] = asyncio.create_task(run(campaign_id))

@asynccontextmanager
async def lifespan(app):
    store.init()
    if not on_vercel():
        with store.db() as c:
            paused = [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status IN ('running','paused_payment')")]
        for campaign_id in paused:
            RUNS[campaign_id] = asyncio.create_task(run(campaign_id))
    yield
    for task in RUNS.values():
        task.cancel()

app = FastAPI(lifespan=lifespan)
origins = [s.strip() for s in os.getenv('FRONTEND_ORIGINS', 'http://localhost:3000').split(',') if s.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=['GET','POST','PATCH'], allow_headers=['*'])

class CampaignInput(BaseModel):
    product_url: HttpUrl
    region: str | None = Field(None, max_length=120)
    icp: str | None = Field(None, max_length=1000)
    preset: Literal['creem', 'keenable', 'verda'] | None = None

class TopupInput(BaseModel):
    pack_id: str

def require_campaign(c, campaign_id):
    row = c.execute('SELECT * FROM campaigns WHERE id=?', (campaign_id,)).fetchone()
    if not row:
        raise HTTPException(404, detail={'error': 'not_found', 'message': f'Campaign {campaign_id} not found'})
    return row

ERROR_CODES = {404: 'not_found', 405: 'method_not_allowed'}

@app.exception_handler(StarletteHTTPException)
async def http_error(request, exc):
    body = exc.detail if isinstance(exc.detail, dict) else {'error': ERROR_CODES.get(exc.status_code, 'request_failed'), 'message': str(exc.detail)}
    return JSONResponse(body, status_code=exc.status_code)

@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse({'error': 'validation_error', 'message': 'Invalid request body or query parameters'}, status_code=422)

@app.exception_handler(Exception)
async def unexpected_error(request, exc):
    log.exception('Unhandled error on %s %s', request.method, request.url.path)
    return JSONResponse({'error': 'internal_error', 'message': 'An unexpected error occurred'}, status_code=500)

async def checkout(credits, campaign_id=None):
    product_id = os.getenv('CREEM_TOPUP_PRODUCT_ID')
    if not product_id:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'Creem top-up product is required'})
    request_id = store.uid('req')
    try:
        result = await providers.creem_checkout(product_id, request_id, {'kind': 'topup', 'campaign_id': campaign_id or ''})
    except providers.ProviderError as exc:
        raise HTTPException(502, detail={'error': 'provider_error', 'message': str(exc)}) from exc
    with store.db() as c:
        c.execute('INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)', (result['id'], 'topup', campaign_id, None, 'demo', credits, result['checkout_url']))
    return result['checkout_url']

async def payment(required, campaign_id=None):
    with store.db() as c:
        current = store.balance(c)
    url = await checkout(PACKS[0]['credits'], campaign_id=campaign_id)
    return {'error': 'payment_required', 'balance': current, 'required': required, 'checkout_url': url, 'packs': PACKS}

def emit(campaign_id, stage, step, message, source='system', delta=0, payment_data=None, event_type=None, status=None, apply=None):
    """Persist one run event; `apply` and the status change commit in the same transaction."""
    event = event_type or ('counters' if step == 'counters' else 'step')
    with store.db() as c:
        if apply:
            apply(c)
        if status:
            c.execute('UPDATE campaigns SET status=? WHERE id=?', (status, campaign_id))
        counts = store.counters(c, campaign_id)
        if step in ('search', 'fetch', 'timemachine_snapshot', 'evidence_search'):
            counts['keenable_calls'] += 1
        if step in ('builtwith_lookup', 'builtwith_change_lookup'):
            counts['builtwith_lookups'] += 1
        data = {'id': store.uid('evt'), 'ts': store.now(), 'stage': stage, 'step': step, 'message': message, 'source': source, 'credits_delta': delta, 'counters': counts}
        if payment_data:
            data['payment'] = payment_data
            data['checkout_url'] = payment_data['checkout_url']
            data['reason'] = 'insufficient_credits'
        store.publish(c, campaign_id, event, data)
    for subscriber in SUBSCRIBERS.get(campaign_id, set()):
        subscriber.set()
    return data

async def ensure_balance(campaign_id, required):
    while True:
        with store.db() as c:
            if store.balance(c) >= required:
                c.execute("UPDATE campaigns SET status='running' WHERE id=?", (campaign_id,))
                return
            c.execute("UPDATE campaigns SET status='paused_payment' WHERE id=?", (campaign_id,))
        p = await payment(required, campaign_id)
        emit(campaign_id, 'prospects', 'payment_required', 'Add credits to continue', payment_data=p, event_type='payment_required')
        if on_vercel():
            raise RunPaused()
        # Poll durable balance so a webhook in another worker can resume this run.
        while True:
            await asyncio.sleep(2)
            with store.db() as c:
                if store.balance(c) >= required:
                    break

async def charge_with(campaign_id, required, key, apply):
    """Check funds and write a charge in the same wallet-locked transaction."""
    while True:
        with store.db() as c:
            store.lock_wallet(c)
            if c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (key,)).fetchone():
                c.execute("UPDATE campaigns SET status='running' WHERE id=? AND status='paused_payment'", (campaign_id,))
                return False
            if store.balance(c) >= required:
                apply(c)
                c.execute("UPDATE campaigns SET status='running' WHERE id=? AND status='paused_payment'", (campaign_id,))
                return True
        await ensure_balance(campaign_id, required)

def first_result(payload):
    if isinstance(payload, list):
        return payload[0] if payload else None
    if not isinstance(payload, dict):
        return None
    for key in ('results', 'data', 'items'):
        value = payload.get(key)
        if isinstance(value, list):
            return value[0] if value else None
        if isinstance(value, dict):
            return first_result(value)
    return None

def capture(item):
    if not isinstance(item, dict):
        return None
    for key in ('acquired_at', 'captured_at', 'snapshot_date', 'timestamp'):
        value = item.get(key)
        if isinstance(value, str):
            try:
                return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')
            except ValueError:
                pass
    return None

def historical_as_of():
    configured = os.getenv('KEENABLE_QUERY_TIME')
    if configured:
        try:
            value = datetime.fromisoformat(configured.replace('Z', '+00:00'))
        except ValueError as exc:
            raise providers.ProviderError('KEENABLE_QUERY_TIME is not an ISO date') from exc
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
    else:
        value = datetime.now(timezone.utc) - timedelta(days=int(os.getenv('KEENABLE_LOOKBACK_DAYS', '90')))
    if value > datetime.now(timezone.utc):
        raise providers.ProviderError('Keenable historical date is in the future')
    return value.astimezone(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')

def same_page(left, right):
    a, b = urlparse(left), urlparse(right)
    return (a.scheme, (a.hostname or '').removeprefix('www.'), a.path.rstrip('/'), a.query) == (b.scheme, (b.hostname or '').removeprefix('www.'), b.path.rstrip('/'), b.query)

def real_company_domain(value):
    if not isinstance(value, str):
        return None
    domain = value.strip().lower().removeprefix('www.')
    if not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}', domain):
        return None
    if domain in ('example.com', 'example.net', 'example.org') or domain.endswith(('.example', '.test', '.invalid', '.localhost', '.example.com', '.example.net', '.example.org')):
        return None
    return domain

def relevant_evidence_result(payload, company_domain):
    results = payload.get('results', []) if isinstance(payload, dict) else []
    if not isinstance(results, list):
        return None
    brand = company_domain.split('.')[0].replace('-', ' ')
    for item in results[:10]:
        if not isinstance(item, dict) or not isinstance(item.get('url'), str) or not isinstance(item.get('snippet'), str) or not capture(item):
            continue
        parsed = urlparse(item['url'])
        if parsed.scheme not in ('http', 'https') or not parsed.hostname:
            continue
        text = f"{item.get('title', '')} {item['snippet']}".lower()
        host = parsed.hostname.lower().removeprefix('www.')
        company_site = host == company_domain or host.endswith('.' + company_domain)
        named_in_text = company_domain in text or (len(brand) >= 5 and re.search(r'(?<!\w)' + re.escape(brand) + r'(?!\w)', text))
        if company_site or named_in_text:
            return item
    return None

async def analyze_competitor(campaign_id, pricing_url, competitor_domain, name):
    """Read current and historical pricing and any technology changes for one competitor."""
    current_response = await providers.keenable_fetch(pricing_url)
    current = first_result(current_response)
    if not current or current.get('error'):
        raise providers.ProviderError('Keenable could not fetch the pricing page')
    fetch_cached = current_response.get('_switchboard_cache_hit', False)
    emit(campaign_id, 'triggers', 'fetch_cache_hit' if fetch_cached else 'fetch', f'Fetched {pricing_url}', 'keenable', event_type='step' if fetch_cached else None)
    emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
    try:
        prior = await providers.keenable_historical_fetch(pricing_url, historical_as_of())
        history_cached = prior.get('_switchboard_cache_hit', False)
        emit(campaign_id, 'triggers', 'timemachine_cache_hit' if history_cached else 'timemachine_snapshot', f'Read historical capture of {pricing_url}', 'keenable')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        historical = first_result(prior)
        if not isinstance(historical, dict) or historical.get('status') != 'ok' or not same_page(historical.get('url', ''), pricing_url):
            historical = None
    except providers.ProviderError:
        historical = None
        emit(campaign_id, 'triggers', 'timemachine_unavailable', f'No Time Machine capture available for {pricing_url}', 'system', event_type='step')
    before_at = capture(historical)
    after_at = capture(current) or current_response.get('_switchboard_fetched_at') or store.now()
    before_text = historical.get('content') if isinstance(historical, dict) else None
    after_text = current.get('content') or current.get('text') if isinstance(current, dict) else None
    triggers = []
    if before_text and after_text and before_at and before_text != after_text:
        analysis = await providers.analyze_price_change(before_text, after_text)
        emit(campaign_id, 'triggers', 'llm_step', 'Compared historical and current prices', 'llm')
        if analysis:
            trigger = {'id': store.uid('trg'), 'type': 'price_change', 'magnitude_text': analysis['summary'][:160], 'effective_date': None, 'before_quote': analysis['before_quote'], 'after_quote': analysis['after_quote'], 'before_acquired_at': before_at, 'after_acquired_at': after_at, 'source_url': pricing_url, 'before_snapshot_url': historical.get('snapshot_url'), 'after_snapshot_url': current.get('snapshot_url')}
            triggers.append(trigger)
            emit(campaign_id, 'triggers', 'trigger', trigger['magnitude_text'], 'llm', event_type='trigger')
    changes = {'Results': []}
    if os.getenv('BUILTWITH_CHANGES_ENABLED', 'false') == 'true':
        try:
            changes = await providers.builtwith_changes(competitor_domain)
            change_cached = changes.get('_switchboard_cache_hit', False)
            emit(campaign_id, 'triggers', 'builtwith_change_cache_hit' if change_cached else 'builtwith_change_lookup', f'Checked technology changes for {competitor_domain}', 'builtwith', event_type='step' if change_cached else None)
            emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        except providers.ProviderError:
            emit(campaign_id, 'triggers', 'builtwith_changes_skipped', 'BuiltWith Change API unavailable; using Lists data', 'system', event_type='step')
    else:
        emit(campaign_id, 'triggers', 'builtwith_changes_skipped', 'BuiltWith Change API disabled; using Lists data', 'system', event_type='step')
    for result in changes.get('Results', []):
        if not isinstance(result, dict) or result.get('Lookup') != competitor_domain:
            continue
        for change in (result.get('Changes') or {}).get('events', []):
            change_type = {'technology_added': 'tech_installed', 'technology_removed': 'tech_removed'}.get(change.get('type'))
            observed = change.get('first_seen_utc') if change_type == 'tech_installed' else change.get('last_seen_utc')
            if not change_type or not change.get('technology') or not observed:
                continue
            trigger = {'id': store.uid('trg'), 'type': change_type, 'magnitude_text': f"{change['technology']} {change_type.replace('tech_', '')}", 'effective_date': observed[:10], 'before_quote': None, 'after_quote': None, 'before_acquired_at': None, 'after_acquired_at': None, 'source_url': f'https://builtwith.com/{competitor_domain}', 'before_snapshot_url': None, 'after_snapshot_url': None}
            triggers.append(trigger)
            emit(campaign_id, 'triggers', 'trigger', trigger['magnitude_text'], 'builtwith', event_type='trigger')
    competitor = {'name': name, 'domain': competitor_domain, 'pricing_summary': str(after_text or '')[:160], 'triggers': triggers, 'history_available': bool(before_at)}
    return competitor

async def run(campaign_id):
    try:
        with store.db() as c:
            campaign = require_campaign(c, campaign_id)
            if campaign['status'] in ('done', 'failed'):
                return
            product_url = campaign['product_url']
        with store.db() as c:
            run_charged = c.execute("SELECT 1 FROM ledger WHERE idempotency_key=?", (f'charge:run:{campaign_id}',)).fetchone() is not None
        if not run_charged:
            charged = await charge_with(campaign_id, RUN_CREDITS, f'charge:run:{campaign_id}', lambda c: store.ledger(c, 'charge', RUN_CREDITS, f'charge:run:{campaign_id}', campaign_id, action='run'))
            if charged:
                emit(campaign_id, 'competitors', 'counters', 'Run credits charged', 'system', -RUN_CREDITS)
        domain = urlparse(product_url).hostname or ''
        search = await providers.keenable_search(f'{domain} competitors pricing')
        search_cached = search.get('_switchboard_cache_hit', False)
        emit(campaign_id, 'competitors', 'search_cache_hit' if search_cached else 'search', 'Searched competitor pricing pages', 'keenable', event_type='step' if search_cached else None)
        emit(campaign_id, 'competitors', 'counters', 'Integration counters updated')
        search_results = search.get('results', []) if isinstance(search, dict) else []
        def pricing_candidates(results):
            candidates = []
            seen_domains = set()
            for candidate in results:
                if not isinstance(candidate, dict):
                    continue
                candidate_url = candidate.get('url', '')
                host = urlparse(candidate_url).hostname
                if not host or host == domain or 'pricing' not in candidate_url.lower() or host in seen_domains:
                    continue
                seen_domains.add(host)
                candidates.append(candidate)
                if len(candidates) == 10:
                    break
            return candidates
        candidates = pricing_candidates(search_results)
        selected = await providers.select_competitors(product_url, candidates) if candidates else []
        if not selected:
            names = await providers.discover_competitors(product_url, search_results)
            emit(campaign_id, 'competitors', 'llm_step', 'Identified competitor names from search evidence', 'llm')
            targeted = []
            for name in names:
                result = await providers.keenable_search(f'{name} official pricing')
                result_cached = result.get('_switchboard_cache_hit', False)
                emit(campaign_id, 'competitors', 'search_cache_hit' if result_cached else 'search', f'Searched official pricing for {name}', 'keenable', event_type='step' if result_cached else None)
                emit(campaign_id, 'competitors', 'counters', 'Integration counters updated')
                targeted.extend(result.get('results', []) if isinstance(result, dict) else [])
            candidates = pricing_candidates(targeted)
            selected = await providers.select_competitors(product_url, candidates) if candidates else []
        emit(campaign_id, 'competitors', 'llm_step', 'Selected direct competitors from pricing results', 'llm')
        candidates = [candidates[i] for i in selected[:max_competitors()]]
        if not candidates:
            raise providers.ProviderError('No direct competitor pricing page was verified')
        for result in candidates:
            pricing_url = result.get('url') or result.get('link')
            if not pricing_url or not urlparse(pricing_url).hostname:
                raise providers.ProviderError('Keenable result has no pricing URL')
            competitor_domain = urlparse(pricing_url).hostname
            name = competitor_domain.split('.')[0].title()
            with store.db() as c:
                existing = next((r for r in c.execute('SELECT data FROM competitors WHERE campaign_id=?', (campaign_id,)) if json.loads(r['data']).get('domain') == competitor_domain), None)
            if existing:
                competitor = json.loads(existing['data'])
            else:
                competitor = await analyze_competitor(campaign_id, pricing_url, competitor_domain, name)
                with store.db() as c:
                    c.execute('INSERT INTO competitors VALUES(?,?,?)', (store.uid('com'), campaign_id, json.dumps(competitor)))
            triggers = competitor['triggers']
            listing = await providers.builtwith_list(name)
            list_cached = listing.get('_switchboard_cache_hit', False)
            emit(campaign_id, 'prospects', 'builtwith_cache_hit' if list_cached else 'builtwith_lookup', f'Looked up {name} installations', 'builtwith', event_type='step' if list_cached else None)
            emit(campaign_id, 'prospects', 'counters', 'Integration counters updated')
            records = listing.get('Results') or []
            if isinstance(records, dict):
                records = records.get('R11') or records.get('R9') or []
            valid_records = []
            now_epoch = int(datetime.now(timezone.utc).timestamp())
            for item in records[:50] if isinstance(records, list) else []:
                if not isinstance(item, dict):
                    continue
                try:
                    first_epoch, last_epoch = int(item.get('FD')), int(item.get('LD'))
                except (TypeError, ValueError):
                    continue
                if first_epoch <= 0 or last_epoch < first_epoch or last_epoch > now_epoch + 86400:
                    continue
                valid_records.append((last_epoch, first_epoch, item))
            with store.db() as c:
                remaining = max_leads() - c.execute('SELECT COUNT(*) FROM prospects WHERE campaign_id=?', (campaign_id,)).fetchone()[0]
                existing_domains = {json.loads(row['data']).get('domain') for row in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,))}
            shortlist_rows = []
            seen_domains = set()
            for last_epoch, first_epoch, item in sorted(valid_records, reverse=True, key=lambda row: row[0]):
                domain = real_company_domain(item.get('D'))
                if not domain or domain in seen_domains or domain in existing_domains or domain in (urlparse(product_url).hostname, competitor_domain):
                    continue
                seen_domains.add(domain)
                metadata = item.get('META') if isinstance(item.get('META'), dict) else {}
                shortlist_rows.append((last_epoch, first_epoch, item, domain, metadata))
                if len(shortlist_rows) >= 25:
                    break
            selected_rows = []
            if remaining > 0 and shortlist_rows:
                summaries = [{'domain': domain, 'company_name': metadata.get('CompanyName'), 'country': metadata.get('Country'), 'industry': metadata.get('Vertical'), 'employees': item.get('E'), 'first_seen': datetime.fromtimestamp(first_epoch, timezone.utc).date().isoformat(), 'last_seen': datetime.fromtimestamp(last_epoch, timezone.utc).date().isoformat()} for last_epoch, first_epoch, item, domain, metadata in shortlist_rows]
                selected = await providers.select_prospects(product_url, campaign['icp'], campaign['region'], name, summaries, remaining)
                selected_rows = [shortlist_rows[index] for index in selected]
                emit(campaign_id, 'prospects', 'llm_step', f'Selected {len(selected_rows)} accounts from {len(shortlist_rows)} BuiltWith detections', 'llm', event_type='step')
            for last_epoch, first_epoch, item, domain, metadata in selected_rows:
                with store.db() as c:
                    if c.execute('SELECT COUNT(*) FROM prospects WHERE campaign_id=?', (campaign_id,)).fetchone()[0] >= max_leads():
                        break
                prospect_id = 'pro_' + uuid.uuid5(uuid.NAMESPACE_URL, campaign_id + ':' + domain).hex[:16]
                with store.db() as c:
                    if c.execute('SELECT 1 FROM prospects WHERE id=?', (prospect_id,)).fetchone():
                        continue
                first = datetime.fromtimestamp(first_epoch, timezone.utc).date().isoformat()
                last = datetime.fromtimestamp(last_epoch, timezone.utc).date().isoformat()
                evidence = {'id': store.uid('evd'), 'kind': 'other', 'source': 'builtwith', 'quote': None, 'url': f'https://builtwith.com/{domain}', 'acquired_at': datetime.fromtimestamp(last_epoch, timezone.utc).isoformat().replace('+00:00', 'Z')}
                age_days = (datetime.now(timezone.utc).date() - datetime.fromisoformat(last).date()).days
                recent = 0 <= age_days <= int(os.getenv('TECH_RECENCY_DAYS', '90'))
                evidence_items = [evidence]
                company = metadata.get('CompanyName') if isinstance(metadata.get('CompanyName'), str) and metadata['CompanyName'].strip() else domain.split('.')[0].replace('-', ' ').title()
                if recent:
                    evidence_search = await providers.keenable_search(f'{domain} {name} alternative complaint')
                    evidence_cached = evidence_search.get('_switchboard_cache_hit', False)
                    emit(campaign_id, 'evidence', 'evidence_cache_hit' if evidence_cached else 'evidence_search', f'Searched evidence for {domain}', 'keenable', event_type='step' if evidence_cached else None)
                    emit(campaign_id, 'evidence', 'counters', 'Integration counters updated')
                    found = relevant_evidence_result(evidence_search, domain)
                    if found:
                        evidence_items.append({'id': store.uid('evd'), 'kind': 'other', 'source': 'keenable', 'quote': found['snippet'], 'url': found['url'], 'acquired_at': capture(found)})
                    candidate = {'domain': domain, 'company_name': company, 'country': metadata.get('Country'), 'industry': metadata.get('Vertical'), 'employees': item.get('E'), 'technology': name, 'first_seen': first, 'last_seen': last, 'price_change': next((t.get('magnitude_text') for t in triggers if t.get('type') == 'price_change'), None)}
                    assessment = await providers.assess_prospect(product_url, campaign['icp'], campaign['region'], name, candidate, evidence_items)
                    qualified = assessment['qualified']
                    score = assessment['intent_score']
                    reason = assessment['reason']
                    assess_cached = assessment.get('_switchboard_cache_hit', False)
                    emit(campaign_id, 'prospects', 'llm_cache_hit' if assess_cached else 'llm_step', f'Assessed fit for {domain}', 'llm', event_type='step')
                else:
                    qualified, score, reason = False, 0, 'Competitor technology was last detected outside the recency window.'
                prospect = {'id': prospect_id, 'company': company, 'domain': domain, 'competitor_used': competitor_domain, 'trigger_id': triggers[0]['id'] if triggers else None, 'tech': [{'name': name, 'first_seen': first, 'last_seen': last}], 'intent_score': score, 'evidence': evidence_items, 'status': 'qualified' if qualified else 'unqualified', 'qualified': qualified, 'qualification_reason': reason, 'disqualify_reason': None if qualified else reason, 'credits_refunded': 0 if qualified else LEAD_CREDITS}
                def record_lead(c):
                    store.ledger(c, 'charge', LEAD_CREDITS, f'charge:{prospect_id}', campaign_id, prospect_id, 'lead')
                    if not qualified:
                        store.ledger(c, 'refund', LEAD_CREDITS, f'refund:{prospect_id}', campaign_id, prospect_id, 'lead_refund')
                    c.execute('INSERT OR IGNORE INTO prospects VALUES(?,?,?)', (prospect_id, campaign_id, json.dumps(prospect)))
                await charge_with(campaign_id, LEAD_CREDITS, f'charge:{prospect_id}', record_lead)
                emit(campaign_id, 'prospects', 'prospect', f'Qualified {domain}' if qualified else f'Refunded {domain}', 'builtwith', 0 if not qualified else -LEAD_CREDITS, event_type='prospect')
                emit(campaign_id, 'prospects', 'counters', 'Credit ledger updated')
        emit(campaign_id, 'done', 'done', 'Campaign complete', event_type='done', status='done')
    except RunPaused:
        return
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        log.exception('Campaign %s failed', campaign_id)
        with store.db() as c:
            charged = c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (f'charge:run:{campaign_id}',)).fetchone() is not None
        def refund(c):
            if charged:
                store.ledger(c, 'refund', RUN_CREDITS, f'refund:run:{campaign_id}', campaign_id, action='run_refund')
        message = str(exc) if isinstance(exc, providers.ProviderError) else 'Campaign failed unexpectedly'
        emit(campaign_id, 'done', 'error', message + ('; run credits refunded' if charged else ''), delta=RUN_CREDITS if charged else 0, event_type='error', status='failed', apply=refund)

@app.post('/api/campaigns/estimate')
async def estimate(body: CampaignInput):
    return {'credits_min': RUN_CREDITS, 'credits_max': RUN_CREDITS + max_leads() * LEAD_CREDITS, 'basis': f'one run plus up to {max_leads()} leads; unqualified leads are refunded'}

@app.post('/api/campaigns', status_code=201)
async def create_campaign(body: CampaignInput):
    missing = [key for key in ('KEENABLE_API_KEY', 'BUILTWITH_API_KEY') if not os.getenv(key)]
    if not (os.getenv('ANTHROPIC_API_KEY') or os.getenv('ANTHRPIC_API_KEY')):
        missing.append('ANTHROPIC_API_KEY')
    if missing:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'Missing provider configuration: ' + ', '.join(missing)})
    with store.db() as c:
        enough = store.balance(c) >= RUN_CREDITS
    if not enough:
        return JSONResponse(await payment(RUN_CREDITS), status_code=402)
    campaign_id = store.uid('cmp')
    domain = (urlparse(str(body.product_url)).hostname or '').removeprefix('www.')
    with store.db() as c:
        c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', (campaign_id, domain.split('.')[0].title(), str(body.product_url), body.region, body.icp, 'running', store.now()))
    try:
        await schedule_run(campaign_id)
    except Exception as exc:
        with store.db() as c:
            c.execute("UPDATE campaigns SET status='failed' WHERE id=?", (campaign_id,))
        raise HTTPException(503, detail={'error': 'queue_unavailable', 'message': 'Campaign queue is unavailable'}) from exc
    return campaign_response(campaign_id)

def campaign_response(campaign_id):
    with store.db() as c:
        row = require_campaign(c, campaign_id)
        counts = store.counters(c, campaign_id)
        qualified = sum(bool(json.loads(r['data']).get('qualified')) for r in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,)))
    return {'id': row['id'], 'product_name': row['product_name'], 'product_url': row['product_url'], 'status': row['status'], 'created_at': row['created_at'], 'roi': {'credits_spent': counts['credits_spent'], 'qualified_leads': qualified, 'cost_per_qualified_lead': round((counts['credits_spent']-counts['credits_refunded'])/qualified, 2) if qualified else None, 'offers_sent': 0, 'pipeline_value': None, 'pipeline_value_is_estimate': True}}

@app.get('/api/campaigns/{campaign_id}')
async def get_campaign(campaign_id: str):
    return campaign_response(campaign_id)

@app.get('/api/campaigns/{campaign_id}/events')
async def events(campaign_id: str, request: Request, last_event_id: str | None = None):
    with store.db() as c:
        require_campaign(c, campaign_id)
    raw = last_event_id or request.headers.get('Last-Event-ID') or '0'
    try:
        seq = int(raw)
    except ValueError:
        seq = 0
    async def stream():
        nonlocal seq
        wake = asyncio.Event()
        started = monotonic()
        last_heartbeat = started
        SUBSCRIBERS.setdefault(campaign_id, set()).add(wake)
        try:
            while True:
                if await request.is_disconnected():
                    return
                wake.clear()
                with store.db() as c:
                    # Status first: terminal events commit with the status, so they are in the rows read next.
                    status = require_campaign(c, campaign_id)['status']
                    rows = c.execute('SELECT seq,event,data FROM stream_events WHERE campaign_id=? AND seq>? ORDER BY seq', (campaign_id, seq)).fetchall()
                for row in rows:
                    seq = row['seq']
                    yield f"id: {seq}\nevent: {row['event']}\ndata: {row['data']}\n\n"
                if status in ('done', 'failed'):
                    return
                if on_vercel() and monotonic() - started > 240:
                    return
                try:
                    await asyncio.wait_for(wake.wait(), timeout=2 if on_vercel() else 15)
                except TimeoutError:
                    if monotonic() - last_heartbeat >= 15:
                        last_heartbeat = monotonic()
                        yield ': heartbeat\n\n'
        finally:
            SUBSCRIBERS[campaign_id].discard(wake)
            if not SUBSCRIBERS[campaign_id]:
                del SUBSCRIBERS[campaign_id]
    return StreamingResponse(stream(), media_type='text/event-stream', headers={'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no'})

@app.get('/api/campaigns/{campaign_id}/competitors')
async def competitors(campaign_id: str):
    with store.db() as c:
        require_campaign(c, campaign_id)
        return [json.loads(r[0]) for r in c.execute('SELECT data FROM competitors WHERE campaign_id=?', (campaign_id,))]

@app.get('/api/campaigns/{campaign_id}/prospects')
async def prospects(campaign_id: str, competitor: str | None = None, min_score: int = 0):
    with store.db() as c:
        require_campaign(c, campaign_id)
        items = [json.loads(r[0]) for r in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,))]
    return [p for p in items if (not competitor or p['competitor_used'] == competitor) and p['intent_score'] >= min_score]

@app.get('/api/campaigns/{campaign_id}/outreach')
async def outreach(campaign_id: str):
    with store.db() as c:
        require_campaign(c, campaign_id)
    return []  # Outreach is deferred.

def settle_topup(c, link, purchase_id):
    if c.execute('SELECT 1 FROM settled_checkouts WHERE checkout_id=?', (link['id'],)).fetchone():
        return []
    inserted = c.execute('INSERT OR IGNORE INTO purchases VALUES(?,?)', (purchase_id, store.now())).rowcount
    c.execute('INSERT OR IGNORE INTO settled_checkouts VALUES(?,?,?)', (link['id'], purchase_id, store.now()))
    if not inserted:
        return []
    store.ledger(c, 'topup', link['credits'], f'topup:{purchase_id}', link['campaign_id'], action='topup', ref_id=purchase_id)
    return [link['campaign_id']] if link['campaign_id'] else [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'")]

async def reconcile_test_checkouts():
    if os.getenv('CREEM_TEST_MODE') != 'true':
        return
    with store.db() as c:
        pending = [dict(r) for r in c.execute("SELECT cl.* FROM checkout_links cl LEFT JOIN settled_checkouts sc ON sc.checkout_id=cl.id WHERE cl.kind='topup' AND sc.checkout_id IS NULL")]
    for link in pending:
        try:
            checkout_data = await providers.creem_get_checkout(link['id'])
        except providers.ProviderError:
            # The wallet stays readable; the checkout is checked again on the next poll.
            log.warning('Could not reconcile Creem checkout %s', link['id'], exc_info=True)
            continue
        if checkout_data.get('status') != 'completed' or checkout_data.get('mode') != 'test':
            continue
        order = checkout_data.get('order') or {}
        purchase_id = order.get('id') if isinstance(order, dict) else order
        with store.db() as c:
            targets = settle_topup(c, link, purchase_id or link['id'])
        for campaign_id in targets:
            emit(campaign_id, 'prospects', 'paid', 'Top-up paid', 'creem', event_type='paid')
            if on_vercel():
                await schedule_run(campaign_id, f'resume:{purchase_id or link["id"]}')

@app.get('/api/wallet')
async def wallet():
    await reconcile_test_checkouts()
    with store.db() as c:
        entries = [dict(r) for r in c.execute('SELECT * FROM ledger ORDER BY created_at DESC')]
        current = store.balance(c)
        paused = [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'")] if on_vercel() and current >= RUN_CREDITS else []
    for campaign_id in paused:
        await schedule_run(campaign_id, f'balance:{current}')
    return {'balance': current, 'packs': PACKS, 'ledger': [{'id': e['id'], 'ts': e['created_at'], 'action': e['action'], 'credits': -e['amount'] if e['kind']=='charge' else e['amount'], 'kind': 'debit' if e['kind']=='charge' else e['kind'], 'campaign_id': e['campaign_id'], 'prospect_id': e['prospect_id']} for e in entries]}

@app.get('/api/pricing')
async def pricing():
    return PRICES

@app.post('/api/wallet/topup')
async def topup(body: TopupInput):
    pack = next((p for p in PACKS if p['id']==body.pack_id), None)
    if not pack:
        raise HTTPException(404, detail={'error': 'not_found', 'message': 'Unknown pack'})
    return {'checkout_url': await checkout(pack['credits'])}

@app.post('/api/webhooks/creem')
async def creem_webhook(request: Request):
    raw = await request.body()
    secret = os.getenv('CREEM_WEBHOOK_SECRET', '')
    signature = request.headers.get('creem-signature', '')
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    if not secret or not hmac.compare_digest(signature, expected):
        raise HTTPException(401, detail={'error': 'invalid_signature'})
    try:
        event = json.loads(raw)
        event_id, event_type, obj = event['id'], event['eventType'], event['object']
    except (ValueError, KeyError, TypeError):
        raise HTTPException(400, detail={'error': 'invalid_event'})
    with store.db() as c:
        if c.execute('SELECT 1 FROM processed_webhooks WHERE event_id=?', (event_id,)).fetchone():
            return {'ok': True}
        emit_paid_after = []
        if event_type == 'checkout.completed':
            checkout_id = obj.get('id')
            link = c.execute("SELECT * FROM checkout_links WHERE id=? AND kind='topup'", (checkout_id,)).fetchone() if checkout_id else None
            if not link:
                raise HTTPException(404, detail={'error': 'unknown_checkout', 'message': 'Top-up checkout not found'})
            order = obj.get('order') or {}
            purchase_id = order.get('id') if isinstance(order, dict) else order
            purchase_id = purchase_id or checkout_id
            emit_paid_after = settle_topup(c, link, purchase_id)
        c.execute('INSERT INTO processed_webhooks VALUES(?,?)', (event_id, store.now()))
    for campaign_id in emit_paid_after:
        emit(campaign_id, 'prospects', 'paid', 'Top-up paid', 'creem', event_type='paid')
        if on_vercel():
            await schedule_run(campaign_id, f'webhook:{event_id}')
    return {'ok': True}
