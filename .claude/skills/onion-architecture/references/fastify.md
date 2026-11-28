# Fastify: the presentation ring

Fastify is a **delivery mechanism**. Everything it gives you (`request`, `reply`, hooks,
decorators, plugins) stays in `routes.ts`, `_shared/` and `app.ts`. Nothing below a route knows
it's running behind HTTP. That way the same service can run from a job, a CLI or a test.

## A route does exactly four things

```ts
// modules/agents/routes.ts
app.post('/agents', { schema: { body: CreateAgentBody } }, async (req) => {
  const { workspaceId } = await getContext(app.container, req); // 1. auth/context
  const body = req.body;                                     // 2. already parsed by Zod type provider
  const agent = await service.create(workspaceId, body);   // 3. one service call
  return agent;                                              // 4. contract DTO out
});
```

- ✅ Request schemas (`body`, `params`, `querystring`) are Zod objects, using
  `fastify-type-provider-zod`. Reuse `_shared/schemas.ts` (`IdParams`) and contract enums from
  `@devdigest/shared`.
- ✅ Declare a `response` schema for anything the client depends on. It acts as the output
  boundary: it strips fields you didn't mean to leak (row internals, secrets).
- ✅ Instantiate the module's service once per plugin (`const service = new XService(app.container)`)
  and not per request.
- ❌ `import { eq } from 'drizzle-orm'`, `import * as t from '../../db/schema.js'`, `app.container.db`
  in a route. Move the query to the repository and the decision to the service.
  (Baseline offenders: `pulls`, `polling`, `settings`, `workspace` routes.)
- ❌ Business `if`s in the handler, for example "if agent disabled then …". The service owns that.
- ❌ Calling another module's service or repository from a route. Use `container.*`.

## Errors

- The service throws `NotFoundError`, `ValidationError`, `ExternalServiceError` or `ConfigError`
  (all from `platform/errors.ts`). The global error handler maps them to HTTP. Never write
  `reply.status(404).send(...)` by hand (repo convention).
- Adapters translate vendor errors (Octokit `RequestError`, OpenAI `APIError`) into
  `ExternalServiceError` **inside the adapter**, so the core never sees a vendor error type.
- ZodError is matched by shape, because zod can be loaded twice. Don't `instanceof ZodError`.

## Plugins and encapsulation

- Each module is one Fastify plugin registered statically in `modules/index.ts` (no autoload, on
  purpose). A new module adds one line there.
- Use plugin encapsulation for **cross-cutting HTTP concerns** (CORS, helmet, rate limit,
  local-only guard), not as a DI system for business objects. Business wiring stays in
  `platform/container.ts`.
- The only app decoration for wiring is `app.decorate('container', container)` (in `app.ts`).
  Don't decorate individual services or repositories; build them from `app.container`.

## SSE / streaming

Routes subscribe to `RunBus` (`platform/sse.ts`) and forward events. The service or run-executor
publishes **domain events** (run started, finding produced) to the bus port. It never writes to
the socket.

See also: `fastify-best-practices` skill for hooks, serialization and logging.
