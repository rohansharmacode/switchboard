"""Creem checkouts for credit top-ups."""
from ..config import settings
from . import http
from .http import ProviderError


def _base_url():
    return 'https://test-api.creem.io' if settings().creem_test_mode else 'https://api.creem.io'


def _headers():
    key = settings().creem_api_key
    if not key:
        raise ProviderError('CREEM_API_KEY is missing')
    return {'x-api-key': key}


def success_url():
    config = settings()
    frontend = config.frontend_origins[0] if config.frontend_origins else ''
    return config.frontend_success_url or (frontend.rstrip('/') + '/wallet' if frontend else '')


async def create_checkout(product_id, request_id, metadata):
    headers = _headers()
    payload = {'product_id': product_id, 'request_id': request_id, 'metadata': metadata}
    if url := success_url():
        payload['success_url'] = url
    result = await http.request('POST', _base_url() + '/v1/checkouts', headers=headers, payload=payload)
    if not result.get('id') or not result.get('checkout_url'):
        raise ProviderError('Creem checkout response missing id or URL')
    return result


async def get_checkout(checkout_id):
    headers = _headers()
    result = await http.request('GET', _base_url() + '/v1/checkouts', headers=headers, params={'checkout_id': checkout_id})
    if not isinstance(result, dict) or result.get('id') != checkout_id:
        raise ProviderError('Creem checkout lookup returned an unexpected id')
    return result
