# Report template

Save as `docs/workflow-retros/<YYYY-MM-DD>-<topic>.md`.

```markdown
# Workflow retro: <topic>
Date: <YYYY-MM-DD> · Session: <id> · Scope: <whole session | since …> · Skill: workflow-retro <version>

## Numbers
| Metric | Value |
|---|---|
| Total tokens (session) | … |
| Main session: input / cached / output · cache hit | … |
| Agents: top-level + nested · max depth | … |
| Max parallel · parallelism factor · agents wall time | … |
| Critical path | <agent> (<…>s) |
| Cost | $… or n/a (no verified prices) |
| Resumes · stopped · tool errors · tool denied | … |

**Launch order:** A → (B ‖ C) → D   (‖ = ran at the same time; nested shown as A ⤷ a1)

## Timeline
| # | Agent | Depth/parent | Description | Start → end | Tokens (in/out) | Cache hit | Cost | Resumed | Failures | Tools |
|---|---|---|---|---|---|---|---|---|---|---|

(Optional mermaid gantt when > 3 agents.)

## What went well
- …

## Insights
One row per signal from signals.md that fired.
| # | Signal | Agent | What happened | Evidence | Impact |
|---|---|---|---|---|---|

Not found: <signal numbers checked with nothing to report>.

## Proposals (not applied)
### P-1: <target: agent / skill / brief / orchestration> — <one-line why>
```diff
+ <the line(s) to add/change>
```
Expected effect: <fewer resumes / tokens / user corrections / wall time>.

## Compared with previous runs
<from ledger.csv: better or worse on tokens, cost, resumes, parallelism; was the last top recommendation applied?>

## Open questions
```
