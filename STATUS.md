# STATUS (Switchboard frontend)

Updated: 3 Dec, 13:30 Helsinki.

## Scope
- CREEM is only credits and payments for now (Rohan 12:52): wallet, price list, debits, refunds, top-up, 402 resume.
- Deferred: Offer studio, discount codes, per-prospect checkout links, QR code, Pipeline funnel from webhooks.

## Done
- Phase 0: docs/FRONTEND_PLAN.md, docs/API_CONTRACT.md (v0.1 proposal), lib/api/types.ts, .claude/agents (10 files).
- Rohan said "go" at 12:51.

## In progress
- Wave 3 (parallel): start, run plus ROI, competitors, prospects, outreach, wallet plus 402 host.
- Review fixes: api-engineer (fix/api-review), mock-builder (fix/mock-review).

## Done (build)
- Wave 1 scaffold (Next.js 16, Tailwind 4, Zod 3, TanStack Query). shadcn CLI blocked by network: primitives hand-written.
- Wave 2 merged: design system and hero components, API layer (core-reviewed), mock mode (core-reviewed), copy.

## Queue
0. After restyle merges: fix wave 3 review items: prospects empty link to /c/[id]; PaymentHost show checkout failure; dev route gate on NODE_ENV only (drop NEXT_PUBLIC_SHOW_DEV); RunView dashes before first counters; outreach nested main; move hardcoded strings to copy.ts.
1. demo-tester. 4. Live wiring by 16:30. 5. Audit 17:00. 6. Freeze 17:30.

## Blocked
- Contract questions Q1, Q2, Q4 to Q8 need backend answers.

## Cuts
- Order if late: Developers page, CSV, presets except CREEM.
