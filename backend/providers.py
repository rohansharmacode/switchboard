"""Thin provider clients. Provider failures never become Switchboard payment errors."""
import os
import httpx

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
    key = os.getenv('BUILTWITH_API_KEY')
    if not key:
        raise ProviderError('BUILTWITH_API_KEY is missing')
    return await request('GET', 'https://api.builtwith.com/lists13/api.json', params={'KEY': key, 'TECH': technology, 'META': 'yes'})

async def creem_checkout(product_id, request_id, metadata, discount_code=None):
    key = os.getenv('CREEM_API_KEY')
    if not key:
        raise ProviderError('CREEM_API_KEY is missing')
    base = 'https://test-api.creem.io' if os.getenv('CREEM_TEST_MODE') == 'true' else 'https://api.creem.io'
    payload = {'product_id': product_id, 'request_id': request_id, 'metadata': metadata}
    if discount_code:
        payload['discount_code'] = discount_code
    public = os.getenv('PUBLIC_BASE_URL')
    if public:
        payload['success_url'] = public.rstrip('/') + '/wallet'
    result = await request('POST', base + '/v1/checkouts', headers={'x-api-key': key}, payload=payload)
    if not result.get('id') or not result.get('checkout_url'):
        raise ProviderError('Creem checkout response missing id or URL')
    return result

async def creem_discount(product_id, prospect_id):
    key = os.getenv('CREEM_API_KEY')
    if not key:
        raise ProviderError('CREEM_API_KEY is missing')
    base = 'https://test-api.creem.io' if os.getenv('CREEM_TEST_MODE') == 'true' else 'https://api.creem.io'
    result = await request('POST', base + '/v1/discounts', headers={'x-api-key': key}, payload={'name': 'Switchboard switch offer', 'type': 'percentage', 'percentage': 40, 'duration': 'repeating', 'duration_in_months': 3, 'max_redemptions': 1, 'applies_to_products': [product_id]})
    if not result.get('code'):
        raise ProviderError('Creem discount response missing code')
    return result

async def builtwith_changes(domain):
    key = os.getenv('BUILTWITH_API_KEY')
    if not key:
        raise ProviderError('BUILTWITH_API_KEY is missing')
    return await request('GET', 'https://api.builtwith.com/change1/api.json', params={'KEY': key, 'LOOKUP': domain})
