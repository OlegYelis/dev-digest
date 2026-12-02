# Insights — reviewer-core

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.
If Claude keeps getting it wrong anyway, promote it to `reviewer-core/AGENTS.md`.

## What Works

## What Doesn't Work

## Codebase Patterns
- 2026-12-01 — The classifier's body cap (`INTENT_BODY_MAX_CHARS` 16000, an inline plan can live in the body) is separate from the reviewer prompt's 4000; the scope filter runs only when `intent` is passed, after grounding, so an ungrounded finding can never be the surviving signal (src/intent.ts, src/review/run.ts).
- 2026-11-29 — `scanForInjection` rules are tuned to avoid flagging legit security skills ("flag code that prints API keys", "never flag test fixtures") — exfil rule only targets system prompt / agent config, verdict rule only "never flag … security"; re-check widened rules against all `.claude/skills/**/*.md` + seed bodies (0 hits over 133 files today) (src/injection.ts › RULES)
- 2026-11-28 — Linked skills go in the SYSTEM message (`agent prompt → ## Skills → INJECTION_GUARD`, guard last), not the user message — they are trusted agent instructions; no skills must leave the prompt byte-identical (src/prompt.ts › assemblePrompt; mirrored in docs/agent-prompts/README.md).

## Tool & Library Notes

## Recurring Errors & Fixes
- 2026-11-28 — `npx vitest run` on Linux failed with "Cannot find module @rollup/rollup-linux-x64-gnu" (node_modules installed on Windows) — `npm i --no-save @rollup/rollup-linux-x64-gnu@<rollup ver> @esbuild/linux-x64@<esbuild ver>` fixed it and the suite passed 25/25; `npm test` swallowed the error (only printed the stack), so run vitest directly to see it (reviewer-core/node_modules).

## Session Notes

## Open Questions
- 2026-11-24 — `node_modules` here is npm-installed on Windows (win32-only esbuild/rollup). The API still runs on Linux because it only needs `openai` + `zod`, but `npm test` (vitest) on Linux probably needs `npm ci` there first. Not checked yet, and running it would drop the win32 binaries again.
