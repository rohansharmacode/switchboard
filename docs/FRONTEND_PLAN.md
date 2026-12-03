# Switchboard frontend plan

Hook: "Your competitor just raised prices. Their unhappy customers are your best leads. Switchboard finds them, proves why, and sends each one a CREEM offer that is ready to pay."

Owner: frontend lead (Claude). Backend: teammate, separate project. Contract: docs/API_CONTRACT.md.

## Scope change (Rohan, 3 Dec 12:52 Helsinki)
CREEM is only the credits and payment layer for now: wallet, price list, per-action debits, automatic refunds, top-up checkout, 402 top-up with resume.
Deferred until Rohan says otherwise: Offer studio, per-prospect discount codes and checkout links, QR code, webhook-driven paid funnel (Pipeline screen).
Proposed demo beat for 55 to 70 s instead: approve outreach, the run hits 402, the top-up dialog opens a CREEM test checkout, pay with the test card, balance updates and the run resumes.

## Goals in rubric order
1. Demo: the 90 s path runs in mock mode by 14:30 and in live mode by 16:30 (Helsinki).
2. Integration: Keenable (search counter, Time Machine before/after) and CREEM (credits wallet, per-action prices, refunds, 402 top-up checkout) show on every hero screen.
3. Technical: one API client, Zod on every response, SSE with resume, 402 resume.
4. Business logic: credit price list, automatic refunds, ROI panel from backend numbers only.
5. Creativity: the switch-trigger timeline is the signature view.

## Stack
Next.js App Router, TypeScript strict, Tailwind, shadcn/ui, TanStack Query, Zod, pnpm, Vercel. Env: NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_API_MODE (mock | live). No other env vars in the frontend.

## Visual direction
- Projector first: base font 18 px, numbers 48 to 72 px, contrast AA at least, one primary button per screen.
- Rohan's taste from Groundhog: hairline ruled panels, square corners, no glows, gradients or shadows, mono uppercase labels, sans numbers, one accent. Serif only for trigger dates.
- One colour per source in the run stream: keenable, builtwith, creem, llm, system. Tokens in app/globals.css.
- Semantic colour: green good, red bad, amber warning.
- "Powered by Keenable and CREEM" text strip in the footer. No sponsor logos.
- REPLAY badge whenever data is mock or stored. TEST MODE badge on every CREEM offer and checkout.
- Designer loads the frontend-design skill first.

## Routes
| Route | Screen |
|---|---|
| / | Campaign start (no landing page) |
| /c/[id] | Campaign: Run view while running, then tabs |
| /c/[id]/competitors | Trigger timeline per competitor |
| /c/[id]/prospects | Table plus drawer with evidence and tech history |
| /c/[id]/outreach | Approval queue |
| /c/[id]/pipeline | DEFERRED: funnel plus live event feed |
| /wallet | Balance, ledger, price list, top-up |
The header on every page shows the wallet balance. The campaign page shows the ROI panel.

## File tree
```
app/
  layout.tsx                 shell, header with balance, powered-by strip, Providers
  providers.tsx              TanStack Query, PaymentDialog provider
  globals.css                tokens: colours per source, type scale, spacing
  page.tsx                   Campaign start
  c/[id]/layout.tsx          campaign header, tabs, ROI panel
  c/[id]/page.tsx            Run view
  c/[id]/competitors/page.tsx
  c/[id]/prospects/page.tsx
  c/[id]/outreach/page.tsx
  c/[id]/pipeline/page.tsx  DEFERRED
  wallet/page.tsx
components/
  ui/                        shadcn primitives
  shell/                     Header, WalletBadge, PoweredBy, ReplayBadge, TestModeBadge
  run/                       RunLog, StageGroup, CounterTile
  competitors/               CompetitorCard, TriggerTimeline, BeforeAfter
  prospects/                 ProspectsTable, IntentBar, ProspectDrawer, EvidenceList, TechHistory
  offer/                     DEFERRED
  outreach/                  DraftCard, ComplianceTicks
  pipeline/                  DEFERRED
  wallet/                    Ledger, PriceList, TopupButton, PaymentDialog
  roi/                       RoiPanel
  states/                    Skeletons, EmptyState, ErrorState, NoHistory
lib/
  api/
    types.ts                 Zod schemas (lead owns)
    client.ts                only place that calls fetch; validates; throws PaymentRequiredError on 402
    adapter.ts               maps backend shape to types.ts shape; only file to change on drift
    sse.ts                   useRunStream: EventSource, Last-Event-ID resume, backoff reconnect
    payment.ts               global 402 store: open dialog, poll wallet, retry original call once
    queries.ts               TanStack Query hooks and keys
    mock/
      fixtures/creem.ts, keenable.ts, verda.ts
      stream.ts              simulated SSE run, about 25 s
      handlers.ts            mock implementations of every client call
      state.ts               in-memory demo state, reset()
  copy.ts                    all UI text (copywriter owns)
  format.ts                  credits, money, dates
scripts/
  demo-reset.ts              pnpm demo:reset
tests/
  demo.spec.ts               Playwright: full 90 s path in mock mode
docs/
  FRONTEND_PLAN.md, API_CONTRACT.md
.claude/agents/              10 agent files
STATUS.md                    queue, in progress, done, blocked, cuts
```

## Key engineering rules
- Components never call fetch. Every call goes through lib/api/client.ts and lib/api/queries.ts.
- On a Zod mismatch: console.error with path and endpoint, render ErrorState with retry. Never crash.
- 402 from any call: client throws PaymentRequiredError, payment.ts opens PaymentDialog with checkout_url and packs, polls GET /api/wallet every 2 s until balance >= required, then retries the original call once.
- SSE: one EventSource per campaign, dedupe by event id, reconnect with backoff 1, 2, 4, 8 s, show "Reconnecting" state. In mock mode the same hook reads from mock/stream.ts.
- Never compute a number the backend did not send, except ROI fallbacks labelled "estimate".

## Work plan after "go"
| Wave | Agent (model, effort) | Output | Check |
|---|---|---|---|
| 1 | lead | scaffold Next.js, shadcn, deps, types.ts, STATUS.md | pnpm build |
| 2 parallel | designer (opus high) | tokens, shell with wallet balance, Run view, trigger timeline, 402 top-up dialog | typecheck, lint |
| 2 parallel | api-engineer (opus high) | client, adapter, sse, payment, queries | typecheck, unit test of 402 retry |
| 2 parallel | mock-builder (sonnet low) | fixtures for 3 presets, 25 s stream, reset | typecheck |
| 2 parallel | copywriter (sonnet low) | lib/copy.ts | no em dash grep |
| 3 parallel | screen-builder x5 (sonnet medium) | start, prospects plus drawer, outreach, wallet (ledger, price list, top-up), ROI | typecheck, lint |
| 4 | demo-tester (sonnet medium) | Playwright demo path, demo:reset | test passes |
| each merge | reviewer (haiku) or core-reviewer (opus) for lib/api, 402, SSE | review | none blocking |
| 17:00 | auditor (fable xhigh) | live mode audit | report |

## Schedule (Helsinki)
- 13:15 Phase 0 report, wait for "go".
- 14:30 Full demo in mock mode, deployed on Vercel.
- 16:30 Live wiring with backend.
- 17:00 Audit. 17:30 Freeze. Then video, README frontend section, rehearsals.

## Cut order if late
Developers page, CSV, presets except CREEM.

## Risks
- Backend shape drift: absorb in adapter.ts only.
- SSE through Vercel or backend proxy buffering: backend must send `X-Accel-Buffering: no`; fallback is polling GET /events?after=.
- CREEM test top-up on stage: keep a REPLAY campaign as fallback.
- No Time Machine snapshot for a page: show "No history saved for this page", not an empty timeline.
