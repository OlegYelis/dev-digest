# Playbooks

Work **inside-out** in each one. Finish by running `scripts/check.sh`.

## New module `modules/<m>/`

1. Contracts: Zod schemas for the module's DTOs in `vendor/shared/contracts/<m>.ts`, in **both**
   copies, re-exported from `index.ts`.
2. Table(s) in `src/db/schema/**` → `pnpm db:generate` → `pnpm db:migrate`.
3. `repository.ts`: Drizzle queries, workspace-scoped, intention-revealing methods.
4. `helpers.ts` (row → DTO mappers, pure rules) and `constants.ts`.
5. `service.ts`: `constructor(private container: Container) { this.repo = new MRepository(container.db) }`.
   Use cases only, throwing `AppError` subclasses.
6. `routes.ts`: default-export plugin, Zod request/response schemas, one service call per handler.
7. One line in `modules/index.ts`.
8. Tests: `service.test.ts` (fakes), `repository.it.test.ts` (testcontainers).

## New endpoint on an existing module

Route schema → service method → (repository method if new data) → contract change if the response
shape changes. If the handler needs data from another module, use `container.*`, and add a getter
there if needed.

## New external integration (Slack, Jira, another LLM vendor, …)

1. Port interface in `vendor/shared/adapters.ts` (both copies) using contract types only.
2. `src/adapters/<capability>/<vendor>.ts` implements it. SDK, retries, error mapping and response
   parsing all go here.
3. A mock in `src/adapters/mocks.ts`.
4. Container: lazy getter typed as the port, plus an `overrides` slot. Credentials come via
   `SecretsProvider`.
5. The service uses `this.container.<port>`. reviewer-core gets it as an injected argument if the
   engine needs it.

## Moving a query out of a route (fixing a baseline violation)

1. Cut the Drizzle code from `routes.ts` into a named method on the module's repository.
2. Add a service method that calls it (plus any `if`s that were in the handler).
3. The route calls the service. Remove the `drizzle-orm` and `db/schema` imports.
4. `scripts/check.sh --all` to confirm it's gone → `scripts/check.sh --baseline` to shrink the
   baseline → commit the baseline together with the fix.

## Review checklist for a backend PR

- [ ] `scripts/check.sh` passes (no new violations, baseline not grown).
- [ ] No vendor SDK type or Drizzle row in a contract, port, service signature or route response.
- [ ] Every new input is parsed once, at its edge.
- [ ] New adapter has a port, a mock and a container override.
- [ ] Contract changes are in both vendored copies.
