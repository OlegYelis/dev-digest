# Workflow retro: Project Context spec + workflow-retro skill
Date: 2026-12-14 · Session: 89d3deaa-f232-469d-a8b9-9af3fa0f21f0 · Scope: whole session · Skill: workflow-retro 1.1.0

## Numbers
| Metric | Value |
|---|---|
| Total tokens (session) | 10,323,234 |
| Main session: input / cached / output · cache hit | 5,530,613 / 5,384,486 / 52,728 · 97.4% (49 LLM calls) |
| Agents: top-level + nested · max depth | 1: 1 top-level + 0 nested · 1 |
| Max parallel · parallelism factor · agents wall time | 1 · 1.0 · 4,628 s |
| Critical path | spec-creator (4,628 s wall; ≈ 512 s active — the rest is idle time between resumes, per task-notification `duration_ms`: 338 + 92 + 60 + 22 s) |
| Cost | n/a (no verified prices) |
| Resumes · stopped · tool errors · tool denied | 3 · 0 · 0 · 1 (main session) |

**Launch order:** spec-creator → (resume: user answers) → (resume: 5 fixes from external spec comparison) → (resume: Q-13)

## Timeline
| # | Agent | Depth/parent | Description | Start → end | Tokens (in/out) | Cache hit | Cost | Resumed | Failures | Tools |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | spec-creator (opus-5-5) | 1 / main | Spec for Project Context feature | 17:44 → 19:01 UTC | 4,682,837 / 57,056 | 91.6% | n/a | 3 | — | Edit 47, Bash 34, Read 11, Write 1 |

## What went well
- Grounding: in the first pass spec-creator found the half-built pipeline (`PromptParts.specs`, `specs_read: []`, existing `context.*` i18n keys, `readContainedFile`) and built the spec on it instead of a parallel design (~25 `rg`/`sed` calls, no wasted reads: no file read twice except the spec itself).
- Resume briefs were precise (exact AC ids, decisions, file paths); resumes 2 and 3 took 60 s and 22 s.
- The agent corrected a wrong fact from the main session (see I-3) instead of copying it.
- Cache hit stayed high in both contexts (97% main, 92% agent).

## Insights
| # | Signal | Agent | What happened | Evidence | Impact |
|---|---|---|---|---|---|
| I-1 | 6 Missing tools | spec-creator | Run as a subagent, so `AskUserQuestion` was unavailable; it took defaults for 12 questions and returned `DRAFTED`, including a scope-defining one (Q-1 page scope: view-only). | `.claude/agents/spec-creator.md:12,78`; report "couldn't ask the user" | The user overrode Q-1 → resume 1 rewrote Goals/Non-goals and added AC-43–51 (16 edits). |
| I-2 | 12 User overrides | spec-creator | Default "read-only page" rejected; the user wanted editing as a diff. The other 3 important defaults were accepted. | AskUserQuestion answers in main | 1 of 4 important defaults wrong — exactly the scope-changing one. |
| I-3 | 11 Wrong facts | main | Main claimed `groundFindings()` checks a diff quote (taken from an external spec); the agent read the code: it checks file-in-diff + line-range overlap. | `reviewer-core/src/grounding.ts:52` | Caught before it reached the spec; AC-38 written against the real rule. |
| I-4 | 5 Failure taxonomy | main | `tool_denied` ×1: running a downloaded third-party script was blocked by the auto-mode classifier. Worked around by reading the code. | main_failures | One wasted call; lesson: read, don't execute, downloaded code. |
| I-5 | 7 Duplicated work | main + agent | Main re-read `grounding.ts`, the tokenizer adapter and the spec outline after the agent had read them — to verify agent claims, which the skill rules require. | main Bash calls | Small (< 10k tokens); acceptable as verification. |
| I-6 | 13 Rule drift | spec-creator / main | Edit UI added elements not in the mockups (memory: follow design strictly); the agent flagged them itself and the user accepted them via Q-13. Main did not run `engineering-insights` after the non-trivial skill work (AGENTS.md "MUST run"). | spec Q-13; AGENTS.md | Design drift handled; insights step skipped (process lessons went to `data-sources.md` instead). |
| I-7 | 8 Hard parts | main | After `/clear` main first analysed the wrong transcript (old session id in the task output path). | 2 wasted Bash calls | Fixed: `data-sources.md` gotcha + script default = latest transcript. |

Not found: 2 (cache fine), 3 (single agent, no parallelism to gain), 9 (covered in "went well"), 10 (nothing missed was caught later), 14 (briefs complete), 15 (no loss in hand-offs), 16 (right agent type; no merge/split case).

## Proposals (not applied)
### P-1: `.claude/agents/spec-creator.md` — scope questions must block, even as a subagent
```diff
-**Fallback:** if `AskUserQuestion` is not available (you were started as a subagent), don't ask: on blockers return the report with `NEEDS_INPUT` and write nothing; otherwise write the draft and return the report with `DRAFTED`. The caller relays the questions.
+**Fallback:** if `AskUserQuestion` is not available (you were started as a subagent), don't ask: on blockers return the report with `NEEDS_INPUT` and write nothing; otherwise write the draft and return the report with `DRAFTED`. The caller relays the questions.
+A question whose answer changes Goals/Non-goals or which screens are in scope (e.g. "is this page editable?") is always a blocker: return `NEEDS_INPUT` with it before drafting.
```
Expected effect: no draft-then-rewrite of scope; one fewer resume per spec with an unclear scope.

### P-2: main-session habit — ask the user scope questions before spawning spec-creator
When a request mentions screens whose behaviour is not described (here: Edit/upload buttons on the Project Context mockup), ask 1–2 scope questions with `AskUserQuestion` in the main session first, then pass the answers in the brief.
Expected effect: same as P-1 from the orchestrator side; cheaper than an agent round-trip.

## Compared with previous runs
First ledger row — no baseline yet.

## Open questions
- Is a 3-resume spec session normal for this team? Two of the three resumes were new user input (external spec comparison, Q-13), not brief failures — the ledger will show the trend.
