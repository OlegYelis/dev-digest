---
name: frontend-ui-architecture
version: "1.0.0"
description: "Frontend UI architecture and code organization for the DevDigest web client (client/, Next.js App Router + React Query): where components, constants, helpers, utils, styles, hooks, types and business logic live, how to split a component into files, import direction, and when to promote code from a route to src/components or src/lib. Use this skill whenever you add a page, route, component, hook, constant or helper in client/, move or split a file there, decide 'where should this live?', review a client PR for structure, or refactor a fat component — even if the user only says 'add X to the PR page' or 'clean this up' without mentioning architecture."
---

# Frontend UI architecture — DevDigest client

This skill answers one question for `client/`: **where does this code live, and in what shape?**
It covers placement and boundaries. How to write good React/Next.js code is owned by other
skills (table below).

When unsure, find the closest existing folder and mirror it — consistency with the neighbours
beats a "better" structure that only one folder uses.

## Six principles

1. **Colocate by default.** Code lives next to its narrowest consumer: a constant used by one
   component sits in that component's folder, not in a global `constants/`. Things that change
   together stay together.
2. **Promote on the second consumer, not before.** Move code up (route → `src/components` /
   `src/lib` → `@devdigest/shared`) only when a real second user appears. "Might be reused" is how
   `utils/` becomes a junk drawer; duplication is cheaper than the wrong abstraction.
3. **Dependencies point one way:** `app/<route> → components → lib → vendor`. Never upward, never
   across routes. If code needs to import "up", it is in the wrong layer.
4. **Server state lives in `src/lib/hooks`.** Components never call `fetch`/`api`; query keys,
   invalidation and polling stay next to their query.
5. **Contracts are shared, never copied.** Request/response types come from `@devdigest/shared`
   (types only on the client); a contract change edits both vendored copies.
6. **Components compose; logic lives beside them.** JSX + wiring in `Name.tsx`; pure logic in
   `helpers.ts`; values in `constants.ts`; stateful behaviour in hooks; authoritative business
   rules on the server.

## Where does it go — 5 steps

Ask in order; stop at the first "yes".

1. **User-visible string?** → `client/messages/en/<area>.json` via next-intl.
2. **API call, query key, cache invalidation, server data?** → a hook in
   `src/lib/hooks/<domain>.ts` built on `src/lib/api.ts`.
3. **Contract type?** → import it (`import type`) from `@devdigest/shared` / `src/lib/types.ts`.
   Missing → add to `server/src/vendor/shared` **and** `client/src/vendor/shared`.
4. **Base UI primitive (button, badge, modal, skeleton)?** → `@devdigest/ui` first; build new only
   if nothing close exists.
5. **Anything else** → the folder of the component that uses it, in the file that matches what it
   is (component, constants, helpers, styles, hook, child). Then apply the promotion ladder as
   consumers appear.

Details for step 5: file kinds and the promotion ladder in [folder-structure.md](folder-structure.md),
splitting and logic layers in [component-organization.md](component-organization.md).

## The map

```
client/src/
├── app/<route>/                 routing; page.tsx + route-local files
│   ├── page.tsx                 thin: params, hooks, loading/error, composition
│   ├── constants.ts / helpers.ts / styles.ts   shared by components of THIS route (optional)
│   └── _components/<PascalName>/               UI used only by this route
├── components/<kebab-name>/     UI used by 2+ routes
├── lib/
│   ├── api.ts                   the only HTTP client (Fastify API on :3001)
│   ├── hooks/<domain>.ts        all server state (React Query)
│   ├── types.ts                 contract type re-exports
│   └── <name>.ts                app-wide pure utilities; providers/contexts
└── vendor/ui, vendor/shared     @devdigest/ui kit, @devdigest/shared contracts
```

## Boundaries with neighbouring skills

| Question | Owner |
|---|---|
| Where does this file/function/constant go? How is a component split into files? Which layer owns this logic? | **this skill** |
| How to write the component/hook well: purity, effects, state shape, memoization, anti-patterns | `react-best-practices` |
| App Router mechanics: RSC vs `"use client"`, `layout`/`loading`/`error`, caching, route handlers, images/fonts | `next-best-practices` |
| How to write the colocated `*.test.tsx` | `react-testing-library` |
| Typing and schema design | `typescript-expert`, `zod` |

If a rule you're about to apply is about *how* code behaves rather than *where* it lives, check
the owner skill instead of improvising here.

## Navigation

| Read | When |
|---|---|
| [folder-structure.md](folder-structure.md) | Choosing a folder or file; naming; constants vs helpers vs utils; promoting code; considering a restructure (flat/type/feature/FSD) |
| [component-organization.md](component-organization.md) | Splitting a fat component; deciding component vs hook vs helper; where business logic goes |
| [nextjs-organization.md](nextjs-organization.md) | Adding a route; `_components`, route groups, `src/`; thin `page.tsx`; why there are no Server Actions here |

## Before you finish

- [ ] Each new file sits in the folder of its narrowest consumer.
- [ ] No `fetch`/`api` in components; new queries/mutations in `src/lib/hooks/<domain>.ts`.
- [ ] No hand-written contract types; `@devdigest/shared` imported with `import type`.
- [ ] Strings in `messages/en`; magic values in `constants.ts`; pure logic in `helpers.ts`, tested if it branches.
- [ ] Imports follow `app → components → lib → vendor`; no cross-route `_components` imports.
- [ ] Component folders expose an `index.ts`; no new aggregate barrels.
- [ ] `page.tsx` stays a thin composition.
