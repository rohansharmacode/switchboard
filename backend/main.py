import asyncio
import contextvars
import hashlib
import hmac
import json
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
from pydantic import BaseModel, HttpUrl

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
SUBSCRIBERS: dict[str, set[asyncio.Event]] = {}

class RunPaused(Exception):
    pass

def on_vercel():
    return os.getenv('VERCEL') == '1'

def run_token(campaign_id):
    """HMAC that lets only this backend start a run through the internal endpoint."""
    secret = os.getenv('RUN_SECRET') or os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or os.getenv('CREEM_API_KEY') or ''
    return hmac.new(secret.encode(), campaign_id.encode(), hashlib.sha256).hexdigest()

def self_base_url():
    origins = [o.strip() for o in os.getenv('FRONTEND_ORIGINS', '').split(',') if o.strip()]
    if origins:
        return origins[0].rstrip('/')
    host = os.getenv('VERCEL_PROJECT_PRODUCTION_URL') or os.getenv('VERCEL_URL')
    return f'https://{host}' if host else ''

# On a preview deployment the run must start on that same deployment, which sits behind
# Vercel login: call it back on the host the person is using, with their own cookie.
PREVIEW_CALLER = contextvars.ContextVar('switchboard_preview_caller', default=None)

async def schedule_run(campaign_id, reason='start'):
    if on_vercel():
        # The deployment registers no queue consumer, so start the run with a direct call to
        # this backend. That request runs the campaign to completion (maxDuration 300 s);
        # we only wait long enough for it to be accepted.
        import httpx
        base, headers = self_base_url(), {'X-Run-Token': run_token(campaign_id)}
        caller = PREVIEW_CALLER.get()
        if caller:
            base = caller['base']
            if caller.get('cookie'):
                headers['Cookie'] = caller['cookie']
        url = f'{base}/api/internal/run/{campaign_id}'
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(3, connect=5)) as client:
                await client.post(url, headers=headers)
        except httpx.TimeoutException:
            pass  # expected: the run keeps going in its own request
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

@app.middleware('http')
async def remember_preview_caller(request: Request, call_next):
    host = request.headers.get('x-forwarded-host') or request.headers.get('host')
    if on_vercel() and os.getenv('VERCEL_ENV') == 'preview' and host:
        PREVIEW_CALLER.set({'base': f'https://{host}', 'cookie': request.headers.get('cookie')})
    return await call_next(request)
origins = [s.strip() for s in os.getenv('FRONTEND_ORIGINS', 'http://localhost:3000').split(',') if s.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=['GET','POST','PATCH'], allow_headers=['*'])

class CampaignInput(BaseModel):
    product_url: HttpUrl
    region: str | None = None
    icp: str | None = None
    preset: str | None = None

class TopupInput(BaseModel):
    pack_id: str

def require_campaign(c, campaign_id):
    row = c.execute('SELECT * FROM campaigns WHERE id=?', (campaign_id,)).fetchone()
    if not row:
        raise HTTPException(404, detail={'error': 'not_found', 'message': f'Campaign {campaign_id} not found'})
    return row

@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse(exc.detail if isinstance(exc.detail, dict) else {'error': 'request_failed', 'message': str(exc.detail)}, status_code=exc.status_code)

@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse({'error': 'validation_error', 'message': 'Invalid request body or query parameters'}, status_code=422)

@app.exception_handler(Exception)
async def unexpected_error(request, exc):
    return JSONResponse({'error': 'internal_error', 'message': 'An unexpected error occurred'}, status_code=500)

async def checkout(credits, campaign_id=None, account_id=None):
    product_id = os.getenv('CREEM_TOPUP_PRODUCT_ID')
    if not product_id:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'Creem top-up product is required'})
    request_id = store.uid('req')
    try:
        result = await providers.creem_checkout(product_id, request_id, {'kind': 'topup', 'campaign_id': campaign_id or ''})
    except providers.ProviderError as exc:
        raise HTTPException(502, detail={'error': 'provider_error', 'message': str(exc)}) from exc
    with store.db() as c:
        account_id = account_id or store.account_for(c, campaign_id)
        c.execute('INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)', (result['id'], 'topup', campaign_id, None, account_id, credits, result['checkout_url']))
    return result['checkout_url']

async def payment(required, campaign_id=None, account_id=None):
    with store.db() as c:
        account_id = account_id or store.account_for(c, campaign_id)
        current = store.balance(c, account_id)
    url = await checkout(PACKS[0]['credits'], campaign_id=campaign_id, account_id=account_id)
    return {'error': 'payment_required', 'balance': current, 'required': required, 'checkout_url': url, 'packs': PACKS}

def emit(campaign_id, stage, step, message, source='system', delta=0, payment_data=None, event_type=None):
    with store.db() as c:
        counts = store.counters(c, campaign_id)
        if step in ('search', 'fetch', 'timemachine_snapshot', 'evidence_search'):
            counts['keenable_calls'] += 1
        if step in ('builtwith_lookup', 'builtwith_change_lookup', 'builtwith_cache_hit', 'builtwith_change_cache_hit'):
            counts['builtwith_lookups'] += 1
        data = {'id': store.uid('evt'), 'ts': store.now(), 'stage': stage, 'step': step, 'message': message, 'source': source, 'credits_delta': delta, 'counters': counts}
        if source == 'llm' and step == 'llm_step':
            meta = providers.take_llm_meta()
            if meta:
                data['llm'] = meta
                counts['llm_calls'] = counts.get('llm_calls', 0) + 1
                counts['llm_cost_usd'] = round(counts.get('llm_cost_usd', 0) + meta['cost_usd'], 8)
        if payment_data:
            data['payment'] = payment_data
            data['checkout_url'] = payment_data['checkout_url']
            data['reason'] = 'insufficient_credits'
        store.publish(c, campaign_id, event_type or step, data)
    for subscriber in SUBSCRIBERS.get(campaign_id, set()):
        subscriber.set()
    return data

async def ensure_balance(campaign_id, required):
    while True:
        with store.db() as c:
            if store.balance(c, store.account_for(c, campaign_id)) >= required:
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
                if store.balance(c, store.account_for(c, campaign_id)) >= required:
                    break

async def charge_with(campaign_id, required, key, apply):
    """Check funds and write a charge in the same wallet-locked transaction."""
    while True:
        with store.db() as c:
            store.lock_wallet(c)
            if c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (key,)).fetchone():
                c.execute("UPDATE campaigns SET status='running' WHERE id=? AND status='paused_payment'", (campaign_id,))
                return False
            if store.balance(c, store.account_for(c, campaign_id)) >= required:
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

async def run(campaign_id):
    try:
        with store.db() as c:
            campaign = require_campaign(c, campaign_id)
            if c.execute("SELECT 1 FROM stream_events WHERE campaign_id=? AND event='done'", (campaign_id,)).fetchone():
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
        emit(campaign_id, 'competitors', 'search', 'Searched competitor pricing pages', 'keenable')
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
            # The searches are independent, so run them together; events keep their order.
            results = await asyncio.gather(*(providers.keenable_search(f'{name} official pricing') for name in names))
            for name, result in zip(names, results):
                emit(campaign_id, 'competitors', 'search', f'Searched official pricing for {name}', 'keenable')
                emit(campaign_id, 'competitors', 'counters', 'Integration counters updated')
                hits = pricing_candidates(result.get('results', []) if isinstance(result, dict) else [])
                # Each named competitor gets one slot: its own site's pricing page if found.
                key = re.sub(r'[^a-z0-9]', '', name.lower())
                own = [h for h in hits if key and key in re.sub(r'[^a-z0-9]', '', urlparse(h.get('url', '')).hostname or '')]
                targeted.extend((own or hits)[:1])
            candidates = pricing_candidates(targeted)
            selected = await providers.select_competitors(product_url, candidates) if candidates else []
        emit(campaign_id, 'competitors', 'llm_step', 'Selected direct competitors from pricing results', 'llm')
        candidates = [candidates[i] for i in selected[:max_competitors()]]
        if not candidates:
            raise providers.ProviderError('No direct competitor pricing page was verified')
        # Start every competitor's lookups at once; the loop below still reports them in order.
        prefetch = {}
        for result in candidates:
            url = result.get('url') or result.get('link')
            host = urlparse(url).hostname if url else None
            if host and url not in prefetch:
                prefetch[url] = (
                    asyncio.ensure_future(asyncio.gather(
                        providers.keenable_fetch(url),
                        pricing_history(url),
                    )),
                    asyncio.ensure_future(providers.builtwith_list(host.split('.')[0].title())),
                )
        try:
            await competitor_loop(campaign_id, candidates, prefetch)
        finally:
            for pages, listing in prefetch.values():
                pages.cancel()
                listing.cancel()
        with store.db() as c:
            c.execute("UPDATE campaigns SET status='done' WHERE id=?", (campaign_id,))
        emit(campaign_id, 'done', 'done', 'Campaign complete', event_type='done')
    except RunPaused:
        return
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        await run_failed(campaign_id, exc)

def history_as_of():
    days = int(os.getenv('KEENABLE_HISTORY_DAYS', '365'))
    return (datetime.now(timezone.utc) - timedelta(days=days)).strftime('%Y-%m-%dT00:00:00Z')

async def pricing_history(url):
    """The pricing page as captured about 90 days ago: Time Machine first, dated search as fallback."""
    try:
        page = first_result(await providers.keenable_history(url, history_as_of()))
        if isinstance(page, dict) and page.get('status', 'ok') == 'ok' and page.get('content') and capture(page):
            return page
    except providers.ProviderError:
        pass
    found = first_result(await providers.keenable_search(url, query_time=os.getenv('KEENABLE_QUERY_TIME', '2026-01-01')))
    if isinstance(found, dict) and found.get('url', '').rstrip('/') == url.rstrip('/'):
        return found
    return None

def plain_summary(text, limit=200):
    """Pricing page text without markdown, cut at a word."""
    text = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', str(text or ''))
    text = re.sub(r'[#*_`>|]+', ' ', text)
    text = re.sub(r'\s+', ' ', text).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(' ', 1)[0].rstrip(',.;:') + '…'

async def competitor_loop(campaign_id, candidates, prefetch):
    for result in candidates:
        pricing_url = result.get('url') or result.get('link')
        if not pricing_url or not urlparse(pricing_url).hostname:
            raise providers.ProviderError('Keenable result has no pricing URL')
        competitor_domain = urlparse(pricing_url).hostname
        name = competitor_domain.split('.')[0].title()
        current_response, historical = await prefetch[pricing_url][0]
        current = first_result(current_response)
        if not current or current.get('error'):
            raise providers.ProviderError('Keenable could not fetch the pricing page')
        emit(campaign_id, 'triggers', 'fetch', f'Fetched {pricing_url}', 'keenable')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        emit(campaign_id, 'triggers', 'timemachine_snapshot', f'Time Machine: {pricing_url} as of {capture(historical)[:10]}' if capture(historical) else f'Time Machine: no earlier capture of {pricing_url}', 'keenable')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        before_at = capture(historical)
        after_at = capture(current) or store.now()  # live fetch time is a real acquisition time
        before_text = (historical.get('content') or historical.get('snippet')) if isinstance(historical, dict) else None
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
        competitor = {'name': name, 'domain': competitor_domain, 'pricing_summary': plain_summary(after_text), 'triggers': triggers, 'history_available': bool(before_at)}
        with store.db() as c:
            existing = next((r for r in c.execute('SELECT data FROM competitors WHERE campaign_id=?', (campaign_id,)) if json.loads(r['data']).get('domain') == competitor_domain), None)
            if existing:
                competitor = json.loads(existing['data'])
                triggers = competitor['triggers']
            else:
                c.execute('INSERT INTO competitors VALUES(?,?,?)', (store.uid('com'), campaign_id, json.dumps(competitor)))
        try:
            listing = await prefetch[pricing_url][1]
        except providers.ProviderError:
            # One competitor without BuiltWith data must not fail the whole run.
            emit(campaign_id, 'prospects', 'builtwith_unavailable', f'BuiltWith has no install list for {name}', 'builtwith', event_type='step')
            continue
        list_cached = listing.get('_switchboard_cache_hit', False)
        emit(campaign_id, 'prospects', 'builtwith_cache_hit' if list_cached else 'builtwith_lookup', f'Looked up {name} installations', 'builtwith', event_type='step' if list_cached else None)
        emit(campaign_id, 'prospects', 'counters', 'Integration counters updated')
        records = listing.get('Results') or []
        if isinstance(records, dict):
            records = records.get('R11') or records.get('R9') or []
        # Start the evidence searches for the leads we will likely keep, all at once.
        likely = [i['D'] for i in records[:10] if isinstance(i, dict) and i.get('D') and i.get('FD') and i.get('LD')][:max_leads()]
        evidence_tasks = {d: asyncio.ensure_future(providers.keenable_search(f'{d} {name} alternative complaint')) for d in likely}
        try:
            for item in records[:10]:
                with store.db() as c:
                    if c.execute('SELECT COUNT(*) FROM prospects WHERE campaign_id=?', (campaign_id,)).fetchone()[0] >= max_leads():
                        break
                if not isinstance(item, dict) or not item.get('D'):
                    continue
                domain = item['D']
                if not item.get('FD') or not item.get('LD'):
                    continue
                prospect_id = 'pro_' + uuid.uuid5(uuid.NAMESPACE_URL, campaign_id + ':' + domain).hex[:16]
                with store.db() as c:
                    if c.execute('SELECT 1 FROM prospects WHERE id=?', (prospect_id,)).fetchone():
                        continue
                first = datetime.fromtimestamp(int(item.get('FD') or 0), timezone.utc).date().isoformat()
                last = datetime.fromtimestamp(int(item.get('LD') or 0), timezone.utc).date().isoformat()
                evidence = {'id': store.uid('evd'), 'kind': 'other', 'source': 'builtwith', 'quote': None, 'url': f'https://builtwith.com/{domain}', 'acquired_at': datetime.fromtimestamp(int(item.get('LD') or 0), timezone.utc).isoformat().replace('+00:00', 'Z')}
                age_days = (datetime.now(timezone.utc).date() - datetime.fromisoformat(last).date()).days
                recent = 0 <= age_days <= int(os.getenv('TECH_RECENCY_DAYS', '90'))
                task = evidence_tasks.pop(domain, None)
                evidence_search = await task if task else await providers.keenable_search(f'{domain} {name} alternative complaint')
                emit(campaign_id, 'evidence', 'evidence_search', f'Searched evidence for {domain}', 'keenable')
                emit(campaign_id, 'evidence', 'counters', 'Integration counters updated')
                found = first_result(evidence_search)
                if isinstance(found, dict) and found.get('url') and found.get('snippet') and capture(found):
                    evidence2 = {'id': store.uid('evd'), 'kind': 'other', 'source': 'keenable', 'quote': found['snippet'], 'url': found['url'], 'acquired_at': capture(found)}
                    evidence_items = [evidence, evidence2]
                else:
                    evidence_items = [evidence]
                prospect = {'id': prospect_id, 'company': domain.split('.')[0].title(), 'domain': domain, 'competitor_used': competitor_domain, 'trigger_id': triggers[0]['id'] if triggers else None, 'tech': [{'name': name, 'first_seen': first, 'last_seen': last}], 'intent_score': 60 if recent else 20, 'evidence': evidence_items, 'status': 'qualified' if recent else 'unqualified', 'qualified': recent, 'disqualify_reason': None if recent else 'Technology detection is stale', 'credits_refunded': 0 if recent else LEAD_CREDITS}
                def record_lead(c):
                    store.ledger(c, 'charge', LEAD_CREDITS, f'charge:{prospect_id}', campaign_id, prospect_id, 'lead')
                    if not recent:
                        store.ledger(c, 'refund', LEAD_CREDITS, f'refund:{prospect_id}', campaign_id, prospect_id, 'lead_refund')
                    c.execute('INSERT OR IGNORE INTO prospects VALUES(?,?,?)', (prospect_id, campaign_id, json.dumps(prospect)))
                await charge_with(campaign_id, LEAD_CREDITS, f'charge:{prospect_id}', record_lead)
                emit(campaign_id, 'prospects', 'prospect', f'Qualified {domain}' if recent else f'Refunded {domain}', 'builtwith', 0 if not recent else -LEAD_CREDITS, event_type='prospect')
                emit(campaign_id, 'prospects', 'counters', 'Credit ledger updated')
        finally:
            for task in evidence_tasks.values():
                task.cancel()

async def run_failed(campaign_id, exc):
    with store.db() as c:
        charged = c.execute('SELECT 1 FROM ledger WHERE idempotency_key=?', (f'charge:run:{campaign_id}',)).fetchone()
        if charged:
            store.ledger(c, 'refund', RUN_CREDITS, f'refund:run:{campaign_id}', campaign_id, action='run_refund')
        c.execute("UPDATE campaigns SET status='failed' WHERE id=?", (campaign_id,))
    if charged:
        emit(campaign_id, 'done', 'counters', 'Failed run credits refunded', 'system', RUN_CREDITS)
    emit(campaign_id, 'done', 'error', str(exc), event_type='error')

@app.post('/api/campaigns/estimate')
async def estimate(body: CampaignInput):
    return {'credits_min': RUN_CREDITS, 'credits_max': RUN_CREDITS + max_leads() * LEAD_CREDITS, 'basis': f'one run plus up to {max_leads()} leads; unqualified leads are refunded'}

@app.post('/api/campaigns', status_code=201)
async def create_campaign(body: CampaignInput):
    return await start_campaign(body, store.DEMO_ACCOUNT)

async def start_campaign(body: CampaignInput, account_id):
    missing = [key for key in ('KEENABLE_API_KEY', 'BUILTWITH_API_KEY') if not os.getenv(key)]
    if not providers.llm_configured():
        missing.append('VERDA_API_KEY')
    if missing:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'Missing provider configuration: ' + ', '.join(missing)})
    with store.db() as c:
        enough = store.balance(c, account_id) >= RUN_CREDITS
    if not enough:
        return JSONResponse(await payment(RUN_CREDITS, account_id=account_id), status_code=402)
    campaign_id = store.uid('cmp')
    domain = urlparse(str(body.product_url)).hostname or ''
    with store.db() as c:
        c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', (campaign_id, domain.split('.')[0].title(), str(body.product_url), body.region, body.icp, 'running', store.now()))
        if account_id != store.DEMO_ACCOUNT:
            c.execute('INSERT INTO campaign_accounts VALUES(?,?)', (campaign_id, account_id))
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

@app.post('/api/internal/run/{campaign_id}')
async def internal_run(campaign_id: str, request: Request):
    if not hmac.compare_digest(request.headers.get('X-Run-Token', ''), run_token(campaign_id)):
        raise HTTPException(403, detail={'error': 'forbidden', 'message': 'Invalid run token'})
    with store.db() as c:
        require_campaign(c, campaign_id)
    token = store.claim_run(campaign_id)
    if not token:
        return {'status': 'already_running'}
    try:
        await run(campaign_id)
    finally:
        store.release_run(campaign_id, token)
    return {'status': 'finished'}

@app.get('/api/campaigns/{campaign_id}')
async def get_campaign(campaign_id: str):
    response = campaign_response(campaign_id)
    # Recover a run that never started or whose function was stopped: no live lease, still running.
    if on_vercel() and response['status'] == 'running' and not store.lease_active(campaign_id):
        await schedule_run(campaign_id, 'recover')
    return response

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
                    rows = c.execute('SELECT seq,event,data FROM stream_events WHERE campaign_id=? AND seq>? ORDER BY seq', (campaign_id, seq)).fetchall()
                    status = require_campaign(c, campaign_id)['status']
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
    store.ledger(c, 'topup', link['credits'], f'topup:{purchase_id}', link['campaign_id'], action='topup', ref_id=purchase_id, account_id=link['account_id'])
    if link['campaign_id']:
        return [link['campaign_id']]
    return [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'") if store.account_for(c, r[0]) == link['account_id']]

async def reconcile_test_checkouts():
    if os.getenv('CREEM_TEST_MODE') != 'true':
        return
    with store.db() as c:
        pending = [dict(r) for r in c.execute("SELECT cl.* FROM checkout_links cl LEFT JOIN settled_checkouts sc ON sc.checkout_id=cl.id WHERE cl.kind='topup' AND sc.checkout_id IS NULL")]
    for link in pending:
        try:
            checkout_data = await providers.creem_get_checkout(link['id'])
        except providers.ProviderError as exc:
            raise HTTPException(502, detail={'error': 'provider_error', 'message': str(exc)}) from exc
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
        entries = [dict(r) for r in c.execute('SELECT * FROM ledger WHERE account_id=? ORDER BY created_at DESC', (store.DEMO_ACCOUNT,))]
        current = store.balance(c)
        paused = [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'") if store.account_for(c, r[0]) == store.DEMO_ACCOUNT] if on_vercel() and current >= RUN_CREDITS else []
    for campaign_id in paused:
        await schedule_run(campaign_id, f'balance:{current}')
    return {'balance': current, 'packs': PACKS, 'ledger': [ledger_entry(e) for e in entries]}

def ledger_entry(e):
    return {'id': e['id'], 'ts': e['created_at'], 'action': e['action'], 'credits': -e['amount'] if e['kind']=='charge' else e['amount'], 'kind': 'debit' if e['kind']=='charge' else e['kind'], 'campaign_id': e['campaign_id'], 'prospect_id': e['prospect_id']}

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

if __package__:
    from . import agents  # noqa: E402,F401  Registers the /api/agent/v1 routes.
else:
    import agents  # noqa: E402,F401
