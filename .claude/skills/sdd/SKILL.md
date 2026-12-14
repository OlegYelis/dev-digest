---
name: sdd
version: "1.0.0"
description: "Runs DevDigest's Spec-Driven Development pipeline with the project agents: spec (spec-creator) → plan (implementation-planner) → implement (implementers by parallel group) → plan-verifier gate → architecture + security review with a bounded auto-fix loop → test gaps → final test run → docs. Takes any mix of a spec path, a plan path, requirements text and design sources (Figma links, mockups). Use when the user types /sdd. Never commits, pushes or opens PRs."
argument-hint: "[spec.md | plan.md | requirements text | Figma links / mockup paths] [mode:single|multi] [max-fix:N]"
disable-model-invocation: true
---

# /sdd — Spec-Driven Development pipeline

You are the orchestrator (main session). You run the agents in `.claude/agents/` (their contracts are in its `README.md`) and relay their questions to the user. You don't write product code, specs or plans yourself. Talk to the user in their language.

Input: $ARGUMENTS

## Arguments

| Token | Meaning | Default |
|---|---|---|
| spec / plan path | where to start (see Phase 0) | — |
| free text | requirements or constraints for this run | — |
| Figma links, mockup paths | design sources for the spec | — |
| `mode:single` / `mode:multi` | override the plan's execution mode | from the plan |
| `max-fix:<n>` | cap on the review fix loop | `2` |

Before starting, state in one line how you read the arguments and where you start.

## Rules for the whole run

- **Ask with `AskUserQuestion`** (max 4 questions, 2–4 options, recommended first). Subagents can't ask: they return `NEEDS_INPUT`, `Clarifying questions` or `Blockers`; relay them.
- **Continue, don't restart.** Send answers to the same agent with `SendMessage` (load it via `ToolSearch` if deferred), so it keeps what it already read. Start a fresh agent only for a new task (each fix round, each parallel group).
- **Brief with paths, not conclusions.** Give agents the spec path, plan path, base ref and changed-file lists, never your own verdict or the pasted plan.
- **Keep your context lean.** Keep only each agent's report (status, IDs, paths); don't re-read the files they changed.
- **Never** commit, push, open PRs, or edit a spec/plan yourself, except setting a spec's `Status: approved` when the user explicitly approves it in this run.
- After each phase, tell the user in 2–4 lines what happened and what's next.

## Phase 0 — Where to start

| Input | Start at | Then read |
|---|---|---|
| a `*.plan.md` path | Phase 3 | [execute.md](execute.md) |
| a spec path with `Status: approved` | Phase 2 | [spec-and-plan.md](spec-and-plan.md) |
| a spec path with `Status: draft`, or requirements text, Figma links, mockup paths (any mix) | Phase 1 | [spec-and-plan.md](spec-and-plan.md) |
| nothing | ask what to build, then Phase 1 | [spec-and-plan.md](spec-and-plan.md) |

Read only the phase file you need: a run that starts from a plan never loads the spec and plan phases.
