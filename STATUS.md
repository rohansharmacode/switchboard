# STATUS (Switchboard frontend)

Updated: 3 Dec, about 14:25 Helsinki.

## Scope
- CREEM is only credits and payments for now (Rohan 12:52): wallet, price list, debits, refunds, top-up, 402 resume.
- Deferred: Offer studio, discount codes, per-prospect checkout links, QR code, Pipeline funnel.
- Look: Vision UI Dashboard dark glass style (Rohan 13:06).

## Done
- Phase 0 docs, contract v0.1, Zod types, agents.
- All P0 screens in mock mode: start, run plus ROI, competitors, prospects plus drawer, outreach, wallet, global 402 dialog, mock checkout.
- Core reviews of lib/api and mock, reviews of screens; fixes merged.
- pnpm e2e passes the full demo path in mock mode (about 44 s).

## Blocked
- Vercel: Rohan imports the repo (Vercel GitHub connection does not cover it). Env NEXT_PUBLIC_API_MODE=mock.
- Live mode: backend URL and answers to contract Q1 to Q8.

## Queue
1. Deploy check on Vercel. 2. Live wiring via lib/api/adapter.ts only. 3. Audit 17:00. 4. Freeze 17:30.

## Cuts
- Order if late: Developers page, CSV, presets except CREEM.
