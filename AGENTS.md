# DevDigest — local-first AI pull-request review (starter)

Imports a GitHub PR and runs an LLM "agent" review over its diff → grounded,
structured findings. Starter template: later milestones (M1–M8, see README.md
Roadmap) add features back one at a time.

## Packages
| Folder | Package | Role | Port | PM |
|---|---|---|---|---|
| `server/` | `@devdigest/api` | Fastify API, all side effects (DB, git, GitHub, LLM) | 3001 | pnpm |
| `client/` | `@devdigest/web` | Next.js studio UI | 3000 | pnpm |
| `reviewer-core/` | `@devdigest/reviewer-core` | pure review engine (no I/O) | — | npm |
| `mcp/` | `@devdigest/mcp` | MCP server (stdio) — thin client over the local API | — | npm |
| `e2e/` | `@devdigest/e2e` | deterministic browser e2e | — | npm |

Before working inside a package, read its `AGENTS.md` (in case it was not auto-loaded).

## Commands
- `./scripts/dev.sh` — Postgres (Docker) + migrate + seed + API + web. On Windows run via Git Bash.
- `./scripts/e2e.sh` — hermetic e2e stack on alternate ports.
- Harness evals (run in `evals/`, real model calls except `eval:quality`; details → evals/README.md):
  - `pnpm eval:quality` — static SKILL.md structure/frontmatter/link gate, no model.
  - `pnpm eval:skills` / `pnpm eval:agents` — LLM-judged quality; one artifact: `pnpm vitest run skills/<name>` (or `agents/<name>`).
  - `pnpm eval:workflow` — real harness: CLAUDE.md routing, skill activation, subagent dispatch.
  - `pnpm eval:repeat <path> -n 5 --label <l>` → `pnpm eval:delta <a> <b>` — version-vs-version regression check.

## Cross-package gotchas
- **No monorepo workspace.** Each package has its own lockfile; code is shared via
  tsconfig `paths` aliases pointing at raw TS source, not published modules.
- **`@devdigest/shared` is vendored twice**: `server/src/vendor/shared` and
  `client/src/vendor/shared` — not kept in sync automatically. A contract change must
  be made in both. `reviewer-core` reads the server copy.
- Only Postgres runs in Docker; API and web run on the host.
- **`CLAUDE.md` files are symlinks to `AGENTS.md`** — edit `AGENTS.md`. On Windows this needs
  Developer Mode + `git config core.symlinks true`, otherwise checkout yields a plain text stub.
- `server/clones/` is runtime data (cloned repos, may include this repo) — exclude from search.

## Do not touch
- `server/src/db/migrations/**` — generate via drizzle-kit only.
- `.claude/skills/**` — synced from `skills-lock.json` (except local `engineering-insights/`, `frontend-ui-architecture/`, `onion-architecture/`, `pr-self-review/`, `sdd/`, `workflow-retro/`).

## Docs — read when relevant
- Product overview, architecture diagram, roadmap → README.md
- Test strategy, suite map, CI workflows → TESTING.md
- Writing/editing reviewer agent prompts → docs/agent-prompts/README.md
- Per package: `<pkg>/docs/README.md` (how it works), `<pkg>/specs/README.md`
  (what to build), `<pkg>/INSIGHTS.md` (lessons learned).
- Specs for features spanning several packages → specs/README.md (written by the
  `spec-creator` agent).
- After editing the harness, run the matching eval (in `evals/`):
  - `.claude/skills/<name>/**` → `pnpm eval:quality` + `pnpm eval:skills` (or `pnpm vitest run skills/<name>`)
  - `.claude/agents/<name>.md` → `pnpm eval:agents` (or `pnpm vitest run agents/<name>`)
  - `CLAUDE.md` / `AGENTS.md` (any level) → `pnpm eval:workflow`
- Before finishing a task with debugging or a non-trivial change → MUST run the
  `engineering-insights` skill (writes the relevant `<pkg>/INSIGHTS.md`, not here).
