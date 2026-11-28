# Drizzle + Postgres: the persistence adapter

A repository is the **only** place in a module that knows tables exist. Everything inward speaks
in contract types from `@devdigest/shared` (or plain input interfaces declared in the
repository, such as `InsertAgent`).

## Rules

- ✅ `drizzle-orm` operators, `src/db/schema.ts`, `src/db/client.ts` (`Db`) and `db/rows.ts`
  are imported only in `modules/<m>/repository.ts` or `repository/**`, `src/db/**` and `platform/`
  infra.
- ✅ Repository methods are **intention-revealing** (`listEnabled(workspaceId)`,
  `snapshotVersion(row, n)`) and not generic (`find(where)`). Don't hand query builders to callers.
- ✅ **Workspace scoping lives in the repository.** Every query takes `workspaceId` and filters on
  it, so a service can't forget.
- ✅ Map rows → DTOs at the edge of the repository, or in the module's `helpers.ts`
  (`toAgentDto`). Services receive DTOs. The current code also returns `AgentRow` to the service
  and maps there, which is acceptable only while the row type stays inside the module. Never pass
  a row to `routes.ts`, to another module, or to reviewer-core.
- ✅ **Transactions stay inside one repository method.** If a use case must write atomically
  across tables, add a repository method that opens `db.transaction(async (tx) => …)` and does all
  the writes. Don't pass `tx` through the service.
- ✅ Upserts and conflict handling (`onConflictDoUpdate`) and pgvector queries are repository
  concerns.
- ❌ Service imports `type AgentRow` from `db/rows.ts`, or `schema.ts` for a column enum. Re-declare
  the enum as a Zod contract and let the schema use it, not the other way round.
- ❌ `container.db.select(...)` in a service, helper or route.
- ❌ Business rules in SQL-building code. Example: "an agent is reviewable if enabled AND has a
  model" belongs in a helper or the service. The repository just filters by the columns it's told.

## Cross-module data

Need agents inside `reviews`? Use `container.agentsRepo`. Don't import
`modules/agents/repository.ts`. If you add a new shared repository, expose it as a lazy getter on
the container (see `agentsRepo`, `reviewRepo`) and document why it's shared.

## Schema and migrations

- Table definitions live in `src/db/schema/**`. Migrations come **only** from `pnpm db:generate`
  (drizzle-kit). Never hand-edit `src/db/migrations/**`.
- A new column used by the API also needs a contract field in **both** `vendor/shared` copies.

## Testing

- Repositories: `*.it.test.ts` against real Postgres via testcontainers. Don't mock Drizzle.
- Services: unit tests with a fake repository object of the same shape. No Docker.

See also: `drizzle-orm-patterns` and `postgresql-table-design` skills.
