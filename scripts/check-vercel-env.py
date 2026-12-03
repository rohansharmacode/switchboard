"""Fail deployment before upload when required Production settings are absent.

Reads the file created by `vercel pull`; never prints credential values.
"""

from pathlib import Path
import re
import sys


REQUIRED = (
    'KEENABLE_API_KEY',
    'BUILTWITH_API_KEY',
    'ANTHROPIC_API_KEY',
    'CREEM_API_KEY',
    'CREEM_TOPUP_PRODUCT_ID',
    'FRONTEND_ORIGINS',
    'FRONTEND_SUCCESS_URL',
)


def main(path: Path) -> int:
    if not path.is_file():
        print(f'::error::Vercel Production environment file is missing: {path}')
        return 1

    values = {}
    for line in path.read_text().splitlines():
        match = re.match(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$', line)
        if match:
            values[match.group(1)] = match.group(2).strip().strip('"\'')

    missing = [key for key in REQUIRED if not values.get(key)]
    if not (values.get('DATABASE_URL') or values.get('POSTGRES_URL')):
        missing.append('DATABASE_URL or POSTGRES_URL (Supabase transaction pooler)')
    if values.get('CREEM_TEST_MODE', '').lower() != 'true':
        missing.append('CREEM_TEST_MODE=true')
    if missing:
        print('::error::Set these Vercel Production environment variables before deploying: ' + ', '.join(missing))
        return 1

    print('Required Vercel Production environment variables are present.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main(Path(sys.argv[1])))
