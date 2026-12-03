"""Keenable web search, live fetch and Time Machine fetch, cached in the database."""
from .. import cache, db
from ..config import settings
from . import http
from .http import ProviderError

BASE_URL = 'https://api.keenable.ai'
MAX_CHARS = 12000


async def _cached(kind, endpoint, payload, hours):
    key = settings().keenable_api_key
    if not key:
        raise ProviderError('KEENABLE_API_KEY is missing')
    cache_key = cache.key('keenable:' + kind, payload)
    cached = cache.get(cache_key) if hours > 0 else None
    if isinstance(cached, dict):
        return {**cached, '_switchboard_cache_hit': True}
    result = await http.request('POST', BASE_URL + endpoint, headers={'X-API-Key': key}, payload=payload)
    if isinstance(result, dict):
        result = {**result, '_switchboard_fetched_at': db.now()}
        items = result.get('results') if isinstance(result.get('results'), list) else []
        # A failed page fetch must be retried by the next run, not replayed from the cache.
        if hours > 0 and not any(isinstance(item, dict) and item.get('error') for item in items):
            cache.put(cache_key, result, hours)
    return result


async def search(query, query_time=None):
    """Web search; `query_time` makes it a point-in-time search of the index as of that date."""
    payload = {'query': query, **({'query_time': query_time} if query_time else {})}
    return await _cached('search', '/v1/search', payload, settings().keenable_search_cache_hours)


async def fetch(url):
    payload = {'urls': [url], 'content': {'max_chars': MAX_CHARS}, 'retrieval': {'max_age_hours': 0}}
    return await _cached('fetch', '/v1/fetch', payload, settings().keenable_fetch_cache_hours)


async def historical_fetch(url, as_of):
    payload = {'urls': [url], 'as_of': as_of, 'content': {'max_chars': MAX_CHARS}}
    return await _cached('history', '/v1/time-machine/fetch', payload, settings().keenable_history_cache_hours)
