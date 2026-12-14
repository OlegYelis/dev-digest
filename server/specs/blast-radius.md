# Blast radius — server

`GET /pulls/:id/blast` returns the PR's impact map (changed symbols → callers → endpoints/crons)
as a `BlastRadius`. It only reads the repo-intel index through `container.repoIntel.getBlastRadius`;
nothing is parsed or indexed on the request. Same body is served to the web card and the MCP tool `get_blast_radius`.

## Endpoint (`src/modules/blast/`)
- `:id` is a uuid (`IdParams`); a non-uuid returns 422 `validation_error`.
- Unknown PR or a PR of another workspace returns 404 `Pull request not found`.
- Changed files = `pr_files.path` of the PR (empty list is allowed; the facade then answers degraded `no_data`).
- The service validates the mapped result with `BlastRadius.parse` before returning (a failure is a mapping bug → 500).
- The route writes one log line: `blast radius read from repo-intel index` with `{prId, repoId, files, symbols, callers, degraded, reason}`.

## Layers
`routes.ts` → `BlastService.get` (`NotFoundError`, facade call, parse) → `BlastRepository` (`findPull` scoped by workspace, `changedPaths`)
+ pure `helpers.ts › toBlastRadius`. The facade result type is derived from `Container` (nothing imported from `modules/repo-intel`).

## Mapping rules (`toBlastRadius`)
- R1/R10 Symbols in `downstream` follow the first appearance in `r.callers` (the facade sorts them by rank DESC). Only symbols with at least one caller get a row.
- D1 Full index: a caller's `endpoints`/`crons` = `factsByFile[file].endpoints/crons ?? []` (a cron is tied to the caller whose file declares it); a symbol's `endpoints_affected`/`crons_affected` = sorted unique union over its kept callers' files. `impactedEndpoints` is ignored.
- D2 `stats = {symbols: changedSymbols.length, callers: kept callers, endpoints/crons: unique union over downstream}`. Degraded: `endpoints = impactedEndpoints.length`, `crons = 0`.
- D3/B Degraded: per-symbol arrays are empty, callers carry no `endpoints`/`crons`; `degraded: true` and `reason` (default `no_data`) are set.
- D6 `summary` is English and deterministic: `"2 changed symbols, 14 callers, 3 endpoints, 1 cron"` (+ `" (index degraded: <reason>)"`).

- C `index_sha`: the service calls `container.repoIntel.getIndexState(repoId)` next to `getBlastRadius` (facade unchanged) and passes `lastIndexedSha` to `toBlastRadius(r, indexSha?)`. It is set only for a non-degraded result with a non-empty sha. Clients should build `file:line` links from `index_sha ?? head_sha`: the line numbers come from the indexed commit, which can lag the PR head (this supersedes the earlier "link to head_sha" decision).

## Known limits (owner decision A: repo-intel is unchanged)
- The facade truncates the whole caller list to 20 (not per symbol), so a low-rank symbol can vanish from `downstream` silently; it still counts in `changed_symbols`/`stats.symbols`.
- `viaSymbol` is a bare name: same-named symbols in different files merge into one row.
- Degraded path re-scans the clone with ripgrep on each request, with no cap on callers.

## Tests
- `test/blast-helpers.test.ts` — grouping/order, no-caller symbol, missing facts, degraded, empty.
- `test/blast-radius.it.test.ts` — 200 + `(repoId, paths)` + contract parse, degraded, empty `pr_files`, unknown uuid 404, other workspace 404.
- `test/routes-smoke.test.ts` — 422 on `/pulls/not-a-uuid/blast`.
