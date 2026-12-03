import asyncio
import hashlib
import hmac
import json
import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, HttpUrl

from . import providers, store

PACKS = [{'id': 'pack_500', 'credits': 500, 'price': {'amount': 900, 'currency': 'EUR'}}]
PRICES = [{'action': 'keenable_search', 'label': 'Web search', 'credits': 1}, {'action': 'lead', 'label': 'Qualified lead', 'credits': 40}]
RUNS = {}
SUBSCRIBERS: dict[str, set[asyncio.Event]] = {}

@asynccontextmanager
async def lifespan(app):
    store.init()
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
    region: str | None = None
    icp: str | None = None
    preset: str | None = None

class TopupInput(BaseModel):
    pack_id: str

class DraftPatch(BaseModel):
    subject: str
    body: str

class SimulateInput(BaseModel):
    checkout_id: str

def require_campaign(c, campaign_id):
    row = c.execute('SELECT * FROM campaigns WHERE id=?', (campaign_id,)).fetchone()
    if not row:
        raise HTTPException(404, detail={'error': 'not_found', 'message': f'Campaign {campaign_id} not found'})
    return row

@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse(exc.detail if isinstance(exc.detail, dict) else {'error': 'request_failed', 'message': str(exc.detail)}, status_code=exc.status_code)

async def checkout(kind, credits, campaign_id=None, prospect_id=None, product_id=None, discount_code=None):
    product_id = product_id or os.getenv('CREEM_TOPUP_PRODUCT_ID')
    if not product_id:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'CREEM_TOPUP_PRODUCT_ID is missing'})
    request_id = store.uid('req')
    try:
        result = await providers.creem_checkout(product_id, request_id, {'kind': kind, 'campaign_id': campaign_id or '', 'prospect_id': prospect_id or ''}, discount_code=discount_code)
    except providers.ProviderError as exc:
        raise HTTPException(502, detail={'error': 'provider_error', 'message': str(exc)}) from exc
    with store.db() as c:
        c.execute('INSERT INTO checkout_links VALUES(?,?,?,?,?,?,?)', (result['id'], kind, campaign_id, prospect_id, 'demo', credits, result['checkout_url']))
    return result['checkout_url']

async def payment(required, campaign_id=None):
    with store.db() as c:
        current = store.balance(c)
    url = await checkout('topup', PACKS[0]['credits'], campaign_id=campaign_id)
    return {'error': 'payment_required', 'balance': current, 'required': required, 'checkout_url': url, 'packs': PACKS}

def emit(campaign_id, stage, step, message, source='system', delta=0, payment_data=None, event_type=None, simulated=False):
    with store.db() as c:
        counts = store.counters(c, campaign_id)
        if step in ('search', 'fetch', 'timemachine_snapshot', 'evidence_search'):
            counts['keenable_calls'] += 1
        if step in ('builtwith_lookup', 'builtwith_change_lookup'):
            counts['builtwith_lookups'] += 1
        data = {'id': store.uid('evt'), 'ts': store.now(), 'stage': stage, 'step': step, 'message': message, 'source': source, 'credits_delta': delta, 'counters': counts}
        if payment_data:
            data['payment'] = payment_data
        if simulated:
            data['simulated'] = True
        store.publish(c, campaign_id, event_type or step, data)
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
        # Poll durable balance so a webhook in another worker can resume this run.
        while True:
            await asyncio.sleep(2)
            with store.db() as c:
                if store.balance(c) >= required:
                    break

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
        await ensure_balance(campaign_id, 1)
        domain = urlparse(product_url).hostname or ''
        search = await providers.keenable_search(f'{domain} competitors pricing')
        emit(campaign_id, 'competitors', 'search', 'Searched competitor pricing pages', 'keenable')
        emit(campaign_id, 'competitors', 'counters', 'Integration counters updated')
        search_results = search.get('results', []) if isinstance(search, dict) else []
        result = next((r for r in search_results if isinstance(r, dict) and urlparse(r.get('url', '')).hostname not in (None, domain) and 'pricing' in r.get('url', '').lower()), None)
        if not result or not isinstance(result, dict):
            raise providers.ProviderError('Keenable returned no competitor result')
        pricing_url = result.get('url') or result.get('link')
        if not pricing_url or not urlparse(pricing_url).hostname:
            raise providers.ProviderError('Keenable result has no pricing URL')
        competitor_domain = urlparse(pricing_url).hostname
        name = competitor_domain.split('.')[0].title()
        current_response = await providers.keenable_fetch(pricing_url)
        current = first_result(current_response)
        if not current or current.get('error'):
            raise providers.ProviderError('Keenable could not fetch the pricing page')
        emit(campaign_id, 'triggers', 'fetch', f'Fetched {pricing_url}', 'keenable')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        prior = await providers.keenable_search(pricing_url, query_time=os.getenv('KEENABLE_QUERY_TIME', '2026-01-01'))
        emit(campaign_id, 'triggers', 'timemachine_snapshot', f'Searched historical snapshot of {pricing_url}', 'keenable')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
        historical = first_result(prior)
        if isinstance(historical, dict) and historical.get('url', '').rstrip('/') != pricing_url.rstrip('/'):
            historical = None
        before_at = capture(historical)
        after_at = capture(current) or store.now()  # live fetch time is a real acquisition time
        before_text = (historical.get('content') or historical.get('snippet')) if isinstance(historical, dict) else None
        after_text = current.get('content') or current.get('text') if isinstance(current, dict) else None
        triggers = []
        if before_text and after_text and before_at and before_text != after_text:
            import re
            old_prices = re.findall(r'[$€£]\s*\d+(?:[.,]\d+)?', str(before_text))
            new_prices = re.findall(r'[$€£]\s*\d+(?:[.,]\d+)?', str(after_text))
            if old_prices and new_prices and old_prices != new_prices:
                trigger = {'id': store.uid('trg'), 'type': 'price_change', 'magnitude_text': f'{old_prices[0]} → {new_prices[0]}', 'effective_date': None, 'before_quote': old_prices[0], 'after_quote': new_prices[0], 'before_acquired_at': before_at, 'after_acquired_at': after_at, 'source_url': pricing_url, 'before_snapshot_url': historical.get('url'), 'after_snapshot_url': pricing_url}
                triggers.append(trigger)
                emit(campaign_id, 'triggers', 'trigger', trigger['magnitude_text'], 'keenable', event_type='trigger')
        changes = await providers.builtwith_changes(competitor_domain)
        emit(campaign_id, 'triggers', 'builtwith_change_lookup', f'Checked technology changes for {competitor_domain}', 'builtwith')
        emit(campaign_id, 'triggers', 'counters', 'Integration counters updated')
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
        with store.db() as c:
            if not c.execute("SELECT 1 FROM competitors WHERE campaign_id=? AND json_extract(data, '$.domain')=?", (campaign_id, competitor_domain)).fetchone():
                c.execute('INSERT INTO competitors VALUES(?,?,?)', (store.uid('com'), campaign_id, json.dumps(competitor)))
        listing = await providers.builtwith_list(name)
        emit(campaign_id, 'prospects', 'builtwith_lookup', f'Looked up {name} installations', 'builtwith')
        emit(campaign_id, 'prospects', 'counters', 'Integration counters updated')
        records = listing.get('Results') or []
        if isinstance(records, dict):
            records = records.get('R11') or records.get('R9') or []
        for item in records[:10]:
            if not isinstance(item, dict) or not item.get('D'):
                continue
            domain = item['D']
            prospect_id = 'pro_' + uuid.uuid5(uuid.NAMESPACE_URL, campaign_id + ':' + domain).hex[:16]
            with store.db() as c:
                if c.execute('SELECT 1 FROM prospects WHERE id=?', (prospect_id,)).fetchone():
                    continue
            first = datetime.fromtimestamp(int(item.get('FD') or 0), timezone.utc).date().isoformat()
            last = datetime.fromtimestamp(int(item.get('LD') or 0), timezone.utc).date().isoformat()
            evidence = {'id': store.uid('evd'), 'kind': 'other', 'source': 'builtwith', 'quote': None, 'url': f'https://builtwith.com/{domain}', 'acquired_at': datetime.fromtimestamp(int(item.get('LD') or 0), timezone.utc).isoformat().replace('+00:00', 'Z')}
            recent = (datetime.now(timezone.utc).date() - datetime.fromisoformat(last).date()).days <= int(os.getenv('TECH_RECENCY_DAYS', '90'))
            evidence_search = await providers.keenable_search(f'{domain} {name} alternative complaint')
            emit(campaign_id, 'evidence', 'evidence_search', f'Searched evidence for {domain}', 'keenable')
            emit(campaign_id, 'evidence', 'counters', 'Integration counters updated')
            found = first_result(evidence_search)
            if isinstance(found, dict) and found.get('url') and found.get('snippet') and capture(found):
                evidence2 = {'id': store.uid('evd'), 'kind': 'other', 'source': 'keenable', 'quote': found['snippet'], 'url': found['url'], 'acquired_at': capture(found)}
                evidence_items = [evidence, evidence2]
            else:
                evidence_items = [evidence]
            prospect = {'id': prospect_id, 'company': domain.split('.')[0].title(), 'domain': domain, 'competitor_used': competitor_domain, 'trigger_id': triggers[0]['id'] if triggers else None, 'tech': [{'name': name, 'first_seen': first, 'last_seen': last}], 'intent_score': 60 if recent else 20, 'evidence': evidence_items, 'status': 'qualified' if recent else 'unqualified', 'qualified': recent, 'disqualify_reason': None if recent else 'Technology detection is stale', 'credits_refunded': 0 if recent else 40}
            await ensure_balance(campaign_id, 40)
            with store.db() as c:
                store.ledger(c, 'charge', 40, f'charge:{prospect_id}', campaign_id, prospect_id, 'lead')
                if not recent:
                    store.ledger(c, 'refund', 40, f'refund:{prospect_id}', campaign_id, prospect_id, 'lead_refund')
                c.execute('INSERT OR IGNORE INTO prospects VALUES(?,?,?)', (prospect_id, campaign_id, json.dumps(prospect)))
                if recent:
                    draft = make_draft(prospect)
                    c.execute('INSERT OR IGNORE INTO drafts VALUES(?,?,?)', (draft['id'], campaign_id, json.dumps(draft)))
            emit(campaign_id, 'prospects', 'prospect', f'Qualified {domain}' if recent else f'Refunded {domain}', 'builtwith', 0 if not recent else -40, event_type='prospect')
            emit(campaign_id, 'prospects', 'counters', 'Credit ledger updated')
            if recent and os.getenv('CREEM_OFFER_PRODUCT_ID'):
                await create_offer(prospect_id)
        with store.db() as c:
            c.execute("UPDATE campaigns SET status='done' WHERE id=?", (campaign_id,))
        emit(campaign_id, 'done', 'done', 'Campaign complete', event_type='done')
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        with store.db() as c:
            c.execute("UPDATE campaigns SET status='failed' WHERE id=?", (campaign_id,))
        emit(campaign_id, 'done', 'error', str(exc), event_type='error')

@app.post('/api/campaigns/estimate')
async def estimate(body: CampaignInput):
    return {'credits_min': 41, 'credits_max': 401, 'basis': 'one search and up to ten leads at 40 credits each'}

@app.post('/api/campaigns', status_code=201)
async def create_campaign(body: CampaignInput):
    with store.db() as c:
        enough = store.balance(c) >= 1
    if not enough:
        return JSONResponse(await payment(1), status_code=402)
    campaign_id = store.uid('cmp')
    domain = urlparse(str(body.product_url)).hostname or ''
    with store.db() as c:
        c.execute('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)', (campaign_id, domain.split('.')[0].title(), str(body.product_url), body.region, body.icp, 'running', store.now()))
    RUNS[campaign_id] = asyncio.create_task(run(campaign_id))
    return campaign_response(campaign_id)

def campaign_response(campaign_id):
    with store.db() as c:
        row = require_campaign(c, campaign_id)
        counts = store.counters(c, campaign_id)
        qualified = c.execute("SELECT COUNT(*) FROM prospects WHERE campaign_id=? AND json_extract(data,'$.qualified')=1", (campaign_id,)).fetchone()[0]
        offered = c.execute('SELECT COUNT(*) FROM offers WHERE prospect_id IN (SELECT id FROM prospects WHERE campaign_id=?)', (campaign_id,)).fetchone()[0]
    return {'id': row['id'], 'product_name': row['product_name'], 'product_url': row['product_url'], 'status': row['status'], 'created_at': row['created_at'], 'roi': {'credits_spent': counts['credits_spent'], 'qualified_leads': qualified, 'cost_per_qualified_lead': round((counts['credits_spent']-counts['credits_refunded'])/qualified, 2) if qualified else None, 'offers_sent': offered, 'pipeline_value': None, 'pipeline_value_is_estimate': True}}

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
                try:
                    await asyncio.wait_for(wake.wait(), timeout=15)
                except TimeoutError:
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

def draft_checks(subject, body):
    return {'opt_out_link': 'reply stop' in body.lower() or 'unsubscribe' in body.lower(), 'evidence_linked': 'https://' in body or 'http://' in body, 'not_on_dnc_list': False}

def make_draft(prospect):
    evidence_url = prospect['evidence'][0]['url']
    subject = f"A switching option for {prospect['company']}"
    body = f"We noticed {prospect['company']} uses {prospect['competitor_used']} ({evidence_url}). If a change is on your roadmap, we can share an alternative. Reply STOP to opt out."
    return {'id': 'drf_' + prospect['id'][4:], 'prospect_id': prospect['id'], 'channel': 'email', 'subject': subject, 'body': body, 'checks': draft_checks(subject, body), 'status': 'pending'}

def update_draft(draft_id, status=None, patch=None):
    with store.db() as c:
        row = c.execute('SELECT data FROM drafts WHERE id=?', (draft_id,)).fetchone()
        if not row:
            raise HTTPException(404, detail={'error': 'not_found', 'message': 'Draft not found'})
        draft = json.loads(row['data'])
        if patch:
            draft['subject'] = patch.subject
            draft['body'] = patch.body
            draft['checks'] = draft_checks(patch.subject, patch.body)
        if status:
            draft['status'] = status
        c.execute('UPDATE drafts SET data=? WHERE id=?', (json.dumps(draft), draft_id))
    return draft

@app.post('/api/outreach/{draft_id}/approve')
async def approve_draft(draft_id: str):
    return update_draft(draft_id, status='approved')

@app.post('/api/outreach/{draft_id}/reject')
async def reject_draft(draft_id: str):
    return update_draft(draft_id, status='rejected')

@app.patch('/api/outreach/{draft_id}')
async def patch_draft(draft_id: str, patch: DraftPatch):
    return update_draft(draft_id, patch=patch)

@app.get('/api/campaigns/{campaign_id}/outreach')
async def outreach(campaign_id: str):
    with store.db() as c:
        require_campaign(c, campaign_id)
        return [json.loads(r[0]) for r in c.execute('SELECT data FROM drafts WHERE campaign_id=?', (campaign_id,))]

async def create_offer(prospect_id):
    with store.db() as c:
        row = c.execute('SELECT campaign_id,data FROM prospects WHERE id=?', (prospect_id,)).fetchone()
        if not row:
            raise HTTPException(404, detail={'error': 'not_found'})
        existing = c.execute('SELECT data FROM offers WHERE prospect_id=?', (prospect_id,)).fetchone()
        if existing:
            return json.loads(existing[0])
        prospect = json.loads(row['data'])
        if not prospect['qualified']:
            raise HTTPException(422, detail={'error': 'unqualified_prospect'})
        campaign_id = row['campaign_id']
    product_id = os.getenv('CREEM_OFFER_PRODUCT_ID')
    if not product_id:
        raise HTTPException(503, detail={'error': 'configuration_error', 'message': 'CREEM_OFFER_PRODUCT_ID is missing'})
    try:
        discount = await providers.creem_discount(product_id, prospect_id)
    except providers.ProviderError as exc:
        raise HTTPException(502, detail={'error': 'provider_error', 'message': str(exc)}) from exc
    url = await checkout('offer', 0, campaign_id, prospect_id, product_id, discount['code'])
    offer = {'id': store.uid('off'), 'prospect_id': prospect_id, 'trigger_id': prospect.get('trigger_id'), 'discount_code': discount['code'], 'percent_off': 40, 'months': 3, 'checkout_url': url, 'rationale': 'Switching offer based on verified competitor evidence', 'test_mode': os.getenv('CREEM_TEST_MODE') == 'true'}
    with store.db() as c:
        c.execute('INSERT INTO offers VALUES(?,?,?)', (offer['id'], prospect_id, json.dumps(offer)))
        prospect['status'] = 'offered'
        c.execute('UPDATE prospects SET data=? WHERE id=?', (json.dumps(prospect), prospect_id))
    emit(campaign_id, 'offers', 'offer', f'Created offer for {prospect["company"]}', 'creem', event_type='offer')
    return offer

@app.post('/api/prospects/{prospect_id}/offer')
async def offer_endpoint(prospect_id: str):
    return await create_offer(prospect_id)

@app.get('/api/campaigns/{campaign_id}/pipeline')
async def pipeline(campaign_id: str):
    with store.db() as c:
        require_campaign(c, campaign_id)
        prospects = [json.loads(r[0]) for r in c.execute('SELECT data FROM prospects WHERE campaign_id=?', (campaign_id,))]
        events = [json.loads(r[0]) for r in c.execute('SELECT data FROM pipeline_events WHERE campaign_id=?', (campaign_id,))]
    return {'funnel': {'prospects': len(prospects), 'qualified': sum(p['qualified'] for p in prospects), 'offered': sum(p['status'] in ('offered','won') for p in prospects), 'checkout_opened': 0, 'paid': len(events)}, 'events': events}

@app.get('/api/wallet')
async def wallet():
    with store.db() as c:
        entries = [dict(r) for r in c.execute('SELECT * FROM ledger ORDER BY created_at DESC')]
        current = store.balance(c)
    return {'balance': current, 'packs': PACKS, 'ledger': [{'id': e['id'], 'ts': e['created_at'], 'action': e['action'], 'credits': -e['amount'] if e['kind']=='charge' else e['amount'], 'kind': 'debit' if e['kind']=='charge' else e['kind'], 'campaign_id': e['campaign_id'], 'prospect_id': e['prospect_id']} for e in entries]}

@app.get('/api/pricing')
async def pricing():
    return PRICES

@app.post('/api/wallet/topup')
async def topup(body: TopupInput):
    pack = next((p for p in PACKS if p['id']==body.pack_id), None)
    if not pack:
        raise HTTPException(404, detail={'error': 'not_found', 'message': 'Unknown pack'})
    return {'checkout_url': await checkout('topup', pack['credits'])}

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
        if event_type in ('checkout.completed', 'subscription.paid'):
            checkout_id = obj.get('id') if event_type == 'checkout.completed' else (obj.get('checkout') or {}).get('id') if isinstance(obj.get('checkout'), dict) else obj.get('checkout')
            link = c.execute('SELECT * FROM checkout_links WHERE id=?', (checkout_id,)).fetchone() if checkout_id else None
            if not link:
                raise HTTPException(404, detail={'error': 'unknown_checkout', 'message': 'Checkout link not found'})
            order = obj.get('order') or {}
            purchase_id = order.get('id') if isinstance(order, dict) else order
            purchase_id = purchase_id or checkout_id
            if not c.execute('SELECT 1 FROM purchases WHERE purchase_id=?', (purchase_id,)).fetchone():
                c.execute('INSERT INTO purchases VALUES(?,?)', (purchase_id, store.now()))
                if link['kind'] == 'topup':
                    store.ledger(c, 'topup', link['credits'], f'topup:{purchase_id}', link['campaign_id'], action='topup', ref_id=purchase_id)
                    targets = [link['campaign_id']] if link['campaign_id'] else [r[0] for r in c.execute("SELECT id FROM campaigns WHERE status='paused_payment'")]
                    emit_paid_after = [(target, True) for target in targets]
                else:
                    paid = record_paid(c, link, event_id, obj, False)
                    emit_paid_after = [(paid[0], False)]
            else:
                emit_paid_after = []
        else:
            emit_paid_after = []
        c.execute('INSERT INTO processed_webhooks VALUES(?,?)', (event_id, store.now()))
    for campaign_id, is_topup in emit_paid_after:
        emit(campaign_id, 'pipeline' if not is_topup else 'prospects', 'paid', 'Top-up paid' if is_topup else 'Offer paid', 'creem', event_type='paid')
    return {'ok': True}

def record_paid(c, link, event_id, obj, simulated):
    order = obj.get('order') or {}
    amount = {'amount': order.get('amount'), 'currency': order.get('currency')} if isinstance(order, dict) and isinstance(order.get('amount'), int) and order.get('currency') else None
    offer_row = c.execute('SELECT id FROM offers WHERE prospect_id=?', (link['prospect_id'],)).fetchone()
    data = {'id': store.uid('pev'), 'ts': store.now(), 'type': 'paid', 'prospect_id': link['prospect_id'], 'offer_id': offer_row['id'] if offer_row else None, 'simulated': simulated}
    if amount:
        data['amount'] = amount
    prior_sim = c.execute('SELECT id,data FROM pipeline_events WHERE creem_event_id=?', ('sim:' + link['id'],)).fetchone() if not simulated else None
    if prior_sim:
        data['id'] = prior_sim['id']
        c.execute('UPDATE pipeline_events SET creem_event_id=?, simulated=0, data=? WHERE id=?', (event_id, json.dumps(data), data['id']))
    else:
        c.execute('INSERT INTO pipeline_events VALUES(?,?,?,?,?,?,?,?)', (data['id'], link['campaign_id'], link['prospect_id'], 'paid', event_id, int(simulated), json.dumps(data), data['ts']))
    prospect_row = c.execute('SELECT data FROM prospects WHERE id=?', (link['prospect_id'],)).fetchone()
    if prospect_row:
        prospect = json.loads(prospect_row['data'])
        prospect['status'] = 'won'
        c.execute('UPDATE prospects SET data=? WHERE id=?', (json.dumps(prospect), link['prospect_id']))
    return (link['campaign_id'], link['prospect_id'], False)

@app.post('/api/dev/simulate-paid')
async def simulate_paid(body: SimulateInput):
    if os.getenv('CREEM_TEST_MODE') != 'true':
        raise HTTPException(404, detail={'error': 'not_found'})
    with store.db() as c:
        link = c.execute("SELECT * FROM checkout_links WHERE id=? AND kind='offer'", (body.checkout_id,)).fetchone()
        if not link:
            raise HTTPException(404, detail={'error': 'not_found'})
        if c.execute('SELECT 1 FROM pipeline_events WHERE prospect_id=? AND type=\'paid\'', (link['prospect_id'],)).fetchone():
            return {'ok': True, 'simulated': False}
        record_paid(c, link, 'sim:'+body.checkout_id, {}, True)
    emit(link['campaign_id'], 'pipeline', 'paid', 'Simulated offer payment', 'system', event_type='paid', simulated=True)
    return {'ok': True, 'simulated': True}
