"""Thin provider clients. Provider failures never become Switchboard payment errors."""
import os
import httpx
from . import store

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

async def keenable_search(query, query_time=None):
    key = os.getenv('KEENABLE_API_KEY')
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    body = {'query': query}
    if query_time:
        body['query_time'] = query_time
    return await request('POST', 'https://api.keenable.ai/v1/search', headers={'X-API-Key': key}, payload=body)

async def keenable_fetch(url):
    key = os.getenv('KEENABLE_API_KEY')
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    return await request('POST', 'https://api.keenable.ai/v1/fetch', headers={'X-API-Key': key}, payload={'urls': [url], 'retrieval': {'max_age_hours': 0}})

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
    if frontend:
        payload['success_url'] = frontend.rstrip('/') + '/wallet'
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

async def analyze_price_change(before_text, after_text):
    """Use Claude to identify a grounded price change from two captured pages."""
    import json
    key = os.getenv('ANTHROPIC_API_KEY') or os.getenv('ANTHRPIC_API_KEY')
    if not key:
        raise ProviderError('ANTHROPIC_API_KEY is missing')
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
    result = await request(
        'POST', 'https://api.anthropic.com/v1/messages',
        headers={'Authorization': 'Bearer ' + key, 'anthropic-version': '2026-10-21'},
        payload={
            'model': os.getenv('ANTHROPIC_MODEL', 'claude-haiku-5-5'),
            'max_tokens': 350,
            'system': 'Compare two captures of the same pricing page. Report a price change only when both prices are explicitly present. Quotes must be exact substrings of the supplied captures. If uncertain, changed is false and all text fields are empty. Do not invent dates or prices.',
            'messages': [{'role': 'user', 'content': 'BEFORE CAPTURE:\n' + str(before_text)[:12000] + '\n\nAFTER CAPTURE:\n' + str(after_text)[:12000]}],
            'output_config': {'format': {'type': 'json_schema', 'schema': schema}},
        },
    )
    try:
        text = next(block['text'] for block in result['content'] if block['type'] == 'text')
        analysis = json.loads(text)
    except (KeyError, StopIteration, ValueError, TypeError) as exc:
        raise ProviderError('Anthropic returned an invalid price analysis') from exc
    if not analysis['changed']:
        return None
    if not analysis['before_quote'] or not analysis['after_quote'] or analysis['before_quote'] not in before_text or analysis['after_quote'] not in after_text:
        raise ProviderError('Anthropic price analysis was not grounded in both captures')
    return analysis
