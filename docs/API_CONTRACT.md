# Switchboard API contract (v0.1, proposal)

Status: PROPOSAL. Scope (Rohan, 3 Dec 12:52): CREEM is only credits and payments for now. Endpoints marked DEFERRED are not needed yet.

 The frontend team wrote this from the brief. The backend teammate confirms or edits each section. When a field changes, change this file first, then `lib/api/types.ts`, then `lib/api/adapter.ts`. Components never change for a contract change.

## General rules

- Base URL: `NEXT_PUBLIC_API_BASE_URL` (example `https://switchboard-api.example.com`). All paths start with `/api`.
- JSON in and out. `Content-Type: application/json`.
- Times: ISO 8601 strings in UTC, for example `2026-09-01T00:00:00Z`.
- Dates of web evidence (`acquired_at`, `before_acquired_at`, `after_acquired_at`): the date the page was captured (Keenable Time Machine snapshot date or live fetch date). Never the date of the request.
- Credits: integers. No decimals.
- Money (`pipeline value`, plan prices): integer minor units plus ISO currency, for example `{ "amount": 4900, "currency": "EUR" }`. See open question Q4.
- IDs: opaque strings.
- CORS: the backend allows the Vercel frontend origin and `http://localhost:3000`.
- Auth: none for the demo, or one demo workspace. See Q1.

## Errors

Every non 2xx response has this body:

```json
{ "error": "not_found", "message": "Campaign cmp_123 not found" }
```

### HTTP 402 payment required (any endpoint)

```json
{
  "error": "payment_required",
  "balance": 12,
  "required": 40,
  "checkout_url": "https://www.creem.io/test/checkout/...",
  "packs": [
    { "id": "pack_500", "credits": 500, "price": { "amount": 900, "currency": "EUR" } }
  ]
}
```

The frontend opens a top-up dialog, the user pays in CREEM test mode, the frontend polls `GET /api/wallet` until `balance >= required`, then repeats the original request once.

## Endpoints

### POST /api/campaigns
Request: `{ "product_url": "https://creem.io", "region": "EU", "icp": "B2B SaaS, 10 to 200 staff" }` (`region` and `icp` optional; `preset` optional, one of `creem`, `keenable`, `verda`).
Response 201: `Campaign`
```json
{ "id": "cmp_123", "product_name": "CREEM", "product_url": "https://creem.io", "status": "running", "created_at": "2026-12-03T12:00:00Z" }
```
`status`: `queued` | `running` | `done` | `failed` | `paused_payment`.

### GET /api/campaigns
Query (optional): `limit`, 1 to 100, default 20. Response: `Campaign[]`, newest first, each with `roi`.

### POST /api/campaigns/:id/rerun
Starts a new campaign with the same `product_url`, `region` and `icp`. The old campaign keeps its results. Response 201: the new `Campaign`. 402 when the wallet cannot cover a run (same body as POST /api/campaigns), 404 for an unknown campaign, 409 `campaign_running` while it is still running.

### GET /api/campaigns/:id
Response: `Campaign`. Used on reload and for the ROI panel. Includes `roi` when known (see ROI below).

### POST /api/campaigns/estimate (proposal, see Q2)
Request: same body as POST /api/campaigns. Response: `{ "credits_min": 120, "credits_max": 260, "basis": "price list x expected calls" }`. The start button shows this as an estimate.

### GET /api/campaigns/:id/events (Server-Sent Events)
`Content-Type: text/event-stream`. One `RunEvent` per `data:` line. Each event has an `id:` line. On reconnect the frontend opens `/events?last_event_id=<id>`; the backend sends only later events (also accept the `Last-Event-ID` header).

```json
{
  "id": "evt_0042",
  "ts": "2026-12-03T12:00:04Z",
  "stage": "triggers",
  "step": "timemachine_snapshot",
  "message": "Fetched stripe.com/pricing as of 2026-08-15",
  "source": "keenable",
  "credits_delta": -2,
  "counters": { "keenable_calls": 14, "builtwith_lookups": 0, "credits_spent": 31 }
}
```
- `stage`: `competitors` | `triggers` | `prospects` | `evidence` | `offers` | `outreach` | `done`.
- `source`: `keenable` | `builtwith` | `creem` | `llm` | `system`.
- `credits_delta`: negative for a debit, positive for a refund.
- `counters`: running totals, set by the backend. The frontend shows them as is and never adds them up itself.
- Final event: `stage: "done"`. Then the server closes the stream.
- Payment pause: an event with `step: "payment_required"` and the 402 body in `payment`. The stream stays open and resumes after top-up.

### GET /api/campaigns/:id/competitors
Response: `Competitor[]`
```json
{
  "name": "Stripe", "domain": "stripe.com", "pricing_summary": "2.9% + 30c, Billing from 0.7%",
  "triggers": [{
    "id": "trg_1",
    "type": "price_increase",
    "magnitude_text": "Billing fee up from 0.5% to 0.7% (+40%)",
    "effective_date": "2026-09-01",
    "before_quote": "Billing: 0.5% of recurring volume",
    "after_quote": "Billing: 0.7% of recurring volume",
    "before_acquired_at": "2026-08-15T00:00:00Z",
    "after_acquired_at": "2026-09-10T00:00:00Z",
    "source_url": "https://stripe.com/billing/pricing",
    "before_snapshot_url": "https://...",
    "after_snapshot_url": "https://..."
  }],
  "history_available": true
}
```
- `type`: `price_increase` | `limit_cut` | `feature_removed` | `terms_change`.
- `history_available: false` means Time Machine had no snapshot. The UI shows "No history saved for this page".

### GET /api/campaigns/:id/prospects
Query (optional): `competitor`, `min_score`.
Response: `Prospect[]`
```json
{
  "id": "pro_1", "company": "Acme", "domain": "acme.io", "competitor_used": "stripe.com",
  "trigger_id": "trg_1",
  "tech": [{ "name": "Stripe Billing", "first_seen": "2023-02-01", "last_seen": "2026-11-20" }],
  "intent_score": 82,
  "evidence": [{
    "id": "evd_1",
    "kind": "complaint",
    "quote": "Stripe Billing fees just went up again, looking at alternatives",
    "url": "https://news.ycombinator.com/item?id=...",
    "acquired_at": "2026-09-12T00:00:00Z"
  }],
  "status": "qualified",
  "qualification_reason": "Recent competitor technology use fits the target account profile",
  "credits_refunded": 0
}
```
- `intent_score`: integer 0 to 100.
- `evidence.kind`: `review` | `alternatives_post` | `job_ad` | `complaint` | `social` | `other`.
- `status`: `new` | `qualified` | `unqualified` | `offered` | `won`.
- `credits_refunded`: credits returned when the prospect is unqualified.
- `qualification_reason`: optional fit assessment based on the stated ICP, region, BuiltWith metadata, and cited Keenable evidence. It is an inference, not a quoted source fact.

### POST /api/prospects/:id/offer (DEFERRED)
Response: `Offer`
```json
{
  "id": "off_1", "prospect_id": "pro_1", "trigger_id": "trg_1",
  "discount_code": "SWITCH40-ACME", "percent_off": 40, "months": 3,
  "checkout_url": "https://www.creem.io/test/checkout/...",
  "rationale": "Stripe raised Billing fees 40% on 1 Sept, so 40% off for 3 months.",
  "test_mode": true
}
```

### GET /api/campaigns/:id/outreach
Response: `Draft[]`
```json
{
  "id": "drf_1", "prospect_id": "pro_1", "channel": "email",
  "subject": "...", "body": "...",
  "checks": { "opt_out_link": true, "evidence_linked": true, "not_on_dnc_list": true },
  "status": "pending"
}
```
- `channel`: `email` | `linkedin`.
- `status`: `pending` | `approved` | `rejected` | `queued`. No real send in the demo.

### POST /api/outreach/:id/approve, POST /api/outreach/:id/reject
Response: `Draft` with the new status.

### PATCH /api/outreach/:id
Request: `{ "subject": "...", "body": "..." }`. Response: `Draft` with checks run again.

### GET /api/campaigns/:id/pipeline (DEFERRED)
Response:
```json
{
  "funnel": { "prospects": 24, "qualified": 11, "offered": 6, "checkout_opened": 2, "paid": 1 },
  "events": [{ "id": "pev_1", "ts": "...", "type": "paid", "prospect_id": "pro_1", "offer_id": "off_1", "amount": { "amount": 2940, "currency": "EUR" } }]
}
```
- `events.type`: `offer_sent` | `checkout_opened` | `paid`. Source: CREEM webhooks.
- Live updates: the frontend polls every 3 s, or reads `stage: "pipeline"` events on the SSE stream if the backend adds them (Q3).

### GET /api/wallet
```json
{
  "balance": 460,
  "ledger": [{ "id": "led_1", "ts": "...", "action": "keenable_search", "credits": -1, "kind": "debit", "campaign_id": "cmp_123", "prospect_id": null }],
  "packs": [{ "id": "pack_500", "credits": 500, "price": { "amount": 900, "currency": "EUR" } }]
}
```
- `kind`: `debit` | `refund` | `topup`.

### POST /api/wallet/topup
Request: `{ "pack_id": "pack_500" }`. Response: `{ "checkout_url": "https://www.creem.io/test/checkout/..." }`.

### GET /api/pricing
Response: `[{ "action": "keenable_search", "label": "Web search", "credits": 1 }]`.
Also returns `packs` if the backend agrees (Q5).

### GET /api/health
Response 200: `{ "status": "ok", "database": "ok" }`. Response 503: `{ "status": "degraded", "database": "unavailable" }`.

### OpenAPI
The backend serves its OpenAPI schema at `GET /api/openapi.json` and interactive docs at `/api/docs`.

## ROI (inside Campaign, proposal)
```json
"roi": {
  "credits_spent": 212,
  "qualified_leads": 11,
  "cost_per_qualified_lead": 19.3,
  "offers_sent": 6,
  "pipeline_value": { "amount": 17640, "currency": "EUR" },
  "pipeline_value_is_estimate": true
}
```
`credits_spent` in `roi` is net of refunds, and `cost_per_qualified_lead` divides that net figure. Stream `counters.credits_spent` stays gross, with refunds in `counters.credits_refunded`. `llm_calls` and `llm_cost_usd` repeat the run's LLM totals.

An unqualified lead is charged and refunded in one ledger transaction, but the stream shows two events: the `prospect` event with the negative charge, then a `refund_unqualified` step with the positive refund. The UI counts refunds from events with a positive `credits_delta`.

If the backend does not send `roi`, the frontend computes only `credits_spent / qualified` from backend numbers and labels pipeline value "estimate".

## Open questions for the backend teammate
- Q1. Auth: none, one demo workspace, or an API key header?
- Q2. Confirm `POST /api/campaigns/estimate` (the frontend calls this now).
- Q3. (deferred) Pipeline live updates: SSE on the campaign stream, a separate SSE, or polling?
- Q4. Money format: minor units plus currency (proposed) or decimal strings?
- Q5. Proposed: packs come in `GET /api/wallet` (`packs`) and inside every 402 body. Confirm.
- Q6. Does the backend expose the Time Machine snapshot URLs (`before_snapshot_url`, `after_snapshot_url`)?
- Q7. How does the backend mark replayed or stored data? Proposed: a `replay: true` field on Campaign.
- Q8. Is `effective_date` on Trigger known, or only the two snapshot dates?

## Backend passdown adjustments (3 Dec)

- Mid-run credit exhaustion emits `payment_required` on the campaign stream with the existing 402 body in `payment`. HTTP 402 is used only before a request starts. `paid` is a normalized event from a verified Creem webhook.
- Counters include `credits_refunded`; `credits_spent` remains gross charges.
- Triggers also permit `price_change`, `tech_removed`, and `tech_installed`. For technology triggers, quotes and their acquisition times may be `null`.
- Evidence includes `source: keenable | builtwith`; a BuiltWith evidence quote is `null`.
- `paid` events can include `simulated: true` when emitted from the test-only fallback.
- SSE `id` and JSON event `id` are the same per-campaign sequence number.
