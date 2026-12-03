"""Thin provider clients. Provider failures never become Switchboard payment errors."""
import contextvars
import hashlib
import json
import os
import re
import time
import httpx
if __package__:
    from . import store
else:
    import store

class ProviderError(Exception):
    pass

async def request(method, url, *, headers=None, params=None, payload=None):
    try:
        async with httpx.AsyncClient(timeout=25) as client:
            response = await client.request(method, url, headers=headers, params=params, json=payload)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise ProviderError(f'{url.split("/")[2]} request failed: {type(exc).__name__}') from exc

def keenable_cache_hours():
    return int(os.getenv('KEENABLE_CACHE_HOURS', '24'))

async def keenable_cached(cache_key, call):
    """Reuse a real Keenable response for the same request, so a repeat run is fast."""
    hours = keenable_cache_hours()
    if hours > 0:
        cached = store.cache_get(cache_key)
        if cached is not None:
            return {**cached, '_switchboard_cache_hit': True} if isinstance(cached, dict) else cached
    result = await call()
    failed = isinstance(result, dict) and any(isinstance(r, dict) and r.get('error') for r in result.get('results') or [])
    if hours > 0 and isinstance(result, dict) and not failed:
        store.cache_put(cache_key, result, hours)
    return result

async def keenable_search(query, query_time=None):
    key = os.getenv('KEENABLE_API_KEY')
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    body = {'query': query}
    if query_time:
        body['query_time'] = query_time
    cache_key = 'keenable:search:' + hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()
    return await keenable_cached(cache_key, lambda: request('POST', 'https://api.keenable.ai/v1/search', headers={'X-API-Key': key}, payload=body))

async def keenable_fetch(url):
    key = os.getenv('KEENABLE_API_KEY')
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    cache_key = 'keenable:fetch:' + hashlib.sha256(url.encode()).hexdigest()
    return await keenable_cached(cache_key, lambda: request('POST', 'https://api.keenable.ai/v1/fetch', headers={'X-API-Key': key}, payload={'urls': [url], 'retrieval': {'max_age_hours': 0}}))

async def keenable_history(url, as_of):
    """The page as Keenable Time Machine captured it on or before as_of."""
    key = os.getenv('KEENABLE_API_KEY')
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    body = {'urls': [url], 'as_of': as_of, 'content': {'max_chars': 12000}}
    cache_key = 'keenable:tm:' + hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()
    return await keenable_cached(cache_key, lambda: request('POST', 'https://api.keenable.ai/v1/time-machine/fetch', headers={'X-API-Key': key}, payload=body))

async def builtwith_list(technology):
    cache_key = 'builtwith:list:' + technology.lower()
    cached = store.cache_get(cache_key)
    if cached is not None:
        return {**cached, '_switchboard_cache_hit': True}
    key = os.getenv('BUILTWITH_API_KEY')
    if not key:
        raise ProviderError('BUILTWITH_API_KEY is missing')
    result = await request('GET', 'https://api.builtwith.com/lists13/api.json', params={'KEY': key, 'TECH': technology, 'META': 'yes'})
    if result.get('Errors'):
        raise ProviderError('BuiltWith list lookup returned an error')
    store.cache_put(cache_key, result, int(os.getenv('BUILTWITH_CACHE_HOURS', '168')))
    return result

async def creem_checkout(product_id, request_id, metadata):
    key = os.getenv('CREEM_API_KEY')
    if not key:
        raise ProviderError('CREEM_API_KEY is missing')
    base = 'https://test-api.creem.io' if os.getenv('CREEM_TEST_MODE') == 'true' else 'https://api.creem.io'
    payload = {'product_id': product_id, 'request_id': request_id, 'metadata': metadata}
    frontend = os.getenv('FRONTEND_ORIGINS', '').split(',')[0].strip()
    success_url = os.getenv('FRONTEND_SUCCESS_URL') or (frontend.rstrip('/') + '/wallet' if frontend else '')
    if success_url:
        payload['success_url'] = success_url
    result = await request('POST', base + '/v1/checkouts', headers={'x-api-key': key}, payload=payload)
    if not result.get('id') or not result.get('checkout_url'):
        raise ProviderError('Creem checkout response missing id or URL')
    return result

async def builtwith_changes(domain):
    cache_key = 'builtwith:changes:' + domain.lower()
    cached = store.cache_get(cache_key)
    if cached is not None:
        return {**cached, '_switchboard_cache_hit': True}
    key = os.getenv('BUILTWITH_API_KEY')
    if not key:
        raise ProviderError('BUILTWITH_API_KEY is missing')
    result = await request('GET', 'https://api.builtwith.com/change1/api.json', params={'KEY': key, 'LOOKUP': domain})
    if result.get('Errors'):
        raise ProviderError('BuiltWith change lookup returned an error')
    store.cache_put(cache_key, result, int(os.getenv('BUILTWITH_CACHE_HOURS', '168')))
    return result

async def creem_get_checkout(checkout_id):
    key = os.getenv('CREEM_API_KEY')
    if not key:
        raise ProviderError('CREEM_API_KEY is missing')
    base = 'https://test-api.creem.io' if os.getenv('CREEM_TEST_MODE') == 'true' else 'https://api.creem.io'
    result = await request('GET', base + '/v1/checkouts', headers={'x-api-key': key}, params={'checkout_id': checkout_id})
    if not isinstance(result, dict) or result.get('id') != checkout_id:
        raise ProviderError('Creem checkout lookup returned an unexpected id')
    return result

# LLM steps run on open models served by Verda Inference (Germany). Prompts and outputs are
# not stored or used for training. Anthropic Messages format, streamed: Verda cuts
# non-streamed requests at 60 s.
VERDA_BASE_URL = 'https://inference.verda.com'
# USD per 1M tokens (input, output, cache read), Verda price list 3 Dec 2026.
VERDA_PRICES = {
    'deepseek-4-1-flash-1017': (0.075, 0.30, 0.003),
    'glm-5-4': (0.98, 3.08, 0.182),
}
VERDA_TRANSPORT = None  # tests inject an httpx.MockTransport
LAST_LLM = contextvars.ContextVar('switchboard_last_llm', default=None)

class VerdaUnavailable(ProviderError):
    """Rate limit, overload, server error or timeout: worth trying the fallback model."""

def llm_configured():
    return bool(os.getenv('VERDA_API_KEY'))

def take_llm_meta():
    """Return and clear the metadata of the last LLM call made in this task."""
    meta = LAST_LLM.get()
    LAST_LLM.set(None)
    return meta

def reuse_llm_answer(cached):
    """Report a cached model answer as an LLM step: same model, no new tokens or cost."""
    meta = cached.get('llm') if isinstance(cached.get('llm'), dict) else {'provider': 'verda', 'region': 'DE', 'model': os.getenv('LLM_MODEL', 'deepseek-4-1-flash-1017'), 'fallback': False}
    LAST_LLM.set({**meta, 'cached': True, 'latency_ms': 0, 'input_tokens': 0, 'output_tokens': 0, 'cache_read_tokens': 0, 'tokens': 0, 'cost_usd': 0})

def answer_meta():
    meta = LAST_LLM.get()
    return {k: meta[k] for k in ('provider', 'region', 'model', 'fallback') if k in meta} if meta else None

def llm_cost_usd(model, usage):
    price_in, price_out, price_cache = VERDA_PRICES.get(model, VERDA_PRICES['glm-5-4'])
    cached = usage.get('cache_read_input_tokens') or 0
    fresh = max((usage.get('input_tokens') or 0) - cached, 0)
    return round((fresh * price_in + cached * price_cache + (usage.get('output_tokens') or 0) * price_out) / 1_000_000, 8)

async def verda_messages(payload):
    """Stream one Messages call from Verda and rebuild the final message."""
    key = os.getenv('VERDA_API_KEY')
    if not key:
        raise ProviderError('VERDA_API_KEY is missing')
    url = os.getenv('VERDA_BASE_URL', VERDA_BASE_URL).rstrip('/') + '/v1/messages'
    headers = {'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'}
    blocks, usage, model = [], {}, payload['model']
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(150, connect=10), transport=VERDA_TRANSPORT) as client:
            async with client.stream('POST', url, headers=headers, json={**payload, 'stream': True}) as response:
                if response.status_code == 429 or response.status_code >= 500:
                    raise VerdaUnavailable(f'Verda returned {response.status_code}')
                if response.status_code >= 400:
                    await response.aread()
                    raise ProviderError(f'Verda returned {response.status_code}')
                async for line in response.aiter_lines():
                    if not line.startswith('data:'):
                        continue
                    data = line[5:].strip()
                    if not data or data == '[DONE]':
                        continue
                    event = json.loads(data)
                    kind = event.get('type')
                    if kind == 'message_start':
                        message = event.get('message') or {}
                        model = message.get('model') or model
                        usage.update(message.get('usage') or {})
                    elif kind == 'content_block_start':
                        block = dict(event.get('content_block') or {})
                        block['_json'] = ''
                        blocks.append(block)
                    elif kind == 'content_block_delta' and blocks:
                        delta = event.get('delta') or {}
                        if delta.get('type') == 'text_delta':
                            blocks[-1]['text'] = blocks[-1].get('text', '') + delta.get('text', '')
                        elif delta.get('type') == 'input_json_delta':
                            blocks[-1]['_json'] += delta.get('partial_json', '')
                    elif kind == 'message_delta':
                        usage.update((event.get('usage') or {}))
                    elif kind == 'error':
                        error = event.get('error') or {}
                        if error.get('type') in ('overloaded_error', 'rate_limit_error', 'api_error'):
                            raise VerdaUnavailable('Verda stream error: ' + str(error.get('type')))
                        raise ProviderError('Verda stream error: ' + str(error.get('type')))
    except httpx.TimeoutException as exc:
        raise VerdaUnavailable('Verda request timed out') from exc
    except httpx.HTTPError as exc:
        raise VerdaUnavailable(f'Verda request failed: {type(exc).__name__}') from exc
    except ValueError as exc:
        raise ProviderError('Verda returned an unreadable stream') from exc
    for block in blocks:
        raw = block.pop('_json')
        if block.get('type') == 'tool_use' and raw:
            try:
                block['input'] = json.loads(raw)
            except ValueError:
                block['input'] = None
    return {'model': model, 'content': blocks, 'usage': usage}

def tool_answer(message, tool_name, required):
    """Read the tool input, or JSON in a text block. None when the shape is wrong."""
    answer = None
    for block in message.get('content') or []:
        if block.get('type') == 'tool_use' and block.get('name') == tool_name and isinstance(block.get('input'), dict):
            answer = block['input']
            break
    if answer is None:
        text = ''.join(b.get('text', '') for b in message.get('content') or [] if b.get('type') == 'text').strip()
        text = re.sub(r'^```(?:json)?\s*|\s*```$', '', text)
        try:
            answer = json.loads(text) if text else None
        except ValueError:
            answer = None
    if not isinstance(answer, dict) or any(k not in answer for k in required):
        return None
    return answer

async def llm_json(tool_name, description, system, user, schema, max_tokens=1024):
    """One structured LLM step on Verda: DeepSeek V4.1 Flash, GLM 5.4 on overload or timeout."""
    if not llm_configured():
        raise ProviderError('VERDA_API_KEY is missing')
    primary = os.getenv('LLM_MODEL', 'deepseek-4-1-flash-1017')
    fallback = os.getenv('LLM_FALLBACK_MODEL', 'glm-5-4')
    models = [primary] + ([fallback] if fallback and fallback != primary else [])
    required = schema.get('required', [])
    last_error = ProviderError('Verda returned no usable answer')
    for index, model in enumerate(models):
        reasoning = 'deepseek' not in model  # GLM always reasons; its thinking counts toward max_tokens
        payload = {
            'model': model,
            'max_tokens': 8192 if reasoning else max_tokens,
            'system': system + f' Answer only by calling the {tool_name} tool.',
            'messages': [{'role': 'user', 'content': user}],
            'tools': [{'name': tool_name, 'description': description, 'input_schema': schema}],
            'tool_choice': {'type': 'auto'},
        }
        if not reasoning:
            payload['thinking'] = {'type': 'disabled'}
        for _ in range(2):
            started = time.monotonic()
            try:
                message = await verda_messages(payload)
            except VerdaUnavailable as exc:
                last_error = exc
                break
            answer = tool_answer(message, tool_name, required)
            if answer is not None:
                usage = message.get('usage') or {}
                LAST_LLM.set({
                    'provider': 'verda', 'region': 'DE', 'model': message.get('model') or model,
                    'fallback': index > 0,
                    'latency_ms': int((time.monotonic() - started) * 1000),
                    'input_tokens': usage.get('input_tokens') or 0,
                    'output_tokens': usage.get('output_tokens') or 0,
                    'cache_read_tokens': usage.get('cache_read_input_tokens') or 0,
                    'tokens': (usage.get('input_tokens') or 0) + (usage.get('output_tokens') or 0),
                    'cost_usd': llm_cost_usd(message.get('model') or model, usage),
                })
                return answer
            last_error = ProviderError(f'Verda {model} returned an invalid {tool_name} answer')
    raise last_error

async def analyze_price_change(before_text, after_text):
    """Identify a grounded price change from two captured pages."""
    schema = {
        'type': 'object',
        'properties': {
            'changed': {'type': 'boolean'},
            'before_quote': {'type': 'string'},
            'after_quote': {'type': 'string'},
            'summary': {'type': 'string'},
        },
        'required': ['changed', 'before_quote', 'after_quote', 'summary'],
        'additionalProperties': False,
    }
    analysis = await llm_json(
        'report_price_change', 'Report whether a price changed between two captures, with exact quotes.',
        'Compare two captures of the same pricing page. Report a price change only when both prices are explicitly present. Quotes must be exact substrings of the supplied captures. If uncertain, changed is false and all text fields are empty. Do not invent dates or prices.',
        'BEFORE CAPTURE:\n' + str(before_text)[:12000] + '\n\nAFTER CAPTURE:\n' + str(after_text)[:12000],
        schema, 600,
    )
    if not analysis['changed']:
        return None
    if not analysis['before_quote'] or not analysis['after_quote'] or analysis['before_quote'] not in before_text or analysis['after_quote'] not in after_text:
        raise ProviderError('LLM price analysis was not grounded in both captures')
    return analysis

async def select_competitors(product_url, candidates):
    """Choose source-backed pricing pages before spending BuiltWith credits."""
    if not llm_configured():
        raise ProviderError('VERDA_API_KEY is missing')
    condensed = [{'url': c.get('url', ''), 'title': c.get('title', ''), 'snippet': str(c.get('snippet', ''))[:350]} for c in candidates[:10]]
    cache_key = 'llm:competitors:v2:' + hashlib.sha256(json.dumps([product_url, condensed], sort_keys=True).encode()).hexdigest()
    cached = store.cache_get(cache_key)
    if cached is not None:
        reuse_llm_answer(cached)
        return cached['indices']
    schema = {'type': 'object', 'properties': {'indices': {'type': 'array', 'items': {'type': 'integer'}}}, 'required': ['indices'], 'additionalProperties': False}
    try:
        indices = (await llm_json(
            'choose_competitors', 'Return indices of the chosen candidates.',
            'Choose up to five direct competitors of the product that have their own official pricing page, best known first. Return only indices from the provided candidates. Exclude directories, reviews, blog posts, and the product itself. If none are clear, return an empty array.',
            'Product: ' + product_url + '\nCandidates: ' + json.dumps(condensed),
            schema, 500,
        ))['indices']
        if not isinstance(indices, list):
            raise TypeError('indices is not a list')
    except (KeyError, TypeError) as exc:
        raise ProviderError('LLM returned invalid competitor selection') from exc
    indices = list(dict.fromkeys(i for i in indices if isinstance(i, int) and not isinstance(i, bool) and 0 <= i < len(condensed)))[:5]
    store.cache_put(cache_key, {'indices': indices, 'llm': answer_meta()}, 168)
    return indices

async def discover_competitors(product_url, results):
    """Extract competitor names supported by discovery results before targeted search."""
    if not llm_configured():
        raise ProviderError('VERDA_API_KEY is missing')
    condensed = [{'title': str(r.get('title', ''))[:160], 'snippet': str(r.get('snippet', ''))[:350]} for r in results[:10] if isinstance(r, dict)]
    cache_key = 'llm:names:v2:' + hashlib.sha256(json.dumps([product_url, condensed], sort_keys=True).encode()).hexdigest()
    cached = store.cache_get(cache_key)
    if cached is not None:
        reuse_llm_answer(cached)
        return cached['names']
    schema = {'type': 'object', 'properties': {'names': {'type': 'array', 'items': {'type': 'string'}}}, 'required': ['names'], 'additionalProperties': False}
    try:
        names = (await llm_json(
            'name_competitors', 'Return competitor brand names found in the results.',
            'Name up to five direct competitors of the product: the best-known alternatives a buyer would compare it with, plus any named in the supplied search results. Return brand names only, not website titles or URLs. Do not include the product itself. Each name is checked afterwards with a pricing-page search.',
            'Product: ' + product_url + '\nSearch results: ' + json.dumps(condensed),
            schema, 500,
        ))['names']
        if not isinstance(names, list):
            raise TypeError('names is not a list')
    except (KeyError, TypeError) as exc:
        raise ProviderError('LLM returned invalid competitor names') from exc
    product_host = product_url.split('//')[-1].split('/')[0].split('.')[0].lower()
    names = list(dict.fromkeys(n.strip() for n in names if isinstance(n, str) and n.strip() and n.strip().lower() != product_host))[:5]
    store.cache_put(cache_key, {'names': names, 'llm': answer_meta()}, 168)
    return names
