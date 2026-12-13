# PR lookup — server

Resolve `owner/name` + PR number to DevDigest ids, so an external client (the
devdigest-mcp server) can call the id-based endpoints. Read-only: the endpoint
never calls GitHub and never imports a repo or PR.

## Endpoint (`src/modules/pulls/`)
- `GET /pulls/lookup?repo=owner/name&number=N` returns a `PullLookup` `{repo_id, pr_id, number, title, head_sha}`.
- Query is validated by Zod in the route: `repo` matches `^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$` (max 200), `number` is a positive integer (`z.coerce`). Invalid input returns 422 `validation_error`.
- The repo is matched case-insensitively on `lower(full_name)`; the PR on `(repo_id, number)`. Both are scoped to the caller's workspace.
- Missing repo returns 404 `repo_not_found`; missing PR returns 404 `pull_not_found`. The messages tell the user to import the repo / sync PRs in the DevDigest UI.
- Unlike `GET /repos/:id/pulls`, nothing is synced or written, even if GitHub would list the PR.
- `/pulls/lookup` is a static segment, so it is not captured by `/pulls/:id`.

## Layers
`routes.ts` (query schema, `getContext`) → `PullsService.lookup` (`AppError` 404s) → `PullsRepository` (Drizzle). `container.github()` is never used.

## Tests
- `test/pull-lookup.it.test.ts` covers found, case-insensitive match, repo 404, PR 404, and a mock GitHub client that lists the PR while lookup still returns 404.
- `test/routes-smoke.test.ts` covers 422 on a bad `repo` / `number` (no DB).
