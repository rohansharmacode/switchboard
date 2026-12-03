import asyncio
import os
import tempfile
import unittest
from unittest.mock import AsyncMock, patch

from backend.switchboard import db
from backend.switchboard.providers import keenable

# Never touch the database in backend/.env (production Supabase).
TEST_DATABASE = {'DATABASE_URL': os.getenv('SWITCHBOARD_TEST_DATABASE_URL', ''), 'POSTGRES_URL': ''}


class KeenableCacheTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.env = patch.dict(os.environ, {**TEST_DATABASE, 'SWITCHBOARD_DB': os.path.join(self.tmp.name, 'cache.sqlite3'), 'KEENABLE_API_KEY': 'k-test', 'KEENABLE_CACHE_HOURS': '24', 'KEENABLE_SEARCH_CACHE_HOURS': '', 'KEENABLE_FETCH_CACHE_HOURS': ''})
        self.env.start()
        db.init()

    def tearDown(self):
        self.env.stop()
        self.tmp.cleanup()

    def test_repeat_search_reuses_real_response(self):
        real = {'results': [{'url': 'https://paddle.com/pricing', 'snippet': 'Pricing'}]}
        with patch('backend.switchboard.providers.http.request', AsyncMock(return_value=real)) as call:
            first = asyncio.run(keenable.search('creem.io competitors pricing'))
            second = asyncio.run(keenable.search('creem.io competitors pricing'))
        self.assertEqual(call.await_count, 1)
        self.assertEqual(first['results'], real['results'])
        self.assertEqual(second['results'], real['results'])
        self.assertTrue(second['_switchboard_cache_hit'])

    def test_history_date_is_part_of_the_key(self):
        with patch('backend.switchboard.providers.http.request', AsyncMock(return_value={'results': []})) as call:
            asyncio.run(keenable.historical_fetch('https://paddle.com/pricing', '2026-01-01T00:00:00Z'))
            asyncio.run(keenable.historical_fetch('https://paddle.com/pricing', '2026-02-01T00:00:00Z'))
        self.assertEqual(call.await_count, 2)

    def test_failed_fetch_is_not_cached(self):
        failed = {'results': [{'url': 'https://x.test', 'error': 'timeout'}]}
        with patch('backend.switchboard.providers.http.request', AsyncMock(return_value=failed)) as call:
            asyncio.run(keenable.fetch('https://x.test'))
            asyncio.run(keenable.fetch('https://x.test'))
        self.assertEqual(call.await_count, 2)

    def test_fetch_uses_the_shared_cache_hours(self):
        with patch('backend.switchboard.providers.http.request', AsyncMock(return_value={'results': [{'url': 'https://x.test', 'content': 'ok'}]})) as call:
            asyncio.run(keenable.fetch('https://x.test'))
            asyncio.run(keenable.fetch('https://x.test'))
        self.assertEqual(call.await_count, 1)

    def test_cache_off_when_hours_zero(self):
        with patch.dict(os.environ, {'KEENABLE_CACHE_HOURS': '0'}), patch('backend.switchboard.providers.http.request', AsyncMock(return_value={'results': []})) as call:
            asyncio.run(keenable.search('q'))
            asyncio.run(keenable.search('q'))
        self.assertEqual(call.await_count, 2)


if __name__ == '__main__':
    unittest.main()
