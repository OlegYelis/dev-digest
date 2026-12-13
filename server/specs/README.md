# specs — server

Specs / acceptance criteria for the `server` package, one feature per file.

- [run-cost.md](run-cost.md) — run cost (USD) + tokens on the PR list, agent-runs timeline and trace drawer.
- [findings-by-severity.md](findings-by-severity.md) — per-severity findings counts on the PR list endpoint.
- [skills.md](skills.md) — skills CRUD + versions/restore + per-skill stats (agent_run_skills), .md/.zip import with preview, agent linking + ordering, skills block in the system prompt.
- [conventions.md](conventions.md) — Conventions extractor: 2-step model scan over ranked repo files, grounded candidates (accept/edit/reject), saved as a convention/extracted skill.
- [intent.md](intent.md) — PR intent: cheap classifier call (title/body/issues/plan docs/files outline), stored per PR with head sha + confidence + sources, reviewer prompt section, deterministic out-of-scope filter.
- [pull-lookup.md](pull-lookup.md) — read-only `GET /pulls/lookup?repo=owner/name&number=N`: resolves an already-imported PR to its ids (no GitHub call, no auto-import); used by devdigest-mcp.
