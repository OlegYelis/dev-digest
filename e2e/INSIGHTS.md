# Insights — e2e

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.
If Claude keeps getting it wrong anyway, promote it to `e2e/AGENTS.md`.

## What Works

## What Doesn't Work

## Codebase Patterns

## Tool & Library Notes
- 2026-11-28 — `agent-browser` isn't required globally — `npm i agent-browser` into a scratch dir, `agent-browser install`, then run `PATH=<dir>/node_modules/.bin:$PATH ./scripts/e2e.sh`; avoids a global install on a shared machine (e2e/run.ts › agent-browser CLI)

## Recurring Errors & Fixes
- 2026-11-28 — `./scripts/e2e.sh` prints exit=0 and "tearing down" even when the runner never started — on the dual-boot drive `e2e/node_modules` held only `@esbuild/win32-x64`, so `tsx run.ts` threw TransformError; check the log for `N/N flows passed`, and fix with `cd e2e && npm i --no-save @esbuild/linux-x64@$(node -p "require('./node_modules/esbuild/package.json').version")` (scripts/e2e.sh › runner step)

- 2026-12-02 — `find text "<PR title>" click` right after `wait --url /pulls` fails intermittently (04/05 alternated) — the PR list re-renders after the offline GitHub sync falls back to persisted PRs, so the row isn't there yet or gets replaced; always `wait --text "<PR title>"` before clicking it, as 02 does (specs/04, specs/05)

## Session Notes

## Open Questions
