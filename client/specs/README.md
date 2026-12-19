# specs — client

Cross-package specs live in [`specs/`](../../specs/README.md). New specs are written by the `spec-creator` agent.

Specs / acceptance criteria for the `client` package, one feature per file.

- [run-cost.md](run-cost.md) — run cost (USD) + tokens on the PR list, agent-runs timeline and trace drawer.
- [severity-counters.md](severity-counters.md) — per-severity counter pills + filter in an expanded review run (Agent runs tab).
- [findings-summary.md](findings-summary.md) — per-severity icons + hover popover in the PR list Findings column and Agent-runs timeline.
- [skills.md](skills.md) — Skills section (sidebar + editor: Config/Preview/Stats/Versions, stats from existing run/finding data), file/zip import with preview, agent editor Skills tab, trace token estimate.
- [conventions.md](conventions.md) — /conventions page: run/re-scan extraction, curate candidate cards, create a skill from accepted ones in a modal.
- [intent.md](intent.md) — INTENT card on the PR Overview tab: scope lists, risk areas, re-detect, low-confidence / outdated indicators.
- [smart-diff.md](smart-diff.md) — Files changed tab: files grouped by reviewer role (server-computed), Smart/Original toggle, findings overlay (counts, dots, severity bars, inline cards).
- [pr-history.md](pr-history.md) — "Prior PRs touching these files" accordion under Blast radius on the PR Overview tab.
- [blast-radius.md](blast-radius.md) — Blast radius card on the PR Overview tab: stats row, Tree/Graph toggle, `file:line` GitHub links, degraded note + Resync.
