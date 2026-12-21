# Insights — evals

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.

## What Works
- 2026-12-21 — Trust a repeat/delta regression only when several cases move together and recover on restore — at `-n 5` one case swings ±20–60 pts on an unchanged skill (series 1 "restored": Slack case 100→40 with the file byte-identical); series "-f" is the real signal: the port-dependent cases fell 100→40 and 100→0, then came back (see Session Notes) (src/delta.ts).

## What Doesn't Work
- 2026-12-21 — Don't list `evals/` in the root CLAUDE.md Packages table — it has no AGENTS.md, and with that row the "API-route task reads server/AGENTS.md" trace failed 3/3 (2/2 pass without it); keep eval commands under Commands only. Final wording: `pnpm eval:delta claudemd-old claudemd-new` = 100% → 100% at n=5 (AGENTS.md, workflow/review-workflow.cases.ts).

## Codebase Patterns
- 2026-12-21 — A package CLAUDE.md (e.g. server/CLAUDE.md) is auto-loaded when the model touches that folder, with no Read call — so "reads server/AGENTS.md" failed whenever the model skipped an explicit Read (CI, full runs); runClaude now records `InstructionsLoaded` with `load_reason: "nested_traversal"` as a read (src/runtime/run-claude.ts › hooks.InstructionsLoaded).
- 2026-12-21 — A contrast control must run with `confineToCwd: true` — an empty tmpdir alone is not isolation: the control reached the real repo by absolute path and read `reviewer-core/INSIGHTS.md`, which made the negative flaky; the PreToolUse hook denies Read/Grep/Glob outside cwd and drops those reads from the trace (src/runtime/run-claude.ts › confineToCwd, src/dsl/case.ts › contrast).

## Tool & Library Notes
- 2026-12-21 — `results/` is gitignored, so repeat series never reach a PR on their own — copy the `pnpm eval:delta` summary into this file or the PR text (evals/.gitignore).

## Recurring Errors & Fixes

## Session Notes
### 2026-12-21
Regression demo for `onion-architecture` (plan step S22): three independent series, each
`eval:repeat skills/onion-architecture -n 5` → baseline, one rule deleted from SKILL.md, file
restored via `git checkout`. Pass rate per case (5 runs, sha f8f07c8). Raw data: `evals/results/repeat-*.json`.

| Series | Run | Service imports adapter → port | Drizzle in route | Slack behind port | Pure helper in adapters/ |
|---|---|---|---|---|---|
| (none) | baseline | 80% | 80% | 100% | 80% |
| | rule-removed | 80% | 100% | 100% | 80% |
| | restored | 80% | 80% | **40%** | 100% |
| `-f` | baseline | 100% | 100% | 100% | 60% |
| | rule-removed | **40%** | 80% | **0%** | 100% |
| | restored | 80% | 100% | 100% | 60% |
| `10b` | baseline | 60% | 80% | 100% | 100% |
| | rule-removed | 80% | 100% | 80% | 100% |
| | restored | 60% | 80% | 100% | 100% |

Reading: only `-f` shows a regression (two port cases drop together, then recover). Series 1 and
`10b` show what noise looks like at n=5, including a −60 on an unchanged file, so a single case
moving is not evidence. Reproduce: `cd evals && pnpm eval:delta baseline-f rule-removed-f`.

## Open Questions
- Which rule each series deleted was not recorded with the labels; name it in the `--label`
  next time (e.g. `rule2-removed`).
