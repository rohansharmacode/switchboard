# Switchboard architecture

This document describes how Switchboard is built and why. It follows the [arc42](https://arc42.org) outline and uses [C4](https://c4model.com)-style diagrams (context, containers, components). Diagrams are Mermaid, so they render on GitHub and stay next to the code they describe.

- Product and setup: [README.md](README.md)
- HTTP contract between frontend and backend: [docs/API_CONTRACT.md](docs/API_CONTRACT.md)
- Agent API: [docs/AGENT_API.md](docs/AGENT_API.md)
- Deployment runbook: [docs/VERCEL_DEPLOY.md](docs/VERCEL_DEPLOY.md)

Contents: [1 Goals](#1-goals-and-constraints) · [2 Context](#2-system-context) · [3 Containers](#3-containers) · [4 Backend components](#4-backend-components) · [5 Frontend components](#5-frontend-components) · [6 Runtime views](#6-runtime-views) · [7 Data model](#7-data-model) · [8 Deployment](#8-deployment) · [9 Cross-cutting concepts](#9-cross-cutting-concepts) · [10 Decisions](#10-architecture-decisions) · [11 Quality](#11-quality-scenarios) · [12 Risks and debt](#12-risks-and-technical-debt) · [13 Glossary](#13-glossary)

---

## 1. Goals and constraints

**What it does.** Given a product URL, Switchboard finds direct competitors, reads their pricing pages now and a year ago, detects grounded price changes (switch triggers), finds real companies that use each competitor's technology, researches evidence that they may switch, and qualifies them as leads. Every step is billed in prepaid credits and streamed live to the UI.

**Quality goals, in priority order**

| # | Goal | What it means here |
|---|---|---|
| 1 | Grounded output | Every claim (competitor, price change, lead, evidence) traces to a Keenable or BuiltWith source with its capture date. The LLM selects and judges; it never supplies facts. |
| 2 | Correct billing | A credit is charged at most once per step, refunds are automatic and atomic, the ledger cannot be edited. Retries and resumes never double-charge. |
| 3 | Resilience | A provider outage, a paused payment or a killed serverless function never loses a run: it fails with a refund or resumes where it stopped. |
| 4 | Live transparency | The user sees each step, its source, its credit effect and the LLM model and cost as it happens. |
| 5 | Changeability | Small modules with one-way dependencies; the frontend can run fully on a mock with the same contract. |

**Constraints**

- One Vercel project serves both the Next.js frontend and the FastAPI backend (Vercel Services); backend functions have a 300 s limit.
- PostgreSQL on Supabase through the transaction pooler (no prepared statements, no long-lived connections). SQLite locally.
- Creem in **test mode** only. One shared web wallet ("demo") with no user login; Agent API keys have their own wallets.
- LLM steps run on open models at Verda Inference in Germany (EU data residency).

## 2. System context

```mermaid
flowchart LR
    user(["GTM user<br/>(browser)"])
    agent(["External AI agent<br/>(API key)"])
    sb["Switchboard<br/>competitor switch-trigger<br/>and lead engine"]
    keen["Keenable<br/>search, fetch,<br/>Time Machine"]
    bw["BuiltWith<br/>Lists and Change APIs"]
    verda["Verda Inference<br/>DeepSeek V4.1 Flash,<br/>GLM 5.4 fallback"]
    creem["Creem<br/>test-mode checkouts"]

    user -->|"start campaigns, watch runs,<br/>top up credits"| sb
    agent -->|"/api/agent/v1, Bearer key"| sb
    sb -->|"web search, page fetch,<br/>historical captures"| keen
    sb -->|"who uses a technology"| bw
    sb -->|"structured LLM steps"| verda
    sb -->|"create and check checkouts"| creem
    creem -->|"webhook (optional)"| sb
```

| Neighbour | Used for | Failure handling |
|---|---|---|
| Keenable | Competitor discovery, live pricing page, Time Machine copy, dated search fallback, lead evidence | Errors fail the step; missing history never fails a run; responses cached in the database |
| BuiltWith | Real domains using a competitor's technology, with detection dates | One competitor without a list is skipped; Change API is off unless funded |
| Verda | Five structured LLM decisions | 429/5xx/timeout falls back to GLM; invalid answers are retried once, then fail the step |
| Creem | Credit top-ups | Test-mode polling settles checkouts; webhook is optional; a failed lookup is retried on the next poll |

## 3. Containers

```mermaid
flowchart TB
    subgraph browser["Browser"]
        spa["Next.js app (React 19)<br/>TanStack Query + Zod<br/>live or mock API mode"]
    end

    subgraph vercel["Vercel project (region dub1)"]
        next["Next.js service<br/>pages, /api/logo,<br/>/api/llm/*"]
        api["FastAPI service<br/>backend/main.py<br/>/api/*"]
    end

    db[("Supabase PostgreSQL<br/>(SQLite locally)")]
    ext["Keenable · BuiltWith · Verda · Creem"]

    spa -->|"HTML, JS"| next
    spa -->|"JSON over HTTPS,<br/>SSE run stream"| api
    api -->|"run request to itself,<br/>signed X-Run-Token"| api
    api <-->|"SQL"| db
    api --> ext
    next -->|"logo images"| ext
```

| Container | Technology | Responsibility |
|---|---|---|
| Next.js app | Next.js 16 App Router, React 19, TanStack Query, Zod, Tailwind 4 | All screens. Talks to the backend only through `lib/api`. Validates every response with Zod. |
| Next.js service routes | Route handlers | `/api/logo`: privacy-preserving logo proxy. `/api/llm/*`: standalone Verda endpoints behind `LLM_ROUTE_SECRET` (not used by the screens). |
| FastAPI service | Python 3.12+, FastAPI, httpx, psycopg | Campaign API, run pipeline, wallet and ledger, Creem, Agent API, SSE. |
| Database | PostgreSQL (Supabase pooler), SQLite locally | Campaigns, results, ledger, run events, provider cache, leases. |

Routing (`vercel.json`): `/api/logo` and `/api/llm/*` go to Next.js, every other `/api/*` to FastAPI, everything else to Next.js. Frontend and backend share one origin in production, so the browser calls relative `/api` paths and needs no CORS.

## 4. Backend components

`backend/main.py` and `backend/worker.py` are thin entrypoints; everything lives in the `switchboard` package. Dependencies point downwards only.

```mermaid
flowchart TB
    subgraph api["api/ (HTTP layer)"]
        r1["campaigns.py"]
        r2["wallet.py"]
        r3["webhooks.py"]
        r4["agents.py"]
        r5["internal.py"]
        r6["system.py"]
        sch["schemas.py<br/>request and response models"]
        err["errors.py<br/>contract error bodies"]
    end

    subgraph domain["Domain modules"]
        camp["campaigns.py<br/>records, start, rerun"]
        pay["payments.py<br/>checkouts, settlement, webhook"]
        agt["agents.py<br/>keys, per-key wallets"]
        sched["scheduler.py<br/>where runs execute, leases"]
    end

    subgraph pipeline["pipeline/ (the run)"]
        run["runner.py"]
        comp["competitors.py"]
        pros["prospects.py"]
        bill["billing.py"]
        parse["parsing.py (pure)"]
    end

    subgraph providers["providers/"]
        kee["keenable.py"]
        bwm["builtwith.py"]
        crm["creem.py"]
        llm["llm.py<br/>5 LLM steps"]
        ver["verda.py<br/>streaming, fallback, cost"]
        http["http.py"]
    end

    subgraph core["Core"]
        events["events.py<br/>run events, SSE"]
        ledger["ledger.py<br/>append-only credits"]
        cache["cache.py"]
        dbm["db.py<br/>SQLite/PostgreSQL"]
        cfg["config.py"]
    end

    api --> domain
    api --> pipeline
    domain --> pipeline
    pipeline --> providers
    pipeline --> core
    domain --> core
    domain --> providers
    providers --> core
```

| Module | Responsibility | Key rule |
|---|---|---|
| `api/*` | Validate input, call one domain function, shape the response | No business logic; every error is `{error, message}` |
| `campaigns.py` | Create, summarise (ROI), list, rerun campaigns | Start checks provider keys and balance before writing anything |
| `payments.py` | Creem checkouts, test-mode reconciliation, webhook, settlement | A checkout settles exactly once; credits go to the checkout's wallet |
| `agents.py` | Agent keys (hash only), wallet and campaign reports | Another key's campaign is a 404 |
| `scheduler.py` | Start runs (signed direct call on Vercel, asyncio task locally), leases, stalled-run recovery | One run per campaign at a time |
| `pipeline/runner.py` | Orchestrates one run; refunds on failure | Safe to call again for the same campaign |
| `pipeline/competitors.py` | Discovery, pricing pages, history, price and technology triggers | Missing history is not an error |
| `pipeline/prospects.py` | BuiltWith detections, shortlist, evidence, assessment, lead billing | Charge, refund and prospect are written together |
| `pipeline/billing.py` | Balance check and charge in one wallet-locked transaction; pause for top-up | Idempotency key per charge |
| `providers/llm.py` + `verda.py` | Structured tool-call answers, validation against sources, caching, usage metadata | Quotes must be exact substrings of the sources |
| `events.py` | Persist sequenced run events, counters, SSE generator | Event names are a closed set the UI subscribes to |
| `ledger.py` | Balance, entries, per-campaign totals | Database triggers forbid UPDATE and DELETE |

## 5. Frontend components

```mermaid
flowchart LR
    pages["app/ routes<br/>/ · /new · /c/[id]/* ·<br/>/wallet · /pricing"]
    comps["components/<br/>campaign, run, competitors,<br/>prospects, wallet, shell, ui"]
    queries["lib/api/queries.ts<br/>TanStack hooks,<br/>402 retry, run stream"]
    index["lib/api/index.ts<br/>picks live or mock"]
    live["client.ts<br/>only file that calls fetch"]
    mock["mock/<br/>in-browser datasets"]
    adapt["adapter.ts + types.ts<br/>raw JSON to Zod types"]
    backend[["FastAPI /api"]]

    pages --> comps --> queries --> index
    index --> live --> adapt
    index --> mock
    live --> backend
```

- **One interface, two implementations.** `lib/api/api.ts` defines `SwitchboardApi`; `client.ts` (live) and `mock/handlers.ts` implement it. `NEXT_PUBLIC_API_MODE` picks one (live by default on Vercel).
- **Every response is validated.** Raw JSON goes through `adapter.ts` and the Zod schemas in `types.ts`; a mismatch logs the endpoint and field paths and throws `SchemaMismatchError`.
- **Payments are global.** A 402 from any query or mutation opens one top-up dialog (`lib/api/payment.ts`) and retries the original call after the wallet covers it.
- **The run stream** (`useRunStream`) opens an `EventSource`, de-duplicates by event id, reconnects with backoff and `last_event_id`, and closes on the first `done`-stage event.
- **Contract tests.** `lib/api/__tests__/live-backend.test.ts` feeds a fixture recorded from the real backend (`scripts/capture-backend-fixture.py`) through the live client.

## 6. Runtime views

### 6.1 The agentic workflow (one run)

A run is a fixed pipeline with five LLM decision points. Each decision is a schema-constrained tool call whose answer is validated against the source data it was given; deterministic code does everything else.

```mermaid
flowchart TD
    start(["Run starts<br/>(lease held)"]) --> charge["Charge run fee<br/>20 credits, idempotent"]
    charge --> search["Keenable search<br/>'domain competitors pricing'"]
    search --> filter["Keep pricing-page URLs,<br/>one per host, not our own"]
    filter --> pick1{{"LLM 1 · choose_competitors<br/>indices into the results"}}
    pick1 -->|"none chosen"| names{{"LLM 2 · name_competitors<br/>up to 5 brand names"}}
    names --> targeted["Keenable search per name<br/>'name official pricing'<br/>one slot each, own site first"]
    targeted --> pick2{{"LLM 1 again on<br/>the targeted results"}}
    pick1 -->|"chosen"| cap
    pick2 --> cap["Cap at MAX_COMPETITORS"]
    cap --> prefetch["Prefetch for every competitor at once:<br/>live page · Time Machine copy · BuiltWith list"]

    prefetch --> loop["For each competitor, in order"]
    loop --> saved{"Saved by an<br/>earlier attempt?"}
    saved -->|"yes"| leads
    saved -->|"no"| hist["Earlier copy: Time Machine as of<br/>a year ago, else dated search"]
    hist --> price{{"LLM 3 · report_price_change<br/>quotes must appear in both copies"}}
    price --> techs["BuiltWith Change triggers<br/>(when funded)"]
    techs --> store["Save competitor + triggers"]
    store --> leads["BuiltWith detections:<br/>valid, dated, real domains,<br/>newest first, shortlist 25"]
    leads --> pick3{{"LLM 4 · choose_prospects<br/>indices by ICP and region fit"}}
    pick3 --> each["For each pick, within MAX_LEADS"]
    each --> recent{"Detected in the<br/>last 90 days?"}
    recent -->|"no"| refund1["Charge 40, refund 40<br/>'stale detection'"]
    recent -->|"yes"| evidence["Keenable evidence search<br/>(started early for all picks)"]
    evidence --> assess{{"LLM 5 · assess_prospect<br/>qualified, score, reason<br/>score ≤ 60 without cited evidence"}}
    assess -->|"qualified"| charged["Charge 40"]
    assess -->|"not qualified"| refund2["Charge 40, refund 40"]
    refund1 --> next{"More picks or<br/>competitors?"}
    charged --> next
    refund2 --> next
    next -->|"yes"| loop
    next -->|"no"| done(["done event,<br/>status done"])

    charge -. "not enough credits" .-> pause(["payment_required event,<br/>status paused_payment"])
    charged -. "not enough credits" .-> pause
    search -. "provider error" .-> fail(["error event,<br/>run fee refunded,<br/>status failed"])
```

Hexagons are LLM decisions; everything else is deterministic code. Each step emits a run event with its source, credit delta and running counters.

### 6.2 Starting a campaign, with a top-up

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Next.js app
    participant API as FastAPI
    participant DB as PostgreSQL
    participant C as Creem

    U->>FE: Start run (product URL, region, ICP)
    FE->>API: POST /api/campaigns
    API->>DB: balance(demo wallet)
    alt balance < 20 credits
        API->>C: create checkout
        API-->>FE: 402 {balance, required, checkout_url, packs}
        FE->>U: Top-up dialog
        U->>C: Pay (test card)
        loop every few seconds
            FE->>API: GET /api/wallet
            API->>C: checkout status (test mode)
            API->>DB: settle once, ledger topup
        end
        FE->>API: POST /api/campaigns (retried once)
    end
    API->>DB: insert campaign (running)
    API->>API: POST /api/internal/run/{id} (signed, 3 s timeout)
    API-->>FE: 201 Campaign
    FE->>API: GET /api/campaigns/{id}/events (SSE)
    API-->>FE: step, trigger, prospect, counters ... done
```

### 6.3 Where a run executes, and recovery

```mermaid
sequenceDiagram
    autonumber
    participant S as scheduler.schedule()
    participant I as POST /api/internal/run/{id}
    participant L as run_leases
    participant R as runner.run()
    participant P as GET /api/campaigns/{id}

    S->>I: X-Run-Token = HMAC(RUN_SECRET, id)
    I->>I: verify token
    I->>L: claim lease (360 s)
    alt lease held elsewhere
        I-->>S: already_running
    else claimed
        I->>R: run to completion (≤ 300 s)
        R-->>I: done / paused / failed
        I->>L: release lease
    end
    Note over P,L: The UI polls GET campaign. A campaign still "running"<br/>with no live lease (function killed, start lost) is scheduled again.
    P->>L: lease active?
    P->>S: schedule(id, "recover") if not
```

Locally the scheduler starts an asyncio task instead, and restarts unfinished runs when Uvicorn starts. On a Vercel **preview** deployment the run request goes back to the preview host the person is using, with their cookie, because previews sit behind Vercel login.

### 6.4 Pause for credits and resume

```mermaid
stateDiagram-v2
    [*] --> running: POST /api/campaigns or rerun
    running --> paused_payment: charge needs more credits<br/>(payment_required event)
    paused_payment --> running: top-up settled<br/>(paid event, run scheduled again)
    running --> done: pipeline finished
    running --> failed: provider or unexpected error<br/>(run fee refunded)
    done --> [*]
    failed --> [*]
    note right of running
        A resumed run repeats from the top:
        charges are idempotent, saved
        competitors and prospects are reused,
        provider answers come from the cache.
    end note
```

**Rerun** (`POST /api/campaigns/{id}/rerun`) creates a *new* campaign with the same product URL, region and ICP; the old one keeps its results. It is offered for `done` and `failed` campaigns.

### 6.5 Live run stream

`GET /api/campaigns/{id}/events` streams Server-Sent Events. Every event is a row in `stream_events` with a per-campaign sequence number used as the SSE `id`, so a reconnect with `last_event_id` replays exactly what was missed, across serverless instances.

- Event names are a closed set: `step`, `counters`, `trigger`, `prospect`, `payment_required`, `paid`, `error`, `done`. The step name travels in the payload.
- Terminal events (`done`, `error`) commit in the same transaction as the campaign status; the stream reads the status before the events, so it never closes before sending the last event.
- On Vercel the stream polls the database every 2 s and ends after 240 s; the client reconnects with `last_event_id`. Locally an in-process wake-up makes it immediate.

## 7. Data model

```mermaid
erDiagram
    campaigns ||--o{ competitors : "has"
    campaigns ||--o{ prospects : "has"
    campaigns ||--o{ stream_events : "emits"
    campaigns ||--o| campaign_accounts : "billed to agent"
    campaigns ||--o| run_leases : "locked by"
    campaigns ||--o{ ledger : "charged in"
    agent_keys ||--o{ campaign_accounts : "owns"
    checkout_links ||--o| settled_checkouts : "settled as"
    settled_checkouts }o--|| purchases : "for"

    campaigns {
        text id PK
        text product_name
        text product_url
        text region
        text icp
        text status "running, paused_payment, done, failed"
        text created_at
    }
    competitors {
        text id PK
        text campaign_id FK
        text data "JSON: name, domain, pricing_summary, triggers, history_available"
    }
    prospects {
        text id PK "uuid5(campaign, domain)"
        text campaign_id FK
        text data "JSON: company, tech, intent_score, evidence, status, reason"
    }
    ledger {
        text id PK
        text account_id "demo or agent id"
        text campaign_id
        text prospect_id
        text action
        text kind "charge, refund, topup"
        int amount "always positive"
        text idempotency_key UK
        text created_at
    }
    stream_events {
        text campaign_id PK
        int seq PK
        text event
        text data "JSON run event"
    }
    checkout_links {
        text id PK "Creem checkout id"
        text account_id
        text campaign_id
        int credits
        text url
    }
    agent_keys {
        text id PK
        text key_hash UK "SHA-256"
        text name
    }
    campaign_accounts {
        text campaign_id PK
        text account_id
    }
    run_leases {
        text campaign_id PK
        text token
        text expires_at
    }
    provider_cache {
        text cache_key PK
        text response
        text expires_at
    }
    purchases {
        text purchase_id PK
    }
    settled_checkouts {
        text checkout_id PK
        text purchase_id
    }
    processed_webhooks {
        text event_id PK
    }
```

- **Balance is derived**, never stored: `sum(topup + refund) - sum(charge)` per account. UPDATE and DELETE on `ledger` are blocked by database triggers.
- **Competitors and prospects are JSON documents** in the shape the API returns, so the API serves them without mapping and the schema stays stable while the payload evolves.
- **Schema management** is idempotent DDL at start-up (`CREATE ... IF NOT EXISTS`, under an advisory lock on PostgreSQL). There is no migration tool yet.

## 8. Deployment

```mermaid
flowchart LR
    dev["Developer push<br/>or merged PR"] --> gh["GitHub Actions<br/>verify job"]
    gh -->|"backend unittest,<br/>lint, vitest,<br/>typecheck, build"| ok{"all green<br/>and branch is main?"}
    ok -->|"yes"| deploy["deploy job:<br/>vercel pull → env check →<br/>vercel build → deploy --prebuilt --prod"]
    ok -->|"no / PR"| stop(["report only"])
    deploy --> prod["Vercel production<br/>dub1 (next to Supabase eu-west-1)"]
```

| Environment | Frontend | Backend | Database | Runs start by |
|---|---|---|---|---|
| Local | `pnpm dev` (mock or live) | `uvicorn backend.main:app` | SQLite file | asyncio task |
| Preview | Vercel preview | Vercel preview (behind login) | Supabase | signed call back to the preview host |
| Production | Vercel | Vercel, `maxDuration` 300 s | Supabase transaction pooler | signed call to `FRONTEND_ORIGINS[0]` |

`scripts/check-vercel-env.py` fails the deploy before upload when required production variables are missing. A container build (`Dockerfile.backend`) exists for running the backend on a host with a persistent volume.

## 9. Cross-cutting concepts

### Grounding the LLM
- Answers are tool calls with a JSON schema; the code validates shape and content.
- Selections are **indices** into lists we gave the model, deduplicated and range-checked; the model cannot add a URL or a company.
- A price change needs both quotes to be **exact substrings** of the two captures; otherwise the step fails rather than invents.
- Web snippets are labelled untrusted data in the prompt. A lead scores above 60 only with Keenable evidence that names the company.
- Every validated answer is cached with the model that produced it; a cached answer is reported as a zero-cost LLM step.

### Idempotency and money
- Each charge has an idempotency key (`charge:run:{id}`, `charge:{prospect_id}`); refunds and top-ups too. The ledger's unique key makes replays no-ops.
- Balance check and charge happen in one transaction under a wallet lock (`pg_advisory_xact_lock`).
- A lead's charge, its refund (when unqualified) and the prospect record commit together. The stream shows them as two events so the UI can count refunds.
- Creem checkouts settle once (`settled_checkouts`, `purchases`, `processed_webhooks`).

### Caching
`provider_cache` holds Keenable (24 h search and fetch, 7 days history), BuiltWith (7 days) and LLM answers (7 days). Keys hash the exact request, so a change of prompt or input is a new key. Failed fetches are never cached.

### Errors
Every non-2xx response is `{error, message}` (`api/errors.py`). A 402 carries `balance`, `required`, `checkout_url` and `packs`. Provider and API errors keep their safe message on the run's error event; anything else is logged and reported as "Campaign failed unexpectedly".

### Security
- Provider keys and the database URL live only in server environment variables; the frontend has none.
- Agent keys are shown once and stored as SHA-256 hashes; agent campaigns are invisible to other keys and to the web list.
- Internal run requests carry an HMAC of the campaign id (`RUN_SECRET`). Preview call-backs only go to `*.vercel.app` hosts.
- Inputs that reach LLM prompts are length-limited; the logo proxy fetches only fixed icon services.
- Tests clear `DATABASE_URL`, so they never touch the database configured in `backend/.env`.

### Observability
Run events are the audit log of a run: source, step, message, credit delta, counters (Keenable calls, BuiltWith lookups, credits spent and refunded, LLM calls and USD cost) and, for LLM steps, model, latency and tokens. `GET /api/health` checks database reachability. OpenAPI is served at `/api/docs`.

### Configuration
All settings are environment variables read through `switchboard/config.py` on each call (see `backend/.env.example`). Notable ones: `MAX_COMPETITORS`, `MAX_LEADS`, `CREDITS_PER_RUN`, `CREDITS_PER_LEAD`, `KEENABLE_HISTORY_DAYS`, `KEENABLE_CACHE_HOURS`, `LLM_MODEL`, `LLM_FALLBACK_MODEL`, `RUN_SECRET`.

## 10. Architecture decisions

| # | Decision | Why | Consequence |
|---|---|---|---|
| D1 | A fixed pipeline with LLM decision points, not an autonomous agent loop | Predictable cost and duration, every claim grounded, easy to bill per step | It only finds what the pipeline looks for (no news or acquisitions yet, see §12) |
| D2 | Start runs with a signed call to the backend's own internal endpoint | The Vercel deployment has no Queues consumer; a request can run for 300 s | Runs depend on the endpoint being reachable; leases and recovery on poll cover lost starts |
| D3 | Run events stored in the database and streamed by polling | SSE must work across serverless instances and survive reconnects | 2 s latency on Vercel; one table grows with every run |
| D4 | One SQL dialect for SQLite and PostgreSQL (`?` placeholders, translated) | Local development needs no database server | Only portable SQL; Postgres-only features are behind `db.is_postgres()` |
| D5 | Competitors and prospects as JSON documents | API shape changes without schema migrations | No SQL queries on their fields; filtering happens in Python |
| D6 | Append-only ledger with idempotency keys | Billing must survive retries, resumes and concurrent instances | Corrections are new entries, never edits |
| D7 | Open models on Verda (EU) with a fallback model | Data residency and low cost per call | Two model families to keep prompts compatible with |
| D8 | Frontend mock that implements the same interface | Screens were built before the backend and are demoable offline | Mock and backend behaviour must be kept in step (contract tests help) |
| D9 | Rerun creates a new campaign | Keeps history and billing per campaign simple | A rerun has a new id; the old campaign stays failed |

## 11. Quality scenarios

| Scenario | Expected behaviour |
|---|---|
| Keenable times out during discovery | Run ends with an `error` event, the run fee is refunded, the UI shows "Run failed" with Run again |
| Wallet runs out mid-run | `payment_required` event, campaign `paused_payment`; after top-up the run resumes without charging finished steps again |
| The function running a campaign is killed | Lease expires; the next poll of the campaign schedules it again; saved results and cache make it quick |
| Same queue or start request delivered twice | Second one finds the lease held and returns `already_running` |
| The LLM invents a price | Quote not found in both captures, the step fails; no trigger is stored |
| A user reloads during a run | The stream replays from `last_event_id`; nothing is lost or duplicated |
| BuiltWith has no list for one competitor | `builtwith_unavailable` step; other competitors continue |

## 12. Risks and technical debt

- **No user accounts.** The web app shares one demo wallet; anyone with the URL can spend it. Fine for a test-mode demo, not for real money.
- **Narrow trigger sources.** Only pricing-page diffs and BuiltWith technology changes become triggers. Acquisitions (for example Stripe buying Lemon Squeezy), shutdowns and terms changes are not searched for yet.
- **No migration tool.** Start-up DDL is additive only; renames or type changes need a manual step.
- **`stream_events` grows forever.** There is no retention policy.
- **`worker.py` is unused** while the deployment has no Queues consumer.
- **Outreach, offers and pipeline** are deferred; the backend returns an empty outreach list.
- **Counters include cached steps** by design (they show the steps a run took); cost lives in the ledger and in `llm_cost_usd`.

## 13. Glossary

| Term | Meaning |
|---|---|
| Campaign | One run of the pipeline for a product URL, with its results |
| Trigger | A dated, sourced reason a competitor's customers may switch (price change, technology removed) |
| Prospect / lead | A real company using a competitor's technology, with evidence and a fit assessment |
| Qualified | A prospect the assessment accepted; unqualified prospects are refunded |
| Credit | Prepaid unit; a run costs 20, a lead 40 by default; 500 credits cost €9 |
| Wallet / account | A ledger account: `demo` for the web app, the agent id for an Agent API key |
| Time Machine | Keenable's historical page capture API |
| Lease | A short database lock that lets only one instance run a campaign |
| Run event | One persisted, sequenced step of a run, streamed over SSE |
