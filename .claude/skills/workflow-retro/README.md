# workflow-retro

**Version:** 1.1.0 · **Type:** local skill (not synced from `skills-lock.json`) · **Trigger:** manual only

## Focus
Retrospective of a finished multi-agent run in a Claude Code session: hard numbers (tokens, cost,
agents incl. nested, order, parallelism, critical path, resumes, failures) from a script, plus
evidence-backed insights about each agent and concrete, not-applied proposals to improve agent
definitions, skills, briefs and orchestration. Never runs automatically — retros cost tokens.

## Coverage
| File | Content |
|---|---|
| [SKILL.md](SKILL.md) | Steps, manual-only rule, no-data rule, boundaries |
| [signals.md](signals.md) | 16 signals to check (cost, flow, agent behaviour, process) |
| [report-template.md](report-template.md) | Report layout |
| [data-sources.md](data-sources.md) | Transcript files and their gotchas |
| `scripts/metrics.py` | Deterministic metrics → JSON; `--since`, `--prices`, `--ledger` |
| `scripts/test_metrics.py` | Self-check on a synthetic session (`python3 -I test_metrics.py`) |

## Use cases
- After `/sdd` or any Workflow: "how did it go, what did it cost?"
- After a run that needed many user corrections: "why did the agents miss this?"
- One batch of a long session: `--since <time of first spawn>`.
- Periodically: compare runs over time via `docs/workflow-retros/ledger.csv`.

## Related skills
| Skill | Relation |
|---|---|
| engineering-insights | Code lessons go there, process lessons here |
| sdd | Produces the runs this skill reviews (run the retro by hand afterwards) |
| claude-api | Current per-model prices for `--prices` |

## Changelog
- 1.1.0 (2026-12-14) — nested agents (`spawnDepth`, parent), parallelism factor and critical path,
  optional cost via `--prices`, `--since` batch scope, failure taxonomy (`tool_denied` / `tool_error`),
  ledger `top_recommendation` + cost/parallelism columns, manual-only trigger, no-data rule,
  delegation/topology and cache-order signals. Ledger header changed (no ledger existed yet).
- 1.0.0 (2026-12-14) — initial version.

## Sources
- Claude Code session transcript format, inspected locally (`~/.claude/projects/…/*.jsonl`, `subagents/*.meta.json`).
- Anthropic usage fields: `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens` (Messages API usage object).
- Ideas for 1.1.0 from the `workflow-retro` skill in `ai-agentic-engineering-neo/dev-digest`, branch `lesson-7-lab/multiagents-finish` (nested agents, parallelism factor, prices file, scope, manual-only, failure taxonomy, topology recommendations).
