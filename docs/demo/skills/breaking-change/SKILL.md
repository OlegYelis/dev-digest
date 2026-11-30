---
name: breaking-change
description: Flag every change in the diff that removes or tightens a public API contract, so an existing client stops working without changing its code.
type: rubric
---

A change is BREAKING when a client written against the previous version fails or gets
a different meaning without touching its code (wire OR semantic compatibility).
Public contract = HTTP routes, request/response schemas (Zod, OpenAPI, JSON Schema,
DTO types), GraphQL/proto schemas, exported SDK/library functions and types, event
payloads, status and error codes.

Report a finding for each of these in the diff:
1. Removed or renamed: endpoint, HTTP method, path segment, query/path/header param,
   request or response field, enum value, exported function/type, event type.
2. Tightened request: a new REQUIRED param/field/header, an optional field made
   required, narrower validation (shorter max length, smaller range, stricter
   regex/format), an enum value no longer accepted, a new auth scope required.
3. Changed type or shape: `string` → `number`, scalar → object/array, id format,
   date format, units (seconds → ms), field moved into/out of a nested object.
4. Changed semantics with the same shape: a new default value, different sort order,
   pagination limit or cursor format, a changed status code for the same outcome
   (200 → 201, 404 → 400), different error code/body, an idempotent call that now
   has side effects.
5. Changed route matching: a stricter content-type, a trailing slash, case
   sensitivity, a new redirect.

NOT breaking (do not report): a new endpoint, a new OPTIONAL request field with a
default that keeps old behavior, a new response field, loosened validation, new
documentation, internal/private code that is not exposed.

For each finding:
- cite the file:line of the contract change (schema/route/type), not its callers;
- say what an existing client sends or reads and how it now fails;
- suggest the compatible path: keep the old field/route and add the new one, make
  the new input optional with a default, or ship it under a new major version
  (see `deprecation-policy` and `semver-discipline`).

Severity: removal/rename/type change of a contract used by external clients → high;
semantic change → medium; contract marked internal or beta → low.

Example — BAD (breaking, report it):
```ts
// before
const CreateUser = z.object({ email: z.string(), name: z.string().optional() });
// after: `name` is now required and `email` was renamed
const CreateUser = z.object({ emailAddress: z.string(), name: z.string() });
```
Old clients send `{ "email": "a@b.c" }` → 400. Two breaking changes.

Example — GOOD (additive, do not report):
```ts
const CreateUser = z.object({
  email: z.string(),
  name: z.string().optional(),
  locale: z.string().default('en'), // new, optional, old behavior kept
});
```
