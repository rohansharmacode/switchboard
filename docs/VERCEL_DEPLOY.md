# Deploy Switchboard on Vercel

This repository deploys the Next.js frontend and FastAPI backend in one Vercel project. `vercel.json` sends `/api/logo` and `/api/llm/*` to Next.js, campaign and wallet API paths to FastAPI, and other paths to Next.js. The backend starts each campaign run with a signed request to its own `/api/internal/run/{id}` endpoint (the deployment has no Vercel Queues consumer) and stores credits, results, and SSE events in Supabase PostgreSQL. Set `RUN_SECRET` in the Production environment to sign those requests.

## One-time project setup

1. In the existing Vercel project for `switchboard-five-iota.vercel.app`, set the Framework Preset to **Services** and keep the repository root as the project root. Confirm `main` is the production branch. Enable Fluid Compute.
2. Connect a Supabase project through the Vercel Marketplace. Use a transaction-pooler PostgreSQL URL (port `6543`) for the backend. The integration supplies `POSTGRES_URL`; if it points to another connection mode, set `DATABASE_URL` to the transaction-pooler URL instead. The backend prefers `DATABASE_URL` when both are present. Keep database credentials in Vercel environment settings.
3. Add the backend variables below to the Vercel **Production** environment. The frontend build defaults to live API mode and the same-origin `/api` route on Vercel. If `NEXT_PUBLIC_API_MODE` or `NEXT_PUBLIC_API_BASE_URL` already exist in project settings, set them to `live` and `/` respectively (or remove them to use the defaults).
4. Add the three GitHub Actions secrets below to the repository. The workflow tests every pull request to `main`; after tests pass on a `main` push, it checks that the required Vercel Production variables are present, builds in live API mode, and deploys the existing Vercel project. `vercel.json` disables Vercel's separate Git-triggered deployment for `main` to avoid duplicate production releases. Configure the secrets and Production variables before deploying.

## GitHub Actions secrets

| Secret | Where to get it |
|---|---|
| `VERCEL_TOKEN` | Create an access token in Vercel account settings with access to this project. |
| `VERCEL_ORG_ID` | `orgId` in `.vercel/project.json` after linking this repository to the existing Vercel project. |
| `VERCEL_PROJECT_ID` | `projectId` in the same file. |

The workflow reads deployment environment variables from Vercel during `vercel pull`. Provider keys and database credentials do not belong in GitHub Actions secrets or the repository.

## Vercel Production environment variables

| Variable | Value or source |
|---|---|
| `POSTGRES_URL` or `DATABASE_URL` | Supabase transaction-pooler PostgreSQL connection string. Marketplace integration normally injects `POSTGRES_URL`. |
| `KEENABLE_API_KEY` | Existing Keenable key from local `backend/.env`. |
| `BUILTWITH_API_KEY` | Existing BuiltWith key from local `backend/.env`. |
| `VERDA_API_KEY` | Verda inference key (already set in the Vercel project for the frontend `/api/llm` routes; the backend reads the same variable). |
| `CREEM_API_KEY` | Existing Creem **test-mode** API key. |
| `CREEM_TOPUP_PRODUCT_ID` | Existing 500-credit test product ID. |
| `CREEM_TEST_MODE` | `true` while using test checkout. |
| `FRONTEND_SUCCESS_URL` | `https://switchboard-five-iota.vercel.app/wallet` |
| `FRONTEND_ORIGINS` | `https://switchboard-five-iota.vercel.app` (add exact preview origins if needed). |
| `MAX_COMPETITORS` | `1` for the low-credit demo. |
| `MAX_LEADS` | `3` for the low-credit demo. |
| `BUILTWITH_CACHE_HOURS` | `168` to retain BuiltWith results for seven days in Supabase. |
| `BUILTWITH_CHANGES_ENABLED` | `false` until the separate Change API allocation is funded. |

Keenable Time Machine is an Early Access API that must be enabled for the Keenable organization. When it is unavailable or has no capture for a pricing URL, the backend continues with current pricing and BuiltWith leads but makes no historical price-change claim.

`CREEM_WEBHOOK_SECRET` is optional for the test-mode polling flow. Set it only after registering `/api/webhooks/creem` as a Creem webhook. `PUBLIC_BASE_URL` is not used by the current credit checkout flow.

The Supabase database starts empty. The credits and campaigns in local `backend/switchboard.sqlite3` are not copied automatically. Complete a new Creem test checkout on the deployed site to fund the hosted wallet.

The API currently has one shared demo account and no user authentication. Protect the public demo before storing real customer credits or exposing it to general traffic.

## Local check

`vercel dev --local` starts both services and a local queue broker. It requires `uv` 0.9.25 or newer. The local routing check should return JSON from `/api/pricing` and HTML from `/`.
