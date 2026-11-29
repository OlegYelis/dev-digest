---
name: deprecation-policy
description: Require that public API elements are marked deprecated, with a replacement and a sunset date, before removal - flag silent removals and incomplete deprecations.
type: convention
---

Policy: a public API element is never removed silently. It goes through
deprecate → keep working → remove:
1. Mark it deprecated in a machine-readable way, in the same PR:
   - OpenAPI: `deprecated: true` on the operation/parameter/schema property;
   - TypeScript/JS exports: a `/** @deprecated Use X instead. Removal in v3. */` tag;
   - GraphQL: `@deprecated(reason: "Use X")` (deprecated arguments must be optional);
   - HTTP responses of a deprecated endpoint: `Deprecation` header (RFC 9745) and,
     once the date is known, `Sunset` (RFC 8594) — the Sunset date must not be
     earlier than the Deprecation date; optionally `Link: <docs>; rel="deprecation"`.
2. Name the replacement (the new endpoint/field/function) and how to migrate.
3. State the timeline: the earliest removal date or the major version that removes it.
4. Keep the old element fully working during the window — same behavior, same
   response shape. Deprecation is a MINOR change; removal is a MAJOR change.
5. Remove it only in a major version AFTER the announced date, and say so in the
   CHANGELOG.

Report a finding when the diff:
- removes a public element that was never marked deprecated in an earlier version
  (silent removal, high). Cite the removed line and suggest the deprecation step;
- marks something deprecated without a replacement or without a removal timeline
  (medium);
- deprecates a REQUIRED GraphQL argument or a required request field (medium:
  clients cannot stop sending it);
- adds a `Sunset` date earlier than the `Deprecation` date, or a sunset with less
  notice than the project's stated window (medium);
- changes the behavior of a deprecated element "since nobody should use it" (medium);
- adds new callers inside the repo of an element that is already deprecated (low).

Do not report removals of elements that are documented as internal, experimental or
beta, or that were deprecated earlier with an expired sunset date — check the
CHANGELOG or `@deprecated` notes before flagging.

Example — BAD (silent removal, report it):
```diff
-export function formatPrice(cents: number): string { ... }
+export function formatMoney(m: Money): string { ... }
```

Example — GOOD (deprecate first, remove in the next major):
```ts
/** @deprecated Use `formatMoney` instead. Will be removed in v3.0.0 (after 2027-06-01). */
export function formatPrice(cents: number): string {
  return formatMoney({ amount: cents, currency: 'USD' });
}
export function formatMoney(m: Money): string { ... }
```
and for a deprecated HTTP endpoint:
```http
Deprecation: @1780272000
Sunset: Tue, 01 Jun 2027 00:00:00 GMT
Link: <https://api.example.com/docs/migrate-v2>; rel="deprecation"
```
