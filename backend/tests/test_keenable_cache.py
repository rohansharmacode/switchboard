import asyncio
import os
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

from backend import providers, store


class KeenableCacheTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {'KEENABLE_API_KEY': 'k-test', 'KEENABLE_CACHE_HOURS': '24'})
        self.env.start()
        os.environ.pop('DATABASE_URL', None)
        os.environ.pop('POSTGRES_URL', None)
        self.db = patch.object(store, 'DB_PATH', os.path.join(self.tmp.name, 'cache.sqlite3'))
        self.db.start()
        store.init()

    def tearDown(self):
        self.db.stop()
        self.env.stop()
        self.tmp.cleanup()

    def test_repeat_search_reuses_real_response(self):
        real = {'results': [{'url': 'https://paddle.com/pricing', 'snippet': 'Pricing'}]}
        with patch('backend.providers.request', AsyncMock(return_value=real)) as call:
            first = asyncio.run(providers.keenable_search('creem.io competitors pricing'))
            second = asyncio.run(providers.keenable_search('creem.io competitors pricing'))
        self.assertEqual(call.await_count, 1)
        self.assertEqual(first, real)
        self.assertEqual(second['results'], real['results'])
        self.assertTrue(second['_switchboard_cache_hit'])

    def test_query_time_is_part_of_the_key(self):
        with patch('backend.providers.request', AsyncMock(return_value={'results': []})) as call:
            asyncio.run(providers.keenable_search('https://paddle.com/pricing'))
            asyncio.run(providers.keenable_search('https://paddle.com/pricing', query_time='2026-01-01'))
        self.assertEqual(call.await_count, 2)

    def test_failed_fetch_is_not_cached(self):
        failed = {'results': [{'url': 'https://x.test', 'error': 'timeout'}]}
        with patch('backend.providers.request', AsyncMock(return_value=failed)) as call:
            asyncio.run(providers.keenable_fetch('https://x.test'))
            asyncio.run(providers.keenable_fetch('https://x.test'))
        self.assertEqual(call.await_count, 2)

    def test_cache_off_when_hours_zero(self):
        with patch.dict(os.environ, {'KEENABLE_CACHE_HOURS': '0'}), patch('backend.providers.request', AsyncMock(return_value={'results': []})) as call:
            asyncio.run(providers.keenable_search('q'))
            asyncio.run(providers.keenable_search('q'))
        self.assertEqual(call.await_count, 2)


if __name__ == '__main__':
    unittest.main()
