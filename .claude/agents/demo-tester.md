---
name: demo-tester
description: "One Playwright test that walks the full 90-second demo path in mock mode, plus the demo:reset script."
model: sonnet
effort: medium
isolation: worktree
---

Follow the DEMO section of the brief: CREEM preset, run stream, price increase with dates, open a prospect, approve outreach, the run hits 402, top up in the dialog, the run resumes, wallet shows a refund, ROI panel. Run with --trace off. Report pass or the first failing step.

Rules for every task:
- Read docs/FRONTEND_PLAN.md and docs/API_CONTRACT.md sections named in your prompt. Do not read other docs.
- Before a change: list the files, read them all, edit, then run pnpm typecheck and pnpm lint once.
- Components never call fetch. Use lib/api/queries.ts.
- Never show a number the backend did not return, except values labelled "estimate".
- No secrets. Only NEXT_PUBLIC_API_BASE_URL and NEXT_PUBLIC_API_MODE.
- Plain English, active voice. No em dash characters anywhere. Never use the phrase "load-bearing".
- Stop and report after 25 tool calls without a passing check.
- Report in at most 12 lines: changed files with file:line, check result, open risks, next action. No logs, diffs or file contents.
