# Switchboard API

Run from the repository root:

```sh
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

Set the variables in `backend/.env.example` in the process environment. `FRONTEND_ORIGINS` includes the current Vercel production origin; add each preview origin as needed. Local development uses SQLite. Set `DATABASE_URL` to a hosted PostgreSQL connection string for serverless deployments; schema and append-only ledger triggers initialize at startup. The API uses a single demo account with no authentication, so protect any public demo deployment. Set `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` in the frontend.

Create one Creem test product for credit top-ups. In test mode, `GET /api/wallet` checks pending checkout IDs with Creem's authenticated API and grants credits only after Creem reports `completed`. The frontend already polls this route after checkout, so no webhook secret or public backend URL is needed for the test demo. `POST /api/webhooks/creem` remains available for a later hosted deployment; configure `CREEM_WEBHOOK_SECRET` before enabling that route. Start with zero credits, create a top-up checkout, and pay it to fund a campaign.

Keenable, BuiltWith, and Verda keys are required for a live run. The three LLM steps run on open models served by Verda Inference in Germany (`VERDA_API_KEY`; model `LLM_MODEL`, default `deepseek-4-1-flash-1017` with thinking off, falling back to `LLM_FALLBACK_MODEL`, default `glm-5-4`, on 429, 5xx or timeout). Calls are streamed, and each `llm_step` event carries an `llm` object with model, latency, tokens and USD cost; `counters` add `llm_calls` and `llm_cost_usd`. Keenable searches for competitors and their pricing pages. When the broad search returns comparison articles, the LLM extracts competitor names from those Keenable results and the runner performs targeted Keenable pricing searches. The LLM then selects up to three direct pricing pages before any BuiltWith lookup; the selection is cached for seven days. `MAX_COMPETITORS` and `MAX_LEADS` bound the provider lookups and lead charges per run; lower them for a low-credit demo. The runner records only price changes supported by a historical result with a capture timestamp; if no timestamp is supplied, history is unavailable. `KEENABLE_QUERY_TIME` selects the point-in-time search date. BuiltWith Lists API detection dates are used for lead recency. Successful BuiltWith list and change responses are cached in SQLite for seven days by default (`BUILTWITH_CACHE_HOURS`); cached reads do not spend additional BuiltWith API credits. The BuiltWith Change API is off by default because it uses a separate credit allocation; set `BUILTWITH_CHANGES_ENABLED=true` only when that allocation is funded. The runner continues with Lists evidence if Change is unavailable. Contacts are outside the current frontend contract and are not fetched. A failed provider call sets the campaign to `failed`, refunds its run charge once, and emits an error event. A run costs 20 credits and each lead costs 40 credits by default; both prices can be set with `CREDITS_PER_RUN` and `CREDITS_PER_LEAD`. Unqualified leads are charged and refunded atomically. Integration calls are counted but do not spend Switchboard credits. Discount offers and outreach are deferred.

Locally, the FastAPI process runs campaigns and stores stream events in SQLite. Use a single Uvicorn worker for that mode.

On Vercel, campaign runs use the `switchboard-campaigns` queue and the subscriber in `worker.py`. The subscriber claims a database lease before processing a campaign; retries cannot run the same campaign concurrently. Stream events live in PostgreSQL, and SSE polls that store across function instances. A paused run returns control to the queue and is rescheduled after a credit top-up. Supabase's Vercel Marketplace integration supplies `POSTGRES_URL`; use its transaction pooler connection string. The backend disables prepared statements for that mode.

## Vercel deployment

Use the [Vercel deployment guide](../docs/VERCEL_DEPLOY.md) for the combined Next.js and FastAPI project, Supabase database, and main-branch deployment workflow. The current public Vercel page remains in mock mode until that configuration is deployed.

## Alternative container deployment

A container build is available at the repository root:

```sh
docker build -f Dockerfile.backend -t switchboard-backend .
docker run -p 8000:8000 -v switchboard-data:/data --env-file backend/.env -e SWITCHBOARD_DB=/data/switchboard.sqlite3 -e FRONTEND_SUCCESS_URL=https://switchboard-five-iota.vercel.app/wallet switchboard-backend
```

Use a host with a persistent `/data` volume and one process. Set `FRONTEND_ORIGINS` to the exact Vercel origin. For a separate backend host, set `NEXT_PUBLIC_API_MODE=live` and `NEXT_PUBLIC_API_BASE_URL=https://<public-backend-host>` in the Vercel frontend project and redeploy it.
