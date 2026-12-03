"""Runtime settings from the environment.

`settings()` is read on every call (it is cheap), so tests and long-lived local
processes see environment changes without a restart.
"""
import os
from dataclasses import dataclass


def _int(name, default, minimum=None):
    value = int(os.getenv(name) or default)
    return max(minimum, value) if minimum is not None else value


def _list(name, default):
    return [item.strip() for item in (os.getenv(name) or default).split(',') if item.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    sqlite_path: str
    on_vercel: bool
    frontend_origins: list[str]
    frontend_success_url: str | None
    run_credits: int
    lead_credits: int
    max_competitors: int
    max_leads: int
    tech_recency_days: int
    keenable_api_key: str | None
    keenable_history_days: int
    keenable_query_time: str
    keenable_search_cache_hours: int
    keenable_fetch_cache_hours: int
    keenable_history_cache_hours: int
    builtwith_api_key: str | None
    builtwith_cache_hours: int
    builtwith_changes_enabled: bool
    verda_api_key: str | None
    verda_base_url: str
    llm_model: str
    llm_fallback_model: str
    assessment_cache_hours: int
    creem_api_key: str | None
    creem_webhook_secret: str | None
    creem_test_mode: bool
    creem_topup_product_id: str | None
    vercel_env: str | None
    run_secret: str
    self_base_url: str

    def missing_provider_keys(self):
        keys = {'KEENABLE_API_KEY': self.keenable_api_key, 'BUILTWITH_API_KEY': self.builtwith_api_key, 'VERDA_API_KEY': self.verda_api_key}
        return [name for name, value in keys.items() if not value]


def settings() -> Settings:
    return Settings(
        database_url=os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or None,
        sqlite_path=os.getenv('SWITCHBOARD_DB') or 'backend/switchboard.sqlite3',
        on_vercel=os.getenv('VERCEL') == '1',
        frontend_origins=_list('FRONTEND_ORIGINS', 'http://localhost:3000'),
        frontend_success_url=os.getenv('FRONTEND_SUCCESS_URL') or None,
        run_credits=_int('CREDITS_PER_RUN', 20),
        lead_credits=_int('CREDITS_PER_LEAD', 40),
        max_competitors=_int('MAX_COMPETITORS', 3, minimum=1),
        max_leads=_int('MAX_LEADS', 10, minimum=1),
        tech_recency_days=_int('TECH_RECENCY_DAYS', 90),
        keenable_api_key=os.getenv('KEENABLE_API_KEY') or None,
        # Time Machine reads each pricing page as of this many days ago (KEENABLE_LOOKBACK_DAYS is the older name).
        keenable_history_days=_int('KEENABLE_HISTORY_DAYS', _int('KEENABLE_LOOKBACK_DAYS', 365)),
        # Date of the point-in-time search used when Time Machine has no capture.
        keenable_query_time=os.getenv('KEENABLE_QUERY_TIME') or '2026-01-01',
        # KEENABLE_CACHE_HOURS sets both (0 turns the cache off); the per-kind variables override it.
        keenable_search_cache_hours=_int('KEENABLE_SEARCH_CACHE_HOURS', _int('KEENABLE_CACHE_HOURS', 24)),
        keenable_fetch_cache_hours=_int('KEENABLE_FETCH_CACHE_HOURS', _int('KEENABLE_CACHE_HOURS', 24)),
        keenable_history_cache_hours=_int('KEENABLE_HISTORY_CACHE_HOURS', 168),
        builtwith_api_key=os.getenv('BUILTWITH_API_KEY') or None,
        builtwith_cache_hours=_int('BUILTWITH_CACHE_HOURS', 168),
        builtwith_changes_enabled=os.getenv('BUILTWITH_CHANGES_ENABLED', 'false') == 'true',
        verda_api_key=os.getenv('VERDA_API_KEY') or None,
        verda_base_url=os.getenv('VERDA_BASE_URL') or 'https://inference.verda.com',
        llm_model=os.getenv('LLM_MODEL') or 'deepseek-4-1-flash-1017',
        # An empty LLM_FALLBACK_MODEL turns the fallback off.
        llm_fallback_model=os.getenv('LLM_FALLBACK_MODEL', 'glm-5-4'),
        assessment_cache_hours=_int('PROSPECT_ASSESSMENT_CACHE_HOURS', 168),
        creem_api_key=os.getenv('CREEM_API_KEY') or None,
        creem_webhook_secret=os.getenv('CREEM_WEBHOOK_SECRET') or None,
        creem_test_mode=os.getenv('CREEM_TEST_MODE') == 'true',
        creem_topup_product_id=os.getenv('CREEM_TOPUP_PRODUCT_ID') or None,
        vercel_env=os.getenv('VERCEL_ENV') or None,
        # Signs internal run requests. Falls back to other server-only secrets so a deployment
        # without RUN_SECRET still works; set RUN_SECRET to keep it independent of them.
        run_secret=os.getenv('RUN_SECRET') or os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or os.getenv('CREEM_API_KEY') or '',
        self_base_url=_self_base_url(),
    )


def _self_base_url():
    """Where this deployment answers /api: the first frontend origin, else Vercel's own URL."""
    origins = _list('FRONTEND_ORIGINS', '')
    if origins:
        return origins[0].rstrip('/')
    host = os.getenv('VERCEL_PROJECT_PRODUCTION_URL') or os.getenv('VERCEL_URL')
    return f'https://{host}' if host else ''
