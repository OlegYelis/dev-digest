# PR history ("Prior PRs touching these files") — server

`GET /pulls/:id/history` returns the existing `PrHistory` contract: merged PRs that changed the same files as this PR,
read from GitHub (nothing is stored, no migration). Plan: `docs/plans/prior-prs.md`.

## Requirements
- R2 Merged PRs that touched the same files; R3 data comes through the `GitHubClient` port (`pullsTouchingPaths`).
- R4 The response is `PrHistory.parse`d in the service. R8 States: empty, no token, GitHub failure.

## Decisions
- H1 One GraphQL call: `repository.object(expression: <base ref>) { ... on Commit { pN: history(path: $pN, first: 10) { nodes { associatedPullRequests(first: 3) {...} } } } }`; paths are only GraphQL variables (`$p0..$pN`), never in the query text.
- H2 Limits in `modules/history/constants.ts`: top 20 files of `pr_files` by `additions+deletions` desc then path; 10 commits per file; 3 PRs per commit; max 5 PRs in the answer. Only `mergedAt != null` and `number != this PR`; sorted `merged_at` desc then number desc.
- H3 No server cache; the client caches (React Query).
- H4 No token → `AppError('github_not_configured', …, 503)`; any GitHub/network/parse failure → `log.warn` + `ExternalServiceError('Could not load prior PRs from GitHub')` 502 (raw message never returned).
- H5 `notes` = deterministic English ``Touched `a`, `b`, `c` and N more.`` (max 3 paths).
- H6 No MCP tool. H10 `merged_at` is the full ISO string; ghost author → `'unknown'`.

## Failure modes
- FM1 non-uuid `:id` → 422. FM2 unknown PR / other workspace → 404 `Pull request not found`.
- FM3 no `pr_files` → 200 `{history: []}`, GitHub not called, no token needed.
- FM4 no token → 503 `github_not_configured`. FM5 GitHub error → 502 `external_service_error` (after the adapter's retry/timeout).
- FM6 malformed GraphQL data → adapter throws → FM5. FM7 base ref gone (`object` null) → `{}` → empty history.
- FM8 file absent in base → alias has no nodes → no contribution. FM9 >20 files → 20 sent, truncation not reported.
- FM10 null author → `'unknown'`. FM11 paths/titles are attacker text → variables only; client renders safely.

## Layers
`routes.ts` → `HistoryService.get(ws, prId, log)` (structural logger `{warn}`) → `HistoryRepository` (`findPull` joins `repos`, scoped by workspace; `topChangedPaths`) + pure `helpers.ts` (`toPrHistory`, `overlapNote`).
Adapter: `adapters/github/octokit.ts` (`buildPathHistoryQuery`, `parsePathHistory`, `pullsTouchingPaths`).

## Tests
- `test/history-helpers.test.ts`, `test/github-path-history.test.ts` — unit.
- `test/pr-history.it.test.ts` — (a) 21 files → 20 paths, filtering, contract; (b) 503; (c) 502; (d) no files; (e) 404; (f) other workspace 404.
- `test/routes-smoke.test.ts` — 422 on `/pulls/not-a-uuid/history`.
