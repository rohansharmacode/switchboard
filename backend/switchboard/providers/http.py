"""Shared HTTP transport for provider clients."""
import httpx

TIMEOUT_SECONDS = 25


class ProviderError(Exception):
    pass


async def request(method, url, *, headers=None, params=None, payload=None):
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS) as client:
            response = await client.request(method, url, headers=headers, params=params, json=payload)
            response.raise_for_status()
            return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        # Only the host and error type: provider URLs and bodies can carry keys.
        raise ProviderError(f'{url.split("/")[2]} request failed: {type(exc).__name__}') from exc
