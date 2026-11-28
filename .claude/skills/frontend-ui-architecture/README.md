# frontend-ui-architecture

**Version:** 1.0.0 · **Status:** local skill (not synced from `skills-lock.json`) · **Scope:** `client/` only

UI architecture and code organization for the DevDigest web client (Next.js 15 App Router,
React 19, TanStack Query 5). The skill answers **"where does this code go, and in what shape?"**

## Focus

Placement and boundaries, and nothing else:

- folder layout of `client/src` (routes, `_components`, `src/components`, `src/lib`, vendored kits);
- anatomy of a component folder (`Name.tsx`, `index.ts`, `constants.ts`, `helpers.ts`, `styles.ts`,
  `hooks/`, nested `_components/`, colocated test);
- how to split a fat component into files, and in what order;
- where constants, helpers, styles, hooks, types, strings and business logic live;
- the four business-logic layers (server → `lib/hooks` → helpers → components);
- import direction (`app → components → lib → vendor`), public surfaces, barrels, `@/` alias;
- the promotion ladder (component → route → `src/components` / `src/lib` → `@devdigest/shared`);
- when and how to grow into a feature-first layout or Feature-Sliced Design (`folder-structure.md`);
- Next.js App Router organization: `_private` folders, route groups, `src/`, thin pages (`nextjs-organization.md`).

**Out of scope, on purpose:** how to write good React (purity, effects, memoization), Next.js
mechanics (RSC, file conventions, caching), performance, testing technique, styling/design tokens.
Other skills own those; see below.

## Use cases

The skill is meant to trigger when the agent:

- adds a page, route, component, hook, constant or helper in `client/`;
- has to decide "where should this live?" or "should this be shared?";
- splits or refactors a fat component or a fat `page.tsx`;
- reviews a client PR for structure (wrong layer, cross-route imports, raw `fetch`, duplicated contracts);
- is asked whether/how to restructure the client.

## Related skills — what's different

| Skill | Answers | Relationship |
|---|---|---|
| **frontend-ui-architecture** (this) | *Where* code lives in `client/`, how it is split into files, which layer owns which logic | DevDigest-specific; assumes the repo's conventions |
| `react-best-practices` | *How* to write components and hooks: purity, effects, state shape, anti-patterns, performance | Generic React. This skill links to it instead of repeating rules like "max 200 lines" |
| `next-best-practices` | App Router mechanics: RSC boundaries, `"use client"`, file conventions, data patterns, route handlers, images/fonts | Generic Next.js. This skill only states the repo decision "no Next-side backend; data via Fastify + React Query" |
| `react-testing-library` | How to write the colocated `*.test.tsx` | This skill only says where tests go |
| `typescript-expert`, `zod` | Typing and contract schemas | This skill only says contracts come from `@devdigest/shared` |

## Files (progressive disclosure)

```
frontend-ui-architecture/
├── SKILL.md                   core, always loaded on trigger: 6 principles, 5-step "where does it go",
│                              boundary table with neighbouring skills, navigation, checklist
├── folder-structure.md        strategies (flat / by type / colocation / feature / FSD), colocation,
│                              component folder anatomy, naming, constants vs helpers vs utils,
│                              promotion ladder, imports & barrels, reference folders, growth path
├── component-organization.md  splitting by single responsibility, composition, extracting hooks,
│                              business-logic layers, fat-component walkthrough, worked decisions
├── nextjs-organization.md     App Router: app/ for routing, colocation, _private folders, route groups,
│                              src/, thin page.tsx, where data/mutations go (no Server Actions/DAL here)
└── README.md                  this file — for humans, not loaded by the agent
```

The agent reads `SKILL.md` first and opens a topic file only when the task needs it.

## Design decisions

- **DevDigest-only**, not a portable guide: rules name real paths so the agent doesn't have to
  translate generic advice. Generic sources are listed below for the "why".
- **Default model: route colocation → promote on second consumer**, with feature-first and FSD
  described as the growth path, not the default (Next.js colocation docs, Kent C. Dodds, AHA).
- **Per-component `index.ts` yes, aggregate barrels no** — reconciles Josh Comeau's folder `index`
  with TkDodo's "stop using barrel files".
- **No Next.js server layer** for business logic — the backend is Fastify; Server Actions / DAL
  sources are kept below as background for a future BFF decision.
- **Describe, don't enforce retroactively** — known deviations (fat pages, deep relative imports)
  are listed so new code doesn't copy them, and old code isn't refactored as a side effect.
- **No evals** — like the other skills in this repo; verified by reading against the codebase.
  Add `evals/` later if the skill starts misfiring.

## Sources

Collected during research on 2026-11-28; full annotated list with key takeaways:
[`docs/research/react-frontend-architecture-sources.md`](../../../docs/research/react-frontend-architecture-sources.md).
`P` = primary (official docs / the author of the approach), `S` = secondary.

### Folder structure
- P — [Bulletproof React: Project Structure](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md) (mirror: [doorahmie/bulletproof-react](https://github.com/doorahmie/bulletproof-react/blob/master/docs/project-structure.md))
- P — [Feature-Sliced Design](https://feature-sliced.design/) · [docs repo](https://docsearch.algolia.com/mcp/docs/repo/feature-sliced/documentation)
- P — [Steiger (FSD linter)](https://docsearch.algolia.com/mcp/docs/repo/feature-sliced/steiger)
- P — [Robin Wieruch: React Folder Structure](https://robinwieruch.de/react-folder-structure)
- P — [Josh Comeau: Delightful React File/Directory Structure](https://www.joshwcomeau.com/react/file-structure/)
- P — [Next.js: Project Structure and Organization](https://nextjs.org/docs/app/getting-started/project-structure)
- P — [Legacy React docs: File Structure FAQ](https://legacy.reactjs.org/docs/faq-structure.html)
- P — [Kent C. Dodds: Colocation](https://kentcdodds.com/blog/colocation)
- P — [Addy Osmani, Learning JavaScript Design Patterns, ch. 14: Application Structure for React](https://www.oreilly.com/library/view/learning-javascript-design/9781098139865/ch14.html)
- S — [Profy.dev: Screaming Architecture — evolution of a React folder structure](https://dev.to/profydev/screaming-architecture-evolution-of-a-react-folder-structure-4g25)

### Splitting components
- P — [react.dev: Thinking in React](https://react.dev/learn/thinking-in-react)
- P — [react.dev: Keeping Components Pure](https://react.dev/learn/keeping-components-pure)
- P — [Dan Abramov: Presentational and Container Components (2019 update)](https://medium.com/@dan_abramov/7ca2f9a7c7d0)
- P — [patterns.dev: Container/Presentational](https://www.patterns.dev/react/presentational-container-pattern) · [Hooks pattern](https://www.patterns.dev/react/hooks-pattern) · [Compound pattern](https://www.patterns.dev/react/compound-pattern)
- P — [Airbnb React/JSX Style Guide](https://github.com/airbnb/javascript/tree/master/react)
- P — [Vercel agent-skills (react-best-practices, composition-patterns)](https://github.com/vercel-labs/agent-skills)

### Constants, helpers, utils, barrels
- P — [Kent C. Dodds: AHA Programming](https://kentcdodds.com/blog/aha-programming)
- P — [TkDodo: Please Stop Using Barrel Files](https://tkdodo.eu/blog/please-stop-using-barrel-files)
- P — [Biome: noBarrelFile](https://biomejs.dev/linter/rules/noBarrelFile)
- P — [Alex Kondov: Tao of React](https://alexkondov.com/tao-of-react/)

### Business logic
- P — [martinfowler.com: Modularizing React Applications with Established UI Patterns](https://martinfowler.com/articles/modularizing-react-apps.html)
- P — [react.dev: Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks)
- P — [react.dev: You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
- P — [Next.js: Data Security / Data Access Layer](https://nextjs.org/docs/app/guides/data-security)
- P — [Next.js blog: How to Think About Security in Next.js](https://nextjs.org/blog/security-nextjs-server-components-actions)

### State and data
- P — [react.dev: Choosing the State Structure](https://react.dev/learn/choosing-the-state-structure)
- P — [Kent C. Dodds: State Colocation will make your React app faster](https://kentcdodds.com/blog/state-colocation-will-make-your-react-app-faster)
- P — [Kent C. Dodds: Application State Management with React](https://kentcdodds.com/blog/application-state-management-with-react)
- P — [Kent C. Dodds × Tanner Linsley: UI state vs server state](https://kentcdodds.com/chats/03/12/tanner-linsley-separates-ui-state-and-server-state)
- P — [TkDodo: Effective React Query Keys](https://tkdodo.eu/blog/effective-react-query-keys)
- P — [TkDodo: The Query Options API](https://tkdodo.eu/blog/the-query-options-api)

### Enforcing boundaries
- P — [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries)

### Next.js App Router architecture
- P — [Next.js: Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages)
- P — [Next.js: Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)
- P — [Next.js: The Server and Client Boundary](https://nextjs.org/docs/app/guides/server-and-client-boundary)
- P — [Next.js: Composition Patterns](https://nextjs.org/docs/app/building-your-application/rendering/composition-patterns)
- P — [Next.js: Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) · [Data Fetching Patterns (v14)](https://nextjs.org/docs/14/app/building-your-application/data-fetching/patterns)
- P — [Next.js: Server Actions](https://nextjs.org/docs/app/api-reference/functions/server-actions)
- P — [Next.js: Backend for Frontend](https://nextjs.org/docs/app/guides/backend-for-frontend)
- P — [Next.js blog: Building APIs with Next.js](https://nextjs.org/blog/building-apis-with-nextjs)
- P — [TanStack Query: Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr)
- P — [Next.js: TanStack Query guide](https://nextjs.org/docs/app/guides/client-side-data-fetching/tanstack-query)
- P — [Dan Abramov: The Two Reacts](https://overreacted.io/the-two-reacts/) · [What Does "use client" Do?](https://overreacted.io/what-does-use-client-do/) · [How Imports Work in RSC](https://overreacted.io/how-imports-work-in-rsc/)
- P — [Josh Comeau: Making Sense of React Server Components](https://www.joshwcomeau.com/react/server-components/)
- P — [Robin Wieruch: Feature-based React Architecture](https://www.robinwieruch.de/react-feature-architecture/)
- P — [Vercel Academy: Client/Server Boundaries](https://vercel.com/academy/nextjs-foundations/client-server-boundaries)
- S — [MakerKit: Server Actions vs Route Handlers](https://makerkit.dev/blog/tutorials/server-actions-vs-route-handlers)

### Grounded in this repo
- `client/AGENTS.md` (map + conventions), `client/INSIGHTS.md`, and the reference folders listed in
  `folder-structure.md`.

## Changelog

- **1.0.0** — 2026-11-28 — first version: SKILL.md core + folder-structure, component-organization
  and nextjs-organization topic files; README with scope, related skills and all research sources.
