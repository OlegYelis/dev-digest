---
name: onion-architecture
version: "1.0.0"
description: "Onion Architecture for the DevDigest backend (server/ Fastify + Zod + Drizzle, and the pure reviewer-core engine): which ring a file belongs to, which imports are allowed, how routes/services/repositories/adapters/ports split responsibilities, where Zod parsing happens, and how to add a new module, endpoint, table access or external integration (LLM, GitHub, git, search) without leaking infrastructure into the core. Enforced by a dependency-cruiser check. Use this skill whenever you add or change a route, service, repository, adapter, helper or contract in server/ or reviewer-core/, wire something into the DI container, integrate a new external service, review a backend PR for structure, or ask 'where should this live?' — even if the user only says 'add an endpoint for X' or 'store Y in the DB' without mentioning architecture."
---

# Onion Architecture — DevDigest backend

One rule: **dependencies point inward.** Outer rings know inner rings; inner rings never
know outer ones. The domain does not know about HTTP, Postgres, GitHub or a concrete LLM vendor.
It describes what it needs as an interface (a *port*), and the outside plugs in an implementation
(an *adapter*).

This skill decides **placement and direction**. For how to write good code within each tool,
see the skills in the table at the end.

## The rings in this repo

```
            ┌──────────────────────────────────────────────────────────┐
            │ Presentation   modules/*/routes.ts, modules/_shared/     │
            │ Infrastructure modules/*/repository.ts, db/, adapters/*, │
            │                platform/{jobs,sse,config,…}              │
            │   ┌──────────────────────────────────────────────────┐   │
            │   │ Application   modules/*/service.ts (+ run-executor,  │
            │   │               pipeline/…) — orchestrates use cases   │
            │   │   ┌──────────────────────────────────────────┐   │   │
            │   │   │ Domain services / ports                    │   │   │
            │   │   │   vendor/shared/adapters.ts (LLMProvider,  │   │   │
            │   │   │   GitHubClient, GitClient, CodeIndex, …),  │   │   │
            │   │   │   modules/*/helpers.ts, constants.ts       │   │   │
            │   │   │   ┌──────────────────────────────────┐     │   │   │
            │   │   │   │ Domain model                     │     │   │   │
            │   │   │   │  vendor/shared/contracts (Zod),  │     │   │   │
            │   │   │   │  reviewer-core/src (pure engine) │     │   │   │
            │   │   │   └──────────────────────────────────┘     │   │   │
            │   │   └──────────────────────────────────────────┘   │   │
            │   └──────────────────────────────────────────────────┘   │
            └──────────────────────────────────────────────────────────┘
   Composition root: platform/container.ts  (the only place that knows everything)
```

Full import matrix and edge cases → [references/rings.md](references/rings.md).

## Seven rules

1. **Domain is pure.** `vendor/shared/contracts` and `reviewer-core` import only `zod` and
   themselves: no Fastify, Drizzle, SDKs, `fs`, `child_process` or `process.env`. The engine's only
   side effect is an injected `LLMProvider`.
2. **Services depend on ports, not tools.** `service.ts` builds its **own** repository from
   `container.db` (the existing convention: `new AgentsRepository(container.db)`), gets every
   other dependency from `container.*`, and never imports `drizzle-orm`, `src/db/*`, `src/adapters/*` or `fastify`. It throws
   `AppError` subclasses and never touches `reply`.
3. **Routes are thin.** They parse input with Zod (type provider), call **their own** service, and
   return a contract DTO. They contain no queries, repositories or business `if`s.
4. **Repositories own Drizzle.** Each one is the only place that knows tables, `eq/and`, and
   transactions. It returns contract DTOs (or plain row types that stay in the module), never
   `PgTable`/query builders. `db/rows.ts` types do not cross into services.
5. **Every external system is behind a port.** New integration: interface in
   `vendor/shared/adapters.ts` (**both** vendored copies, server and client), implementation in
   `src/adapters/<name>/`, a mock next to it, and wiring in `platform/container.ts` with an
   `overrides` slot for tests.
6. **Parse at the edges, trust inside.** Zod runs where data enters: HTTP body/params/query,
   LLM output, GitHub/API responses, env/secrets, JSON files. Inside the core, TS types are enough;
   don't re-parse.
7. **Modules don't reach into each other.** Cross-module access goes through `container.*`
   (`agentsRepo`, `reviewRepo`, `repoIntel`), and a new facade gets a port-style type. Shared
   pure code moves inward (contracts, reviewer-core). It does not move sideways.

## Where does it go: decide in order

1. **Data shape exchanged with the client or engine?** → Zod schema in `vendor/shared/contracts`
   (both copies).
2. **Pure review/grounding/prompt logic, no I/O?** → `reviewer-core/src`.
3. **Pure rule/mapping for one module?** → `modules/<m>/helpers.ts` (values → `constants.ts`).
4. **Talks to Postgres?** → `modules/<m>/repository.ts` (or `repository/` folder when it grows).
5. **Talks to anything else outside the process?** → port + `src/adapters/<name>/`.
6. **Orchestrates steps of a use case?** → `modules/<m>/service.ts`.
7. **HTTP shape / status / auth context?** → `modules/<m>/routes.ts`.
8. **Process-wide infra (queue, SSE bus, config, logger)?** → `src/platform/`, reached via the container.

## Workflow

1. Put each new file in a ring using the list above. If you can't place it, it is probably doing
   two jobs, so split it.
2. Write inside-out: contract → helper/engine → port → repository/adapter → service → route →
   container wiring → `modules/index.ts` line.
3. Run the check: `.claude/skills/onion-architecture/scripts/check.sh`
   - it fails only on **new** violations; old ones are baselined in
     `server/.onion-known-violations.json`;
   - `--all` shows the baseline; `--baseline` rewrites it (only after an intentional cleanup that
     *removes* violations, never to silence a new one).
4. If you touch a file that is already in the baseline, mention the violation in your reply. Fix
   it only if it's in scope or the user asks.

Playbooks for common tasks (new module, new endpoint, new adapter, moving a query out of a
route) → [references/playbooks.md](references/playbooks.md).

## Per-tool practices

| Tool | Reference |
|---|---|
| Fastify (routes, plugins, errors, encapsulation) | [references/fastify.md](references/fastify.md) |
| Drizzle + Postgres (repositories, transactions, row mapping) | [references/drizzle.md](references/drizzle.md) |
| Zod (contracts, boundary parsing, LLM output) | [references/zod-boundaries.md](references/zod-boundaries.md) |
| Ports & adapters, DI container, testing | [references/ports-adapters.md](references/ports-adapters.md) |
| Sources and further reading | [references/sources.md](references/sources.md) |

## What we deliberately do NOT do (YAGNI)

- No DI framework (Awilix, tsyringe). `platform/container.ts` plus constructor args is enough.
- No generic `BaseRepository<T>`, Unit of Work or entity classes on top of Zod contracts.
- No `domain/ application/ infrastructure/` folder rename. The rings map onto the existing
  `modules/<m>/{routes,service,repository}` layout.
- No interface for a repository until a second implementation or a test fake actually needs one.

## Related skills

`fastify-best-practices` · `drizzle-orm-patterns` · `postgresql-table-design` · `zod` ·
`typescript-expert` · `security` (trust boundaries) · `engineering-insights` (record what you learn
in `server/INSIGHTS.md`).
