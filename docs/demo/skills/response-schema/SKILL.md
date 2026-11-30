---
name: response-schema
description: Flag changes to the shape of API responses (types, required/nullable fields, enums, formats, envelopes) that break clients reading them.
type: rubric
---

Clients PARSE responses, so the safe direction is the opposite of requests:
a response may only ADD fields or make guarantees STRONGER; it must not remove,
retype, or weaken them. Check every changed response schema, serializer, DTO, or
handler return value (Zod `.parse` on output, OpenAPI `responses`, TS return types,
`reply.send(...)` objects, GraphQL output types).

Report a finding when a response:
1. Drops or renames a field that was returned before (including in only one branch,
   e.g. the error path or an empty-list case).
2. Weakens a field: required → optional, non-null → nullable, always-present →
   sometimes absent. A field changed from "absent" to `null` (or back) also counts:
   `"x" in obj` and `obj.x === null` checks differ.
3. Changes a type or representation: number → string (ids, money), integer → float,
   ISO date → epoch, object → array, single value → list, boolean → string enum.
4. Adds a value to an enum the client is likely to `switch` on exhaustively (status,
   type, kind). Report it as a risk (medium) unless the docs say the enum is open
   and clients must handle unknown values.
5. Changes the envelope: wrapping data in `{ data: ... }`, removing pagination
   metadata, changing the error body format, changing the content type.
6. Diverges from its declared schema: the handler returns a field the schema does
   not declare, or the schema promises a field the handler can omit.

Do NOT report: a new optional field, an optional field made required (a stronger
guarantee), a nullable field made non-null, new fields inside an object that clients
treat as open.

For each finding cite the file:line of the schema or serializer change, show the
old vs new JSON a client receives, and name the client code that breaks
(`res.total.toFixed()`, exhaustive `switch`, strict decoder). Suggest the compatible
fix: keep the old field next to the new one, keep the type and add a new field for
the new representation, or version the response.

Example — BAD (report it):
```ts
// before: { id: number, amount: number, paidAt: string }
// after
return { id: String(order.id), amount: order.amountCents, paidAt: order.paidAt ?? null };
```
`id` changed number → string, `amount` changed units (dollars → cents),
`paidAt` became nullable. Three response-schema breaks.

Example — GOOD (do not report):
```ts
return {
  id: order.id,                 // unchanged
  amount: order.amount,         // unchanged
  paidAt: order.paidAt,         // unchanged
  amountCents: order.amountCents, // new field, additive
};
```
