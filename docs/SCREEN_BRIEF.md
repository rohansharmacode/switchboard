# Screen builder brief (wave 3)

Read only: this file, .claude/agents/screen-builder.md, lib/api/api.ts, lib/api/types.ts, the exports of lib/api/queries.ts and lib/api/payment.ts, lib/copy.ts, and the components you use. Next.js 16 has breaking changes: read AGENTS.md; params in pages are async (`params: Promise<{ id: string }>`; use `use(params)` in client pages).

Rules
- Data only through hooks in lib/api/queries.ts. Never import lib/api/client.ts or mock files in a component, and never call fetch.
- UI text from lib/copy.ts. If a string is missing, add it to lib/copy.ts under your screen's key only.
- Reuse components/ui, components/shell, components/states, components/run, components/competitors, components/wallet. Use cn from lib/utils.ts. Do not edit files outside your list; if a shared component needs a change, say so in your report.
- Every screen: loading skeleton, empty state with a next step, error state with retry (SchemaMismatchError shows copy.states schema text), REPLAY badge when campaign.replay is true.
- Projector first: large type, one primary action per screen. Style: hairline rules, square corners, no shadows or gradients.
- Never show a number the backend did not return, except values labelled "estimate".
- CREEM is only credits and payments. No offer studio, discount codes or per-prospect checkout links.
- Demo campaign ids that always resolve in mock mode: cmp_creem_replay, cmp_keenable_replay, cmp_verda_replay.

Check: pnpm typecheck && pnpm lint && pnpm build, then a Playwright screenshot (require('playwright'), chromium.launch(), viewport 1440x900, deviceScaleFactor 1) of your route in `pnpm dev` (port given in your prompt) saved to /mnt/project-files/switchboard/ui/wave3/<screen>.png. Look at it once and fix obvious layout problems.
Commit on branch wave3/<screen> in your worktree, message ending with:
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015sqYX3ZC1waVAdyJAuVAUc
Do not push. No em dashes. Stop after 25 tool calls without a passing check. Report at most 10 lines: branch, files, check result, screenshot path, risks, next action.
