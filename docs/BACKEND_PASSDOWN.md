# Switchboard — Backend Passdown

> Scope update: Discount offers, per-prospect Creem checkouts, simulated offer payments, and outreach generation are deferred. Creem is used for prepaid run and lead credits only. In test mode, wallet polling verifies completed checkouts through Creem’s authenticated API, so a webhook secret and public backend URL are optional for the demo. BuiltWith Lists results are cached; Change API triggers are disabled until its separate allocation is funded.

> Source of truth for the API shape: `docs/API_CONTRACT.md` (frontend repo).
> This document covers how the backend fulfils it. Where this doc proposes
> contract changes, they are listed in "Contract changes" below.
> Stack: [FastAPI for backend]. Nothing here assumes a language or framework.

---

## Contract changes (for the frontend adapter)

| # | Change | Type |
|---|---|---|
| 1 | New SSE event `payment_required` `{ checkout_url, reason }` for mid-run credit exhaustion. HTTP 402 only on request-start calls. | Additive |
| 2 | Trigger gets `type`: `price_change` \| `tech_removed` \| `tech_installed`. Before/after quotes required only for `price_change`; `null` otherwise. | Additive + nullable |
| 3 | Evidence item gets `source`: `keenable` \| `builtwith`. `quote` is `null` for `builtwith` items. | Additive + nullable |
| 4 | Counters get `credits_refunded`. `credits_spent` = gross charges. | Additive |
| 5 | `paid` is a Switchboard event (normalized from Creem). Pushed on `/events` and reflected in `/pipeline`. | Clarification |
| 6 | Optional `simulated: true` on `paid` events produced by the test-mode fallback. | Additive, demo only |

---

## Architecture

```
Frontend (Vercel)
   │  REST + SSE (CORS)
   ▼
API layer ── Event bus (per-campaign pub/sub) ── SSE endpoint
   │                 ▲
   ▼                 │
Agent runner ────────┘   ← emits steps, counters, triggers, prospects, offers
   │
   ├─ Keenable (search, fetch, Time Machine)
   ├─ BuiltWith (technology detection, install/removal dates)
   ├─ Contact provider [TBD]
   └─ Creem (discounts, checkouts)

Creem ──webhook──► Webhook receiver ──► Ledger / Pipeline ──► Event bus
```

- **API layer:** endpoints in `API_CONTRACT.md`, plus the webhook receiver.
- **Agent runner:** executes a campaign as ordered steps; every step emits SSE events.
- **Event bus:** in-process pub/sub keyed by campaign id; also persists events for replay.
- **Ledger:** append-only credit accounting.
- **Store:** database [TBD].

---

## Internal data model

Internal names. The wire format follows `API_CONTRACT.md`.

| Entity | Key fields |
|---|---|
| Campaign | id, owner, status (`running` \| `paused` \| `done` \| `failed`), created_at |
| Competitor | id, campaign_id, name, domain, pricing_url |
| Trigger | id, campaign_id, competitor_id, type, before_quote, before_acquired_at, after_quote, after_acquired_at, source_url |
| Prospect | id, campaign_id, competitor_id, company, domain, qualified (bool), disqualify_reason |
| Evidence | id, prospect_id, source, quote (nullable), url, acquired_at |
| Offer | id, prospect_id, discount_code, checkout_url, creem_checkout_id, test_mode |
| CheckoutLink | creem_checkout_id, kind (`offer` \| `topup`), campaign_id, prospect_id (nullable), account_id |
| LedgerEntry | id, account_id, campaign_id, kind (`charge` \| `refund` \| `topup`), amount, ref_id, idempotency_key, created_at |
| PipelineEvent | id, campaign_id, prospect_id, type (`paid`, …), creem_event_id, simulated, created_at |
| ProcessedWebhook | creem_event_id, received_at |
| StreamEvent | campaign_id, seq, event, data, created_at (for SSE replay) |

All timestamps ISO 8601, UTC.

---

## Agent workflow (one campaign run)

| Step | What happens | Integration | SSE events | Counters |
|---|---|---|---|---|
| 0 | Pre-flight balance check | Ledger | — (HTTP 402 if insufficient) | — |
| 1 | Resolve competitors and their pricing pages | Keenable search | `step` | keenable_calls |
| 2 | Fetch current pricing page | Keenable fetch | `step` | keenable_calls |
| 3 | Fetch earlier version of the same page | Keenable Time Machine fetch with `as_of` | `step` | keenable_calls |
| 4 | Diff before/after; create trigger if prices changed | — | `trigger` | — |
| 5 | Find companies using the competitor's technology, with detection dates | BuiltWith | `step` | builtwith_lookups |
| 6 | Collect evidence per prospect | BuiltWith + Keenable | `step` | both |
| 7 | Find decision-maker contacts | Contact provider [TBD] | `step` | [counter TBD] |
| 8 | Charge per lead; qualify; refund if unqualified | Ledger | `prospect`, `counters` | credits_spent, credits_refunded |
| 9 | Create discount + checkout per qualified prospect | Creem | `offer` | credits_spent (if offers are billable) |
| 10 | Finish | — | `done` | — |

If the balance runs out at any billable step: pause the run, emit `payment_required` with a top-up `checkout_url`, and resume when the top-up `paid` webhook arrives.

---

## Qualification and refunds (proposed rule)

A prospect is **qualified** only if all are true:

1. At least one evidence item with `url` and `acquired_at`.
2. The competitor's technology was last detected within [N] days.
3. At least one contact found (if contacts are in scope).

Otherwise the prospect is **unqualified**: set `qualified = false` with a `disqualify_reason`, and write a `refund` ledger entry for its charge.

---

## Ledger rules

- Append-only. Never edit or delete entries.
- Balance = sum of entries per account (`topup` +, `charge` −, `refund` +).
- Every entry has an `idempotency_key` (e.g. `charge:{prospect_id}`, `refund:{prospect_id}`, `topup:{creem_event_id}`), so retries never double-charge or double-refund.
- Credits per lead: [TBD]. Whether offers are billable: [TBD].

---

## SSE: `GET /api/campaigns/:id/events`

- Headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`. If behind nginx: `X-Accel-Buffering: no`.
- Each message has `id` (per-campaign sequence number), `event`, and `data` (JSON).
- Heartbeat comment every ~15 s to keep proxies from closing the connection.
- Support `Last-Event-ID`: replay stored events after that id on reconnect.
- Event types: `step`, `counters`, `trigger`, `prospect`, `offer`, `payment_required`, `paid`, `error`, `done`.
- `counters` is emitted after every integration call and ledger change:
  `{ keenable_calls, builtwith_lookups, credits_spent, credits_refunded }`.

---

## HTTP 402 (request-start calls only)

Body: `{ "error": "payment_required", "checkout_url": "<top-up checkout>" }`.

The top-up checkout is created with `kind = topup` in `CheckoutLink`.

**Never** forward an upstream provider's 402 (e.g. Keenable's own account running out of credits). Map upstream failures to `502` or an SSE `error` event.

---

## Creem webhook: `POST /api/webhooks/creem`

Server-to-server, not in the frontend contract, no CORS.

1. Read the **raw** request body.
2. Verify the `creem-signature` header: HMAC-SHA256 of the raw body using the webhook secret. Reject with `401` if invalid.
3. Skip if the Creem event id is already in `ProcessedWebhook`; otherwise record it.
4. Handle `checkout.completed` and `subscription.paid`.
5. Look up `CheckoutLink` by the Creem checkout id:
   - `kind = offer` → write a `PipelineEvent` of type `paid` and publish `paid` on the campaign's event bus immediately.
   - `kind = topup` → write a `topup` ledger entry and resume any paused runs.
6. Deduplicate per purchase as well as per event (key by checkout/order id). It's unverified whether one purchase can produce both event types.
7. Respond `200` fast.

Creating checkouts: pass `metadata` and `request_id` too, but rely on the `CheckoutLink` table for routing, not on Creem echoing metadata back.

---

## Demo fallback (test mode only)

`POST /api/dev/simulate-paid` → emits the same `paid` event with `simulated: true`.

- Enabled only when `CREEM_TEST_MODE=true`; returns `404` otherwise.
- If used on stage, say it's simulated. Don't present it as a real payment.

---

## CORS

- Allowed origins from `FRONTEND_ORIGINS` (production Vercel URL plus preview URLs).
- If auth uses cookies: exact origin (no `*`) and `Access-Control-Allow-Credentials: true`.
- Applies to all `/api/*` routes, including the SSE endpoint. Not the webhook.

---

## Integration notes

**Keenable** (verify all of this in docs.keenable.ai)
- Base: `https://api.keenable.ai`. Search: `POST /v1/search`. Fetch: `GET /v1/fetch`. Auth: `X-API-Key` header.
- Time Machine: `POST /v1/time-machine/fetch` with `as_of`; a missing capture is treated as no historical price evidence.
- **Verified:** search results can include `acquired_at`, but some historical results omit it. The backend creates a dated price trigger only when the historical result has that field. Fetch uses live retrieval, so the current capture time is the live fetch time.
- Use an authenticated key. The keyless public pool is shared per IP (a shared conference network would share it too).

**BuiltWith**
- **Verified:** Lists API (`lists13`) returns sites plus `FD` and `LD` detection dates. Change API (`change1`) returns technology install/removal events but requires a separate allocation; this demo key has none. Lists and Change responses are cached for seven days, and Change is disabled by default.
- Contact data only for businesses outside the EU and California.

**Creem**
- Live: `https://api.creem.io`. Test: `https://test-api.creem.io`. Different keys per environment.
- Discounts API: code can be auto-generated if not provided.
- Checkout create accepts `discount_code` and `metadata`.
- `test_mode` on an offer = the environment that actually created it.
- Register the webhook endpoint in the environment the demo uses, at a public HTTPS URL (use a tunnel for local dev).

**Contact provider:** [TBD].

---

## Environment variables

| Name | Purpose |
|---|---|
| `KEENABLE_API_KEY` | Keenable auth |
| `BUILTWITH_API_KEY` | BuiltWith auth |
| `CONTACTS_API_KEY` | Contact provider [TBD] |
| `CREEM_API_KEY` | Creem auth |
| `CREEM_WEBHOOK_SECRET` | Webhook signature verification |
| `CREEM_TEST_MODE` | `true` = test API + simulate endpoint enabled |
| `CREEM_TOPUP_PRODUCT_ID` | Product used for credit top-ups |
| `FRONTEND_ORIGINS` | CORS allowlist |
| `PUBLIC_BASE_URL` | For webhook registration and redirect URLs |

---

## Demo readiness checklist

- [ ] Demo competitors chosen where a Time Machine snapshot with a real price change exists
- [x] Confirmed Keenable search timestamps are optional; missing historical timestamps suppress dated triggers
- [x] Creem test-mode checkout create, completed checkout lookup, and one-time wallet credit verified; webhook is optional for the polling flow
- [x] Real test credit checkout paid → wallet balance credited once and shown in the frontend
- [ ] Live mid-run top-up → `paid` on campaign stream and resumed run
- [ ] Simulate-paid offer fallback deferred with discount offers
- [x] 402 → top-up → resume tested locally with a signed webhook and authenticated checkout reconciliation
- [x] SSE replay after `Last-Event-ID` verified on a completed live run
- [ ] SSE survives 5+ minutes on the production host (no cut-off)
- [x] Local backend accepts the Vercel production origin for JSON, preflight, and SSE
- [x] Vercel Services routes the frontend and backend on one local origin; Supabase-compatible PostgreSQL storage and queue worker are implemented
- [ ] Deployed frontend uses live API mode and reaches a public backend (current Vercel page shows “Mock API”)
- [ ] CORS works from preview URLs

---

## Open decisions

1. Frontend auth: cookie or header?
2. Backend hosting (affects SSE stream duration)
3. Are contacts in the prospect contract?
4. Qualification rule: confirm or change
5. Credits per lead; are offers billable?
6. `/pipeline`: REST GET only, or also streamed?
7. Contact provider choice
