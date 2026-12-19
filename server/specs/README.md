# specs — server

Cross-package specs live in [`specs/`](../../specs/README.md). New specs are written by the `spec-creator` agent.

Specs / acceptance criteria for the `server` package, one feature per file.

- [run-cost.md](run-cost.md) — run cost (USD) + tokens on the PR list, agent-runs timeline and trace drawer.
- [findings-by-severity.md](findings-by-severity.md) — per-severity findings counts on the PR list endpoint.
- [skills.md](skills.md) — skills CRUD + versions/restore + per-skill stats (agent_run_skills), .md/.zip import with preview, agent linking + ordering, skills block in the system prompt.
- [conventions.md](conventions.md) — Conventions extractor: 2-step model scan over ranked repo files, grounded candidates (accept/edit/reject), saved as a convention/extracted skill.
- [intent.md](intent.md) — PR intent: cheap classifier call (title/body/issues/plan docs/files outline), stored per PR with head sha + confidence + sources, reviewer prompt section, deterministic out-of-scope filter.
- [pull-lookup.md](pull-lookup.md) — read-only `GET /pulls/lookup?repo=owner/name&number=N`: resolves an already-imported PR to its ids (no GitHub call, no auto-import); used by devdigest-mcp.
- [blast-radius.md](blast-radius.md) — `GET /pulls/:id/blast`: PR impact map (changed symbols → callers → endpoints/crons) mapped from the repo-intel facade, with `stats`, degraded mode and a contract-validated response; used by the PR Overview card and devdigest-mcp.
- [pr-history.md](pr-history.md) — `GET /pulls/:id/history`: merged PRs that touched the same files, fetched from GitHub via one GraphQL call behind the `GitHubClient` port (`pullsTouchingPaths`); `PrHistory` contract, 503 without a token, 502 on GitHub failure.
