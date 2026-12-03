# Switchboard

**Your competitor just changed their pricing. Their unhappy customers are your best leads.** Switchboard finds your direct competitors, proves what changed on their pricing pages with dated before-and-after quotes, finds real companies that use each competitor, and qualifies the ones worth contacting, all grounded in cited sources and billed per step in prepaid credits.

Live demo: <https://switchboard-five-iota.vercel.app> (Creem **test mode**: pay with a test card, no real money).

- **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md), with C4 and workflow diagrams
- **API contract:** [docs/API_CONTRACT.md](docs/API_CONTRACT.md) · interactive docs at `/api/docs`
- **Agent API:** [docs/AGENT_API.md](docs/AGENT_API.md)

---

## Contents

1. [What it does](#what-it-does)
2. [How it works](#how-it-works)
3. [Tech stack](#tech-stack)
4. [Repository layout](#repository-layout)
5. [Quick start](#quick-start)
6. [Configuration](#configuration)
7. [API overview](#api-overview)
8. [Credits and payments](#credits-and-payments)
9. [Testing](#testing)
10. [Deployment](#deployment)
11. [Troubleshooting](#troubleshooting)
12. [Limitations and roadmap](#limitations-and-roadmap)
13. [Documentation index](#documentation-index)
14. [Design credit](#design-credit)

## What it does

| Step | What you get | Source |
|---|---|---|
| Competitors | Up to five direct competitors with an official pricing page, best known first | Keenable search, chosen by the LLM from the results |
| Switch triggers | Price changes quoted word for word from the pricing page now and a year ago, with both capture dates | Keenable fetch and Time Machine, compared by the LLM |
| Prospects | Real companies that use each competitor's technology, with first and last detection dates | BuiltWith Lists |
| Evidence and fit | A cited web source naming the company, an intent score from 0 to 100 and a one-line reason | Keenable search, assessed by the LLM |
| Live run view | Every step as it happens: source, credits, Keenable and BuiltWith calls, LLM model, latency and cost | Server-Sent Events |
| Wallet | Prepaid credits, an append-only ledger and automatic refunds for unqualified leads | Creem checkouts |

Campaigns that fail or finish can be started again with **Run again**. Outside AI agents can use the same engine with their own API key and wallet ([Agent API](docs/AGENT_API.md)).

## How it works

A run is a fixed pipeline with five LLM decision points. The LLM only **selects and judges**: it picks from lists of sources we give it, and every quote it returns must appear word for word in the source. Everything else is deterministic code.

```mermaid
flowchart LR
    A["Product URL"] --> B["Find competitors<br/>Keenable search"]
    B --> C{{"LLM: choose<br/>pricing pages"}}
    C --> D["Pricing page now<br/>and a year ago<br/>Keenable fetch + Time Machine"]
    D --> E{{"LLM: grounded<br/>price change?"}}
    E --> F["Companies using<br/>the competitor<br/>BuiltWith"]
    F --> G{{"LLM: shortlist<br/>by ICP and region"}}
    G --> H["Evidence search<br/>per lead<br/>Keenable"]
    H --> I{{"LLM: qualify<br/>and score"}}
    I --> J["Qualified leads<br/>(unqualified refunded)"]
```

The full workflow, sequence diagrams, data model and design decisions are in [ARCHITECTURE.md](ARCHITECTURE.md).

**Grounding rules, in short**

- Selections are indices into the results; the model cannot add a URL or a company.
- A price change needs the before and after quotes to appear exactly in the two captures.
- A lead scores above 60 only when a Keenable source names the company.
- Missing history, a missing BuiltWith list or a cached answer never invent anything; they are reported as such.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, TanStack Query, Zod, Tailwind CSS 4, Lucide icons |
| Backend | Python 3.12+, FastAPI, httpx, psycopg 3, Pydantic |
| Database | PostgreSQL on Supabase (transaction pooler) in production, SQLite locally |
| LLM | Verda Inference (Germany): DeepSeek V4.1 Flash, GLM 5.4 fallback |
| Data providers | Keenable (search, fetch, Time Machine), BuiltWith (Lists, Change) |
| Payments | Creem (test mode) |
| Hosting | One Vercel project with two services (Next.js and FastAPI), region `dub1` |
| Tooling | pnpm 10, uv, Vitest, Playwright, ESLint, GitHub Actions |

## Repository layout

```text
.
├── app/                     Next.js routes: / · /new · /c/[id]/{,competitors,prospects,outreach} · /wallet · /pricing
│   └── api/                 Next.js route handlers: /api/logo (logo proxy), /api/llm/* (standalone Verda endpoints)
├── components/              UI by feature: campaign, run, competitors, prospects, wallet, shell, ui, ...
├── lib/
│   ├── api/                 The only way the UI talks to the backend
│   │   ├── api.ts           SwitchboardApi interface (live and mock implement it)
│   │   ├── client.ts        Live client: fetch + SSE, the only file that calls fetch
│   │   ├── mock/            In-browser mock backend with demo datasets
│   │   ├── types.ts         Zod schemas for every response
│   │   ├── adapter.ts       Raw JSON to schema shape
│   │   └── queries.ts       TanStack Query hooks, 402 handling, run stream
│   ├── llm/                 Verda client for the Next.js /api/llm routes
│   └── copy.ts              All UI text
├── backend/
│   ├── main.py              ASGI entrypoint (Vercel `main:app`, `uvicorn backend.main:app`)
│   ├── worker.py            Vercel Queues consumer (kept for when a queue is configured)
│   ├── switchboard/         The backend package; see ARCHITECTURE.md §4
│   │   ├── api/             HTTP routers, schemas, error handlers
│   │   ├── pipeline/        The run: runner, competitors, prospects, billing, parsing
│   │   ├── providers/       keenable, builtwith, creem, verda, llm, http
│   │   └── *.py             campaigns, payments, agents, scheduler, events, ledger, cache, db, config
│   └── tests/               unittest suite (SQLite, all providers faked)
├── scripts/                 Env check for deploys, backend fixture capture, demo reset
├── tests/                   Playwright end-to-end demo path (mock mode)
├── docs/                    API contract, Agent API, deployment and design notes
├── ARCHITECTURE.md
└── vercel.json              Services and /api routing
```

## Quick start

### Prerequisites

- Node.js 22+ and pnpm 10 (`corepack enable`, or `npx pnpm@10.28.0 ...`)
- Python 3.12 to 3.14, and optionally [uv](https://docs.astral.sh/uv/)

### 1. Frontend only, in mock mode (no keys needed)

```sh
pnpm install
pnpm dev
```

Open <http://localhost:3000>. Mock mode runs the whole product in the browser with demo datasets, a fake wallet and a fake checkout.

### 2. Full stack locally (live mode)

```sh
# Backend
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt        # or: uv pip install --python .venv/bin/python -r backend/requirements.txt
cp backend/.env.example backend/.env                      # then add your provider keys
.venv/bin/uvicorn backend.main:app --reload --port 8000

# Frontend, in a second terminal
NEXT_PUBLIC_API_MODE=live NEXT_PUBLIC_API_BASE_URL=http://localhost:8000 pnpm dev
```

- With `DATABASE_URL` empty the backend uses `backend/switchboard.sqlite3`. **Do not point a local backend at the production database**: it would also restart production's unfinished runs on your machine.
- Use a single Uvicorn worker locally; runs execute as tasks in that process.
- Check it: <http://localhost:8000/api/health> and <http://localhost:8000/api/docs>.
- A live run calls Keenable, BuiltWith and Verda with your keys and spends their credits. Lower `MAX_COMPETITORS` and `MAX_LEADS` for cheap test runs.

### 3. First run

1. Open **New campaign**, enter a product URL (or pick a preset), optionally a region and an ideal customer.
2. **Start run**. With an empty wallet you get a top-up dialog; pay with a Creem test card. The run starts on its own once the credits land.
3. Watch the **Run** tab, then open **Competitors** and **Prospects**.

## Configuration

### Backend (`backend/.env`, or Vercel environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` / `POSTGRES_URL` | empty | PostgreSQL URL (Supabase transaction pooler, port 6543). Empty means SQLite. |
| `SWITCHBOARD_DB` | `backend/switchboard.sqlite3` | SQLite file for local development |
| `KEENABLE_API_KEY` | | Required for runs |
| `BUILTWITH_API_KEY` | | Required for runs |
| `VERDA_API_KEY` | | Required for runs (Verda inference key) |
| `LLM_MODEL` / `LLM_FALLBACK_MODEL` | `deepseek-4-1-flash-1017` / `glm-5-4` | Verda models; an empty fallback turns it off |
| `CREEM_API_KEY`, `CREEM_TOPUP_PRODUCT_ID` | | Creem test-mode key and the 500-credit product |
| `CREEM_TEST_MODE` | off (`true` in `.env.example`) | Must be `true` for the demo: test-mode API, and the wallet settles checkouts by polling Creem |
| `CREEM_WEBHOOK_SECRET` | empty | Only needed when the Creem webhook is registered |
| `FRONTEND_ORIGINS` | `http://localhost:3000` | CORS origins; the first one is also where runs are started on Vercel |
| `FRONTEND_SUCCESS_URL` | first origin + `/wallet` | Where Creem returns after payment |
| `RUN_SECRET` | falls back to another server secret | Signs internal run requests. Set it in production. |
| `MAX_COMPETITORS` / `MAX_LEADS` | `3` / `10` | Bound provider calls and lead charges per run |
| `CREDITS_PER_RUN` / `CREDITS_PER_LEAD` | `20` / `40` | Prices in credits |
| `TECH_RECENCY_DAYS` | `90` | A BuiltWith detection older than this is refunded as stale |
| `KEENABLE_HISTORY_DAYS` | `365` | Time Machine reads pricing pages as of this many days ago |
| `KEENABLE_QUERY_TIME` | `2026-01-01` | Date of the dated-search fallback when Time Machine has no capture |
| `KEENABLE_CACHE_HOURS` | `24` | Search and live-fetch cache (`0` turns it off) |
| `KEENABLE_HISTORY_CACHE_HOURS`, `BUILTWITH_CACHE_HOURS`, `PROSPECT_ASSESSMENT_CACHE_HOURS` | `168` | Other caches, in hours |
| `BUILTWITH_CHANGES_ENABLED` | `false` | Turn on BuiltWith Change triggers when that allocation is funded |

### Frontend (`.env.local`, or Vercel)

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_MODE` | `mock` locally, `live` on Vercel | Mock backend in the browser, or the real one |
| `NEXT_PUBLIC_API_BASE_URL` | empty (same origin) | Backend URL in live mode, for example `http://localhost:8000` |
| `VERDA_API_KEY`, `LLM_ROUTE_SECRET` | | Server-only, for the standalone `/api/llm/*` routes |

Secrets never go in the repository or in `NEXT_PUBLIC_*` variables. `.env*` files are git-ignored except the examples.

## API overview

All paths start with `/api`. JSON in and out; every error is `{ "error": "...", "message": "..." }`. Full contract: [docs/API_CONTRACT.md](docs/API_CONTRACT.md). Interactive docs: `/api/docs` (OpenAPI at `/api/openapi.json`).

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/campaigns/estimate` | Credit range for one run |
| `POST` | `/api/campaigns` | Start a campaign (201, or 402 with a checkout link) |
| `GET` | `/api/campaigns` | Recent campaigns with ROI |
| `GET` | `/api/campaigns/{id}` | Campaign status and ROI |
| `POST` | `/api/campaigns/{id}/rerun` | Start a new campaign with the same inputs |
| `GET` | `/api/campaigns/{id}/events` | Live run events (SSE, resumable with `last_event_id`) |
| `GET` | `/api/campaigns/{id}/competitors` | Competitors with their switch triggers |
| `GET` | `/api/campaigns/{id}/prospects` | Prospects with evidence (`competitor`, `min_score` filters) |
| `GET` | `/api/wallet` | Balance, ledger and packs; settles paid test checkouts |
| `POST` | `/api/wallet/topup` | Creem checkout for a credit pack |
| `GET` | `/api/pricing` | Credits per action |
| `POST` | `/api/webhooks/creem` | Creem webhook (HMAC signed) |
| `GET` | `/api/health` | Liveness and database reachability |
| `*` | `/api/agent/v1/*` | Agent API: keys, wallet, top-up, campaigns, rerun ([docs](docs/AGENT_API.md)) |

Example:

```sh
curl -s -X POST http://localhost:8000/api/campaigns \
  -H 'content-type: application/json' \
  -d '{"product_url": "https://creem.io", "region": "EU", "icp": "B2B SaaS, 10 to 200 staff"}'
```

## Credits and payments

- A run costs **20 credits**, each researched lead **40**. Unqualified and stale leads are refunded automatically, in the same transaction as the charge.
- **500 credits cost €9**, bought through a Creem checkout in test mode.
- If the wallet runs out mid-run, the run pauses, the UI shows a top-up link, and the run resumes after payment without charging finished steps again.
- A failed run refunds its run fee. The ledger is append-only: database triggers reject edits and deletes.

## Testing

| What | Command | Notes |
|---|---|---|
| Backend unit and API tests | `.venv/bin/python -m unittest discover -s backend/tests -q` | Temporary SQLite, every provider faked, never touches `DATABASE_URL`. Set `SWITCHBOARD_TEST_DATABASE_URL` to run against a disposable PostgreSQL database. |
| Frontend unit and contract tests | `pnpm test` | Includes the live client against a fixture recorded from the real backend |
| Lint and types | `pnpm lint` and `pnpm typecheck` | |
| Production build | `VERCEL=1 pnpm build` | Live API mode, as on Vercel |
| End-to-end demo path | `pnpm e2e` | Playwright against a production build in mock mode |

After changing a backend response, re-record the frontend fixture with `.venv/bin/python scripts/capture-backend-fixture.py` (no keys or network needed) and run `pnpm test`.

CI (`.github/workflows`) runs all of the above except `e2e` on every pull request and push to `main`.

## Deployment

Production deploys from `main` through GitHub Actions: tests, then `vercel pull` → `scripts/check-vercel-env.py` → `vercel build` → `vercel deploy --prebuilt --prod`. Vercel's own Git deployment is turned off for `main` to avoid double releases. Setup, secrets and environment variables: [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md).

On Vercel, a campaign run starts with a signed request from the backend to its own `POST /api/internal/run/{id}` and runs in that function (up to 300 s) under a database lease. Polling a campaign restarts a run whose function stopped. See [ARCHITECTURE.md §6.3](ARCHITECTURE.md#63-where-a-run-executes-and-recovery).

A container image for other hosts: `docker build -f Dockerfile.backend -t switchboard-backend .`, run with a persistent `/data` volume and one process.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| `503 configuration_error: Missing provider configuration` | `KEENABLE_API_KEY`, `BUILTWITH_API_KEY` or `VERDA_API_KEY` is not set for the backend |
| Start run always opens the top-up dialog | The wallet has fewer than 20 credits; pay the test checkout, the wallet polls Creem and the run starts |
| Run shows "Run failed" | Open the Run tab: the banner shows the provider error. The run fee is refunded; use **Run again** |
| A run stays "running" on Vercel | The start request was lost or the function stopped; opening the campaign restarts it once the lease expires |
| Frontend shows schema mismatch errors in the console | Backend and frontend disagree on a response; the console names the endpoint and fields |
| Local backend restarts old runs on start-up | Expected for SQLite: unfinished runs resume. Never point it at the production database |
| Price changes never appear | Time Machine needs Early Access on the Keenable account; without a capture there is no price claim |

## Limitations and roadmap

- One shared web wallet without user accounts (fine for test mode, not for real money).
- Triggers come only from pricing-page diffs and BuiltWith technology changes. Acquisitions (such as Stripe buying Lemon Squeezy), shutdowns and terms changes are not yet searched for; a grounded "competitor news" step is the next planned addition.
- Outreach drafts, discount offers and the payment pipeline are designed in the UI but deferred in the backend.
- See [ARCHITECTURE.md §12](ARCHITECTURE.md#12-risks-and-technical-debt) for technical debt.

## Documentation index

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Context, containers, components, workflow and sequence diagrams, data model, decisions |
| [docs/API_CONTRACT.md](docs/API_CONTRACT.md) | Request and response shapes the frontend relies on |
| [docs/AGENT_API.md](docs/AGENT_API.md) | API for external AI agents with per-key wallets |
| [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md) | Vercel, Supabase and GitHub Actions setup |
| [docs/DEPLOYMENT_HANDOFF.md](docs/DEPLOYMENT_HANDOFF.md) | Restart point for deployment work |
| [docs/BACKEND_PASSDOWN.md](docs/BACKEND_PASSDOWN.md) | Product scope and provider notes |
| [docs/VERDA_SWAP.md](docs/VERDA_SWAP.md) | Why and how the LLM steps run on Verda |
| [docs/FRONTEND_PLAN.md](docs/FRONTEND_PLAN.md), [docs/SCREEN_BRIEF.md](docs/SCREEN_BRIEF.md) | Frontend plan and screen briefs |
| [backend/README.md](backend/README.md) | Backend details: modules, providers, caching, run behaviour |

## Design credit

The visual style follows the Dub design system reference on Refero (https://styles.refero.design/style/b0d80806-b724-4ed1-a1d1-074edd3c9bc9). Only the visual style is used: no logos, names or brand assets.
