import asyncio
import json
import os
import unittest
from unittest.mock import patch

import httpx

from backend import providers

SCHEMA = {'type': 'object', 'properties': {'names': {'type': 'array'}}, 'required': ['names']}


def sse(*events):
    return ''.join('event: {}\ndata: {}\n\n'.format(e['type'], json.dumps(e)) for e in events)


def tool_stream(model, partial_json, input_tokens=100, output_tokens=20, cached=0):
    return sse(
        {'type': 'message_start', 'message': {'model': model, 'usage': {'input_tokens': input_tokens, 'cache_read_input_tokens': cached}}},
        {'type': 'content_block_start', 'index': 0, 'content_block': {'type': 'thinking', 'thinking': ''}},
        {'type': 'content_block_delta', 'index': 0, 'delta': {'type': 'thinking_delta', 'thinking': 'hmm'}},
        {'type': 'content_block_start', 'index': 1, 'content_block': {'type': 'tool_use', 'id': 't1', 'name': 'name_competitors', 'input': {}}},
        {'type': 'content_block_delta', 'index': 1, 'delta': {'type': 'input_json_delta', 'partial_json': partial_json[:5]}},
        {'type': 'content_block_delta', 'index': 1, 'delta': {'type': 'input_json_delta', 'partial_json': partial_json[5:]}},
        {'type': 'message_delta', 'delta': {'stop_reason': 'tool_use'}, 'usage': {'output_tokens': output_tokens}},
        {'type': 'message_stop'},
    )


class VerdaTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {'VERDA_API_KEY': 'k-test'})
        self.env.start()
        providers.LAST_LLM.set(None)

    def tearDown(self):
        self.env.stop()
        providers.VERDA_TRANSPORT = None

    def run_with(self, handler, coro_factory):
        providers.VERDA_TRANSPORT = httpx.MockTransport(handler)
        return asyncio.run(coro_factory())

    def test_streams_tool_answer_with_deepseek_and_records_cost(self):
        seen = []

        def handler(request):
            body = json.loads(request.content)
            seen.append((str(request.url), request.headers.get('x-api-key'), body))
            return httpx.Response(200, text=tool_stream('deepseek-4-1-flash-1017', '{"names": ["Paddle"]}', 1000, 200, 400))

        async def go():
            answer = await providers.llm_json('name_competitors', 'd', 'sys', 'user', SCHEMA)
            return answer, providers.take_llm_meta()

        answer, meta = self.run_with(handler, go)
        self.assertEqual(answer, {'names': ['Paddle']})
        url, key, body = seen[0]
        self.assertEqual(url, 'https://inference.verda.com/v1/messages')
        self.assertEqual(key, 'k-test')
        self.assertTrue(body['stream'])
        self.assertEqual(body['model'], 'deepseek-4-1-flash-1017')
        self.assertEqual(body['thinking'], {'type': 'disabled'})
        self.assertEqual(meta['provider'], 'verda')
        self.assertEqual(meta['region'], 'DE')
        self.assertFalse(meta['fallback'])
        self.assertEqual(meta['tokens'], 1200)
        # 600 fresh * 0.075 + 400 cached * 0.003 + 200 out * 0.30, per 1M tokens
        self.assertAlmostEqual(meta['cost_usd'], (600 * 0.075 + 400 * 0.003 + 200 * 0.30) / 1e6)

    def test_falls_back_to_glm_on_overload(self):
        models = []

        def handler(request):
            body = json.loads(request.content)
            models.append(body['model'])
            if body['model'].startswith('deepseek'):
                return httpx.Response(529, text='overloaded')
            self.assertNotIn('thinking', body)
            self.assertEqual(body['max_tokens'], 8192)
            return httpx.Response(200, text=tool_stream('glm-5-4', '{"names": []}'))

        async def go():
            answer = await providers.llm_json('name_competitors', 'd', 'sys', 'user', SCHEMA)
            return answer, providers.take_llm_meta()

        answer, meta = self.run_with(handler, go)
        self.assertEqual(models, ['deepseek-4-1-flash-1017', 'glm-5-4'])
        self.assertEqual(answer, {'names': []})
        self.assertTrue(meta['fallback'])
        self.assertEqual(meta['model'], 'glm-5-4')

    def test_retries_once_on_bad_shape_then_fails(self):
        calls = []

        def handler(request):
            calls.append(1)
            return httpx.Response(200, text=tool_stream('deepseek-4-1-flash-1017', '{"wrong": 1}  '))

        with patch.dict(os.environ, {'LLM_FALLBACK_MODEL': ''}):
            with self.assertRaises(providers.ProviderError):
                self.run_with(handler, lambda: providers.llm_json('name_competitors', 'd', 'sys', 'user', SCHEMA))
        self.assertEqual(len(calls), 2)

    def test_client_error_is_not_retried_on_fallback(self):
        calls = []

        def handler(request):
            calls.append(1)
            return httpx.Response(403, json={'type': 'error', 'error': {'type': 'permission_error'}})

        with self.assertRaises(providers.ProviderError):
            self.run_with(handler, lambda: providers.llm_json('name_competitors', 'd', 'sys', 'user', SCHEMA))
        self.assertEqual(len(calls), 1)

    def test_missing_key_is_a_provider_error(self):
        with patch.dict(os.environ, {'VERDA_API_KEY': ''}):
            with self.assertRaises(providers.ProviderError):
                asyncio.run(providers.llm_json('name_competitors', 'd', 'sys', 'user', SCHEMA))

    def test_text_json_answer_is_accepted(self):
        message = {'content': [{'type': 'text', 'text': '```json\n{"names": ["Stripe"]}\n```'}]}
        self.assertEqual(providers.tool_answer(message, 'name_competitors', ['names']), {'names': ['Stripe']})


if __name__ == '__main__':
    unittest.main()
