# Switchboard deployment handoff

This file is the restart point for deploying the current backend work. Read `docs/VERCEL_DEPLOY.md` for the fuller setup guide and `docs/BACKEND_PASSDOWN.md` for product and API context. Do not copy credential values into this file or commit `backend/.env`.

## Current state (2026-12-03)

- Working branch: `backend`. The branch is clean and its latest commit before this handoff is `64cd7ba`. The deployment work is committed locally; it has not been merged into or pushed to `main` by this session.
- The existing public site is `https://switchboard-five-iota.vercel.app`. Its deployed build still uses the mock API. The new live frontend and backend have not been deployed there yet.
- `vercel.json` defines one Vercel Services project: Next.js for the frontend and its `/api/logo` and `/api/llm/*` routes, FastAPI for campaign and wallet API paths, Vercel Queues for campaign jobs, and Supabase PostgreSQL for persistent state. `.github/workflows/vercel.yml` verifies pull requests and deploys a passing `main` push. Vercel's separate Git deployment for `main` is disabled to avoid duplicate releases.
- Local checks passed: 22 backend tests, 29 frontend tests, lint, typecheck, `VERCEL=1 pnpm build`, `actionlint`, Vercel local routing for `/` and `/api/pricing`, and a local PostgreSQL concurrency/ledger check. These do not replace a hosted smoke test.
- Local `backend/.env` contains provider credentials and is ignored by Git. Never print or commit its values. There is no hosted Supabase connection or Vercel project configuration recorded in the repository.
- The API currently uses one shared demo wallet without user authentication. Do not treat it as ready for real customer accounts.

## Where to put the required values

### GitHub repository: Actions secrets

Open **GitHub → `rohansharmacode/switchboard` → Settings → Secrets and variables → Actions → New repository secret** (`https://github.com/rohansharmacode/switchboard/settings/secrets/actions`). Add:

| Secret | Source |
|---|---|
| `VERCEL_TOKEN` | Create in Vercel account settings under Tokens, with access to the existing Switchboard project. |
| `VERCEL_ORG_ID` | `orgId` from `.vercel/project.json` after linking this repository to that existing project. |
| `VERCEL_PROJECT_ID` | `projectId` from the same `.vercel/project.json`. |

These are consumed by the GitHub Actions deployment job. No provider API keys need to be added to GitHub. Do not paste token values into chat.

### Vercel project: Production environment variables

Open **Vercel → the existing project serving `switchboard-five-iota.vercel.app` → Settings → Environment Variables**. Add the following to **Production** (and Preview only if you intend preview runs):

| Variable | Value or source |
|---|---|
| `POSTGRES_URL` or `DATABASE_URL` | Supabase PostgreSQL transaction-pooler URL (port `6543`). The Supabase Vercel Marketplace integration normally adds `POSTGRES_URL`; `DATABASE_URL` takes precedence if both exist. |
| `KEENABLE_API_KEY` | Copy from local `backend/.env`. |
| `BUILTWITH_API_KEY` | Copy from local `backend/.env`. |
| `VERDA_API_KEY` | Verda inference key (already set in the Vercel project for the frontend `/api/llm` routes; the backend reads the same variable). |
| `CREEM_API_KEY` | Copy the Creem **test-mode** key from local `backend/.env`. |
| `CREEM_TOPUP_PRODUCT_ID` | Copy the existing 500-credit Creem **test** product ID from local `backend/.env`. |
| `CREEM_TEST_MODE` | `true` while using test checkout. |
| `FRONTEND_SUCCESS_URL` | `https://switchboard-five-iota.vercel.app/wallet` |
| `FRONTEND_ORIGINS` | `https://switchboard-five-iota.vercel.app` |
| `MAX_COMPETITORS` | `1` for the low-credit demo. |
| `MAX_LEADS` | `3` for the low-credit demo. |
| `BUILTWITH_CACHE_HOURS` | `168` (seven days). |
| `BUILTWITH_CHANGES_ENABLED` | `false` until Change API credits are available. |

The Vercel frontend build defaults `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=/`. If either variable already exists in the project settings, set those exact values or remove the override. `CREEM_WEBHOOK_SECRET` is optional for the current test-mode checkout polling flow; no webhook registration or public backend URL is needed to credit completed test checkouts.

### Vercel and Supabase project settings

- In the **existing** Vercel project, use framework preset **Services**, repository root `.`, production branch `main`, and enable Fluid Compute.
- Connect a Supabase project through Vercel Marketplace, or supply a Supabase transaction-pooler URL manually. A fresh database starts with an empty wallet; local SQLite credits do not transfer.
- Link the local repo to the **existing** Vercel project with `vercel link` to obtain `.vercel/project.json` for the two GitHub IDs. The `.vercel` directory is local configuration and must stay uncommitted.

## Continue from here

1. Confirm `git status --short --branch` shows `backend` and a clean tree. Read `docs/VERCEL_DEPLOY.md` and the workflow before changing deployment behavior.
2. Set the GitHub secrets, Vercel Production variables, Supabase connection, and project settings above. The user can set them directly in those dashboards; the agent does not need to see secret values.
3. Merge `backend` into `main` through the repository's normal review flow and push `main`. The GitHub Actions workflow runs verification, then `vercel pull`, `vercel build --prod`, and `vercel deploy --prebuilt --prod` to the linked project. Do not expect Vercel's Git integration to deploy `main` independently.
4. Check the Actions deployment result and hosted `/api/pricing`, homepage live API mode, wallet, and a real Creem test checkout. Fund the hosted wallet with a new test checkout, then run one small campaign and verify events and persisted credits. Resolve any hosted-only failures and commit each working fix.

Discount outreach and per-prospect offers remain deferred by the user's instruction. Keenable competitor discovery and BuiltWith result caching are already implemented. Avoid redoing those features when resuming.
