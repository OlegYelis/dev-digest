# sdd skill

Version 1.0.0. Orchestrates DevDigest's Spec-Driven Development pipeline with the project agents in `.claude/agents/`. Started manually only (`/sdd`), because one run spends many agent calls.

## Flow

```mermaid
flowchart TD
  A[/sdd args/] --> Z{Phase 0: what was given?}
  Z -->|request / designs / draft spec| S[spec-creator] --> G1{Gate 1: approve spec}
  Z -->|approved spec| P
  G1 --> P[brainstorm?, implementation-planner] --> G2{Gate 2: plan READY → stop}
  G2 -. new chat: /sdd plan.md .-> I
  Z -->|plan.md| I[implementers by parallel group]
  I --> V[plan-verifier gate]
  V --> R[architecture-reviewer ∥ security-reviewer]
  R --> F{CRITICAL / WARNING?}
  F -->|yes, ≤ max-fix| X[fix implementers by package] --> R
  F -->|stuck / cap reached| G3{Gate 3: user}
  F -->|clean| T[test-writer on gaps → plan-verifier re-check → final run → doc-writer]
  G3 --> T
```

## Files

| File | Loaded when |
|---|---|
| `SKILL.md` | always: arguments, run rules, Phase 0 routing |
| `spec-and-plan.md` | the run starts from a request, designs or a spec |
| `execute.md` | the run starts from a plan (normally in a new chat) |

## Decisions

| Decision | Why |
|---|---|
| A skill with `disable-model-invocation: true`, not a command or an auto-triggered skill | Same mechanism as a command, plus phase files loaded on demand, a version and this README. Manual-only like `pr-self-review`, so an expensive pipeline never starts from a loose phrase |
| Stop after the plan; implement in a new chat | The spec and plan dialogue would otherwise sit in context for every later step (user decision, 2026-12-14) |
| Auto-fix CRITICAL + WARNING, max 2 iterations, stuck findings go to the user | User decision, 2026-12-14. Repeating the same finding means a plan or design problem, not a code one |
| plan-verifier before the reviewers, not in parallel | Reviewers don't spend tokens on incomplete code (see `.claude/agents/README.md`) |
| test-writer only on gaps | The implementer writes the plan's tests with the code |
| `SendMessage` to continue an agent | It keeps what it already read; a relaunch would read it again |

## Related

| Skill / agent | Relation |
|---|---|
| `.claude/agents/*` | the agents this skill runs; their contracts are in `.claude/agents/README.md` |
| `pr-self-review` | the final pre-push gate, run by the user after `/sdd` |
| `engineering-insights` | run by the implementer and test-writer themselves |

## Sources

- `run-plan` skill, ai-agentic-engineering-neo/dev-digest, branch `lesson-7-lab/multiagents-finish` (args table, one-line run summary, grouping fixes into parallel implementers, no-progress stop, final report shape)
- https://code.claude.com/docs/en/skills (`disable-model-invocation`, `argument-hint`, `$ARGUMENTS`, supporting files)
- https://code.claude.com/docs/en/sub-agents

## Changelog

- 1.0.0 (2026-12-14) — first version, moved from `.claude/commands/sdd.md`.
