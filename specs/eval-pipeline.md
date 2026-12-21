# Spec: Eval Pipeline — regression set for reviewer agents
Spec ID: eval-pipeline
Status: approved
Modules: server | client (both vendored copies of `@devdigest/shared`) | reviewer-core (read-only use of the existing review engine and grounding gate)
Design sources: user text (L06 homework "Eval Pipeline для DevDigest", Ukrainian, incl. "Перевірка pnpm verify:l06", "Критерії приймання", optional extras); screenshots: FindingCard with "Turn into eval case" (`39a4885a-…image.png`), Eval Dashboard all agents (`063c0d4f-…image.png`), Eval Dashboard per agent with Recent runs + Compare (`c0689e0d-…image.png`), Compare runs modal (`91d8c712-…image.png`), Agent editor Evals tab (`8768cdb5-…image.png`), Eval case modal (`583a9771-…image.png`), Skill editor Evals tab (`459831f5-…image.png`, extra E-3) — all under `/home/oleg_yelis/Завантажене/`; README.md Roadmap M6 "Eval pipeline" (README.md:89); declared scaffolding: tables `eval_cases` / `eval_runs` (`server/src/db/schema/eval.ts:7-37`), contracts `EvalCase` / `EvalRun` / `EvalPerTrace` / `EvalOwnerKind` (`server/src/vendor/shared/contracts/knowledge.ts:83-118`), `EvalCaseInput` / `EvalRunRecord` / `EvalRunResult` / `EvalTrendPoint` / `EvalDashboard` (`server/src/vendor/shared/contracts/eval-ci.ts:19-90`, eval section identical in the client copy), agent config snapshots `agent_versions` (`server/src/db/schema/agents.ts:46-56`, written on every config change, `server/src/modules/agents/repository.ts:116-176`), i18n `client/messages/en/eval.json`, `agents.json` `editor.tabs.evals` (`client/messages/en/agents.json:53`), sidebar route key `eval` (`client/src/components/app-shell/helpers.ts:35`, `client/messages/en/shell.json:24`)
Supersedes: —

> File name note: the assignment requires the exact path `specs/eval-pipeline.md`, so this spec deviates from the `YYYY-MM-DD-<slug>.md` convention; its Spec ID is `eval-pipeline`.

## Problem and user
A DevDigest user tunes reviewer agents (system prompt, model, attached skills). Today there is no way to tell whether a change made an agent better or worse: every review runs on a different PR, and the only quality signal is accept/dismiss on individual findings (`server/src/modules/reviews/findings.ts:6-10` — "These decisions are the dataset later milestones build on (eval cases from accept/dismiss …)"). The user needs a fixed, curated regression set stored in Postgres next to the source findings, a way to run an agent over it, and mechanical metrics (recall, precision, grounding pass rate) per run, so that two configurations can be compared on the same cases. Matching is mechanical (same file + overlapping line range), never an LLM judge, so the metrics are cheap, deterministic and reproducible.

### Verified starting point (2026-12-19, branch `feat/evals-ci`)
| Claim | Present? | Evidence |
|---|---|---|
| `eval_cases` table with owner (skill/agent), name, diff, files, meta, expected output, notes | yes | `server/src/db/schema/eval.ts:9-21` |
| `eval_runs` table — one row per **case** execution (case_id, metrics, cost), no run-level model / version / dataset version | yes (per-case only) | `server/src/db/schema/eval.ts:23-37` |
| Agent config versions (prompt, model, skills, strategy) snapshotted on every config change | yes | `server/src/modules/agents/repository.ts:116-176` |
| Findings carry file, start/end line, severity, category, accepted_at / dismissed_at | yes | `server/src/db/schema/reviews.ts:29-46` |
| Review that produced a finding records its agent | yes (`reviews.agent_id`, nullable) | `server/src/db/schema/reviews.ts:16` |
| Mechanical grounding gate returning kept + dropped findings | yes | `reviewer-core/src/grounding.ts:52-85` |
| Per-run cost from the review engine (null if any chunk unpriced) | yes | `server/INSIGHTS.md:39` |
| FindingCard actions: Accept, Dismiss only | yes | `client/src/app/repos/[repoId]/pulls/[number]/_components/FindingCard/FindingCard.tsx:108-125` |
| AgentEditor tabs: Config, Skills, Context (Evals reserved) | yes | `client/src/app/agents/[id]/_components/AgentEditor/constants.ts:10-15` |
| Eval Dashboard sidebar entry | no — route key exists, nav item missing | `client/src/vendor/ui/nav.ts:23-37`, `client/src/components/app-shell/helpers.ts:35` |
| Server and client `eval-ci.ts` identical | eval section yes; CI section differs | `diff server/src/vendor/shared/contracts/eval-ci.ts client/src/vendor/shared/contracts/eval-ci.ts` |

### Terms
- **Eval case** — one input (a unified diff + optional PR meta) owned by one agent, plus an **expectation list**.
- **Expectation item** — `{ expectation: must_find | must_not_flag, file, start_line, end_line, severity?, category?, title? }`. An empty list means "the agent must report nothing on this diff".
- **Dataset version** — an integer per agent that increases by 1 whenever any of the agent's cases is created, edited or deleted.
- **Agent version / prompt version** — the existing `agents.version` and its `agent_versions` snapshot (`server/src/db/schema/agents.ts:39,46-56`). Shown as `v7` in the design.
- **Eval run** — one execution of one agent over a frozen snapshot of its cases at one agent version.

## Goals / Non-goals
Goals:
- Turn an accepted finding into a `must_find` case and a dismissed finding into a `must_not_flag` case, with a preview the user confirms before anything is saved.
- View, create, edit and delete an agent's eval cases (Evals tab + Eval case modal).
- Run an agent over a frozen snapshot of its cases (`POST /agents/:id/eval-runs`) and store model, agent version, agent config, dataset version, cost, duration and status with the run.
- Score every run in code (same file + overlapping line range): recall, precision, grounding pass rate, invalid-citation count, cases passed.
- Show run history, a metric trend and a two-run comparison (metric deltas + system prompt diff) per agent, and an Eval Dashboard in the left sidebar with the latest runs of all agents.
- A model-free `pnpm verify:l06` in `server/` that proves scoring, snapshot isolation and contract-copy parity.
- All optional extras of the assignment (see "Optional extras", AC-56 – AC-72): Case Editor (E-1), Trends (E-2), skill-owned eval cases in the Skill editor (E-3), harness eval of an L02 skill with a regression demo (E-4), and a hard test gate before `git push` (E-5).
Non-goals:
- LLM-as-judge for matching — the expectation is anchored to file:line; an explanation-quality score, if ever added, is a separate metric outside recall/precision (user text).
- A prompt-based (LLM) review before push as a replacement for the test gate — it may exist only as a separate optional check; it never replaces E-5.
- Stats and CI tabs of the agent editor, Learn / Reply to author on FindingCard — shown in the mockups but owned by other milestones (README.md:89-91).
- Semantic matching (right lines, wrong issue), line remapping across commits, renamed-file matching — documented limitations of the scoring rule (see Scoring rule limitations).
- Repo-intel, memory and project-context injection during eval runs — cases carry no checkout, so runs use the agent's system prompt + enabled skills + the case diff + PR meta only (Q-6).
- Scheduling / automatic runs on agent change — runs start only on user action.

## User stories
- US-1: As an agent author, I want to turn an accepted or dismissed finding into an eval case after previewing it, so that real review decisions become regression cases.
- US-2: As an agent author, I want to view, create, edit and delete an agent's eval cases, so that the gold set stays correct and can include incidents the agent never found.
- US-3: As an agent author, I want to run the agent on a frozen snapshot of its cases, so that later edits to cases cannot change a run that already started.
- US-4: As an agent author, I want to see recall, precision, grounding pass rate, invalid-citation count and cases passed per run, so that I know how good the current configuration is.
- US-5: As an agent author, I want to open run history and compare two runs side by side with their prompt diff, so that I see what a configuration change did.
- US-6: As an agent author, I want every run to show model, prompt (agent) version, dataset version and cost, so that results are reproducible and comparable.
- US-7: As a workspace user, I want an Eval Dashboard in the sidebar with the latest runs and statuses of all agents, so that I see regressions at a glance.
- US-8: As the developer submitting L06, I want `pnpm verify:l06` to prove the pipeline works without a model, so that the check is cheap and deterministic.

## Acceptance criteria (EARS)

### Finding → eval case (US-1)
- AC-1 (US-1): WHILE a finding is accepted or dismissed and its review has an agent, the FindingCard SHALL show a "Turn into eval case" action next to Accept / Dismiss. _(verify: client test — accepted and dismissed cards render the action; a card with neither state does not)_
- AC-2 (US-1): WHEN the user activates "Turn into eval case" on an accepted finding, the client SHALL open the Eval case modal prefilled with name derived from the finding title, the diff of the finding's file at review time, PR title/body as PR meta, and one `must_find` expectation item with the finding's file, start_line, end_line, severity, category and title, without persisting anything. _(verify: client test — modal opens with the expected prefill; API test — no `eval_cases` row exists until Save)_
- AC-3 (US-1): WHEN the user activates "Turn into eval case" on a dismissed finding, the client SHALL open the same modal prefilled as in AC-2 but with one `must_not_flag` expectation item, marked as a draft that is saved only when the user confirms with Save. _(verify: client test — expectation kind is `must_not_flag`; cancel leaves the case count unchanged)_
- AC-4 (US-1): WHEN the user saves a case created from a finding, the API SHALL persist it under the agent that produced the finding's review with a reference to the source finding id, and SHALL increase that agent's dataset version by 1. _(verify: API test — case `owner_id` = review agent, `input_meta` holds the source finding id, dataset version +1)_
- AC-5 (US-1): IF a case already exists for the source finding, THEN activating "Turn into eval case" SHALL open that existing case for editing instead of a new draft. _(verify: API + client test — second activation yields the existing case id, case count unchanged)_
- AC-6 (US-1): IF the finding's review has no agent (`reviews.agent_id` null) or that agent was deleted, THEN the "Turn into eval case" action SHALL be disabled with a tooltip stating that the source agent is unavailable. _(verify: client test with a finding whose agent is null)_
- AC-7 (US-1): IF the PR diff for the finding's file cannot be loaded when the case is prefilled, THEN the API SHALL answer with an error code and the client SHALL show the error inside the modal and keep Save disabled. _(verify: API test with diff loader failing → 4xx/5xx `eval_case_diff_unavailable`; client test shows the message)_

### Case list and editor (US-2)
- AC-8 (US-2): The Evals tab of the agent editor SHALL list the agent's cases, each with a status icon (passed / failed / never run), name, the line "expected N finding(s), got M" (N = `must_find` items, M = grounded findings in the latest result), a chip with "SEVERITY · category" of the first expectation item or "empty []" for an empty expectation list, and Run / Edit / Delete icon actions. _(verify: client test with fixtures for each status and for an empty expectation)_
- AC-9 (US-2): The Evals tab header SHALL show the "N / M passing" badge, "Run all evals" and "New eval case" buttons, and the metric cards Recall, Precision, Citation accuracy (each with the delta in points vs the previous completed full run) and Traces passed, plus a "View full dashboard →" link to the agent's dashboard page. _(verify: client test — values and deltas from a dashboard fixture; link target is the agent dashboard route)_
- AC-10 (US-2): WHEN the user opens "New eval case" or Edit, the Eval case modal SHALL show Name (required), Input tabs Diff / Files / PR meta, an Expected output JSON editor with a "valid JSON" / "invalid JSON" indicator, a "Finding skeleton" button that appends one expectation item template, the last-run result box (pass/fail, expected vs got, duration, cost), a "Run on save" toggle, and Cancel / Run case / Save buttons. _(verify: client test renders every control; Finding skeleton appends one item)_
- AC-11 (US-2): IF the expected output is not valid JSON or does not match the expectation item shape, THEN the modal SHALL disable Save and Run case and show "invalid JSON" or the first validation message. _(verify: client test with malformed JSON and with `start_line: 0`)_
- AC-12 (US-2): IF a create or update request has an empty name, a diff that parses to zero files, a diff above the size cap (NFR-3), an expectation item with `start_line < 1`, `end_line < start_line`, or a `must_find` item whose file is not in the case diff, THEN the API SHALL answer 400 with the failing field and SHALL NOT change the case or the dataset version. _(verify: API test per invalid input)_
- AC-13 (US-2): WHEN an expectation item omits `end_line`, the API SHALL store `end_line` equal to `start_line`. _(verify: API test — the mockup's `{file, start_line: 12}` item is stored with `end_line: 12`)_
- AC-14 (US-2): WHEN a case is created, edited or deleted, the API SHALL increase the owning agent's dataset version by 1 and SHALL reset that case's status to "never run" after an edit. _(verify: API test — version sequence 1→2→3; edited case shows never run)_
- AC-15 (US-2): WHEN the user deletes a case and confirms, the API SHALL delete it while every existing run keeps that case in its snapshot and results. _(verify: API test — delete case, old run detail still lists it)_
- AC-16 (US-2): WHEN the user saves with "Run on save" on, the client SHALL save the case and then start a single-case run of it (AC-20). _(verify: client test — save request followed by a run request)_

### Running (US-3, US-6)
- AC-17 (US-3): WHEN `POST /agents/:id/eval-runs` is called for an agent with at least one case, the API SHALL create a run with status `queued`, freeze a snapshot of every current case of the agent (name, diff, PR meta, expectation list), record the agent version, the full agent config snapshot, provider, model and dataset version, and answer 202 with the run id. _(verify: API test — response 202 `{ run_id }`; stored run holds all listed fields)_
- AC-18 (US-3): WHILE a run is executing, the system SHALL evaluate only the cases in its snapshot with the recorded agent config, so that creating, editing or deleting a case after the run started does not change that run's cases, expectations or metrics. _(verify: `verify:l06` test — edit a case between start and scoring; the run's results use the old expectation)_
- AC-19 (US-3): WHEN a run executes a case, the system SHALL review the case diff with the run's agent system prompt and enabled skills through the existing review engine, apply `groundFindings()` (`reviewer-core/src/grounding.ts:52`) to the output, and score only the kept findings. _(verify: server test with a stub provider returning one grounded and one ungrounded finding → 1 kept, 1 invalid citation)_
- AC-20 (US-3): WHEN the user runs a single case (Run icon in the list, Run case on a saved case, or Run on save), the API SHALL create a run of scope `case` with a one-case snapshot, update that case's status, and exclude the run from history, trend, compare and dashboard aggregates. _(verify: API test — case-scope run does not appear in the agent's run list)_
- AC-21 (US-3): WHEN the user activates "Run case" while the modal has unsaved edits, the client SHALL save the case first and then start the single-case run. _(verify: client test — PUT/POST precedes the run request)_
- AC-22 (US-3): IF the agent has no cases, THEN `POST /agents/:id/eval-runs` SHALL answer 400 `eval_no_cases` and the "Run eval" / "Run all evals" buttons SHALL be disabled. _(verify: API test + client test)_
- AC-23 (US-3): IF a full run of the same agent is `queued` or `running`, THEN `POST /agents/:id/eval-runs` SHALL answer 409 `eval_run_in_progress` with the existing run id. _(verify: API test with two POSTs)_
- AC-24 (US-3): IF the agent's provider has no API key configured, THEN `POST /agents/:id/eval-runs` SHALL answer 400 with the same missing-key error code the review run uses and SHALL NOT create a run. _(verify: API test with no key)_
- AC-25 (US-3): IF the model call for a case fails, times out, or returns output that does not parse as the review schema after the engine's retries, THEN the system SHALL mark that case result `errored` with the reason, exclude it from the metrics, and finish the run as `partial` (or `failed` when every case errored). _(verify: server test with stub provider throwing for 1 of 3 cases → status `partial`, metrics over 2 cases, errored count 1)_
- AC-26 (US-3): IF the API process restarts while a run is `queued` or `running`, THEN on startup the system SHALL mark that run `failed` with reason "interrupted". _(verify: API test seeding a `running` row, then boot)_
- AC-27 (US-6): WHEN a run finishes, the system SHALL store per-case results (actual grounded findings, dropped findings with reasons, matched / missed / violated expectation items, pass, duration, cost) and run totals (recall, precision, grounding pass rate, invalid-citation count, cases passed / total, errored count, duration, cost). _(verify: API test reading the run detail)_
- AC-28 (US-6): The run cost SHALL be the sum of the per-case costs reported by the review engine, and SHALL be null when any case cost is null. _(verify: server test with one unpriced case → run cost null, UI shows "—")_

### Scoring (US-4)
- AC-29 (US-4): The scorer SHALL count a `must_find` item as matched WHEN at least one kept finding of the same case has the same file path and a line range `[start_line, end_line]` that overlaps the item's range (inclusive on both ends). _(verify: `verify:l06` — same file 10-12 vs 12-15 matches; 10-11 vs 12-15 does not; other file with same lines does not)_
- AC-30 (US-4): The scorer SHALL count a kept finding as a true positive WHEN it overlaps at least one `must_find` item of its case, and as a false positive WHEN it overlaps a `must_not_flag` item of its case or belongs to a case whose expectation list is empty. _(verify: `verify:l06` — a must_not_flag hit lowers precision; a finding in an empty-expectation case lowers precision)_
- AC-31 (US-4): The scorer SHALL compute recall = matched `must_find` items / all `must_find` items, precision = true positives / (true positives + false positives), grounding pass rate = kept findings / (kept + dropped findings), each over all non-errored cases of the run, and SHALL report a metric as null (shown "—") when its denominator is 0. _(verify: `verify:l06` table-driven cases incl. zero denominators)_
- AC-32 (US-4): The scorer SHALL count each `must_find` item at most once and each kept finding at most once, even when one finding overlaps several items or several findings overlap one item. _(verify: `verify:l06` — two findings on one `must_find` item → matched items 1, recall 1/1, true positives 2; one finding overlapping two items → matched items 2, true positives 1)_
- AC-33 (US-4): A case SHALL pass WHEN every `must_find` item is matched, no `must_not_flag` item is overlapped, and, for an empty expectation list, the case has zero kept findings. _(verify: `verify:l06` table)_
- AC-34 (US-4): The scorer SHALL make no LLM or network call and SHALL return identical metrics for identical inputs. _(verify: `verify:l06` — scorer runs with the LLM provider module mocked to throw; two calls give deep-equal output)_
- AC-35 (US-4): Kept findings that overlap neither a `must_find` nor a `must_not_flag` item in a case with a non-empty expectation list SHALL be counted as "unlabeled" in the run results and SHALL NOT change recall or precision. _(verify: `verify:l06` — unlabeled finding leaves precision unchanged; unlabeled count 1)_

### History and comparison (US-5, US-6)
- AC-36 (US-5): The agent's eval dashboard page SHALL show "All agents" back link, the agent name with its model chip, the subtitle "Regression harness · N runs on the M-trace gold set", an agent selector, a time-window selector (default 30 days), a "Run eval" button, three metric cards (Recall, Precision, Citation accuracy) with sparkline and delta vs the previous completed full run, a Metric trend chart, and a Recent runs table with columns checkbox, Ran at, Version, Recall, Precision, Citation, Pass, Cost. _(verify: client test against a dashboard fixture)_
- AC-37 (US-5): WHILE exactly two runs are selected in Recent runs, the "Compare" button SHALL be enabled and the header SHALL read "2 selected"; with any other count it SHALL be disabled. _(verify: client test with 0, 1, 2, 3 selections)_
- AC-38 (US-5): WHEN the user activates Compare, the client SHALL open "Compare runs · vA → vB" (older → newer) with Recall, Precision, Citation and Cost cards showing old → new value and the signed delta, and a "System prompt diff" of the two runs' recorded system prompts with removed / added lines marked. _(verify: client test — v6→v7 fixture renders 78%→82% ▲4pt and the added prompt line highlighted)_
- AC-39 (US-5): IF the two compared runs have different dataset versions, THEN the Compare modal SHALL show a warning that the runs used different case sets, naming both dataset versions. _(verify: client test with dataset versions 3 and 4)_
- AC-40 (US-5): WHEN the user activates "Promote vB" in the Compare modal, the system SHALL set the agent's configuration to the config recorded with run B (creating a new agent version through the existing versioning), and the button SHALL be disabled when run B's config equals the agent's current config. _(verify: API test — agent version increments, system prompt equals run B's; client test — disabled when equal)_
- AC-41 (US-6): WHEN the user hovers a point on the Metric trend chart, the chart SHALL show a tooltip with ran at, model, agent version, dataset version, cost and the number of cases (trials) of that run. _(verify: client test hovering a point)_
- AC-42 (US-6): IF consecutive points on the Metric trend chart have different dataset versions, THEN the chart SHALL mark the boundary and the tooltip SHALL state that the case set changed. _(verify: client test with a dataset-version change between points)_
- AC-43 (US-5): WHEN the latest completed full run has any of recall, precision or citation accuracy lower than the previous completed full run on the same dataset version, the agent dashboard page SHALL show a warning banner naming the metric, the drop in points and the version (e.g. "Precision dipped 2pts on v7"). _(verify: client test with a precision drop; no banner when all metrics are equal or higher)_
- AC-44 (US-5): The time-window selector SHALL restrict the Recent runs table, trend and sparklines to runs started within the chosen window (7, 30 or 90 days). _(verify: client/API test with runs at 5 and 40 days ago)_

### Eval Dashboard (US-7)
- AC-45 (US-7): The left sidebar SHALL show "Eval Dashboard" in the Skills Lab group after Conventions, linking to the Eval Dashboard page and highlighted on `/eval*` routes. _(verify: client test of the nav and active key)_
- AC-46 (US-7): The Eval Dashboard page SHALL show the title, the subtitle "Regression harness across all reviewer agents · pick an agent to see its runs", a "Run all agents" button, an Agents list (one row per agent with at least one case: name, model chip, "Last run vN · date · X/Y pass", sparkline, Recall, Prec, Cite, chevron to the agent's dashboard page), and "Recent eval runs · all agents" (agent, ran at, version, recall, precision, citation bars, pass). _(verify: client test against a fixture with three agents)_
- AC-47 (US-7): WHILE a run is `queued`, `running`, `failed` or `partial`, its row in every runs table SHALL show that status instead of (or, for `partial`, next to) the metric values. _(verify: client test per status)_
- AC-48 (US-7): WHEN the user activates "Run all agents", the system SHALL start one full run per agent that has at least one case and no run in progress, and SHALL report how many runs were started and how many were skipped. _(verify: API test — 3 agents, one with no cases, one busy → 1 started, 2 skipped)_
- AC-49 (US-7): IF no agent has any case, THEN the Eval Dashboard SHALL show the empty state "No runs yet. Create an eval case and run it." and disable "Run all agents". _(verify: client test with an empty fixture)_

### Agent lifecycle
- AC-50 (US-2): WHEN an agent is deleted, the system SHALL delete its eval cases and eval runs. _(verify: API test — after DELETE /agents/:id no case or run with that owner remains)_

### Verification command (US-8)
- AC-51 (US-8): The `server` package SHALL provide `pnpm verify:l06`, which runs the eval test files with Vitest and exits 0 only when they pass, without any LLM provider key or network access. _(verify: run `cd server && pnpm verify:l06` with provider keys unset)_
- AC-52 (US-8): `verify:l06` SHALL include tests for AC-29 – AC-35 (scoring), AC-18 (snapshot isolation), and a parity test that the eval contracts (`EvalCase`, `EvalRun`, `EvalPerTrace`, `EvalOwnerKind`, `EvalCaseInput`, `EvalRunRecord`, `EvalRunResult`, `EvalTrendPoint`, `EvalDashboard` and every eval shape added by this feature) are identical in `server/src/vendor/shared` and `client/src/vendor/shared`. _(verify: deliberately change one field in the client copy → `verify:l06` fails)_
- AC-53 (US-8): WHERE Docker is available, `verify:l06` SHALL run an integration test that applies migrations and checks that the eval case and eval run endpoints answer, and WHERE Docker is unavailable it SHALL skip that test and still exit 0. _(verify: run with Docker stopped → test reported skipped, exit 0)_

### Dataset and sensitivity (assignment acceptance)
- AC-54 (US-4): The curated set used for the L06 submission SHALL contain at least 8 cases for one agent, including at least one `must_find` case, one `must_not_flag` case and one empty-expectation case, created through the product (finding → case and Case Editor) by the implementing agent via the API/UI, not by a DB seed. _(verify: agent's Evals tab shows ≥8 cases of those kinds)_
- AC-55 (US-5): WHEN the sensitivity test runs the same dataset version with the baseline prompt, a changed prompt and a deliberately bad prompt, the recorded runs SHALL show at least one metric of the bad-prompt run at least 10 points below the baseline run. _(verify: three runs in history; screenshot of the Compare modal baseline → bad)_ The implementing agent runs the three prompts and records the run ids and metrics in the PR; only the video is left to the user.

### Optional extras (all in scope, decided 2026-12-19)

#### E-1 Case Editor (manual cases)
- AC-56 (US-2): WHEN the user opens "New eval case" (not from a finding), the Eval case modal SHALL accept a pasted unified diff in the Diff tab, PR title/body in the PR meta tab, and expectation items (kind, file, start_line, end_line) in the Expected output editor, so that incidents from other PRs and edge cases the agent does not yet find can enter the set. _(verify: client test — paste diff + one `must_find` item → Save sends `EvalCaseInput` with no source finding id)_
- AC-57 (US-2): The Files tab SHALL list the files and changed new-side line ranges parsed from the current Diff tab content, read-only, so the user can pick a file and range for an item. _(verify: client test — two-file diff lists both files with their ranges)_
- AC-58 (US-2): A manual case SHALL pass the same validation as a case from a finding (AC-11, AC-12) and SHALL be scored identically. _(verify: API test reusing AC-12 inputs without a source finding)_

#### E-2 Trends
- Covered by AC-36 (Metric trend chart), AC-41 (tooltip: ran at, model, agent version, dataset version, cost, trials) and AC-42 (dataset-version boundary + warning). Points with different dataset versions SHALL never be joined without that boundary mark.

#### E-3 Skill-owned eval cases (Skill editor · Evals)
- AC-59 (US-2): The Skill editor SHALL show an "Evals" tab (between Preview and Stats, as in `459831f5-…image.png`) with the same header ("Eval cases", "N / M passing", "Run all evals", "New eval case") and case rows (status, name, "expected N finding(s), got M", "SEVERITY · category" or "empty []", Run / Edit / Delete) as the agent Evals tab, for cases with `owner_kind = 'skill'`. _(verify: client test with a skill fixture)_
- AC-60 (US-2): Skill cases SHALL use the same Eval case modal, validation, dataset versioning (per skill), snapshot and scoring as agent cases. _(verify: API test — create/edit a skill case bumps the skill's dataset version)_
- AC-61 (US-3): WHEN a skill eval run starts ("Run on evals" / "Run all evals" / Run icon), the system SHALL run each case through the review engine using a host agent's config with only this skill injected, where the host is the first agent linked to the skill in the existing name order (`Skill.agents`, `knowledge.ts:165`), and SHALL record the host agent id, its version, model and the skill version with the run. _(verify: API test — run record holds host agent + skill version; other enabled skills of the host are not injected)_
- AC-62 (US-3): IF the skill has no linked agent, THEN skill run buttons SHALL be disabled with a tooltip "Link this skill to an agent to run its evals" and the API SHALL answer 400 `eval_skill_no_host_agent`. _(verify: API + client test)_
- AC-63 (US-7): Skill runs SHALL be listed with their skill name on the Eval Dashboard "Recent eval runs · all agents" table; the Agents list stays agent-only. _(verify: client test with one skill run in the fixture)_

#### E-4 Harness eval of an L02 skill (`evals/skills/<skill>/`)
- AC-64 (US-8): `evals/skills/onion-architecture/` (L02 skill, D-6) SHALL hold 3–4 real cases, each with mechanical checks (substring / `grounding` gate) and an LLM judge only for criteria that need semantic reading, following the existing harness format (`evals/README.md`, `evals/skills/unit-testing/unit-testing.cases.ts`). _(verify: `cd evals && pnpm vitest run skills/onion-architecture` runs them)_
- AC-65 (US-8): The regression demo SHALL record three labeled series of at least 5 trials each with `pnpm eval:repeat skills/onion-architecture -n 5 --label <label>`: `baseline` (current skill), `rule-removed` (one important rule deleted from `.claude/skills/onion-architecture/SKILL.md` or its topic file), `restored` (rule back), and `pnpm eval:delta` SHALL show `rule-removed` worse than `baseline` on at least one case and `restored` back within noise of `baseline`. _(verify: records in `evals/results/records.jsonl` + delta output pasted in the PR)_
- AC-66 (US-8): The skill file in git after the demo SHALL equal the baseline version (rule restored). _(verify: `git diff` of the skill file vs baseline is empty)_

#### E-5 Hard test gate before `git push`
- AC-67 (US-8): A `PreToolUse` **command** hook (not a prompt hook) SHALL be registered in `.claude/settings.json` next to the existing `pr-self-review` gate, written in the style of the two existing hooks (`.claude/skills/pr-self-review/scripts/gate.mjs`, `.claude/skills/engineering-insights/scripts/guard-insights.mjs`: read JSON from stdin, exit 0 = allow, exit 2 + stderr message = deny). _(verify: settings.json entry; hook unit test feeding stdin JSON)_
- AC-68 (US-8): WHEN the Bash tool command contains a `git push` invocation (as a command, not as text inside a quoted string or heredoc), the hook SHALL run one fixed test command (`pnpm verify:l06` in `server/`) and SHALL deny the call (exit 2) when that command exits non-zero or exceeds its timeout (default 120 s), and SHALL allow it otherwise; for every other command it SHALL exit 0 without running anything. _(verify: hook test — `git status` → allow, nothing run; a heredoc that only mentions the words → allow; `git push` with a failing stub command → deny)_
- AC-69 (US-8): The hook SHALL never execute, interpolate or pass to a shell any text from the tool input (command string, PR text, branch names); it only matches the command against a fixed pattern and runs the fixed command with a fixed argument list (no shell). _(verify: test with `git push; rm -rf x` and `$(…)` payloads — only the fixed command runs)_
- AC-70 (US-8): The deny message SHALL contain only the failing command name, its exit code and at most the last 20 lines of test output with environment variables never printed; values that look like secrets (`sk-…`, `ghp_…`, `*_KEY=…`) SHALL be masked. _(verify: hook test with a stub printing a fake key → masked in stderr)_
- AC-71 (US-8): IF the test command cannot start (pnpm missing, `server/` missing), THEN the hook SHALL deny with a message naming the cause (fail closed). _(verify: hook test with a bad cwd)_
- AC-72 (US-8): One real case caught by the gate during normal work SHALL be documented (what the agent tried, which test failed, what stopped it) in the hook's README next to the script. _(verify: README section present with date and the blocked command)_

## Edge cases
- EC-1: Finding neither accepted nor dismissed → no "Turn into eval case" action (AC-1).
- EC-2: Same finding turned into a case twice → existing case opens (AC-5).
- EC-3: Review agent null or deleted → action disabled (AC-6).
- EC-4: PR diff no longer loadable (GitHub down, force-pushed, clone missing) when prefilling → error in modal, nothing saved (AC-7).
- EC-5: Finding is a full-file kind (`secret_leak`, `lethal_trifecta`, `phantom`, `hook`, `reviewer-core/src/grounding.ts:16`) whose lines lie outside diff hunks → the `must_find` item keeps the finding's lines; a must_find whose file is in the diff is accepted (AC-12), and matching still needs overlapping lines (AC-29) — accepted limitation, listed under Scoring rule limitations.
- EC-6: Expected output JSON malformed or wrong shape → Save disabled (AC-11), API 400 (AC-12).
- EC-7: Expectation item without `end_line` (as in the design) → stored as single-line range (AC-13).
- EC-8: Case edited or deleted while a run is in progress → run unaffected (AC-18, AC-15).
- EC-9: Two runs of one agent started at once → 409 (AC-23).
- EC-10: Agent config changed while a run is in progress → run keeps the recorded config (AC-17, AC-18).
- EC-11: Provider key missing → 400, no run (AC-24).
- EC-12: LLM timeout / error / malformed output on some cases → `partial`, errored cases excluded (AC-25); on all cases → `failed`.
- EC-13: Model returns findings on lines outside the diff → dropped by grounding, counted as invalid citations, never scored (AC-19, AC-31).
- EC-14: Model returns zero findings for every case → recall 0 (if any must_find), precision null "—", grounding pass rate null "—" (AC-31).
- EC-15: Agent has only `must_not_flag` cases → recall null "—" (AC-31).
- EC-16: Server restart mid-run → run `failed` "interrupted" (AC-26).
- EC-17: Unpriced model in any case → run cost null shown "—" (AC-28, `client/INSIGHTS.md:34`).
- EC-18: Comparing runs on different dataset versions → warning (AC-39); trend boundary marked (AC-42).
- EC-19: Comparing two runs with identical prompts → prompt diff shows the prompt with no marked lines; Promote disabled when config equals current (AC-38, AC-40).
- EC-20: Selecting a third run for compare → Compare disabled (AC-37).
- EC-21: Agent deleted → cases and runs deleted (AC-50); `eval_cases.owner_id` has no FK today (`server/src/db/schema/eval.ts:14`), so this is an explicit behaviour.
- EC-22: Disabled agent → still listed and runnable on the Eval Dashboard (design shows "Custom Mentor", toggled off in the agents list, with eval runs).
- EC-23: Case diff above the size cap → 400 (AC-12, NFR-3).
- EC-24: Very long case names / prompt diffs → truncated with ellipsis in lists; full text in the modal — accepted: no new criterion, existing list styling applies.
- EC-25: Run with more cases than the per-run cap → 400 `eval_too_many_cases` (NFR-4).
- EC-26: One finding overlaps both a `must_find` and a `must_not_flag` item in the same case → counted as TP and FP; the case fails (AC-30, AC-33) — accepted as an authoring error the user fixes in the case.
- EC-27: Server/client contract copies drift → `verify:l06` fails (AC-52). The CI section of `eval-ci.ts` already differs today; the parity check covers eval exports only.

## Scoring rule limitations
The mechanical rule "same file + overlapping line range" is cheap and deterministic but:
1. **Location, not meaning.** A finding on the right lines about a different issue counts as a match; a correct finding cited one line off does not. Recall and precision measure "did the agent point at this place", not "did it explain it correctly".
2. **Coarse ranges inflate matches.** A finding spanning lines 1–200 overlaps every item in that range.
3. **No line remapping.** Cases are frozen diffs; line numbers refer to the new side of that diff only. Renames or moved code are not followed.
4. **Unlabeled findings are invisible.** A finding outside every labeled range in a non-empty case is neither TP nor FP (AC-35), so precision is "precision on labeled regions", not true precision.
5. **Grounding first.** Findings dropped by `groundFindings()` never score; a regression that breaks citations shows as lower grounding pass rate and lower recall at the same time.
6. **Model variance.** One run is one sample; a single-point change on a small set (8–20 cases) can be noise. Trials > 1 per case are not in this spec (Q-9).
7. **Severity and category are not compared.** Only file and lines decide a match.

## Module interactions and contracts
```mermaid
sequenceDiagram
  participant UI as client (Evals tab / Dashboard)
  participant API as server API
  participant DB as Postgres
  participant RC as reviewer-core
  participant LLM as LLM provider
  UI->>API: POST /agents/:id/eval-runs
  API->>DB: freeze case snapshot + agent version/config + dataset version, status queued
  API-->>UI: 202 { run_id }
  loop each case in snapshot (background)
    API->>RC: review(case diff, system prompt, skills)
    RC->>LLM: structured review call(s)
    LLM-->>RC: findings (untrusted)
    RC-->>API: findings + cost
    API->>RC: groundFindings(findings, case diff)
    API->>API: score kept findings (pure code, no LLM)
    API->>DB: per-case result
  end
  API->>DB: run totals, status completed | partial | failed
  UI->>API: poll run / dashboard
  API-->>UI: run record + metrics
```

| From → To | Call / event | Contract (existing name + path, or the shape) | On failure |
|---|---|---|---|
| client → server | Prefill case from finding (finding id) | Returns an `EvalCaseInput`-shaped draft (`server/src/vendor/shared/contracts/eval-ci.ts:20-29`) with `expected_output` = one expectation item and `input_meta` = PR title/body + source finding id; existing case id when one exists (AC-5) | 404 unknown finding; 4xx `eval_case_source_agent_missing` (AC-6); `eval_case_diff_unavailable` (AC-7) |
| client → server | Create / update / delete / list agent cases | `EvalCaseInput` in, `EvalCase` out (`knowledge.ts:107-117`); `expected_output` = array of expectation items (Terms) | 400 with field (AC-12); 404 unknown case or agent |
| client → server | `POST /agents/:id/eval-runs` (body: optional `case_id` for a single-case run) | 202 `{ run_id }`; run record = id, agent id, scope (`full` / `case`), status (`queued` / `running` / `completed` / `partial` / `failed`), started/finished at, agent version, provider, model, agent config snapshot, dataset version, totals (recall, precision, grounding pass rate, invalid citations, cases passed / total, errored, duration, cost). Per-case results reuse `EvalRunRecord` / `EvalPerTrace` fields (`eval-ci.ts:33-46`, `knowledge.ts:84-90`) | 400 `eval_no_cases`, missing-key code (AC-24); 409 `eval_run_in_progress`; 400 `eval_too_many_cases` |
| client → server | Run all agents | Response: runs started (ids), agents skipped with reason | Per-agent skip, never all-or-nothing (AC-48) |
| client → server | List runs / run detail / agent dashboard / workspace dashboard | `EvalDashboard` (`eval-ci.ts:69-89`) extended with run-level fields; `EvalTrendPoint` extended with model, agent version, dataset version, trials (AC-41) | 404 unknown agent; empty lists, not errors |
| client → server | Promote run config | Existing agent update path (`PUT /agents/:id`, `server/src/modules/agents/routes.ts:116`) with the run's recorded config | Existing agent validation errors |
| server → reviewer-core | Review one case | Existing `reviewPullRequest` (`reviewer-core/src/review/run.ts:132`), `groundFindings` (`reviewer-core/src/grounding.ts:52`) | Engine error → case `errored` (AC-25) |
| server → LLM | Review call(s) per case | Existing provider adapters | Timeout / error → case `errored` |

The scoring function is pure and owned by one module (server or reviewer-core — the planner decides); the client never recomputes metrics, it only displays them.

## Non-functional requirements
- NFR-1: Scoring a run of 200 cases × 50 findings each SHALL finish in under 200 ms on a developer laptop and perform zero network calls (AC-34).
- NFR-2: An eval run SHALL make at most one review-engine invocation per case per run (engine-internal retries and map-reduce chunks excepted); a full run of N cases costs at most N × the agent's single-review cost.
- NFR-3: A case diff SHALL be at most 512 KB; PR meta body at most 64 KB; expectation list at most 50 items (Q-7).
- NFR-4: A full run SHALL include at most 100 cases (Q-7).
- NFR-5: `pnpm verify:l06` SHALL finish in under 60 s without Docker and make zero LLM calls.
- NFR-6: The API SHALL not log case diffs, PR meta or model outputs at info level; only ids, counts, status and cost (case diffs can contain secrets, as in the `stripe-key-leak` design example).
- NFR-7: All new UI strings SHALL live in `client/messages/en/eval.json` (existing keys reused as declared) and new controls SHALL be keyboard-operable with visible focus (WCAG 2.1 AA 2.1.1, 2.4.7).
- NFR-8: Money is shown with the existing cost formatter: null → "—" (`client/INSIGHTS.md:34`); metric percentages as integers, deltas in points.

## Inputs and provenance
| Value shown / returned | Source | Deterministic? | When it is stale |
|---|---|---|---|
| Case diff | Snapshot of the PR diff for the finding's file at case creation (loader `server/src/modules/reviews/diff-loader.ts`), or user-pasted | yes (frozen) | never — frozen by design; PR later changes are not reflected |
| PR meta (title/body) | PR row at case creation, or user text | yes (frozen) | never |
| Expectation items | Source finding (file, lines, severity, category, title) or user edit | yes | when the user edits the case (dataset version +1) |
| Dataset version | DB counter per agent | yes | changes on every case create/edit/delete |
| Agent version, config, model, provider | `agents` / `agent_versions` at run start | yes | recorded per run; current agent may have moved on |
| Actual findings | LLM via reviewer-core | no | per run |
| Kept / dropped findings, invalid citations | `groundFindings()` on the case diff | yes given findings | per run |
| Recall, precision, grounding pass rate, pass, unlabeled count | scorer (code) | yes given findings | per run |
| Cost | review engine `costUsd` | yes given usage; null when unpriced | per run |
| Duration | wall clock | no | per run |
| Deltas, alert banner, sparklines, trend | derived from stored runs | yes | after each new completed run |
| System prompt diff | the two runs' recorded configs | yes | never |

## Untrusted inputs
| Input | Comes from | Risk | Required handling (AC/NFR ref) |
|---|---|---|---|
| Case diff, PR meta | GitHub PR (via finding) or user paste | prompt injection into the reviewed agent | Passed to the model only through the existing engine, which wraps diff / PR text with `wrapUntrusted()` (`reviewer-core/src/prompt.ts:30`); no new prompt path (AC-19) |
| Model output (findings) | LLM | hallucinated locations, oversized output, XSS | `groundFindings()` mandatory gate (AC-19); rendered as plain text, never HTML |
| Expected output JSON | user | malformed / oversized / path-like strings | Schema validation and caps (AC-11, AC-12, NFR-3); file paths are compared as strings and never used for file-system access |
| System prompts in Compare | agent config (user-authored) | XSS in diff view | Rendered as plain text (AC-38) |
| Secrets inside case diffs | PR content | leakage via logs | NFR-6 |

## Decisions (resolved with the user, 2026-12-19)
- D-1 (was Q-1): All optional extras are in scope: E-1 – E-5 (AC-56 – AC-72).
- D-2 (was Q-5): Follow the mockups. History, trend and Compare live on the agent's Eval Dashboard page, and the Evals tab links to it ("View full dashboard →"). This does not conflict with the acceptance criteria: placing them in the Evals tab was only a "possible implementation", and the user scenario "open run history and compare two configurations" is met from the Evals tab in one click.
- D-3 (was Q-4): Precision = TP / (TP + FP), where FP = a kept finding that overlaps a `must_not_flag` item, or any kept finding in an empty-expectation case. Unlabeled findings are excluded and reported as a separate count. Why this option and not the alternatives:
  - *Strict precision* (every unmatched finding = FP) punishes correct findings the curator did not label. On a small, partially labeled set (8–20 cases) it measures how complete the labels are, not how good the agent is, so it would change whenever a case is edited.
  - *Only `must_not_flag` hits* drops the strongest negative signal, a "clean diff must stay clean" case, which is what catches a noisy prompt in the sensitivity test.
  - The chosen rule matches the assignment's test "must_not_flag lowers precision", stays deterministic, and its blind spot (unlabeled noise) is still visible through the unlabeled count (AC-35, scoring limitation 4).
- D-4 (was Q-14): Sensitivity threshold: at least 10 points in at least one metric.
- D-5 (was Q-15): The curated set is created through the product, not seeded. The implementing agent does as much as it can itself: it creates the ≥8 cases through the API/UI, runs the three sensitivity runs and takes the Compare screenshot. The user only records the video.
- D-6 (was Q-16): The L02 skills are `frontend-ui-architecture`, `onion-architecture` and `pr-self-review`. E-4 uses `onion-architecture`, for two reasons. Its rules are crisp (which ring a file belongs to, which imports are allowed), so most checks stay mechanical and the judge is needed only for the reasoning about placement. It is also the harness's own reference example (`evals/README.md:313-339`). It has no harness cases yet, so E-4 creates `evals/skills/onion-architecture/`.
- D-7 (was Q-17): Skill evals run on a host agent: the first agent linked to the skill by name, with only this skill injected (AC-61). The mockup shows no host picker, so no new control is added. Not chosen: a host picker (a control the design does not show) and a built-in neutral reviewer agent (a new entity to maintain).
- Other defaults accepted as written: Q-2, Q-3, Q-6 – Q-13.

## Open questions
None. Every question is resolved (D-1 – D-7).

## Defaults recorded at drafting
- Q-1: Scope of the optional extras — default taken: Case Editor (manual case) and Trends are **in** this spec because the mockups show them (AC-10, AC-41, AC-42); "eval own skill" (`evals/skills/<skill>/`) and the "hard gate before git push" hook are **out** (harness work, separate deliverables); skill-owned product cases and the Skill editor Evals tab are out. (affects Goals, Non-goals)
- Q-2: Turn-into-case flow — default taken: neither accepted nor dismissed cases are persisted until Save; "draft" for dismissed means the unsaved modal the user confirms, not a stored draft state. (affects AC-2, AC-3)
- Q-3: Case diff from a finding — default taken: only the finding's file slice of the PR diff, not the whole PR diff. (affects AC-2, NFR-3)
- Q-4: Precision definition — default taken: FP = findings overlapping `must_not_flag` + any finding in an empty-expectation case; unlabeled findings excluded and counted separately. (affects AC-30, AC-31, AC-35)
- Q-5: Where history and compare live — the assignment puts "history and comparison" in the Evals tab, the mockups put them on the agent's Eval Dashboard page; default taken: follow the mockups (Evals tab = metrics + cases + "View full dashboard →"). (affects AC-9, AC-36)
- Q-6: Run context — default taken: system prompt + enabled skills + case diff + PR meta only; no repo-intel, memory or project context. (affects AC-19)
- Q-7: Caps — default taken: diff 512 KB, PR body 64 KB, 50 expectation items, 100 cases per run. (affects AC-12, NFR-3, NFR-4)
- Q-8: Files tab in the Eval case modal (the design shows it; i18n scaffolding has only Diff / PR meta, `client/messages/en/eval.json:42-45`) — default taken: read-only list of files and changed line ranges parsed from the case diff, to help pick file/lines. (affects AC-10)
- Q-9: Trials per case — default taken: 1 per run; tooltip "trials" = number of cases in the run. (affects AC-41, Scoring limitation 6)
- Q-10: Single-case runs — default taken: recorded with scope `case`, update case status only, excluded from history/trend/compare (AC-20); "Run case" saves unsaved edits first (AC-21).
- Q-11: Promote — default taken: applies run B's recorded config to the agent via the existing update path (new agent version), disabled when equal to current. (affects AC-40)
- Q-12: Regression banner rule — default taken: any drop ≥ 1 point vs the previous completed full run on the same dataset version. (affects AC-43)
- Q-13: Time-window options — default taken: 7 / 30 / 90 days, default 30. (affects AC-44)
- Q-14: Sensitivity threshold ("помітно") — default taken: ≥ 10 points in at least one metric for the bad prompt. (affects AC-55)
- Q-15: Curated set — default taken: curated by the user through the UI (not seeded); `verify:l06` uses its own fixtures and does not depend on it. (affects AC-54)
