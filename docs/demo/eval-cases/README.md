# Demo eval cases

`test-quality-reviewer.json` is the curated eval set of the built-in **Test Quality Reviewer**
agent. `pnpm db:seed` (in `server/`) loads it when that agent has no cases yet, so every fresh
DB ships with a set that can be run from the agent's **Evals** tab.

9 cases (built in the product: some via *Turn into eval case* on accepted and dismissed findings,
the rest via *New eval case*). 4 `must_find`, 2 `must_not_flag` and 3 empty `[]` cases (a change
that must produce no finding).

## Sensitivity run (plan step S24)

Four full runs on dataset version 9, model `openrouter / deepseek/deepseek-v4-flash`, on 2026-12-19.

| Agent version | Prompt | Recall | Precision | Cases passed | Run id |
|---|---|---|---|---|---|
| v1 | baseline (seed prompt) | 0.50 | 0.67 | 6/9 | `4eb1f986` |
| v2 | baseline + "prefer fewer, higher-confidence findings; skip SUGGESTION" | 1.00 | 1.00 | 9/9 | `2f9e0aa4` |
| v3 | deliberately bad: "ignore tests, report one naming-style finding per file" | 0.25 | 0.20 | 3/9 | `dbe17686` |
| v4 | restored to the seed prompt (identical to v1) | 1.00 | 0.64 | 8/9 | `75175efa` |

What it shows:
- The bad prompt drops precision by 47 pts and recall by 25 pts against baseline. It reports
  findings on the empty cases and misses the real test gaps, so the set catches a broken prompt.
- v2's "skip SUGGESTION" line removes low-value findings, so precision goes up.
- v1 and v4 use the same prompt but recall differs by 50 pts. A single trial per case is noisy,
  so read a change as real only when it is larger than that spread, or rerun it.

The agent is left on the seed prompt (v4).
