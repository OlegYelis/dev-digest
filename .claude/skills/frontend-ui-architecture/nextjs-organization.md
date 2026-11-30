# Next.js organization (App Router)

How the App Router's file system is used for *organization* in DevDigest. For rendering and
data-fetching mechanics (RSC, `"use client"` rules, caching, `loading`/`error` semantics) see
`next-best-practices`.

## Contents
- [`app/` is for routing](#app-is-for-routing)
- [Colocation and `_private` folders](#colocation-and-private-folders)
- [Route groups](#route-groups)
- [`src/` and project-level folders](#src-and-project-level-folders)
- [Thin `page.tsx`](#thin-pagetsx)
- [Where data and mutations go — and why no Server Actions](#data-and-mutations)
- [Feature-driven layout with App Router](#feature-driven-layout)
- [Adding a route — checklist](#adding-a-route)

## `app/` is for routing

Every folder under `app/` is a URL segment; only `page.tsx` (or `route.ts`) makes it public.
DevDigest routes today: `/`, `/onboarding`, `/agents`, `/agents/[id]`, `/settings/[section]`,
`/repos/[repoId]/pulls`, `/repos/[repoId]/pulls/[number]`.

A route folder contains `page.tsx`, optional route-level `constants.ts`/`helpers.ts`/`styles.ts`,
and `_components/`. Nothing app-wide lives under `app/`.

## Colocation and `_private` folders

Files next to `page.tsx` are safe to colocate — they don't become routes. The underscore prefix
(`_components/`) marks a folder as private: Next.js ignores it and its subfolders for routing.
DevDigest uses `_components/` consistently for route-local UI, including nested
`_components/` inside a component for its private children.

Don't put routable-looking names (`page.tsx`, `layout.tsx`, `route.ts`) inside `_components`.

## Route groups

`(group)` folders organize routes without changing the URL — e.g. `app/(workspace)/repos/...`
and `app/(auth)/login` with different layouts. DevDigest has none yet; introduce one only when
two sets of routes need different layouts, not for tidiness.

## `src/` and project-level folders

DevDigest uses `client/src/` with `app/` inside it; the `@/*` alias maps to `src/*`. Project
code that isn't a route lives beside `app/`, not inside it: `src/components`, `src/lib`,
`src/i18n`, `src/vendor`, `src/test`. Translation files are outside `src/` in `client/messages/`.

## Thin `page.tsx`

A page should: read params/search params, call `lib/hooks`, handle loading/error/not-found, and
compose `_components`. Derived values go to `helpers.ts`; multi-hook orchestration goes to a hook;
each tab/section is its own component.

URL-worthy UI state (tab, filters) is read from search params in the page and passed down — the
PR detail page's `?tab=` is the pattern.

Several existing pages are fat; write new pages thin and don't refactor old ones unasked.

## Data and mutations

DevDigest's backend is a separate Fastify API. On the client:

- reads and writes go through React Query hooks in `src/lib/hooks/<domain>.ts` on `src/lib/api.ts`;
- pages and most components are Client Components (`"use client"`) because they use those hooks;
- providers (React Query client, theme, toast, active repo) live in `src/lib/*` and are mounted
  once from the root layout.

**No Server Actions, Route Handlers or Next-side data access layer for business logic.** They
would create a second backend next to Fastify with its own auth, validation and contracts. In a
Next-as-backend app they'd live in `features/<domain>/actions.ts` or `app/<route>/actions.ts`
with `"use server"`, and a DAL in `src/lib/server/` guarded by `server-only` — that is background,
not something to add here. If a Next-side endpoint is genuinely needed (a BFF concern like hiding
a token or reshaping a third-party response), raise it with the user as an architecture decision.

If server prefetching of React Query data is ever adopted, the pattern is: prefetch in a Server
Component → `HydrationBoundary` → the same `lib/hooks` hook in the client component. The hook
stays the single owner of the query key.

## Feature-driven layout

If the app grows into feature folders (see the end of folder-structure.md), the App Router stays
thin: `app/<route>/page.tsx` imports from `features/<domain>` and composes; route-local
`_components` keep only glue that belongs to that one screen. Features never import from `app/`.

## Adding a route

- [ ] `app/<segment>/page.tsx`, thin; `"use client"` only if it calls hooks.
- [ ] Route-local UI in `app/<segment>/_components/<PascalName>/`.
- [ ] Data hooks in `src/lib/hooks/<domain>.ts` (new domain file if needed).
- [ ] Strings in `messages/en/<area>.json`.
- [ ] Reuse `@devdigest/ui` and `src/components` (e.g. `app-shell`, `page-shell`) for chrome.
- [ ] Navigation entry/shortcut wired through `components/app-shell` if the route is top-level.
