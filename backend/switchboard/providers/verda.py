"""Verda Inference: open models served in Germany; prompts and outputs are not stored or trained on.

Anthropic Messages format, always streamed (Verda cuts non-streamed requests at 60 s).
DeepSeek runs with thinking off; GLM is the fallback on 429, 5xx or timeout.
"""
import contextvars
import json
import re
import time

import httpx

from ..config import settings
from .http import ProviderError

# USD per 1M tokens (input, output, cache read), Verda price list 3 Dec 2026.
PRICES = {
    'deepseek-4-1-flash-1017': (0.075, 0.30, 0.003),
    'glm-5-4': (0.98, 3.08, 0.182),
}
DEFAULT_PRICE_MODEL = 'glm-5-4'
REASONING_MAX_TOKENS = 8192  # GLM always reasons and its thinking counts toward max_tokens.
ATTEMPTS_PER_MODEL = 2
TIMEOUT = httpx.Timeout(150, connect=10)
TRANSPORT = None  # Tests inject an httpx.MockTransport.

# Calls made in this task since the last LLM event took them (see events.emit).
_pending = contextvars.ContextVar('switchboard_llm_calls', default=None)


class VerdaUnavailable(ProviderError):
    """Rate limit, overload, server error or timeout: worth trying the fallback model."""


def take_calls():
    """Return and clear the metadata of the LLM calls made in this task since the last take."""
    calls = _pending.get() or []
    _pending.set(None)
    return calls


def _record(meta):
    _pending.set((_pending.get() or []) + [meta])


IDENTITY = ('provider', 'region', 'model', 'fallback')


def identity():
    """Which model produced the latest answer, stored with a cached answer."""
    calls = _pending.get() or []
    return {key: calls[-1][key] for key in IDENTITY if key in calls[-1]} if calls else None


def reuse(stored_identity):
    """Report a cached answer as an LLM step: same model, no new tokens or cost."""
    base = stored_identity if isinstance(stored_identity, dict) else {'provider': 'verda', 'region': 'DE', 'model': settings().llm_model, 'fallback': False}
    _record({**base, 'cached': True, 'latency_ms': 0, 'input_tokens': 0, 'output_tokens': 0, 'cache_read_tokens': 0, 'tokens': 0, 'cost_usd': 0})


def cost_usd(model, usage):
    price_in, price_out, price_cache = PRICES.get(model, PRICES[DEFAULT_PRICE_MODEL])
    cached = usage.get('cache_read_input_tokens') or 0
    fresh = max((usage.get('input_tokens') or 0) - cached, 0)
    return round((fresh * price_in + cached * price_cache + (usage.get('output_tokens') or 0) * price_out) / 1_000_000, 8)


async def messages(payload):
    """Stream one Messages call and rebuild the final message: {model, content, usage}."""
    config = settings()
    if not config.verda_api_key:
        raise ProviderError('VERDA_API_KEY is missing')
    headers = {'x-api-key': config.verda_api_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'}
    blocks, usage, model = [], {}, payload['model']
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT, transport=TRANSPORT) as client:
            async with client.stream('POST', config.verda_base_url.rstrip('/') + '/v1/messages', headers=headers, json={**payload, 'stream': True}) as response:
                if response.status_code == 429 or response.status_code >= 500:
                    raise VerdaUnavailable(f'Verda returned {response.status_code}')
                if response.status_code >= 400:
                    await response.aread()
                    raise ProviderError(f'Verda returned {response.status_code}')
                async for line in response.aiter_lines():
                    data = line[5:].strip() if line.startswith('data:') else ''
                    if not data or data == '[DONE]':
                        continue
                    event = json.loads(data)
                    kind = event.get('type')
                    if kind == 'message_start':
                        message = event.get('message') or {}
                        model = message.get('model') or model
                        usage.update(message.get('usage') or {})
                    elif kind == 'content_block_start':
                        blocks.append({**(event.get('content_block') or {}), '_json': ''})
                    elif kind == 'content_block_delta' and blocks:
                        delta = event.get('delta') or {}
                        if delta.get('type') == 'text_delta':
                            blocks[-1]['text'] = blocks[-1].get('text', '') + delta.get('text', '')
                        elif delta.get('type') == 'input_json_delta':
                            blocks[-1]['_json'] += delta.get('partial_json', '')
                    elif kind == 'message_delta':
                        usage.update(event.get('usage') or {})
                    elif kind == 'error':
                        error_type = str((event.get('error') or {}).get('type'))
                        retryable = error_type in ('overloaded_error', 'rate_limit_error', 'api_error')
                        raise (VerdaUnavailable if retryable else ProviderError)('Verda stream error: ' + error_type)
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
    """The tool input, or JSON in a text block; None when the shape is wrong."""
    content = message.get('content') or []
    answer = next((b['input'] for b in content if b.get('type') == 'tool_use' and b.get('name') == tool_name and isinstance(b.get('input'), dict)), None)
    if answer is None:
        text = ''.join(b.get('text', '') for b in content if b.get('type') == 'text').strip()
        text = re.sub(r'^```(?:json)?\s*|\s*```$', '', text)
        try:
            answer = json.loads(text) if text else None
        except ValueError:
            answer = None
    if not isinstance(answer, dict) or any(k not in answer for k in required):
        return None
    return answer


async def structured(tool_name, description, system, user, schema, max_tokens=1024):
    """One structured answer: each model gets two tries at a valid shape; overload moves to the fallback."""
    config = settings()
    if not config.verda_api_key:
        raise ProviderError('VERDA_API_KEY is missing')
    models = [config.llm_model] + ([config.llm_fallback_model] if config.llm_fallback_model and config.llm_fallback_model != config.llm_model else [])
    last_error = ProviderError('Verda returned no usable answer')
    for index, model in enumerate(models):
        reasoning = 'deepseek' not in model
        payload = {
            'model': model, 'max_tokens': REASONING_MAX_TOKENS if reasoning else max_tokens,
            'system': system + f' Answer only by calling the {tool_name} tool.',
            'messages': [{'role': 'user', 'content': user}],
            'tools': [{'name': tool_name, 'description': description, 'input_schema': schema}],
            'tool_choice': {'type': 'auto'},
        }
        if not reasoning:
            payload['thinking'] = {'type': 'disabled'}
        for _ in range(ATTEMPTS_PER_MODEL):
            started = time.monotonic()
            try:
                message = await messages(payload)
            except VerdaUnavailable as exc:
                last_error = exc
                break
            answer = tool_answer(message, tool_name, schema.get('required', []))
            if answer is not None:
                usage, used = message.get('usage') or {}, message.get('model') or model
                _record({
                    'provider': 'verda', 'region': 'DE', 'model': used, 'fallback': index > 0, 'latency_ms': int((time.monotonic() - started) * 1000),
                    'input_tokens': usage.get('input_tokens') or 0, 'output_tokens': usage.get('output_tokens') or 0, 'cache_read_tokens': usage.get('cache_read_input_tokens') or 0,
                    'tokens': (usage.get('input_tokens') or 0) + (usage.get('output_tokens') or 0), 'cost_usd': cost_usd(used, usage),
                })
                return answer
            last_error = ProviderError(f'Verda {model} returned an invalid {tool_name} answer')
    raise last_error
