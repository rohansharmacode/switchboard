"""BuiltWith Lists (who uses a technology) and Change (what a domain added or removed)."""
from .. import cache
from ..config import settings
from . import http
from .http import ProviderError

BASE_URL = 'https://api.builtwith.com'


async def _cached(cache_key, path, params, label):
    cached = cache.get(cache_key)
    if cached is not None:
        return {**cached, '_switchboard_cache_hit': True}
    config = settings()
    if not config.builtwith_api_key:
        raise ProviderError('BUILTWITH_API_KEY is missing')
    result = await http.request('GET', BASE_URL + path, params={'KEY': config.builtwith_api_key, **params})
    if result.get('Errors'):
        raise ProviderError(f'BuiltWith {label} lookup returned an error')
    # Cached reads spend no BuiltWith API credits.
    cache.put(cache_key, result, config.builtwith_cache_hours)
    return result


async def lists(technology):
    return await _cached('builtwith:list:' + technology.lower(), '/lists13/api.json', {'TECH': technology, 'META': 'yes'}, 'list')


async def changes(domain):
    return await _cached('builtwith:changes:' + domain.lower(), '/change1/api.json', {'LOOKUP': domain}, 'change')
