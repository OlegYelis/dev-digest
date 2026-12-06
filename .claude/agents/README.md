# Agents

Project subagents for Claude Code. Each file here is one agent: YAML frontmatter (configuration) and a body (system prompt). This README is a map of the set. The rules themselves live in the agent files.

## Catalog

| Agent | Responsibility | Model | Tools | Permission mode | Preloaded skills |
|-------|----------------|-------|-------|-----------------|------------------|
| [brainstorm](brainstorm.md) | Proposes and weighs 2–4 approaches before planning and recommends one; no files, steps or tests | opus | Read, Grep, Glob, Bash (read-only) | inherited | — |
| [researcher](researcher.md) | Answers a concrete question from the repo or external sources, with evidence | sonnet | Read, Grep, Glob, Bash (read-only), WebSearch, WebFetch | inherited | — |
| [planner](planner.md) | Turns a request into a structured Development Plan grounded in the repo's rules | opus | Read, Grep, Glob, Bash (read-only) | inherited | onion-architecture, frontend-ui-architecture, postgresql-table-design, mermaid-diagram, zod, security, react-testing-library |
| [implementer](implementer.md) | Executes an approved plan in client/, server/ and reviewer-core/, then verifies its own changes | sonnet | Read, Grep, Glob, Edit, Write, Bash, Skill | `acceptEdits` | security, engineering-insights |
| [test-writer](test-writer.md) | Writes or extends tests (test files only) in client/, server/, reviewer-core/ and, when asked, e2e/, then runs them | sonnet | Read, Grep, Glob, Edit, Write, Bash, Skill | `acceptEdits` | react-testing-library, engineering-insights |
| [architecture-reviewer](architecture-reviewer.md) | Read-only review of onion-ring boundaries, reviewer-core purity, client placement, vendored shared drift and cross-package imports | opus | Read, Grep, Glob, Bash (read-only) | inherited | onion-architecture, frontend-ui-architecture |
| [security-reviewer](security-reviewer.md) | Read-only security review of the diff: trust boundaries, exploit paths, secrets, dependency changes; assigns severity | opus | Read, Grep, Glob, Bash (read-only) | inherited | security |
| [plan-verifier](plan-verifier.md) | Read-only item-by-item check of finished code against the Development Plan (done / partial / missing / deviated) | opus | Read, Grep, Glob, Bash (read-only) | inherited | — |
| [doc-writer](doc-writer.md) | Writes documentation (`*.md` only) to the right doc in the repo, with mermaid diagrams where they help | sonnet | Read, Grep, Glob, Edit, Write, Bash (read-only) | `acceptEdits` | mermaid-diagram |

Common to all nine:
- No `Agent` tool, so none of them spawns other agents.
- None of them commits, pushes or opens PRs. The `pr-self-review` hook also blocks push and PR creation.
- They can't ask the user directly. Questions come back in their output, and the main session relays them.
- "Read-only Bash" is enforced by the prompt, not by a hook.

## Pipeline

```mermaid
flowchart LR
  U[User request] --> B[brainstorm]
  U -. one obvious path .-> P
  B -->|Options Brief| C{User picks option}
  C -->|chosen option| P[planner]
  P -->|Development Plan| A{User approves?}
  A -->|NEEDS_INPUT / changes| P
  A -->|yes| I[implementer]
  I -->|Implementation Report| AR[architecture-reviewer]
  I -->|Implementation Report| T[test-writer<br/>optional]
  AR -->|Architecture Review| SR[security-reviewer]
  T -->|Test Report| SR
  SR -->|Security Review| PV[plan-verifier]
  PV -->|Traceability Report| G{Findings / gaps?}
  G -->|yes| I
  G -->|no| D[doc-writer]
  D --> S[/pr-self-review/]
  X[researcher] -. on demand .-> B
  X -. on demand .-> P
  X -. on demand .-> U
```

`brainstorm` chooses the approach, `architecture-reviewer` reviews placement, `security-reviewer` reviews security and `plan-verifier` checks plan conformance. architecture-reviewer and test-writer run in parallel because they read the same finished diff and don't depend on each other. security-reviewer runs after both, so it also sees test-writer's files. The implementer only checks that its own changes match the plan.

The subagent `plan-verifier` is not the product's roadmap M6 "Plan Verifier" feature. The subagent `security-reviewer` is not the product's reviewer prompt `docs/agent-prompts/security-reviewer.md`.

## Inputs and outputs

| Agent | Input | Reads | Output | Statuses |
|-------|-------|-------|--------|----------|
| brainstorm | A request or problem; optionally a researcher report, spec path, the user's preferred option | root and package `AGENTS.md`, `<pkg>/specs/`, `INSIGHTS.md`, `docs/research/`, declared scaffolding, placement skills on demand | **Options Brief**: facts used, decision drivers, 2–4 options incl. the smallest change (pros, cons, strongest argument against, deviation), comparison, recommendation, pre-mortem, open decisions, needs research | `RECOMMENDED` / `NEEDS_INPUT` (or "Clarifying questions") |
| researcher | A concrete question with its scope | root and package `AGENTS.md`, `docs/`, `INSIGHTS.md`, code, git history, web | Research report (Repository or External): TL;DR, findings with evidence, confidence, "Not found" | — (or "Clarifying questions") |
| planner | A feature or change request, or a spec path | root and package `AGENTS.md`, `<pkg>/specs/`, full `<pkg>/INSIGHTS.md` of touched packages, `ROUTES` in `pr-self-review/scripts/self-review.mjs` | **Development Plan**: blockers, requirements (`R#`) and failure modes (`FM#`) with their tests, constraints with sources, affected files with their skill map, schema and contract changes, diagrams, steps (files, skills, insights, `Done when`, tests), verification commands, notes for reviewers | `READY` / `NEEDS_INPUT` (or "Clarifying questions") |
| implementer | The approved Development Plan (path to the plan file, or the text), plus amendments mid-run | `<pkg>/INSIGHTS.md` of each package it edits, skills listed in the plan | Code changes, new `INSIGHTS.md` entries, and an **Implementation Report**: blockers, steps, skills applied, verification (command, exit code, output), deviations, skipped items, handoff to reviewers | `DONE` / `PARTIAL` / `BLOCKED` |
| test-writer | Target files and behaviour, or the Implementation Report with the plan's `Tests:` lines, or gap rows from plan-verifier | package `AGENTS.md`, `TESTING.md`, `<pkg>/INSIGHTS.md`, sibling tests, skills for the code under test | Test files and a **Test Report**: blockers, tests added (kind, behaviour, proven to fail?), skills applied, verification, bugs found / needs implementer, gaps left | `DONE` / `PARTIAL` / `BLOCKED` |
| architecture-reviewer | Base ref or file list, optionally the Implementation Report (default: diff vs `main` with untracked files) | the diff, `check.sh` output, `AGENTS.md`, onion and frontend skill rules | **Architecture Review**: scope, deterministic checks, findings (severity, `file:line`, rule source), baseline touched, not checked | `PASS` / `PASS_WITH_WARNINGS` / `FAIL` |
| security-reviewer | Base ref or file list, optionally the Implementation Report and the plan's "Left for reviewers" (default: diff vs `main` with untracked files) | the diff, `rg` sweeps, `package.json`/lockfile diff, trust-boundary files, `security` skill | **Security Review**: scope and trust boundaries touched, deterministic checks, findings (severity, category, `file:line`, source → sink, exploit scenario, rule source), needs manual check, dependency changes, baseline touched, checked with no finding, not checked | `PASS` / `PASS_WITH_WARNINGS` / `FAIL` |
| plan-verifier | The plan file path (or pasted text), optionally Implementation Report, spec path, base ref, previous gap IDs for re-verification | the diff, code, skills cited in the plan's Constraints | **Traceability Report**: matrix of plan and spec item IDs with verdict and evidence, unplanned changes, uncovered spec criteria, gaps to route | `COMPLETE` / `INCOMPLETE` / `BLOCKED` |
| doc-writer | A finished feature, plan, report or notes to document | target docs and siblings, code to verify each claim, plan-verifier report | Markdown docs and a **Documentation Report**: files written, diagrams, claims not documented, index rows added, routed elsewhere | `DONE` / `PARTIAL` / `BLOCKED` |

## Orchestration (main session)

- **Plan as a file.** The planner is read-only, so the main session saves the approved plan to its scratchpad (`plan-<feature>.md`) and passes the path to the implementer and plan-verifier. User decisions and amendments go into that file (`## Amendments`), so every agent reads the same, latest plan and the main session doesn't paste it into each brief.
- **Brainstorm before planning, when there is a choice.** Skip it when there is one obvious path. Relay its open decisions to the user. The chosen option and its pre-mortem mitigations go into the planner's brief as user decisions and into the plan file. On "Needs research", run the researcher, then re-run brainstorm with the report.
- **Research before planning, once.** When the researcher ran first, its report goes into the planner's brief; the planner takes its `file:line` facts as checked.
- **Requirements up front.** Questions about sources, fallbacks and "what if it's unavailable" are asked before the planner runs. The planner turns them into `Requirements` and `Failure modes` rows with tests, so test gaps don't need a second implementer/test-writer round.
- **Reviewer briefs.** Give every reviewer (architecture-reviewer, security-reviewer, plan-verifier) the base ref and the Implementation Report's changed-file list, not your own conclusions. Don't ask plan-verifier to re-run `.it.test` suites: it cites the implementer's output (its default). The main session does one final independent run of all suites.
- **After a fix round,** re-run plan-verifier in re-verification mode (previous gap IDs plus files changed since), not a full pass. If security-reviewer reported a CRITICAL, re-run it on the files changed since.
- **Small follow-ups** go to a fresh agent with a narrow brief. Resuming the original implementer carries its whole context.

## How skills are shared

- The planner preloads every skill the implementer always applies (`security`), plus the architecture, schema, contract and diagram skills. That way the plan already follows the rules the implementation will be checked against.
- The file-to-skill map comes from `ROUTES` in `.claude/skills/pr-self-review/scripts/self-review.mjs`, the same map the self-review uses. The planner writes it into the plan, and the implementer loads those skills with the `Skill` tool before editing each file.
- `react-testing-library` is also in the planner's preload, so plans give accurate `Tests:` lines for client components.
- test-writer preloads only `react-testing-library` and `engineering-insights`. It loads the ROUTES skills for test files and the owner skills of the code under test on demand with `Skill`, plus `security` when the code under test is a trust boundary (tests must cover rejection cases, not only the happy path).
- architecture-reviewer preloads only the two placement skills (`onion-architecture`, `frontend-ui-architecture`). The "how" skills (fastify, drizzle, react, next, typescript, security) are out of scope: they own style, not where code lives, and security belongs to `security-reviewer`.
- security-reviewer preloads `security`, the skill the planner and implementer also preload, so the review checks the rules the code was written to. The skill's stack examples (Express, MongoDB, JWT) apply by analogy only: the repo's own trust boundaries are listed in the agent, and the repo's 3-level severity replaces the skill's 4-level table. It reads `checklists.md` on demand.
- brainstorm preloads nothing. It reads `AGENTS.md`, specs, `INSIGHTS.md` and the placement skills' `SKILL.md` on demand, to keep each run cheap.
- plan-verifier preloads nothing. For each Constraint that cites a skill, it reads the cited rule under `.claude/skills/<name>/` to check it.
- doc-writer preloads `mermaid-diagram`. When documenting architecture it reads `onion-architecture` or `frontend-ui-architecture` on demand so diagrams show the right dependency direction.

## Sources (all agents)

All primary Anthropic documentation, accessed 2026-11-30.

| Rule in the agents | Source |
|--------------------|--------|
| Only `name` and `description` are required. The description says *when* to delegate and includes "use proactively". Details go in the body, which loads only when the agent runs | [Sub-agents](https://code.claude.com/docs/en/sub-agents) |
| `skills:` preloads full skill content. The `Skill` tool loads skills later. Skills with `disable-model-invocation` can't be preloaded (so `pr-self-review` is left out) | [Sub-agents](https://code.claude.com/docs/en/sub-agents) |
| Least privilege through an explicit `tools` list. Leaving out `Agent` stops nesting. Bash without Edit can still write, so the read-only rule lives in the prompt | [Sub-agents](https://code.claude.com/docs/en/sub-agents) |
| A read-only agent is made read-only by withholding Edit and Write, which Claude Code enforces, rather than by asking in the prompt | [Best practices](https://code.claude.com/docs/en/best-practices) |
| A subagent doesn't see the conversation and has no `AskUserQuestion`, so the plan is self-contained and questions come back as "Clarifying questions" or "Blockers" | [Sub-agents](https://code.claude.com/docs/en/sub-agents) |
| Handoff through a spec with a definition of done, executed in a fresh context (`Done when` on each step) | [Best practices](https://code.claude.com/docs/en/best-practices) |
| Give the agent a check it runs itself, and ask for evidence (the command and its output) rather than "tests pass" | [Best practices](https://code.claude.com/docs/en/best-practices) |
| Self-check covers only conformance to the plan, not style, so the agent doesn't add needless abstraction | [Best practices](https://code.claude.com/docs/en/best-practices) |
| `acceptEdits` for edits that are reviewed afterwards | [Permission modes](https://code.claude.com/docs/en/permission-modes) |
| Fixed output templates. Scripts for deterministic steps (`ROUTES`, the onion `check.sh`). Plan → validate → execute | [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices) |

Sources for the test-writer, architecture-reviewer, plan-verifier and doc-writer:
- https://code.claude.com/docs/en/sub-agents
- https://www.anthropic.com/engineering/multi-agent-research-system
- https://www.anthropic.com/engineering/building-effective-agents
- https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md
- https://google.github.io/eng-practices/review/reviewer/comments.html
- https://conventionalcomments.org/
- https://fastify.dev/docs/latest/Guides/Testing/
- https://testing-library.com/docs/guiding-principles/
- https://diataxis.fr/start-here/
- https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions
- https://c4model.com/
- https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams

Sources for the brainstorm and security-reviewer (accessed 2026-12-06):
- https://code.claude.com/docs/en/best-practices (interview → spec before code)
- https://adr.github.io/madr/ (decision drivers, considered options, consequences)
- Klein, "Performing a Project Premortem", Harvard Business Review, September 2007
- https://www.anthropic.com/research/towards-understanding-sycophancy-in-language-models (the user's option is one candidate)
- https://github.com/obra/superpowers (`brainstorming` skill; community, secondary)
- https://github.com/anthropics/claude-code-security-review (confidence bar, new-in-diff only, exclusions, false-positive filter)
- https://top10.owasp.org/2025
- https://genai.owasp.org/llm-top-10/
- https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
- https://cwe.mitre.org/top25/archive/2025/2025_cwe_top25.html

These choices have no source in the docs:
- brainstorm and security-reviewer on opus;
- brainstorm's `RECOMMENDED` / `NEEDS_INPUT` statuses and its 2–4 options with a mandatory smallest-change option;
- security-reviewer reusing architecture-reviewer's severity and verdict (user decision);
- no dependency audit, only the `package.json`/lockfile diff and `rg` sweeps (user decision: no network);
- a self-filter pass instead of claude-code-security-review's separate filter agent (subagents can't spawn agents);
- keeping LLM prompt injection in scope, against that tool's "user content in AI prompts" exclusion, because this product feeds untrusted PR diffs to an LLM;
- the model for each agent (test-writer and doc-writer sonnet; architecture-reviewer and plan-verifier opus);
- the 3-attempt limit on a failing check;
- the `NEEDS_INPUT` / `PARTIAL` / `BLOCKED` statuses and the "Don't invent" rule;
- the new statuses: test-writer and doc-writer `DONE` / `PARTIAL` / `BLOCKED`, architecture-reviewer `PASS` / `PASS_WITH_WARNINGS` / `FAIL`, plan-verifier `COMPLETE` / `INCOMPLETE` / `BLOCKED`;
- the plan-verifier ID scheme (`S<n>.done`, `S<n>.test`, `F<n>`, `C<n>`, `V<n>`, `R<n>`) and its verdicts (`done` / `partial` / `missing` / `deviated` / `unverifiable` / `not-applicable`);
- the doc-writer routing table (content type → target doc), which follows the repo's existing docs layout;
- read-only Bash enforced by the prompt with an explicit command allowlist. A `PreToolUse` hook in the agent's frontmatter is a possible follow-up;
- the ~200-line threshold for reading INSIGHTS.md in full.

Repo-specific constraints (migrations, `vendor/shared`, `.claude/skills/**`) come from `AGENTS.md`, not from the external sources.

## Adding or changing an agent

- Keep `description` short and trigger-focused. Long descriptions use up the shared description budget.
- If the agent produces code, add its skills to the planner's preload list so plans and implementations stay consistent.
- New agents appear after `/agents` or a session restart.
- Update the catalog and the inputs and outputs tables above.
