# `@devdigest/web` — the studio (Next.js 15)

The DevDigest UI: import repos, browse pull requests, run and read AI reviews,
and author agents. App Router + React Server/Client components, data via
**TanStack Query** hooks over the Fastify API. (This is the starter surface;
later milestones add the Skills, Memory, Eval, Blast/Brief, multi-agent, CI, and
dashboard screens.)

- **Stack:** Next.js 15 (App Router), React 19, TanStack Query, `next-intl`
  (messages in `messages/<locale>/*.json`), `recharts`, `mermaid`,
  `react-markdown`. UI primitives are vendored under `src/vendor/ui`
  (`@devdigest/ui`) and shared Zod contracts under `src/vendor/shared`
  (`@devdigest/shared`).
- **API base:** `NEXT_PUBLIC_API_BASE` (default `http://localhost:3001`), used by
  `src/lib/api.ts`. Every data hook lives in `src/lib/hooks/*`.
- **Run:** `pnpm dev` (`:3000`). **Test:** `pnpm test` (vitest + jsdom, fetch
  mocked — no API needed). **Typecheck:** `pnpm typecheck`.

## UI route map

Routes (`src/app/**/page.tsx`) and the API surface each leans on (via
`src/lib/hooks/*` → `src/lib/api.ts`):

```mermaid
flowchart TD
  ROOT["/"] -->|"useRepos → GET /repos"| PULLS["/repos/:repoId/pulls<br/>PR list"]
  ONB["/onboarding<br/>add repo"] -->|"POST /repos"| API[("Fastify API")]
  PULLS --> PR["/pulls/:number<br/>review detail<br/>(overview · diff · findings)"]

  PULLS --> CTX["/repos/:repoId/context<br/>Project Context (docs list · preview · local edit)"]
  PULLS --> ONBT["/repos/:repoId/onboarding<br/>Onboarding Tour (five sections · Generate/Regenerate)"]
  AGENTS["/agents"] --> AGENT["/agents/:id<br/>editor (config)"]
  EVAL["/eval<br/>workspace eval dashboard"] --> EVALA["/eval/:agentId<br/>trend · recent runs · compare"]
  SETTINGS["/settings/:section<br/>API keys · models"]

  PULLS -->|"GET /repos/:id/pulls · /repos/:id/index-state"| API
  PR -->|"GET /pulls/:id · /pulls/:id/blast · /pulls/:id/history · /reviews · /pulls/:id/comments<br/>POST /pulls/:id/review · /findings/:id/(accept|dismiss)"| API
  CTX -->|"GET /repos/:id/context<br/>POST /repos/:id/context/reindex<br/>GET|PUT|DELETE /repos/:id/context/doc"| API
  ONBT -->|"GET /repos/:id/onboarding<br/>POST /repos/:id/onboarding/generate"| API
  AGENTS -->|"/agents · /agents/:id · /agents/:id/context (GET|PUT)"| API
  SKILLS["/skills/:id<br/>editor (Context tab)"] -->|"/skills/:id/context (GET|PUT)"| API
  EVAL -->|"GET /eval/dashboard · POST /eval-runs/run-all"| API
  EVALA -->|"GET /eval/dashboard/agents/:id?days= · GET /eval-runs/:id · /eval-cases · POST /agents/:id/eval-runs"| API
  SETTINGS -->|"/settings · /providers"| API
```

Cross-cutting chrome lives in `src/components/app-shell` (nav, breadcrumbs,
`g`-then-key shortcuts). Pages are thin; feature logic sits in colocated
`_components/<Name>/` folders, each with its own `*.test.tsx`.

## Testing

Component/interaction tests (`*.test.tsx`) run under vitest + jsdom with `fetch`
mocked, so they need neither the API nor a browser. The real browser journeys
(client + API + seeded DB) are covered by the deterministic agent-browser suite
in [`../e2e`](../e2e/README.md) and the `e2e-web.yml` workflow. See
[`../TESTING.md`](../TESTING.md).
