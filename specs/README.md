# Specs — cross-module specifications

This top-level `specs/` directory holds Spec-Driven Development (SDD) specifications
that span **two or more** modules. Single-module specs live next to their module
instead — keep a spec as close to the code it governs as its scope allows.

| Spec scope | Location |
|------------|----------|
| `server` only | `server/specs/` |
| `client` only | `client/specs/` |
| `reviewer-core` only | `reviewer-core/specs/` |
| `mcp` only | `mcp/specs/` |
| **cross-module (≥ 2 modules)** | `specs/` (here) |

`e2e/specs/` holds e2e flow files (`*.flow.json`), not specs.

## What a spec is

Specs are authored by the **`spec-creator`** agent (`.claude/agents/spec-creator.md`,
run as `claude --agent spec-creator`), which also holds the template and the EARS rules.

A spec describes **what** a feature must do and **why** — the problem, goals /
non-goals, user stories, EARS acceptance criteria, edge cases, module interactions and
contracts, inputs and their provenance, untrusted inputs. It deliberately stops short of
**how** to implement it (file-by-file tasks, layers, code) — that is the
`implementation-planner` agent's Development Plan. The intended chain is:

```
spec-creator → spec (WHAT/WHY) → implementation-planner → plan (HOW) → implementer → code
```

## Conventions

- **File name:** `YYYY-MM-DD-<kebab-feature-name>.md`
- **Spec ID** (header line): the file name without `.md`. Items inside a spec are
  `US-n`, `AC-n`, `EC-n`, `NFR-n`, `Q-n`; other agents reference them as `<Spec ID>/AC-n`.
- **Status lifecycle:** `draft` (written by the agent) → `approved` (set by the user) →
  `implemented` (set by the user or `doc-writer`).
- **Immutable once approved:** a changed decision is a new spec that links the old one
  via the `Supersedes:` header line.
- **Language:** specs are written in English (aligned with the rest of the repo docs).

## Index

- [2026-12-14-project-context.md](2026-12-14-project-context.md) — Project Context: attach repo Markdown docs to agents/skills, inject as untrusted `## Project context`, show in run trace (approved)
- [2026-12-14-onboarding-generator.md](2026-12-14-onboarding-generator.md) — Onboarding Tour: five-section per-repo tour from deterministic repo-intel/checkout facts + one LLM call, rank-ordered reading path, honest skeleton fallback (approved)
- [eval-pipeline.md](eval-pipeline.md) — Eval Pipeline: finding → eval case, frozen-snapshot agent eval runs, mechanical file+line scoring (recall / precision / grounding), run history, two-run compare, Eval Dashboard, `pnpm verify:l06` (draft)
- [2026-12-14-pr-brief.md](2026-12-14-pr-brief.md) — PR Brief: one-call cached (per head SHA) summary, file-grounded Risk areas and Review focus on the Overview tab, with jump to Files changed (approved)

