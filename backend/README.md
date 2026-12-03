# Switchboard API

Run from the repository root:

```sh
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

Run the tests from the repository root with `.venv/bin/python -m unittest discover -s backend/tests -q`. They always use a temporary SQLite file, never the `DATABASE_URL` in `backend/.env`; set `SWITCHBOARD_TEST_DATABASE_URL` to run them against a disposable PostgreSQL database. With the server running, the OpenAPI docs are at `http://localhost:8000/api/docs` (`/api/openapi.json` for the schema) and `GET /api/health` reports database reachability.

## Layout

`main.py` (ASGI app) and `worker.py` (Vercel Queues subscriber) are thin entrypoints; everything else is in the `switchboard` package. Dependencies point downwards only.

| Module | Responsibility |
|---|---|
| `api/` | Routers (`campaigns`, `wallet`, `webhooks`, `agents`, `system`), request and response schemas, error handlers. No business logic. |
| `campaigns.py`, `payments.py`, `scheduler.py`, `agents.py` | Campaign records and start; Creem top-ups, settlement and the webhook; where runs execute (Vercel Queues or local tasks) and run leases; Agent API keys and per-key wallets ([docs/AGENT_API.md](../docs/AGENT_API.md)). |
| `pipeline/` | The run: `runner` orchestrates `competitors` (pricing pages, triggers) and `prospects` (BuiltWith leads, evidence, qualification); `billing` charges credits and pauses for top-ups; `parsing` holds pure payload helpers. |
| `providers/` | Keenable, BuiltWith and Creem clients over a shared `http` transport; `verda` streams LLM calls with model fallback and `llm` holds the five LLM steps, all through `verda.structured()`. |
| `events.py`, `ledger.py`, `cache.py` | Run events and the SSE stream; the append-only credit ledger, one wallet per account (`demo` or an agent key); the provider response cache. |
| `db.py`, `config.py`, `errors.py` | SQLite/PostgreSQL connections and schema; settings from the environment; errors that map to the API error body. |

Set the variables in `backend/.env.example` in the process environment. `FRONTEND_ORIGINS` includes the current Vercel production origin; add each preview origin as needed. Local development uses SQLite. Set `DATABASE_URL` to a hosted PostgreSQL connection string for serverless deployments; schema and append-only ledger triggers initialize at startup. The API uses a single demo account with no authentication, so protect any public demo deployment. Set `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` in the frontend.

Create one Creem test product for credit top-ups. In test mode, `GET /api/wallet` checks pending checkout IDs with Creem's authenticated API and grants credits only after Creem reports `completed`. The frontend already polls this route after checkout, so no webhook secret or public backend URL is needed for the test demo. `POST /api/webhooks/creem` remains available for a later hosted deployment; configure `CREEM_WEBHOOK_SECRET` before enabling that route. Start with zero credits, create a top-up checkout, and pay it to fund a campaign.

Keenable, BuiltWith, and Verda keys are required for a live run. The five LLM steps (competitor names, competitor selection, price change, prospect shortlist and prospect assessment) run on open models served by Verda Inference in Germany (`VERDA_API_KEY`; model `LLM_MODEL`, default `deepseek-4-1-flash-1017` with thinking off, falling back to `LLM_FALLBACK_MODEL`, default `glm-5-4`, on 429, 5xx or timeout). Calls are streamed, and each LLM event carries an `llm` object with model, latency, tokens and USD cost; `counters` add `llm_calls` and `llm_cost_usd`. Keenable searches for competitors and their pricing pages. When the broad search finds no pricing pages, the LLM names up to five direct competitors (the best-known alternatives plus any named in the results), and the runner performs one targeted Keenable pricing search per name, keeping one pricing page per competitor, preferably on its own site. The LLM then selects up to five direct pricing pages, best known first, before any BuiltWith lookup; the selection is cached for seven days. Every selected competitor's pages and BuiltWith listing are fetched at once. `MAX_COMPETITORS` and `MAX_LEADS` bound the provider lookups and lead charges per run; lower them for a low-credit demo. The runner reads the same pricing URL through Keenable's Time Machine fetch API as of midnight UTC a year back by default (`KEENABLE_HISTORY_DAYS`, 365). When Time Machine has no `ok` capture, it tries a point-in-time Keenable search of that URL as of `KEENABLE_QUERY_TIME` (default `2026-01-01`). It records a price change only when the earlier copy has a real acquisition timestamp and the quote comparison is grounded in both copies. A missing historical copy creates no price claim. Pricing summaries are plain text without markdown. Integration counters include cached answers, so a repeat run shows the same steps; cached LLM answers are reported with their model and zero cost. Keenable searches and live fetches are cached for 24 hours by default (`KEENABLE_CACHE_HOURS`, `0` turns the cache off) and historical fetches for seven days. Independent Keenable calls run concurrently: the per-name pricing searches, a pricing page with its Time Machine copy, and the evidence searches for the shortlisted leads; events keep their order and leads are still billed one at a time. BuiltWith Lists API detection dates are used for lead recency. Successful BuiltWith list and change responses are cached for seven days by default (`BUILTWITH_CACHE_HOURS`); cached reads do not spend additional BuiltWith API credits. The BuiltWith Change API is off by default because it uses a separate credit allocation; set `BUILTWITH_CHANGES_ENABLED=true` only when that allocation is funded. The runner continues with Lists evidence if Change is unavailable. Contacts are outside the current frontend contract and are not fetched. A failed provider call sets the campaign to `failed`, refunds its run charge once, and emits an error event. A run costs 20 credits and each lead costs 40 credits by default; both prices can be set with `CREDITS_PER_RUN` and `CREDITS_PER_LEAD`. Unqualified leads are charged and refunded atomically. Integration calls are counted but do not spend Switchboard credits. Discount offers and outreach are deferred.

Locally, the FastAPI process runs campaigns and stores stream events in SQLite. Use a single Uvicorn worker for that mode.

For live lead discovery, BuiltWith Lists supplies actual domains, detection dates, and any available company metadata. The runner skips reserved example domains and the user's own or competitor domain, checks Keenable results for an explicit mention of each account before attaching them as evidence, and asks the LLM to assess the account against the campaign's product URL, region, and ICP. The assessment and source queries are cached; the prospect response includes a fit reason and cited evidence. A stale detection or rejected account is refunded. Company accounts are the current lead unit; named contacts and outreach remain deferred. Time Machine access is an Early Access Keenable feature: if the key lacks access or no stored copy exists, the run continues without a historical price claim.

On Vercel, a run starts with an HMAC-signed request (`RUN_SECRET`) to `POST /api/internal/run/{id}`, which runs the campaign in its own function invocation under a database lease, so two requests cannot run the same campaign at once. The deployment registers no Vercel Queues consumer; `worker.py` is kept for when it does. `GET /api/campaigns/{id}` restarts a running campaign whose lease has expired. On a preview deployment (behind Vercel login) the run request goes back to the `*.vercel.app` host the person is using, with their cookie. Stream events live in PostgreSQL, and SSE polls that store across function instances. A paused run returns control to the queue and is rescheduled after a credit top-up. Supabase's Vercel Marketplace integration supplies `POSTGRES_URL`; use its transaction pooler connection string. The backend disables prepared statements for that mode.

## Vercel deployment

Use the [Vercel deployment guide](../docs/VERCEL_DEPLOY.md) for the combined Next.js and FastAPI project, Supabase database, and main-branch deployment workflow. The current public Vercel page remains in mock mode until that configuration is deployed.

## Alternative container deployment

A container build is available at the repository root:

```sh
docker build -f Dockerfile.backend -t switchboard-backend .
docker run -p 8000:8000 -v switchboard-data:/data --env-file backend/.env -e SWITCHBOARD_DB=/data/switchboard.sqlite3 -e FRONTEND_SUCCESS_URL=https://switchboard-five-iota.vercel.app/wallet switchboard-backend
```

Use a host with a persistent `/data` volume and one process. Set `FRONTEND_ORIGINS` to the exact Vercel origin. For a separate backend host, set `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=https://<public-backend-host>` in the Vercel frontend project and redeploy it.
