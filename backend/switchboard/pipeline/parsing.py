"""Pure helpers that read provider payloads. No I/O."""
import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from ..config import settings
from ..providers import ProviderError

RESERVED_DOMAINS = ('example.com', 'example.net', 'example.org')
RESERVED_SUFFIXES = ('.example', '.test', '.invalid', '.localhost', '.example.com', '.example.net', '.example.org')
DOMAIN = re.compile(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}')


def first_result(payload):
    if isinstance(payload, list):
        return payload[0] if payload else None
    if not isinstance(payload, dict):
        return None
    for key in ('results', 'data', 'items'):
        value = payload.get(key)
        if isinstance(value, list):
            return value[0] if value else None
        if isinstance(value, dict):
            return first_result(value)
    return None


def results(payload):
    items = payload.get('results', []) if isinstance(payload, dict) else []
    return items if isinstance(items, list) else []


def capture(item):
    """The provider's acquisition time of a page, normalised to UTC; never the request time."""
    if not isinstance(item, dict):
        return None
    for key in ('acquired_at', 'captured_at', 'snapshot_date', 'timestamp'):
        value = item.get(key)
        if isinstance(value, str):
            try:
                return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')
            except ValueError:
                pass
    return None


def historical_as_of():
    """The Time Machine `as_of`: KEENABLE_QUERY_TIME, else KEENABLE_LOOKBACK_DAYS ago."""
    config = settings()
    if config.keenable_query_time:
        try:
            value = datetime.fromisoformat(config.keenable_query_time.replace('Z', '+00:00'))
        except ValueError as exc:
            raise ProviderError('KEENABLE_QUERY_TIME is not an ISO date') from exc
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
    else:
        value = datetime.now(timezone.utc) - timedelta(days=config.keenable_lookback_days)
    if value > datetime.now(timezone.utc):
        raise ProviderError('Keenable historical date is in the future')
    return value.astimezone(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def same_page(left, right):
    def key(url):
        parts = urlparse(url)
        return parts.scheme, (parts.hostname or '').removeprefix('www.'), parts.path.rstrip('/'), parts.query
    return key(left) == key(right)


def host(url):
    return urlparse(url).hostname if isinstance(url, str) else None


def real_company_domain(value):
    """A syntactically valid, non-reserved domain, lowercased without www; else None."""
    if not isinstance(value, str):
        return None
    domain = value.strip().lower().removeprefix('www.')
    if not DOMAIN.fullmatch(domain) or domain in RESERVED_DOMAINS or domain.endswith(RESERVED_SUFFIXES):
        return None
    return domain


def relevant_evidence_result(payload, company_domain):
    """The first dated search result that is on the company's site or names the company."""
    brand = company_domain.split('.')[0].replace('-', ' ')
    for item in results(payload)[:10]:
        if not isinstance(item, dict) or not isinstance(item.get('url'), str) or not isinstance(item.get('snippet'), str) or not capture(item):
            continue
        parsed = urlparse(item['url'])
        if parsed.scheme not in ('http', 'https') or not parsed.hostname:
            continue
        text = f"{item.get('title', '')} {item['snippet']}".lower()
        site = parsed.hostname.lower().removeprefix('www.')
        on_company_site = site == company_domain or site.endswith('.' + company_domain)
        named_in_text = company_domain in text or (len(brand) >= 5 and re.search(r'(?<!\w)' + re.escape(brand) + r'(?!\w)', text))
        if on_company_site or named_in_text:
            return item
    return None


def day(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).date().isoformat()


def timestamp(epoch):
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat().replace('+00:00', 'Z')
