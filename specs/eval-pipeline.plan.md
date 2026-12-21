# Implementation Plan: Eval Pipeline — regression set for reviewer agents
Status: READY
Spec: `specs/eval-pipeline.md` (approved) · Packages: server | client | reviewer-core (one pure move, see P-2) | evals (E-4) | `.claude/` hook (E-5)
Base branch: `feat/evals-ci`. Implementers never commit or push.

## Amendments
| # | Date | Change | Why |
|---|---|---|---|
| A-1 | 2026-12-19 | P-1, P-2, P-3, P-4, P-5, P-7 and P-8 are confirmed by the user. | User decision (relayed) |
| A-2 | 2026-12-19 | **P-6 amended.** Promote now sends `PUT /agents/:id` with run B's fields, then `POST /agents/:id/skills` with `items` = run B's recorded skill links (order + enabled). Skills deleted since the run are skipped. "Equal to current" also compares the skill links: the ordered `(skill_id, enabled)` list, with deleted skills removed. Skill text versions are not restored. The run's `config_snapshot.skills` records **every** link (`id, name, version, order, enabled`), and `body` only for the skills actually injected. Affected: P-6, contract `EvalConfigSnapshotView`, schema `config_snapshot`, S6, S10, S19, R26. | AC-40: "set the agent's configuration to the config recorded with run B", and skill links are part of that config. The links can be restored through `server/src/modules/agents/routes.ts:159-173`. |
| A-3 | 2026-12-19 | **RC-1 accepted.** Deleting a skill also deletes its eval cases and runs. Affected: S8 (`skills/service.ts`), R32, Affected files. | User decision |
| A-4 | 2026-12-19 | **RC-2 accepted.** On win32 the hook runs `process.execPath server/node_modules/vitest/vitest.mjs run eval-` (the same fixed argv as `verify:l06`) instead of spawning `pnpm`. Affected: S23, R37, Risks. | User decision; `server/INSIGHTS.md:54` |
| A-5 | 2026-12-19 | **RC-3 accepted.** New column `eval_cases.source_finding_id uuid null → findings ON DELETE SET NULL` with an index. The value is still mirrored into `input_meta.source_finding_id` (AC-4). The service checks that the finding exists in the workspace and that the case owner is the finding's review agent. Affected: Schema, S5, S6, R3, R4, FM19. | User decision |
| A-6 | 2026-12-19 | **RC-4 accepted.** An errored case has no engine-reported cost, so it counts as null, and the run cost becomes null whenever any case errored. Affected: S4, S7, R21, FM4. | User decision; consistent with AC-28 |
| A-7 | 2026-12-19 | Execution mode: **multi-agent** (implementer → plan-verifier → architecture-reviewer ∥ security-reviewer → test-writer on gaps → plan-verifier re-verification). The parallel groups G1–G9 apply. | User decision |

## Blockers
None. No requirement is ambiguous enough to need `spec-creator`. Several "how" decisions differ from the starter scaffolding. They are listed under **Planner decisions (P-n)** with the reason for each, so the user can veto any of them before implementation starts.

## Planner decisions (deviations from scaffolding: all confirmed, P-6 amended by A-2)
| # | Decision | Why | Source |
|---|---|---|---|
| P-1 | Keep `eval_runs` as the **per-case** table, which is what the scaffolding says it is ("one execution of a case", `EvalRunRecord`). Add a new run-level table `eval_suite_runs`. Change `eval_runs.case_id` to nullable `ON DELETE SET NULL` (today it is `NOT NULL … CASCADE`). Add snapshot columns to `eval_runs`. | AC-15 needs old runs to keep a deleted case, which the current cascade FK prevents. AC-17 needs run-level model, version, config and dataset fields, which have no column today. The per-case rows double as the frozen snapshot (AC-18). | `server/src/db/schema/eval.ts:22-35`, `eval-ci.ts:32-46`, spec "Verified starting point" row 2 |
| P-2 | Move `parseUnifiedDiff` from `server/src/adapters/git/diff-parser.ts` into `reviewer-core/src/diff.ts` with no behaviour change. Export it from `reviewer-core/src/index.ts`. Leave `diff-parser.ts` as a one-line re-export shim. | The eval service and helpers must parse case diffs, and services and helpers may not import `src/adapters/**`. The repo's rule for this exact file is "move it inward". The spec header says reviewer-core is "read-only use". This is the only exception: a pure function, with no engine or grounding change. | `.claude/skills/onion-architecture/references/rings.md` (Edge cases: "`adapters/git/diff-parser.ts` … move it inward"), `server/INSIGHTS.md:27` |
| P-3 | Make existing eval contract fields nullable where the spec needs "—": `EvalTrendPoint.{recall,precision,citation_accuracy,pass_rate}`, `EvalDashboard.current.{recall,precision,citation_accuracy}`, `EvalDashboard.delta.*`. Retype `EvalDashboard.recent_runs` to run-level `EvalRunSummary[]` and `EvalDashboard.alert` to a structured `{metric, drop_pts, agent_version} \| null`. Extend `EvalTrendPoint` with `run_id, model, agent_version, dataset_version, trials, cost_usd`. | AC-31 requires a null metric when its denominator is 0. AC-36 needs run rows in Recent runs, not per-case rows. NFR-7 forbids building UI strings on the server, so `alert` cannot stay a free string. The spec's contract table says these shapes are "extended with run-level fields". | `eval-ci.ts:56-89`, spec AC-31/36/41/43, NFR-7 |
| P-4 | Store the per-owner dataset version in a new table `eval_datasets (owner_kind, owner_id)`, not as a column on `agents` or `skills`. | One counter serves both agent cases and skill cases (AC-14, AC-60). The agents and skills tables stay untouched. | spec Terms "Dataset version", AC-60 |
| P-5 | Get the prefill diff from the stored `pr_files.patch` of the finding's file through `container.reviewRepo.getPrFiles`, the same way the brief module does. Do not use `git diff`. | `loadDiff` is internal to the reviews module and cannot be imported (`no-cross-module-internals`). The patch is the loader's own fallback source. When the file has no row or a null patch, the API answers `eval_case_diff_unavailable` (AC-7). | `server/src/modules/reviews/diff-loader.ts:12-44`, `server/src/modules/brief/service.ts:128`, `server/INSIGHTS.md:30` |
| P-6 (amended, A-2) | Promote = `PUT /agents/:id` with run B's provider, model, system_prompt, strategy, output_schema, ci_fail_on and repo_intel, **then** `POST /agents/:id/skills {items}` with run B's recorded links (order + enabled). Skills deleted since the run are skipped. "Equal to current" compares those fields plus the ordered `(skill_id, enabled)` link list. Skill text versions are not restored. | AC-40: skill links are part of the agent config. Both calls are existing update paths. | `server/src/modules/agents/routes.ts:45-56,116-125,159-173`, AC-40 |
| P-7 | Agent cards, deltas and the regression banner use runs with status `completed` only. Tables still show `partial` runs, with their metrics next to the status. | This is the literal reading of "previous completed full run" (AC-9, AC-36, AC-43) together with AC-47. | spec AC-9/43/47 |
| P-8 | The new gate hook goes in `.claude/hooks/test-gate/` (script, test, README), outside `.claude/skills/**`. | `.claude/skills/**` is synced. AC-72 asks for the README "next to the script". | root `AGENTS.md:35`, spec AC-67/72 |

## Recommendations
All four were accepted (A-3 to A-6) and are applied in the steps. The table is kept for traceability.

| # | Recommendation | Why | Cost | Source |
|---|---|---|---|---|
| RC-1 | Also delete eval cases and runs when a **skill** is deleted, the same way AC-50 does for agents. | Otherwise skill-owned cases become orphans that no screen lists. | about 3 lines in skills delete + 1 it-test | (inference); AC-50 covers agents only |
| RC-2 | On Windows, have the hook run vitest through `process.execPath` instead of spawning `pnpm`. | `spawn('pnpm', …, {shell:false})` fails on win32 (`pnpm.cmd`), so under AC-71 every push from Windows would be denied. The repo is used on both Windows and Linux. | about 10 lines plus one test | `server/INSIGHTS.md:54`, (inference) |
| RC-3 | Use a dedicated `source_finding_id uuid` column (FK `findings` `ON DELETE SET NULL`) for the AC-5 lookup, not `input_meta->>'source_finding_id'`. | The lookup becomes indexed and typed. AC-4 still holds if the id is mirrored into `input_meta`. | one column plus one index | `postgresql-table-design` skill; AC-4/5 |
| RC-4 | Count errored cases as "unpriced" (run cost null) instead of leaving them out of the cost sum. | AC-28 only covers engine-reported costs. An errored case may already have spent tokens, so the current rule understates cost. The plan follows the spec as written (errored cases are left out) until this is accepted. | 1 line | AC-25/28, (inference) |

## Goal
Turn accepted and dismissed findings, or hand-written diffs, into eval cases owned by an agent or a skill. Run an agent, or a skill on its host agent, over a frozen snapshot of those cases. Score the kept findings mechanically (same file plus overlapping lines). Persist the run with its full provenance. Show the results in the Evals tabs, on the per-agent dashboard (trend, Recent runs, Compare, Promote) and on the workspace Eval Dashboard. Prove the scoring, snapshot isolation and contract parity with a model-free `pnpm verify:l06`. Ship E-4 (onion-architecture harness eval plus regression demo) and E-5 (command hook that blocks `git push` when the tests fail).

## Out of scope
- Stats and CI tabs of the agent editor; Learn and Reply-to-author on FindingCard (spec Non-goals).
- LLM judge for matching; semantic or line-remapped matching; trials per case > 1 (Q-9).
- Repo-intel, memory and project-context injection during eval runs (Q-6).
- Scheduled or automatic runs.
- Removing or reordering existing UI controls, such as the SkillHeader overflow menu.

## Requirements
| R# | Requirement (short quote) | Steps | Tests (case) |
|---|---|---|---|
| R1 = AC-1, EC-1 | "Turn into eval case" only when the finding is accepted or dismissed and its review has an agent | S17 | `FindingCard.test.tsx`: accepted → action shown; dismissed → shown; neither → absent |
| R2 = AC-2, AC-3, Q-2, Q-3 | Prefill modal from finding (name slug, the file's diff slice, PR meta, one `must_find`/`must_not_flag` item); nothing persisted | S6, S8, S13, S17 | `eval-helpers.test.ts`: draft from accepted → `must_find`, from dismissed → `must_not_flag`, end_line copied; `eval-api.it.test.ts`: GET draft → 0 `eval_cases` rows; `EvalCaseFromFinding.test.tsx`: modal prefilled, Cancel → no POST |
| R3 = AC-4 | Saved case owned by review agent, `input_meta.source_finding_id`, dataset +1 | S3, S5, S6, S8 | it: POST case from draft → `owner_id` = review agent, `input_meta.source_finding_id` and the `source_finding_id` column set, dataset 0→1; a finding of another workspace, or an owner ≠ review agent → 400 `eval_case_invalid` with field `input_meta.source_finding_id` |
| R4 = AC-5, EC-2 | Existing case for finding opens for edit | S3, S5, S6, S17 | it: second draft → `existing_case_id` = first id (lookup by the indexed column), count unchanged; client: existing id → modal in edit mode (GET case) |
| R5 = AC-6, EC-3 | Agent null or deleted → action disabled with tooltip; API `eval_case_source_agent_missing` | S6, S17 | `FindingCard.test.tsx`: `evalSource="unavailable"` → button disabled with tooltip text; it: review.agent_id null → 400 code |
| R6 = AC-7, EC-4 | Diff unavailable → error code; modal shows it, Save disabled | S6, S13 | it: finding file without `pr_files.patch` → 422 `eval_case_diff_unavailable`; `EvalCaseModal.test.tsx`: error prop → message shown, Save disabled |
| R7 = AC-8, AC-9 | Evals tab: rows (status icon, "expected N, got M", chip or "empty []", Run/Edit/Delete); header badge, buttons, 4 metric cards with deltas, "View full dashboard →" | S14, S15 | `EvalCasesPanel.test.tsx`: passed/failed/never-run fixtures, empty-expectation chip; `AgentEvalsTab.test.tsx`: values + deltas from dashboard fixture, link href `/eval/<id>` |
| R8 = AC-10, AC-11, AC-56, AC-57 | Modal controls (Name, Diff/Files/PR meta tabs, JSON editor with valid/invalid, Finding skeleton, last-run box, Run on save, Cancel/Run case/Save); invalid JSON or shape disables Save/Run; manual paste; Files tab lists files and ranges | S13 | `EvalCaseModal.test.tsx`: every control present; skeleton appends one item; malformed JSON → "invalid JSON", Save+Run disabled; `start_line: 0` → first message; paste diff + item → Save body has no `source_finding_id`; `helpers.test.ts`: two-file diff → both files with ranges |
| R9 = AC-12, AC-13, AC-58, NFR-3, EC-6, EC-7, EC-23 | 400 with failing field for empty name, zero-file diff, diff > 512 KB, start_line < 1, end < start, `must_find` file not in diff, > 50 items, meta body > 64 KB; missing end_line → = start_line; manual case validated the same | S6, S8 | `eval-helpers.test.ts` table per invalid input → `{field}`; it: each → 400 `eval_case_invalid` + `details.field`, case and dataset unchanged; `{file, start_line:12}` stored with `end_line:12` |
| R10 = AC-14, AC-15, EC-8 | Create/edit/delete → dataset +1; edit resets status to never-run; delete keeps the case in old runs | S5, S6, S8 | it: version sequence 1→2→3; edited case status `never_run`; delete case → `GET /eval-runs/:id` still lists it |
| R11 = AC-16, AC-21 | Run on save / Run case saves first, then starts a single-case run | S13, S14 | `EvalCaseModal.test.tsx`: fetch order POST/PUT then POST `/eval-runs` with `case_id` |
| R12 = AC-17, EC-10 | POST eval-runs → 202 `{run_id}`, queued, frozen snapshot, agent version, full config, provider, model, dataset version | S5, S6, S8 | it: response 202; row holds every listed field; `eval_runs` snapshot rows = current cases |
| R13 = AC-18 | Snapshot isolation | S7 | `eval-executor.test.ts`: stub LLM edits the case in the fake store mid-run → result scored against the old expectation; it: same with DB |
| R14 = AC-19, EC-13 | Review the case diff through `reviewPullRequest` (prompt + enabled skills); grounding gate; score only kept findings | S7 | `eval-executor.test.ts`: stub returns 1 grounded + 1 off-hunk finding → kept 1, invalid citations 1 |
| R15 = AC-20 | Single-case run, scope `case`, updates case status, excluded from history, trend, compare and dashboards | S5, S6 | it: case-scope run absent from dashboard `recent_runs` and trend; case status updated |
| R16 = AC-22 | No cases → 400 `eval_no_cases`; buttons disabled | S6, S14, S19 | it: 400; client: Run all evals / Run eval disabled with 0 cases |
| R17 = AC-23, EC-9 | Full run in progress → 409 `eval_run_in_progress` with existing id | S3, S5, S6 | it: two POSTs → second 409 with `details.run_id`; unique index covers the race |
| R18 = AC-24, EC-11 | No provider key → 400 with the review run's missing-key code; no run row | S6 | it: secrets override without key → 400 `config_error`, 0 `eval_suite_runs` rows |
| R19 = AC-25, EC-12 | Case LLM error, timeout or malformed → `errored`, excluded; run `partial` / `failed` | S7 | `eval-executor.test.ts`: stub throws on 1 of 3 → `partial`, metrics over 2, errored 1; all throw → `failed`; never-resolving stub + short timeout → errored "timeout" |
| R20 = AC-26, EC-16 | Restart → queued/running runs `failed` "interrupted" | S7, S8 | it: seed `running` row, `buildApp` → status `failed`, error `interrupted` |
| R21 = AC-27, AC-28, EC-17 | Per-case results and run totals stored; cost = sum, null if any null (an errored case counts as null, A-6) | S4, S7 | `eval-executor.test.ts`: one unpriced case → run cost null; one errored case → run cost null; all priced → exact sum; it: run detail has all totals and per-case fields |
| R22 = AC-29 – AC-35, NFR-1, EC-14/15/26 | Scoring rules: overlap, TP/FP, null denominators, count-once, pass rule, pure and deterministic, unlabeled | S4 | `eval-scoring.test.ts`: table cases per AC (10-12 vs 12-15 match; 10-11 no; other file no; must_not_flag lowers precision; empty-case finding FP; zero denominators null; two findings on one item; one finding on two items; pass table; unlabeled count; adapters mocked to throw + deep-equal twice; 200×50 under 200 ms) |
| R23 = AC-36, AC-44 | Agent dashboard page layout; 7/30/90 window filters table, trend and sparklines | S5, S6, S19 | `AgentEvalView.test.tsx` against fixture; it: runs at 5 and 40 days, `days=30` → only the 5-day run |
| R24 = AC-37 | Compare enabled only with exactly 2 selected; "2 selected" | S19 | client: 0/1/2/3 selections |
| R25 = AC-38, AC-39, EC-18/19 | Compare modal: vA → vB old → new, 4 cards with signed deltas, prompt diff; dataset-version warning | S19 | `CompareRunsModal.test.tsx`: v6→v7 fixture shows 78%→82% ▲4pt, added line marked; datasets 3 vs 4 → warning naming both |
| R26 = AC-40 | Promote vB applies run B's config (fields + skill links, P-6/A-2); disabled when equal | S6, S10, S19 | `CompareRunsModal.test.tsx`: Promote sends PUT with run B fields, then POST `/agents/:id/skills` with `items` in run B's order and enabled flags, skipping a skill missing from the skills list; disabled when fields and links are equal; enabled when only the links differ. it: the snapshot records every link with order and enabled; PUT + skills POST → agent version bumped, system prompt and links equal run B's |
| R27 = AC-41, AC-42, E-2 | Trend tooltip (ran at, model, version, dataset, cost, trials); dataset boundary mark + tooltip note | S12, S19 | `TrendChart.test.tsx`: hover point → tooltip fields; dataset change between points → boundary element + "case set changed" |
| R28 = AC-43 | Regression banner: metric, drop in pts, version; none when equal or up | S6, S19 | `eval-helpers.test.ts` `regressionAlert`; client: precision drop → banner; equal → none |
| R29 = AC-45 | Sidebar "Eval Dashboard" in Skills Lab after Conventions, active on `/eval*` | S12 | `Sidebar.test.tsx` / app-shell helpers test: item rendered, `activeKeyFor('/eval/x') === 'eval'` |
| R30 = AC-46, AC-47, AC-49, AC-63, EC-22 | Workspace dashboard: agents list (agents with ≥1 case, disabled ones too), recent runs including skill runs by name, status in place of metrics, empty state | S5, S6, S18 | `EvalDashboardView.test.tsx`: 3-agent fixture; skill run row shows skill name; queued/running/failed/partial cells; empty fixture → empty text, Run all agents disabled |
| R31 = AC-48 | Run all agents → started and skipped counts | S6, S18 | it: 3 agents (one without cases, one busy) → 1 started, 2 skipped |
| R32 = AC-50, EC-21 (+ RC-1) | Agent delete removes its cases and runs; skill delete does the same (A-3) | S8 | it: DELETE agent → 0 cases and 0 runs for the owner; DELETE skill → 0 cases and 0 runs for the skill |
| R33 = AC-51 – AC-53, NFR-5, EC-27 | `pnpm verify:l06`: model-free, scoring + snapshot + parity; it-test skips without Docker | S9 | run with keys unset → exit 0; flip one field in the client copy → parity test fails; Docker stopped → it skipped, exit 0 |
| R34 = AC-54, AC-55, D-4, D-5 | ≥8 cases through the product (must_find, must_not_flag, empty); 3 sensitivity runs, bad prompt ≥10 pts lower | S24 | operational: Evals tab shows ≥8 cases; run ids and metrics in the report; Compare screenshot |
| R35 = AC-59 – AC-62 | Skill Evals tab (between Preview and Stats), same modal and versioning per skill; host = first linked agent by name with only this skill; no host → 400 and disabled with tooltip | S5, S6, S7, S16 | `SkillEvalsTab.test.tsx`; it: skill case bumps skill dataset; run records host agent + skill version and its prompt has only this skill; no host → 400 `eval_skill_no_host_agent`; client tooltip |
| R36 = AC-64 – AC-66, D-6 | `evals/skills/onion-architecture/` with 3-4 cases; regression demo baseline / rule-removed / restored; skill file restored | S21, S22 | `cd evals && pnpm vitest run skills/onion-architecture`; `pnpm eval:delta` output; `git diff .claude/skills/onion-architecture` empty |
| R37 = AC-67 – AC-71 (+ RC-2) | Command hook: runs `pnpm verify:l06` only for a real `git push` (win32: node + vitest with the same fixed argv), no shell, timeout, masked tail, fail closed | S23 | `node --test .claude/hooks/test-gate/test-gate.test.mjs`: `git status` → allow, nothing run; heredoc/quoted mention → allow; push + failing stub → deny; `git push; rm -rf x` / `$(…)` → only the fixed command; fake `sk-…` masked; bad cwd → deny naming the cause; timeout → deny; `resolveCommand('win32')` → `[process.execPath, '<server>/node_modules/vitest/vitest.mjs', 'run', 'eval-']`, `resolveCommand('linux')` → `['pnpm', 'verify:l06']` |
| R38 = AC-72 | One real block documented in README | S25 | README section with date + blocked command |
| R39 = NFR-2, NFR-4, EC-25 | ≤1 engine call per case; > 100 cases → 400 `eval_too_many_cases` | S6, S7 | executor test: stub call count = cases; it: 101 cases → 400 |
| R40 = NFR-6 | No diffs, meta or model output in info logs | S6, S7 | `eval-executor.test.ts`: capturing logger → no diff substring in any record |
| R41 = NFR-7, NFR-8 | Strings in `eval.json`; keyboard-operable with visible focus; cost "—" for null; integer %, deltas in pts | S11, S13–S19 | client tests use roles (`getByRole`) for every new control; null cost → "—" |

## Failure modes
| FM# | Input | Failure | Behaviour | Test |
|---|---|---|---|---|
| FM1 | `pr_files` patch for the finding's file | missing row / null patch | 422 `eval_case_diff_unavailable`; modal shows the message, Save disabled (AC-7) | it + modal test (R6) |
| FM2 | Finding's review agent | null / deleted | 400 `eval_case_source_agent_missing`; button disabled with tooltip (AC-6) | R5 tests |
| FM3 | Provider key (secrets) | missing | 400 `config_error` (`ConfigError` remapped to 400), no row (AC-24); run-all → skipped `no_key` | it (R18, R31) |
| FM4 | LLM per case | throws / timeout / schema parse fails after engine retries | case `errored` with reason and `cost_usd` null, so the run cost is null (A-6); per-case deadline `EVAL_CASE_TIMEOUT_MS` via `Promise.race` (OpenRouter ignores `timeoutMs`) | executor test (R19, R21) |
| FM5 | LLM all cases | all errored | run `failed`, metrics null | executor test |
| FM6 | API process | restart mid-run | boot reaper marks queued/running `failed` "interrupted" | it (R20) |
| FM7 | User-pasted diff | zero files / > 512 KB / malformed | 400 `eval_case_invalid` `details.field = input_diff`; route `bodyLimit` 2 MB so the cap check answers before Fastify's 413 | helpers + it (R9) |
| FM8 | Expected output JSON | malformed / wrong shape / > 50 items | client "invalid JSON" or first message, Save disabled; server 400 | R8, R9 |
| FM9 | Model pricing | unpriced | case cost null → run cost null → "—" | executor test (R21) |
| FM10 | Skill body | flagged by `scanForInjection` | agent runs skip flagged skills (as reviews do); skill run → 400 `eval_skill_flagged` **(inference)** | it |
| FM11 | Skill links | no linked agent | 400 `eval_skill_no_host_agent`, buttons disabled + tooltip (AC-62) | R35 |
| FM12 | Concurrent POSTs | race | partial unique index → 23505 (on `err.cause.code`) → 409 `eval_run_in_progress` | it (R17) |
| FM13 | Model output | off-hunk / hallucinated file | dropped by the engine's grounding gate, counted as invalid citations, never scored | R14 |
| FM14 | Hook test command | pnpm missing / `server/` missing / timeout / non-zero | deny (exit 2) with cause, exit code, ≤ 20 masked tail lines | R37 |
| FM15 | Hook stdin | malformed JSON | deny with "cannot read hook input" (fail closed) **(inference)** | hook test |
| FM16 | Docker | unavailable | eval it-test `describe.skip`, `verify:l06` exits 0 | R33 |
| FM17 | DB during run | write fails | run `failed` with the error message; never left `running` | executor test with a throwing fake store |
| FM18 | Owner id in case/run requests | unknown or other workspace | 404 `not_found` | it |
| FM19 | `input_meta.source_finding_id` from the client | unknown finding, other workspace, or owner ≠ the finding's review agent | 400 `eval_case_invalid`, field `input_meta.source_finding_id`; nothing saved (A-5) | it (R3) |
| FM20 | Promote: run B's skill links | a skill deleted since the run | skipped in the `items` sent; the remaining order is kept (A-2) | Compare test (R26) |

## Constraints applied
- Dependencies point inward; services build their own repository from `container.db` and use `container.*` for the rest; no `drizzle-orm`, `src/db`, `src/adapters` or `fastify` in service/executor/helpers. Source: skill `onion-architecture` (rules 2, 7), `rings.md` import matrix.
- New module = one line in `src/modules/index.ts`; errors via `AppError`. Source: `server/AGENTS.md:20,23`; the registry hint "eval/ci/hooks" at `server/src/modules/index.ts:28-30`.
- Review logic stays in reviewer-core; the server only loads, persists and streams. Source: `server/AGENTS.md:24`, `reviewer-core/AGENTS.md:16`.
- The grounding gate is mandatory and is applied by `reviewPullRequest` itself (`reviewer-core/src/review/run.ts:206-212`). Use `outcome.review.findings` (kept) and `outcome.dropped`, and do not ground a second time. Source: `reviewer-core/AGENTS.md:24`.
- Contract changes go in both vendored copies. The client imports `@devdigest/shared` with `import type` only, and constants are mirrored as `(typeof X)['k']`. Source: root `AGENTS.md:25`, `client/INSIGHTS.md:47`.
- Migrations come only from `pnpm db:generate`. Check constraints and partial indexes are generated from the table callback. Source: root `AGENTS.md:34`, `server/INSIGHTS.md:48`.
- Services can't import Fastify logger types; declare a local `Logger` and pass `req.log`. Source: `server/INSIGHTS.md:17`.
- A container getter for module code takes container slices, not the container. Source: `server/INSIGHTS.md:21`.
- Background LLM work records failures itself and does not use `JobRunner` (retries pay twice, 120 s timeout). Source: `server/INSIGHTS.md:29`.
- Per-call timeouts are enforced with `Promise.race` and an explicit `maxRetries`. Source: `server/INSIGHTS.md:44-45`.
- Run cost comes only from the engine's `costUsd`. Source: `server/INSIGHTS.md:39`.
- A skill counts as "used" only when `agent_skills.enabled` and `skills.enabled` are both true. Flagged skills are skipped. Source: `server/INSIGHTS.md:28,32`, `run-executor.ts:403-415`.
- Postgres error codes are read from `err.code ?? err.cause?.code`. Source: `server/INSIGHTS.md:46`.
- Route Zod failures return 422. AC-12 needs 400, so the route keeps the loose `EvalCaseInput` and the service validates and throws `AppError(…,400)`. Source: `server/INSIGHTS.md:63`.
- `pnpm typecheck` does not cover `test/`; always run the unit suite. Source: `server/INSIGHTS.md:47`.
- it-tests override every provider, including `openrouter`, or seeded agents hit the real OpenRouter. Source: `server/INSIGHTS.md:35`.
- Per-route `rateLimit` is not registered in tests. To assert a 429, build the app with `nodeEnv: 'development'`. Source: `server/INSIGHTS.md:58`.
- An in-flight lock it-test polls a flag set inside the stub, not a probe POST. Source: `server/INSIGHTS.md:59`.
- Trust boundaries: Zod at the HTTP edge, caps (NFR-3/4), rate limit on run endpoints, no diff, meta or model output in info logs (NFR-6), model text rendered as plain text, hook with no shell and fixed argv. Source: skill `security` (A03 injection, A06 rate limiting, A09 logging).
- Schema design (FKs, partial unique index, check constraints, timestamptz, indexes on FK columns). Source: skill `postgresql-table-design`.
- Client: API only via `src/lib/hooks`; keys only via `queryKeys`; strings in `messages/en`; kit first; thin server `page.tsx` + client `View`. Source: `client/AGENTS.md:19-22`, `client/INSIGHTS.md:27-28`, skill `frontend-ui-architecture`.
- Don't toast mutation errors in components; the global handler does it. Inline field errors only. Source: `client/INSIGHTS.md:25`.
- Money via `formatCost`/`RunCostBadge`: null → "—". Source: `client/INSIGHTS.md:34`.
- A kit `Modal` opened inside a dimmed container is portaled. Source: `client/INSIGHTS.md:50`.
- `relativeTime(date, new Date())` with an explicit `now`. Source: `client/INSIGHTS.md:38`.
- Split visual text keeps an accessible name (visually-hidden label). Source: `client/INSIGHTS.md:49`.
- UI follows the mockups exactly, with no extra controls, and mirrors sibling layouts (`AppShell` + `PageContainer` as `/conventions`). Source: delegation; `client/src/components/page-shell/PageShell.tsx`.
- Do not edit `.claude/skills/**` except the local skills. `onion-architecture/SKILL.md` is edited only temporarily in S22 and must be restored. Source: root `AGENTS.md:35`, AC-66.

## Affected files
| File | New/Changed | Layer | Skills (from ROUTES) |
|---|---|---|---|
| `server/src/vendor/shared/contracts/eval-ci.ts` | Changed | domain (contracts) | onion-architecture, security, typescript-expert, zod |
| `client/src/vendor/shared/contracts/eval-ci.ts` | Changed | contracts copy | security, typescript-expert, zod |
| `reviewer-core/src/diff.ts` | New (moved) | domain | onion-architecture, security, typescript-expert |
| `reviewer-core/src/index.ts` | Changed | domain | onion-architecture, security, typescript-expert |
| `reviewer-core/test/diff.test.ts` | New | test | typescript-expert |
| `server/src/adapters/git/diff-parser.ts` | Changed (shim) | infrastructure | onion-architecture, security, typescript-expert |
| `server/src/db/schema/eval.ts` | Changed | infrastructure (db) | onion-architecture, drizzle-orm-patterns, postgresql-table-design, security, typescript-expert |
| `server/src/db/migrations/0016_*.sql` + `meta/*` | Generated | — | none (IGNORE in ROUTES) |
| `server/src/modules/eval/constants.ts` | New | domain services | onion-architecture, security, typescript-expert |
| `server/src/modules/eval/scoring.ts` | New | domain services (pure) | onion-architecture, security, typescript-expert |
| `server/src/modules/eval/helpers.ts` | New | domain services (pure) | onion-architecture, security, typescript-expert |
| `server/src/modules/eval/repository.ts` | New | infrastructure | onion-architecture, drizzle-orm-patterns, security, typescript-expert |
| `server/src/modules/eval/run-executor.ts` | New | application | onion-architecture, security, typescript-expert |
| `server/src/modules/eval/service.ts` | New | application | onion-architecture, security, typescript-expert |
| `server/src/modules/eval/routes.ts` | New | presentation | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/src/modules/index.ts` | Changed | composition root | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/src/platform/container.ts` | Changed | composition root | onion-architecture, security, typescript-expert |
| `server/src/app.ts` | Changed | presentation | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/src/modules/agents/service.ts` | Changed | application | onion-architecture, security, typescript-expert |
| `server/src/modules/skills/service.ts` | Changed (A-3) | application | onion-architecture, security, typescript-expert |
| `server/package.json` | Changed | — | security |
| `server/test/eval-scoring.test.ts`, `eval-helpers.test.ts`, `eval-executor.test.ts`, `eval-contracts-parity.test.ts`, `eval-api.it.test.ts` | New | tests | typescript-expert |
| `client/src/lib/hooks/eval.ts`, `keys.ts`, `index.ts` | New/Changed | lib/hooks | frontend-ui-architecture, security, typescript-expert |
| `client/messages/en/eval.json`, `client/messages/en/skills.json` | Changed | strings | none (JSON matches no route) |
| `client/src/vendor/ui/nav.ts`, `client/src/vendor/ui/charts/LineChart.tsx` | Changed | UI kit | none (CLIENT_UI_KIT excluded everywhere) |
| `client/src/components/app-shell/*.test.tsx` (or `vendor/ui/shell/Sidebar.test.tsx`) | Changed | test | frontend-ui-architecture, react-testing-library, typescript-expert (kit test: none) |
| `client/src/components/eval-case-modal/{EvalCaseModal.tsx,helpers.ts,constants.ts,styles.ts,index.ts,EvalCaseModal.test.tsx,helpers.test.ts}` | New | components (2+ routes) | `.tsx`: frontend-ui-architecture, react-best-practices, security, typescript-expert · `.ts`: frontend-ui-architecture, security, typescript-expert · tests: frontend-ui-architecture, react-testing-library, typescript-expert |
| `client/src/components/eval-cases-panel/{EvalCasesPanel.tsx,helpers.ts,styles.ts,index.ts,EvalCasesPanel.test.tsx}` | New | components | same as above |
| `client/src/components/eval-metric-bar/*`, `client/src/components/eval-run-status/*` | New | components (used by `/eval` and `/eval/[agentId]`) | same as above |
| `client/src/app/agents/[id]/_components/AgentEditor/{constants.ts,AgentEditor.tsx}` | Changed | route | frontend-ui-architecture (+react-best-practices for .tsx), security, typescript-expert |
| `client/src/app/agents/[id]/_components/AgentEditor/_components/EvalsTab/*` | New | route-local | per file kind as above |
| `client/src/app/skills/[id]/_components/SkillEditor/{constants.ts,SkillEditor.tsx}` + `_components/EvalsTab/*` | Changed/New | route-local | per file kind |
| `client/src/app/skills/[id]/_components/SkillEditorView/_components/SkillHeader/SkillHeader.tsx` | Changed | route-local | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/{FindingCard,FindingsPanel,ReviewRunAccordion,DiffTab}/*` + new `_components/EvalCaseFromFinding/*` | Changed/New | route-local | per file kind |
| `client/src/app/eval/page.tsx`, `client/src/app/eval/[agentId]/page.tsx` | New | route entry | frontend-ui-architecture, react-best-practices, next-best-practices, security, typescript-expert |
| `client/src/app/eval/_components/EvalDashboardView/*` | New | route-local | per file kind |
| `client/src/app/eval/[agentId]/_components/{AgentEvalView,TrendChart,RecentRunsTable,CompareRunsModal}/*` | New | route-local | per file kind |
| `evals/skills/onion-architecture/{onion-architecture.eval.ts,onion-architecture.cases.ts,fixtures/*}` | New | harness | none (evals/ not in ROUTES) |
| `.claude/skills/onion-architecture/SKILL.md` | Temporarily changed, restored | local skill | none |
| `.claude/hooks/test-gate/{test-gate.mjs,test-gate.test.mjs,README.md}` | New | harness hook | none |
| `.claude/settings.json` | Changed | harness config | none |
| `server/README.md`, `client/README.md`, `TESTING.md` | Changed | docs | none (`.md` ignored) |

## Schema changes
All in `server/src/db/schema/eval.ts`, applied with `cd server && pnpm db:generate` and then `pnpm db:migrate`. Never edit the migration by hand.

- `eval_cases` (changed): add `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, `revision integer not null default 1`. Add index `(workspace_id, owner_kind, owner_id)`. Add `source_finding_id uuid null → findings ON DELETE SET NULL` with an index (RC-3/A-5) for the AC-5 lookup; it is also mirrored into `input_meta.source_finding_id` (AC-4).
- `eval_datasets` (new): `workspace_id uuid not null → workspaces ON DELETE CASCADE`, `owner_kind text enum(skill,agent) not null`, `owner_id uuid not null`, `version integer not null default 0`, `updated_at timestamptz`. Primary key `(owner_kind, owner_id)`. The bump is `INSERT … ON CONFLICT DO UPDATE SET version = eval_datasets.version + 1 RETURNING version`, in the same transaction as the case write.
- `eval_suite_runs` (new, run-level):
  - `id uuid pk`, `workspace_id → workspaces CASCADE`, `owner_kind`, `owner_id`.
  - `scope text enum(full,case) not null`, `case_id uuid null` (scope `case`, no FK).
  - `status text enum(queued,running,completed,partial,failed) not null`, `error text`.
  - `started_at timestamptz not null default now()`, `finished_at timestamptz`.
  - `agent_id uuid null → agents ON DELETE SET NULL` (owner or host), `agent_version integer not null`, `skill_version integer null`.
  - `provider text not null`, `model text not null`, `config_snapshot jsonb not null` (prompt, strategy, schema, ci_fail_on, repo_intel, skills = **every** agent link `[{id,name,version,order,enabled,injected,body?}]`, where `body` is present only when the skill was injected into this run (A-2)), `dataset_version integer not null`.
  - Totals: `recall`, `precision`, `citation_accuracy` (all `double precision null`), `invalid_citations`, `unlabeled`, `cases_passed`, `cases_total`, `errored` (all `integer not null default 0`), `duration_ms integer null`, `cost_usd double precision null`.
  - Check constraints: metrics between 0 and 1; `(scope='case') = (case_id is not null)`.
  - Indexes: `(owner_kind, owner_id, started_at desc)`, `(workspace_id, started_at desc)`, and a **partial unique** `(owner_kind, owner_id) WHERE scope='full' AND status IN ('queued','running')` for AC-23.
- `eval_runs` (changed, per-case snapshot + result):
  - Add `run_id uuid not null → eval_suite_runs ON DELETE CASCADE`.
  - `case_id` becomes nullable, `→ eval_cases ON DELETE SET NULL` (P-1).
  - Add the snapshot columns `case_name text not null`, `case_revision integer not null`, `input_diff text not null`, `input_meta jsonb`, `expected_output jsonb not null`.
  - Add `status text enum(pending,passed,failed,errored) not null default 'pending'`, `error text`, `kept_count integer`, `unlabeled integer`.
  - Existing columns `actual_output` (kept, dropped, matched, missed, violated), `pass`, `recall`, `precision`, `citation_accuracy`, `duration_ms` and `cost_usd` are reused.
  - Indexes `(run_id)`, `(case_id, ran_at desc)`.
  - The table is not written by any code today (`rg evalRuns` → schema only), so the `NOT NULL run_id` column is safe to add. The implementer confirms the table is empty in the dev DB before migrating.

## Contract changes
In the `// Eval` section of `contracts/eval-ci.ts`, identical in both copies. Keep the section between its banner and the `// Compose Review` banner so the parity test can slice it. The `// ---- Eval ----` block in `knowledge.ts` stays untouched.

- `EVAL_LIMITS = { diffBytes: 524288, prBodyBytes: 65536, expectations: 50, casesPerRun: 100 } as const`.
- `EvalExpectationKind = enum(must_find, must_not_flag)`.
- `EvalExpectationItem`: `{ expectation, file: string.min(1), start_line: int ≥1, end_line?: int ≥1, severity?, category?, title? }`, with a refine that `end_line ≥ start_line` and path `['end_line']`.
- `EvalExpectedOutput = array(EvalExpectationItem).max(50)`.
- `EvalCaseMeta = { pr_title?, pr_body?, source_finding_id? }`.
- `EvalCaseStatus = enum(passed, failed, never_run)`.
- `EvalCaseListItem = EvalCase.extend({ revision, status, expected_count, got_count: int|null, last_result: { pass, expected_count, got_count, duration_ms|null, cost_usd|null } | null })`.
- `EvalCaseDraft = { existing_case_id: string|null, input: EvalCaseInput }`.
- `EvalRunScope = enum(full, case)`, `EvalRunStatus = enum(queued, running, completed, partial, failed)`.
- `EvalRunStartInput = { case_id?: uuid }`, `EvalRunStarted = { run_id }`.
- `EvalRunSummary`: `{ id, owner_kind, owner_id, owner_name, scope, status, error|null, started_at, finished_at|null, agent_id|null, agent_version, skill_version|null, provider, model, dataset_version, recall|null, precision|null, citation_accuracy|null, invalid_citations, unlabeled, cases_passed, cases_total, errored, duration_ms|null, cost_usd|null }`.
- `EvalCaseResult = EvalRunRecord.extend({ status: enum(pending,passed,failed,errored), error|null, expected, kept: Finding[], dropped: {finding: Finding, reason}[], matched, missed, violated: EvalExpectationItem[], unlabeled })`.
- `EvalConfigSnapshotView = { provider, model, system_prompt, strategy, output_schema?, ci_fail_on, repo_intel, skills: {id, name, version, order, enabled, injected}[] }`. All agent links are recorded in link order. Bodies are stored but not returned (A-2).
- `EvalRunDetail = EvalRunSummary.extend({ config: EvalConfigSnapshotView, cases: EvalCaseResult[] })`.
- `EvalTrendPoint`: P-3 nullable metrics, plus `run_id, model, agent_version, dataset_version, trials`.
- `EvalDashboard`: P-3, plus `owner_name, model, runs_total, dataset_version`. `recent_runs: EvalRunSummary[]`, `alert: { metric: enum(recall,precision,citation_accuracy), drop_pts: int, agent_version: int } | null`.
- `EvalWorkspaceDashboard = { agents: [{ agent_id, name, model, enabled, last_run: EvalRunSummary|null, recall_trend: number[] }], recent_runs: EvalRunSummary[] }`.
- `EvalRunAllResult = { started: {run_id, owner_id}[], skipped: {owner_id, owner_name, reason: enum(no_cases, in_progress, no_key)}[] }`.

Keep the server copy's CRLF line endings. The parity test normalizes `\r\n`.

## Endpoints (eval module)
| Method + path | In | Out | Errors |
|---|---|---|---|
| `GET /eval-cases?owner_kind&owner_id` | query | `EvalCaseListItem[]` | 404 owner |
| `GET /eval-cases/:id` | — | `EvalCaseListItem` | 404 |
| `POST /eval-cases` (bodyLimit 2 MB) | `EvalCaseInput` | 201 `EvalCase` | 400 `eval_case_invalid` {field}, 404 owner |
| `PUT /eval-cases/:id` (bodyLimit 2 MB) | `EvalCaseInput` | `EvalCase` | 400, 404 |
| `DELETE /eval-cases/:id` | — | `{ok:true}` | 404 |
| `GET /findings/:id/eval-case-draft` | — | `EvalCaseDraft` | 404, 400 `eval_case_source_agent_missing`, 422 `eval_case_diff_unavailable` |
| `POST /agents/:id/eval-runs`, `POST /skills/:id/eval-runs` (rateLimit 10/min) | `EvalRunStartInput` | 202 `EvalRunStarted` | 400 `eval_no_cases` / `config_error` / `eval_too_many_cases` / `eval_skill_no_host_agent` / `eval_skill_flagged`; 409 `eval_run_in_progress` {run_id}; 404 |
| `POST /eval-runs/run-all` (rateLimit 3/min) | — | `EvalRunAllResult` | — |
| `GET /eval-runs/:id` | — | `EvalRunDetail` | 404 |
| `GET /eval/dashboard` | — | `EvalWorkspaceDashboard` | — |
| `GET /eval/dashboard/agents/:id?days=7\|30\|90` | query (default 30) | `EvalDashboard` | 404 |

## Diagrams
```mermaid
flowchart LR
  subgraph client
    FC[FindingCard] --> ECM[EvalCaseModal]
    ET[Evals tabs] --> ECM
    DB1["/eval & /eval/[agentId]"]
    H[lib/hooks/eval.ts]
    ECM --> H
    ET --> H
    DB1 --> H
  end
  H -->|HTTP| R[eval/routes.ts]
  R --> S[eval/service.ts]
  S --> REP[eval/repository.ts]
  S -->|void, background| X[eval/run-executor.ts]
  X --> REP
  X -->|reviewPullRequest + parseUnifiedDiff| RC[reviewer-core]
  X --> SC[eval/scoring.ts pure]
  S -->|container.agentsRepo / reviewRepo / llm| C[container]
  REP --> PG[(eval_cases · eval_datasets · eval_suite_runs · eval_runs)]
```

## Steps
Order: contract → schema → repository → service → route → client hook → UI → strings. Group numbers are parallel groups; steps in one group touch disjoint files.

### Step S1 — Contracts (both copies)
- Files: `server/src/vendor/shared/contracts/eval-ci.ts`, `client/src/vendor/shared/contracts/eval-ci.ts`
- Skills to apply: zod, typescript-expert, onion-architecture, security
- Insights: `server/INSIGHTS.md:41` (new fields on stored jsonb shapes must be `.nullish()`), `client/INSIGHTS.md:47` (client imports types only)
- Depends-on: none
- Parallel group: G1
- Done when: the shapes in "Contract changes" exist; both eval sections are byte-equal after normalizing CRLF; `pnpm typecheck` passes in server and client.
- Tests: covered by S9 parity; `server/test/contracts.test.ts` gets 3 cases (`EvalExpectationItem` rejects `start_line:0` and `end_line<start_line`; `EvalDashboard` accepts null metrics).

### Step S2 — Move the diff parser into reviewer-core (P-2)
- Files: `reviewer-core/src/diff.ts` (moved body), `reviewer-core/src/index.ts` (export `parseUnifiedDiff`), `server/src/adapters/git/diff-parser.ts` (`export { parseUnifiedDiff } from '@devdigest/reviewer-core'`), `reviewer-core/test/diff.test.ts`
- Skills to apply: onion-architecture, typescript-expert, security
- Insights: `reviewer-core/INSIGHTS.md:19` (on Linux, run vitest directly if `npm test` hides a rollup binary error), `reviewer-core/AGENTS.md:16`
- Depends-on: none
- Parallel group: G1
- Done when: `cd reviewer-core && npm run typecheck && npm test` passes; server typecheck and unit suite pass; `check.sh` reports no new violation.
- Tests: `reviewer-core/test/diff.test.ts`: two-file diff → 2 files, `newLineNumbers` of the added line; empty string → 0 files.

### Step S3 — Schema + migration
- Files: `server/src/db/schema/eval.ts`, generated `server/src/db/migrations/0016_*` + meta
- Skills to apply: postgresql-table-design, drizzle-orm-patterns, onion-architecture
- Insights: `server/INSIGHTS.md:48` (check constraints are generated), root `AGENTS.md:34`
- Depends-on: none
- Parallel group: G1
- Done when: `pnpm db:generate` emits one migration with the tables, columns, FKs, checks and partial unique index from "Schema changes"; `pnpm db:migrate` applies it on the dev DB; typecheck passes.
- Tests: exercised by the S8 it-test (it applies migrations).

### Step S21 — E-4 harness cases for `onion-architecture`
- Files: `evals/skills/onion-architecture/onion-architecture.eval.ts`, `onion-architecture.cases.ts`, `fixtures/*` (start with `cd evals && pnpm eval:scaffold onion-architecture`)
- Skills to apply: none routed; follow `evals/README.md:300-339` (thin eval file, cases data, fixtures outside the skill folder)
- Depends-on: none
- Parallel group: G1
- Done when: 3-4 real cases. Each has mechanical checks (substring / `grounding`) and a judge (`practices`) only for placement reasoning. Suggested cases: a route importing drizzle; a service importing `src/adapters/**`; a new external integration needing a port + container wiring; a pure helper placed in `adapters/`. `cd evals && pnpm vitest run skills/onion-architecture` runs them and `pnpm typecheck` passes.
- Tests: the eval run itself (AC-64).

### Step S4 — Pure scorer + constants
- Files: `server/src/modules/eval/constants.ts` (timeouts `EVAL_CASE_TIMEOUT_MS`, slug length, `TIME_WINDOWS=[7,30,90]`, error codes), `server/src/modules/eval/scoring.ts`, `server/test/eval-scoring.test.ts`
- Skills to apply: onion-architecture (domain-services ring: imports only `@devdigest/shared` types), typescript-expert
- Depends-on: S1
- Parallel group: G2
- Done when: `scoreCase(items, kept, dropped)` returns `{matched, missed, violated, tp, fp, unlabeled, pass}` per AC-29/30/32/33/35. `scoreRun(caseScores)` returns recall, precision and citation_accuracy over non-errored cases, with null on a zero denominator (AC-31), plus `cases_passed/total`, `invalid_citations` and cost (AC-28): the sum, or null when any case cost is null. An errored case's cost is null (A-6). Missing `end_line` is treated as `start_line`.
- Tests: `test/eval-scoring.test.ts`, table-driven, one `it` per AC-29 – AC-35 case listed in R22. It also covers determinism (deep-equal on two calls, with `vi.mock` of `../src/adapters/llm/openai.js`, `anthropic.js` and reviewer-core `llm/openrouter` throwing on import), and NFR-1: 200 cases × 50 findings under 200 ms (`performance.now`).

### Step S5 — Eval repository
- Files: `server/src/modules/eval/repository.ts`
- Skills to apply: drizzle-orm-patterns, onion-architecture (returns DTOs or module-local row types), postgresql-table-design
- Insights: `server/INSIGHTS.md:46` (`err.cause.code`), `:19` (`db.execute` returns an array), `:32` (enabled filters)
- Depends-on: S1, S3
- Parallel group: G2
- Done when it provides:
  - Case CRUD plus the dataset bump in one transaction (create/update/delete). Update bumps `revision` and `updated_at`. Writes set the `source_finding_id` column (A-5).
  - `findCaseBySourceFinding` (by the indexed column), `listCasesWithStatus(owner)`, where status = the latest `eval_runs` row with `case_revision = revision` and status passed/failed, else `never_run`.
  - `findingSource(ws, findingId)`: finding + review agent id + `agents` row existence + PR title/body/id.
  - Skill reads: skill row, and its host = first agent with `agent_skills.enabled` ordered by name, as in `skills/repository.ts:143-155`.
  - `createSuiteRun(run, snapshotRows)` in a transaction, mapping a 23505 to a typed `RunInProgressError` carrying the existing id. `activeFullRun(owner)`, `markRunning`, `saveCaseResult`, `finishRun`, `reapInterrupted()`.
  - `listRuns(owner, sinceDays, scope='full')`, `runDetail(id)`, `workspaceDashboardRows()`, `deleteByOwner(kind, id)`.
- Tests: through the S8 it-test.

### Step S10 — Client hooks + query keys
- Files: `client/src/lib/hooks/eval.ts`, `client/src/lib/hooks/keys.ts`, `client/src/lib/hooks/index.ts`
- Skills to apply: frontend-ui-architecture, typescript-expert
- Insights: `client/INSIGHTS.md:28` (only `queryKeys`), `:24` (don't remove queries on delete; invalidate the list), `:25` (no toasts)
- Depends-on: S1
- Parallel group: G2
- Done when the following exist: `useEvalCases(ownerKind, ownerId)`, `useEvalCase(id)`, `useCreateEvalCase`, `useUpdateEvalCase`, `useDeleteEvalCase`, `useEvalCaseDraft(findingId, enabled)`, `useStartEvalRun(ownerKind, ownerId)` (body `{case_id?}`), `useRunAllEvals`, `useEvalRun(id)`, `useEvalDashboard(agentId, days)`, `useEvalWorkspaceDashboard()`, `usePromoteRunConfig(agentId)`. It sends PUT `/agents/:id` with the run B fields, then POST `/agents/:id/skills {items}` with run B's links in recorded order with their `enabled` flags, minus skills no longer in `useSkills()`. It invalidates agent, agentSkills and the dashboard (A-2). Keys are under `evalCases`, `evalCase`, `evalRun`, `evalDashboard`, `evalWorkspace`. Dashboards and case lists poll every 2 s while any run is queued or running. Mutations invalidate cases, dashboards and the agent.
- Tests: exercised through the component tests (fetch mocked).

### Step S11 — UI strings
- Files: `client/messages/en/eval.json`, `client/messages/en/skills.json` (`editor.tabs.evals`, Evals tab between Preview and Stats)
- Skills to apply: frontend-ui-architecture (step 1: strings)
- Insights: `client/INSIGHTS.md:45` (`t.rich` tag and argument names must differ)
- Depends-on: none
- Parallel group: G2
- Done when the keys below are added. No existing key is renamed or removed (scaffolding). Existing keys are reused: `caseEditor.*`, `evalsTab.*`, `dashboard.*`, `page.*`.
  - `finding.turnInto`, `finding.sourceUnavailable`.
  - `caseEditor.subtitle` ("{owner} · simulate a PR and assert the expected output"), `tabs.files`, `findingSkeleton`, `runOnSave`, `cancel`, `filesEmpty`, `resultLine`, `errors.*` (each validation message, `diffUnavailable`).
  - `evalsTab.passingBadge`, `runAll`, `expectedGot`, `emptyChip`, `viewDashboard`, `tracesPassed`, `noHostTooltip`, `confirmDelete*`.
  - `dashboard.subtitleAll`, `subtitleAgent`, `runAllAgents`, `agentsHeading`, `lastRun`, `recentAll`, `selected`, `compare`, `window.{7,30,90}`, `banner`, `status.{queued,running,failed,partial}`, `trendTooltip.*`, `caseSetChanged`, `runAllResult`.
  - `compare.{title,subtitle,promptDiff,old,new,close,promote,datasetWarning,identical}`, `skills.runOnEvals`.
- Tests: component tests load the `eval` namespace.

### Step S12 — Kit: nav item + LineChart extension
- Files: `client/src/vendor/ui/nav.ts` (add `{key:"eval", label:"Eval Dashboard", icon:"Gauge", href:"/eval"}` as the last SKILLS LAB item, which is after Conventions and matches the mockup), `client/src/vendor/ui/charts/LineChart.tsx` (optional `data: (number|null)[]` with `connectNulls={false}`, optional `renderTooltip(i)`, optional `boundaries: number[]` rendered as Recharts `ReferenceLine` with `data-testid`), `client/src/vendor/ui/shell/Sidebar.test.tsx`
- Skills to apply: none routed (kit). Keep existing call sites unchanged (all new props optional).
- Depends-on: none
- Parallel group: G2
- Done when: the sidebar shows Eval Dashboard; `activeKeyFor` already maps `/eval` (`client/src/components/app-shell/helpers.ts:35`); existing LineChart users render unchanged; client typecheck passes.
- Tests: `Sidebar.test.tsx`: "Eval Dashboard" link to `/eval` is in the Skills Lab group and active for key `eval`.

### Step S7 — Run executor (background) + interrupted reaper
- Files: `server/src/modules/eval/run-executor.ts`, `server/test/eval-executor.test.ts`
- Skills to apply: onion-architecture (application; local `Logger` and a narrow `EvalRunStore` type so the test can use an in-memory fake), security (NFR-6), typescript-expert
- Insights: `server/INSIGHTS.md:17,29,39,44-45`, `run-executor.ts:403-415` (skill blocks format and flagged-skill skip)
- Depends-on: S2, S4, S5
- Parallel group: G3
- Done when `execute(runId)`:
  - marks the run `running`;
  - resolves `container.llm(provider)` once;
  - for each **snapshot** row, in order: `parseUnifiedDiff(input_diff)` → `reviewPullRequest({systemPrompt, model, diff, llm, strategy, skills: snapshot bodies, prDescription: meta.pr_body, task: meta.pr_title line, maxRetries})` inside a `Promise.race` with `EVAL_CASE_TIMEOUT_MS`, then `scoreCase(expected, outcome.review.findings, outcome.dropped)`, then `saveCaseResult`; an error becomes `errored` with the reason;
  - then calls `scoreRun`, sets status completed / partial / failed and calls `finishRun`;
  - on any unexpected error sets the run `failed` with the message.
  Info logs carry only ids, counts, status and cost. No repo-intel, memory or project context (Q-6). One engine call per case (NFR-2).
- Tests: `test/eval-executor.test.ts` with `MockLLMProvider`-style stubs and a fake store:
  - AC-18: the stub mutates the fake case store mid-run, and the result uses the old expectation;
  - AC-19: 1 grounded + 1 off-hunk → kept 1, invalid 1;
  - AC-25: 1 of 3 throws → partial, errored 1; all throw → failed;
  - FM4: timeout → errored "timeout";
  - AC-28: an unpriced case → cost null; an errored case → cost null (A-6);
  - NFR-2: call count = cases;
  - NFR-6: a capturing logger never receives the diff text;
  - FM17: a throwing store → run failed.

### Step S13 — Shared Eval case modal
- Files: `client/src/components/eval-case-modal/{EvalCaseModal.tsx,helpers.ts,constants.ts,styles.ts,index.ts,EvalCaseModal.test.tsx,helpers.test.ts}`
- Skills to apply: frontend-ui-architecture, react-best-practices, react-testing-library, security (render diff and JSON as plain text)
- Insights: `client/INSIGHTS.md:47` (mirror `EVAL_LIMITS` locally typed `(typeof EVAL_LIMITS)[k]`), `:50` (portal the Modal), `:25`, `:34`
- Depends-on: S10, S11
- Parallel group: G3
- Done when: the layout matches `583a9771-…image.png`:
  - header "Eval case · {name}" + subtitle; left: Name*, Input tabs Diff / Files / PR meta (title, body); right: "Expected output" + valid/invalid JSON chip + "Finding skeleton"; the JSON editor; the last-run box; footer: Run on save toggle, Cancel, Run case, Save.
  - Props: `{ ownerKind, ownerId, ownerName, caseId?, initial?: EvalCaseInput, lastResult?, error?, onClose }`.
  - `helpers.ts`: `parseExpected(text)` (JSON + shape + caps → `{ok, items}` or the first message), `skeletonItem()`, `filesFromDiff(raw)` (paths + changed new-side ranges via `components/diff-viewer/helpers.ts › parsePatch`), `toInput(form)`.
  - Save is disabled when the name is empty, the JSON is invalid or `error` is set. Run case saves first, then starts the run (AC-21). Save with Run on save does the same (AC-16).
- Tests: `EvalCaseModal.test.tsx` (R8, R11, R6 client part); `helpers.test.ts` (malformed JSON, `start_line:0`, `end<start`, 51 items, two-file diff → ranges).

### Step S18 — Workspace Eval Dashboard `/eval`
- Files: `client/src/app/eval/page.tsx` (server, `metadata`), `client/src/app/eval/_components/EvalDashboardView/{EvalDashboardView.tsx,helpers.ts,styles.ts,index.ts,EvalDashboardView.test.tsx}`, `client/src/components/eval-metric-bar/*` (bar + %), `client/src/components/eval-run-status/*` (status chip that replaces metrics, or sits next to them for `partial`)
- Skills to apply: frontend-ui-architecture, next-best-practices, react-best-practices, react-testing-library
- Insights: `client/INSIGHTS.md:27` (thin server page + client View), `:38`, `:34`
- Depends-on: S10, S11, S12
- Parallel group: G3
- Done when: the page matches `063c0d4f-…image.png`:
  - `AppShell` + `PageContainer` like `/conventions`; title, subtitle, "Run all agents";
  - AGENTS list: icon, name, model chip, "Last run vN · date · X/Y pass", Sparkline (recall), RECALL / PREC / CITE, chevron link `/eval/<id>`;
  - "RECENT EVAL RUNS · ALL AGENTS" table: owner name (skill runs by skill name), ran at, vN, three metric bars, pass;
  - empty state `dashboard.noRuns` with the button disabled;
  - Run all agents shows `runAllResult` (started / skipped) inline, as a status line, not a toast.
- Tests: `EvalDashboardView.test.tsx` (R30, R31 client).

### Step S6 — Eval service + helpers
- Files: `server/src/modules/eval/service.ts`, `server/src/modules/eval/helpers.ts`, `server/test/eval-helpers.test.ts`
- Skills to apply: onion-architecture, security (validation, caps), zod (service-side `safeParse` of `EvalExpectedOutput`), typescript-expert
- Insights: `server/INSIGHTS.md:63` (service throws 400), `:21`, `:30`, `container.ts:236-253` (`ConfigError` → remap to 400 `config_error`)
- Depends-on: S2, S4, S5, S7
- Parallel group: G4
- Done when:
  - `helpers.ts` (pure): `validateCaseInput(input)` → normalized `{name, diff, meta, items}` or `{field, message}` (AC-12/13, NFR-3, byte length via `TextEncoder`); `slugFromTitle`; `buildDraft(findingSource, patch)` (one item kind from accepted/dismissed, PR body truncated to the cap, single-file unified diff text in the `diffFromPrFiles` format); `regressionAlert(latest, previous)` (same dataset version, any drop ≥ 1 pt, Q-12); `deltaPts`; `configSnapshot(agent, links, injectedIds)` (records **every** link with `order`, `enabled` and `injected`; `body` only for injected skills, A-2); `toSummaryDto`.
  - `service.ts`:
    - case CRUD with owner checks (404) and validation (400 `eval_case_invalid`, `details.field`). When `input_meta.source_finding_id` is present, the finding must exist in the workspace and its review agent must equal the case owner (FM19, A-5);
    - `draftFromFinding` (FM1, FM2, AC-5);
    - `startRun(ownerKind, ownerId, {case_id?})`: owner → no cases 400 → >100 400 → host and flagged-skill checks for skills → `container.llm` key check (400) → build the config snapshot from `container.agentsRepo.getById/linkedSkills` (enabled + unflagged; for skill runs only that skill) → `createSuiteRun` (409 on conflict) → `void executor.execute(runId)` → `{run_id}`;
    - `runAll()` (AC-48);
    - dashboards (AC-9/36/43/44/46/63, trend only for `scope='full'`, P-7);
    - `reapInterrupted()`.
- Tests: `test/eval-helpers.test.ts`: one row per invalid AC-12 input → field; AC-13 default end_line; draft kinds (AC-2/3); `regressionAlert` drop / equal / different dataset → null; slug; `configSnapshot` keeps an unchecked link with `enabled:false, injected:false` in its position, and gives a body only to injected skills.

### Step S14 — Shared Eval cases panel
- Files: `client/src/components/eval-cases-panel/{EvalCasesPanel.tsx,helpers.ts,styles.ts,index.ts,EvalCasesPanel.test.tsx}`
- Skills to apply: frontend-ui-architecture, react-best-practices, react-testing-library
- Insights: `client/INSIGHTS.md:24,25,50`
- Depends-on: S13
- Parallel group: G4
- Done when: the panel matches the cases section of `8768cdb5-…` / `459831f5-…`:
  - "Eval cases" + "N / M passing" badge, Run all evals, New eval case;
  - rows: status icon (CheckCircle / XCircle / dot), mono name, "expected N finding(s), got M" or "never run", chip "SEVERITY · category" or "empty []", icon buttons Run / Edit / Delete (with `aria-label`), Delete confirmed with `ConfirmDeleteModal`;
  - Run buttons disabled with 0 cases, or when `runDisabledReason` is set (skill without host → tooltip).
  - Props: `{ ownerKind, ownerId, ownerName, runDisabledReason? }`.
- Tests: `EvalCasesPanel.test.tsx` (R7 rows, R16, delete confirm → DELETE request).

### Step S17 — FindingCard "Turn into eval case"
- Files: `…/pulls/[number]/_components/FindingCard/{FindingCard.tsx,FindingCard.test.tsx}`, new `…/_components/EvalCaseFromFinding/{EvalCaseFromFinding.tsx,index.ts,EvalCaseFromFinding.test.tsx}`, `…/FindingsPanel/FindingsPanel.tsx`, `…/ReviewRunAccordion/ReviewRunAccordion.tsx`, `…/DiffTab/DiffTab.tsx`
- Skills to apply: frontend-ui-architecture, react-best-practices, react-testing-library
- Insights: `client/INSIGHTS.md:46` (sticky / borders noise in FindingCard tests is pre-existing), `:49`
- Depends-on: S13
- Parallel group: G4
- Done when:
  - FindingCard takes `evalSource?: "available" | "unavailable"` and `onTurnIntoEval?()`. When the card is accepted or dismissed and `evalSource` is set, it renders a `secondary sm` Button with icon `FlaskConical` after Dismiss. For `unavailable` the button is disabled with a `title` tooltip (AC-6). Nothing else is added (no Learn or Reply).
  - `ReviewRunAccordion` passes `agentAvailable = !!review.agent_id && !!review.agent_name` to FindingsPanel. DiffTab builds the same map per finding from its reviews.
  - `EvalCaseFromFinding` fetches the draft. When `existing_case_id` is set it opens the modal in edit mode with that case; otherwise it opens a new draft with the owner = review agent. On an API error the modal shows it and Save stays disabled.
- Tests: `FindingCard.test.tsx` (R1, R5); `EvalCaseFromFinding.test.tsx` (R2 prefill, Cancel → no POST, R4 existing id → edit, R6 error).

### Step S19 — Agent eval dashboard `/eval/[agentId]` + Compare
- Files: `client/src/app/eval/[agentId]/page.tsx`, `…/_components/AgentEvalView/*`, `…/_components/TrendChart/*`, `…/_components/RecentRunsTable/*`, `…/_components/CompareRunsModal/*` (each with `helpers.ts` and a test)
- Skills to apply: frontend-ui-architecture, next-best-practices, react-best-practices, react-testing-library, security (prompt diff as plain text via `components/line-diff`)
- Insights: `client/INSIGHTS.md:27,34,38,50`
- Depends-on: S10, S11, S12, S18
- Parallel group: G4
- Done when it matches `c0689e0d-…` and `91d8c712-…`:
  - "‹ All agents"; name + model chip; subtitle "Regression harness · N runs on the M-trace gold set"; agent selector Dropdown (navigates); window Dropdown 7/30/90 (default 30); Run eval (disabled with 0 cases);
  - banner from `alert` (AC-43 text only; see Risks);
  - three MetricCards with Sparkline and delta;
  - Metric trend: kit LineChart with the three series, null gaps, tooltip (AC-41), dataset boundaries (AC-42);
  - Recent runs: checkbox, Ran at, Version, Recall, Precision, Citation bars, Pass, Cost (formatCost); status cell per AC-47; "2 selected" + Compare enabled only at exactly 2.
  - CompareRunsModal loads both `useEvalRun`, orders older → newer and shows title "Compare runs · vA → vB", 4 cards old → new with signed delta, the dataset warning, a "System prompt diff" legend + LineDiff, Close, and "Promote vB" (P-6/A-2; agent-owned runs only). `helpers.ts › configEqualsCurrent(runB.config, agent, agentSkillLinks)` compares the PUT fields plus the ordered `(skill_id, enabled)` list, with deleted skills removed. The button is disabled when they are equal.
- Tests: `AgentEvalView.test.tsx` (R23, R28 banner); `RecentRunsTable.test.tsx` (R24, AC-47 statuses); `CompareRunsModal.test.tsx` (R25, R26 client); `TrendChart.test.tsx` (R27).

### Step S8 — Routes, registry, container, boot reaper, agent-delete cleanup
- Files: `server/src/modules/eval/routes.ts`, `server/src/modules/index.ts` (one line `eval: evalRoutes`), `server/src/platform/container.ts` (`get evalRepo()`, like `agentsRepo`), `server/src/app.ts` (after the review reaper: `await new EvalService(container).reapInterrupted()`, logged, non-fatal), `server/src/modules/agents/service.ts` (`delete` → after a successful repo delete, `container.evalRepo.deleteByOwner('agent', id)`), `server/src/modules/skills/service.ts` (same for `'skill'`, A-3), `server/test/eval-api.it.test.ts`
- Skills to apply: fastify-best-practices (Zod type provider, per-route `bodyLimit` and `config.rateLimit`, 202 via `reply.status`), onion-architecture (thin routes; `getContext`; `IdParams`), security
- Insights: `server/INSIGHTS.md:35,58,59,60,61,63`; `server/AGENTS.md:20,29`
- Depends-on: S6
- Parallel group: G5
- Done when: every endpoint in the table answers per contract; `check.sh` shows no new violation.
- Tests: `test/eval-api.it.test.ts` (Docker-gated like `agents-versions.it.test.ts:13-14`; overrides `llm` for openai, anthropic and openrouter, and `git`). Covers R2-API, R3, R4, R5, R6, R9, R10, R12, R13 (DB), R15, R16, R17 (poll a flag in the stub), R18 (secrets override without key), R20, R21, R23 window, R26 PUT, R31, R32, R35, R39, FM10, FM18.

### Step S15 — Agent editor Evals tab
- Files: `client/src/app/agents/[id]/_components/AgentEditor/{constants.ts,AgentEditor.tsx}`, new `…/AgentEditor/_components/EvalsTab/{EvalsTab.tsx,styles.ts,index.ts,EvalsTab.test.tsx}`
- Skills to apply: frontend-ui-architecture, react-best-practices, react-testing-library
- Depends-on: S14
- Parallel group: G5
- Done when: the tab order is Config, Skills, Context, Evals (`agents.json:53` existing key); the tab shows "EVAL METRICS" + "View full dashboard →" (`/eval/<id>`), four cards (Recall, Precision, Citation accuracy with delta pts, Traces passed X/Y) from `useEvalDashboard(id, 30)`, then `EvalCasesPanel` (as `8768cdb5-…`).
- Tests: `EvalsTab.test.tsx` (R7 header part, link target, "—" for null metrics); update `AgentEditor.test.tsx` tab list.

### Step S16 — Skill editor Evals tab + "Run on evals"
- Files: `client/src/app/skills/[id]/_components/SkillEditor/{constants.ts,SkillEditor.tsx}`, new `…/SkillEditor/_components/EvalsTab/{EvalsTab.tsx,index.ts,EvalsTab.test.tsx}`, `…/SkillEditorView/_components/SkillHeader/{SkillHeader.tsx,styles.ts}`
- Skills to apply: frontend-ui-architecture, react-best-practices, react-testing-library
- Depends-on: S14
- Parallel group: G5
- Done when: the tabs are Config, Context, Preview, Evals, Stats, Versions; the Evals tab = `EvalCasesPanel` with `ownerKind="skill"` and `runDisabledReason` when `skill.agents` is empty. SkillHeader gets a "Run on evals" button before the overflow menu (as `459831f5-…`). It starts a full skill run and is disabled with the same tooltip when there is no host or no cases.
- Tests: `EvalsTab.test.tsx` (R35 client: rows, no-host tooltip, disabled); a SkillHeader test that the button is disabled without agents.

### Step S9 — `verify:l06` + contract parity
- Files: `server/package.json` (`"verify:l06": "vitest run eval-"`, which matches `test/eval-*.test.ts` and `test/eval-api.it.test.ts`), `server/test/eval-contracts-parity.test.ts`
- Skills to apply: typescript-expert, security (package.json)
- Depends-on: S4, S6, S7, S8
- Parallel group: G6
- Done when the parity test reads both copies of `contracts/eval-ci.ts` (slice between the `// Eval — case input` banner and the `// Compose Review` banner) and `contracts/knowledge.ts` (`// ---- Eval ----` to `// ---- Memory ----`), normalizes `\r\n`, and asserts equality. `cd server && env -u OPENROUTER_API_KEY -u OPENAI_API_KEY -u ANTHROPIC_API_KEY pnpm verify:l06` exits 0 in under 60 s without Docker.
- Tests: the parity test; a manual check that flipping one field in the client copy makes it fail (revert afterwards).

### Step S23 — E-5 hard test gate hook
- Files: `.claude/hooks/test-gate/test-gate.mjs`, `.claude/hooks/test-gate/test-gate.test.mjs`, `.claude/hooks/test-gate/README.md`, `.claude/settings.json`
- Skills to apply: security (no shell, fixed argv, secret masking, fail closed)
- Notes: write these files with Write/Edit only. The existing gate blocks any Bash text containing the push words (`.claude/skills/pr-self-review/scripts/self-review.mjs:120-125`).
- Depends-on: S9
- Parallel group: G7
- Done when:
  - Same style as `gate.mjs` (stdin JSON; exit 0 allow; exit 2 + stderr deny).
  - Exports `isPushCommand(cmd)`: strips heredoc bodies and single/double-quoted strings, splits on `;`, `&&`, `||`, `|`, newlines, `$(`, backticks, and matches a segment `git [-C x|-c k=v]* push`.
  - Exports `resolveCommand(platform, serverDir)`: on POSIX it returns `pnpm ['verify:l06']`; on win32 it returns `process.execPath ['<serverDir>/node_modules/vitest/vitest.mjs', 'run', 'eval-']`, the same filter as the `verify:l06` script (RC-2/A-4). The README notes that the two must stay in sync.
  - Exports `runGate(input, {command, args, cwd, timeoutMs})`. `main` uses `resolveCommand(process.platform, …)`, `cwd = <repo>/server` (from `import.meta.url`), 120 s, `spawnSync` with `shell:false`. The deny message contains the command name, exit code or "timeout", and the last ≤ 20 output lines with `sk-…`, `ghp_…`, `*_KEY=…` masked. An ENOENT or missing cwd → deny naming the cause. Malformed stdin → deny (FM15).
  - In `settings.json`: a new hook object in the existing `PreToolUse` matcher list, with `"type":"command"` and `"timeout": 150` (seconds, above the 120 s test timeout; the Claude Code default is 60 s).
  - `README.md` has usage, design, and an empty "Caught in practice" section for S25.
- Tests: `node --test .claude/hooks/test-gate/test-gate.test.mjs` (R37 cases). Stub commands are `process.execPath` with `-e` scripts (exit 1 printing a fake key; sleep past a short timeout; exit 0).

### Step S20 — Docs
- Files: `server/README.md` (API map rows for the eval endpoints), `client/README.md` (routes `/eval`, `/eval/[agentId]` → endpoints), `TESTING.md` (`pnpm verify:l06` + hook test)
- Depends-on: S9, S15, S16, S17, S19
- Parallel group: G7
- Done when: the endpoints and routes are listed. No spec file is touched.
- Tests: none.

### Step S24 — Curated set + sensitivity test (operational)
- Files: none in git (local DB data only)
- Preconditions: `./scripts/dev.sh` running with migrations applied, and a provider key for the chosen agent (user-owned secret).
- Depends-on: S8, S15, S17, S19
- Parallel group: G8
- Done when, for one agent:
  - ≥ 8 cases are created through the product (D-5): some via Turn into eval case on accepted and dismissed findings, the rest via New eval case. At least one `must_find`, one `must_not_flag` and one empty `[]`.
  - Three full runs on one dataset version: baseline prompt, changed prompt, deliberately bad prompt. At least one metric of the bad run is ≥ 10 pts below baseline (D-4).
  - Compare modal screenshot baseline → bad.
  - The original prompt is restored afterwards (through Promote or an edit).
  - Run ids and metrics go in the implementer's report for the PR text.
- Tests: the Evals tab shows ≥ 8 cases; history shows the 3 runs.

### Step S22 — E-4 regression demo (operational)
- Files: `.claude/skills/onion-architecture/SKILL.md` (temporary edit, then exact restore)
- Depends-on: S21, S20, S23, S24 (runs last, so no concurrent implementer reads a degraded skill)
- Parallel group: G9
- Done when:
  - `cd evals && pnpm eval:repeat skills/onion-architecture -n 5 --label baseline` runs on the current skill;
  - one important rule is deleted (for example rule 2 "Services depend on ports" or rule 5), then `… --label rule-removed`;
  - the file is restored with `git checkout -- .claude/skills/onion-architecture/SKILL.md`, then `… --label restored`;
  - `pnpm eval:delta baseline rule-removed` shows a worse case, and `pnpm eval:delta baseline restored` is within noise;
  - `git diff --exit-code .claude/skills/onion-architecture/` is empty (AC-66);
  - the delta output goes in the report.
- Tests: the commands above.

### Step S25 — AC-72 documentation (at push time)
- Files: `.claude/hooks/test-gate/README.md`
- Depends-on: S23
- Parallel group: G9
- Done when: the first time the gate denies a real push in normal work (main session or user), the README "Caught in practice" section records the date, what was attempted, which test failed and the deny message.
- Tests: the README section is present.

## Verification commands
| Package | Command |
|---|---|
| server | `pnpm typecheck` · `pnpm exec vitest run --exclude '**/*.it.test.ts'` · `../.claude/skills/onion-architecture/scripts/check.sh` · `pnpm exec vitest run .it.test` (DB touched) · `pnpm verify:l06` (keys unset) |
| client | `pnpm typecheck` · `pnpm test` |
| reviewer-core | `npm run typecheck` · `npm test` |
| evals | `pnpm typecheck` · `pnpm vitest run skills/onion-architecture` |
| hook | `node --test .claude/hooks/test-gate/test-gate.test.mjs` · `node --test .claude/skills/pr-self-review/scripts/self-review.test.mjs` (unchanged, still green) |

## Risks / open questions
- P-1 – P-8 are confirmed (A-1, A-2).
- **Promote is two calls** (PUT, then skills POST) and is not atomic. If the second call fails, the agent has run B's prompt with the old links. The global error toast shows the failure, and Promote stays enabled because the config still differs, so the user can retry. Accepted: there is no transactional endpoint, and the spec fixes the existing update paths.
- **AC-43 banner text**: the mockup adds "— a new false positive slipped in. Recall and citation both up." The plan renders only what AC-43 requires (metric, drop, version). Adding the tail would need its rule defined in the spec.
- **AC-72** cannot be produced by an implementer (implementers never push). S25 belongs to the main session or the user at the first real push.
- **S24 / S22** cost money or subscription time, and need a running stack, a provider key (S24) and Claude subscription auth (S22). S22 temporarily degrades a skill that other agents read, which is why it runs last.
- **Windows** (A-4): the hook uses node + vitest directly on win32. The filter `eval-` is duplicated between `server/package.json` and the hook, so a change in one must be mirrored in the other.
- `pnpm exec vitest run` on reviewer-core under Linux may need the rollup binary fix (`reviewer-core/INSIGHTS.md:19`).
- Server `eval-ci.ts` is CRLF and the client copy is LF. Editors must keep each file's endings; the parity test normalizes them.

## Left for reviewers
- **Architecture**:
  - the P-2 move and shim;
  - `container.evalRepo` used from `agents/service.ts` (cross-module via container);
  - `app.ts` importing `EvalService` for the reaper (mirrors the existing `ReviewService` reaper);
  - the executor's narrow store type;
  - no `db/schema` import in `eval/run-executor.ts` (unlike the baselined reviews executor).
- **Security**:
  - caps and bodyLimit on case routes; rate limits on run routes;
  - NFR-6 logging;
  - hook command parsing with no shell and fixed argv, secret masking, fail closed;
  - findings, diffs and prompts rendered as plain text (no Markdown / HTML) in the modal, the Compare view and the case rows;
  - owner and workspace checks on every id.

## Execution mode
**Decided: multi-agent (A-7).** Pipeline: implementer (code + tests, by parallel group G1→G9) → plan-verifier → architecture-reviewer ∥ security-reviewer → test-writer on gaps → fix round → plan-verifier re-verification.
Reason: 3 packages plus the harness, schema and contract changes, new trust boundaries (case input, run endpoints, a hook that runs commands), and 25 steps with real parallel groups.
Operational steps S24 (needs the running stack and a provider key), S22 (temporary SKILL.md edit, runs last) and S25 (at the first real push) are run by the main session or the user, not by parallel implementers.
