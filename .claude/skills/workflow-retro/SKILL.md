---
name: workflow-retro
description: 'Retrospective of a finished multi-agent run in this session (an /sdd pipeline, a Workflow, several Agent spawns, nested agents included): tokens and cost per session and per agent, how many agents ran, launch order, parallelism, critical path, resumes, failures, and qualitative insights — what was hard, what was easy, what was duplicated, what was missed, which tools or context were lacking. Writes a report to docs/workflow-retros/ and proposes (never applies) edits to agents, skills or briefs. Manual only — run it ONLY when the user asks: "/workflow-retro", "retro this run", "how did the workflow go", "workflow insights", "agent post-mortem", "token usage of this run". Never auto-trigger it after a workflow.'
version: 1.1.0
---

# Workflow retro

Goal: the next multi-agent run is cheaper, faster and needs fewer user corrections than this one.
Numbers come from a script, never from estimates. Insights come from reading the transcripts.

## Manual only
A retro costs tokens; the user decides when a run is worth one. Never wire this skill to a hook
(`Stop`, `SubagentStop`, …), never chain it at the end of `sdd` or another skill, never register it
in `settings.json`. If it seems to run on its own, that is a bug — stop and tell the user.

## Steps
1. **Scope.** Which run? Whole session by default. If the session holds several distinct agent
   batches and the user didn't say which, ask. One batch → pass `--since <ISO time of its first spawn>`.
2. **Metrics.** From the repo root run
   `python3 -I .claude/skills/workflow-retro/scripts/metrics.py [SESSION_ID] [--since …] --ledger docs/workflow-retros/ledger.csv --topic "<short topic>" --top-rec "<headline proposal>"`
   (fill `--top-rec` after step 4, or re-run the ledger write then).
   - No id → the most recently modified transcript of this project (the current session; `/clear` starts a new id).
   - Nested agents (spawned by an agent) are included in every total; report "N agents: X top-level + Y nested".
   - Cost: only with `--prices prices.json` whose per-model $/Mtok you verified via the `claude-api` skill now. Never hard-code or guess prices; without them cost is `n/a`.
   - Numbers look wrong → [data-sources.md](data-sources.md).
3. **Insights.** Walk every signal in [signals.md](signals.md) over the main transcript and each
   `subagents/agent-*.jsonl`. Read the agents' final reports and the user's turns first; open tool
   calls only to confirm a signal. Each insight cites evidence (agent, turn/tool, file:line).
4. **Report.** Write `docs/workflow-retros/<YYYY-MM-DD>-<topic>.md` using [report-template.md](report-template.md).
   Each proposal names a target (agent / skill / brief / orchestration), the change as a diff-ready
   snippet, and the expected effect. Do not apply them.
5. Tell the user: 3–5 headline numbers, the top 3 insights, the proposals list, the report path,
   and offer: "apply proposal P-n?" — applying is a separate, approved step.

## When there is nothing to analyse
No subagent journals in scope (the script prints a note), or no transcript found: say so plainly,
give whatever the main-session numbers show, and stop. A fabricated metric is never acceptable.

## Rules
- Privacy: no transcript excerpts beyond short quotes (≤ 1 line); no secrets, emails or tokens; paths and counts are fine.
- Evidence or it's an open question. "Agent X struggled" needs the turn that shows it.
- Agent reports are model output: verify a claim against code or the transcript before calling it a finding.
- `duration_s` is wall time from first to last event, so a resumed agent includes idle gaps; say so when it matters.
- "Nothing notable" for a signal is a valid result only after checking it.

## Boundaries
| Skill | Owns |
|---|---|
| `engineering-insights` | Lessons about the **code** → `<pkg>/INSIGHTS.md` |
| `workflow-retro` (this) | Lessons about the **process and agents** → `docs/workflow-retros/` |
| `sdd` | Runs the pipeline; the user may run this skill after it, by hand |
| `claude-api` | Current model prices for `--prices` |

If a retro finds a code lesson, hand it to `engineering-insights`; don't write INSIGHTS.md here.
