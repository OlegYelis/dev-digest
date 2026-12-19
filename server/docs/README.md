# docs — server

Deep-dives for the `server` package (pipelines, diagrams, design notes).
Added a doc → add a row: `| file | about | read when |`.

| file | about | read when |
|---|---|---|
| [project-context.md](./project-context.md) | Project Context: run-time injection flow, caps, local-edit model | touching attached docs, the `## Project context` prompt section or `specs_read`/`specs_missing` |
| [onboarding.md](./onboarding.md) | Onboarding Generator: facts → reading path → one LLM call, skeleton fallback, caps, security filters | touching `modules/onboarding`, tour statuses or the repo-intel reading-path reads |
| [pr-brief.md](./pr-brief.md) | PR Brief: `GET/POST /pulls/:id/brief`, generate flow, missing inputs, limits | touching `modules/brief`, the `risk_brief` model slot or `container.blast` |

## Related deep-dives elsewhere
- repo-intel indexer (pipeline, `repoIntel.*` facade) → [../src/modules/repo-intel/README.md](../src/modules/repo-intel/README.md)
- Reviewer agent prompts (seeded agents) → [../../docs/agent-prompts/README.md](../../docs/agent-prompts/README.md)
