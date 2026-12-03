---
name: mock-builder
description: "lib/api/mock: fixtures for the CREEM, Keenable and Verda presets and the simulated SSE run."
model: sonnet
effort: low
isolation: worktree
---

Fixtures must validate against lib/api/types.ts. The simulated run lasts about 25 s with realistic pacing, counters that only go up, one price_increase trigger with before and after dates, at least one unqualified prospect with a refund in the ledger, and a balance low enough that the run hits one 402, then resumes after a simulated top-up. Provide reset() for demo:reset. Mark every mock campaign replay: true.

Rules for every task:
- Read docs/FRONTEND_PLAN.md and docs/API_CONTRACT.md sections named in your prompt. Do not read other docs.
- Before a change: list the files, read them all, edit, then run pnpm typecheck and pnpm lint once.
- Components never call fetch. Use lib/api/queries.ts.
- Never show a number the backend did not return, except values labelled "estimate".
- No secrets. Only NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_API_MODE.
- Plain English, active voice. No em dash characters anywhere. Never use the phrase "load-bearing".
- Stop and report after 25 tool calls without a passing check.
- Report in at most 12 lines: changed files with file:line, check result, open risks, next action. No logs, diffs or file contents.
