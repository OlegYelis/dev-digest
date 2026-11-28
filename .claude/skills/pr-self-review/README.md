# pr-self-review

**Version:** 1.0.0 · **Status:** local skill (not synced from `skills-lock.json`) · **Scope:** whole repo, local changes only

Reviews your local changes **before** they reach GitHub, using the repo's own skills as reviewers,
and blocks `git push` / `gh pr create` / `gh pr merge` from Claude while a CRITICAL finding is open.

## Focus

- What is reviewed: everything that differs from `merge-base(HEAD, origin/main)`: commits on the
  branch, staged, unstaged and untracked files.
- Who reviews it: each file goes only to the skills that understand it (table below), one agent per
  skill (per chunk of ≤ 15 files / ≤ 1500 changed lines).
- What blocks: any **verified** CRITICAL finding or a failed deterministic check.

**Out of scope:** reviewing an already open PR (`/code-review`), CI, typecheck and tests (CI runs those:
`.github/workflows/*`), fixing code (the skill reports; fixes come after and need a new run).

## Use cases

- `/pr-self-review` by hand before opening a PR.
- `/pr-self-review --only fe` / `--only be` / `--skill security` while working: fast, partial, never unblocks the gate.
- Automatically: Claude tries `git push` or `gh pr create`, the gate blocks it, Claude runs the review.

## Which skills review what

| Side | Skill | Files |
|---|---|---|
| FE | `frontend-ui-architecture` | `client/src/**/*.{ts,tsx}` (except `vendor/`) |
| FE | `react-best-practices` | `client/src/**/*.tsx` (except `vendor/`, tests) |
| FE | `next-best-practices` | `client/src/app/**/{page,layout,loading,error,not-found,template,default,route}.tsx`, `client/next.config.mjs` |
| FE | `react-testing-library` | `client/**/*.test.tsx`, `client/src/test/**`, `client/vitest.config.ts` |
| BE | `onion-architecture` (+ `check.sh`) | `server/src/**/*.ts`, `reviewer-core/src/**/*.ts` |
| BE | `fastify-best-practices` | `server/src/modules/*/routes.ts`, `server/src/modules/{_shared/**,index.ts}`, `server/src/{app,server}.ts` |
| BE | `drizzle-orm-patterns` | `server/src/db/**` (except migrations), `server/src/modules/*/repository{.ts,/**}` |
| BE | `postgresql-table-design` | `server/src/db/schema{.ts,/**}` |
| Both | `security` | non-test `{server,client,reviewer-core}/src/**`, `package.json`, `.env.example` |
| Both | `typescript-expert` | all `*.ts/tsx` in `server/ client/ reviewer-core/ e2e/`, `tsconfig*.json` |
| Both | `zod` | `vendor/shared/contracts/**` and any `.ts` file that imports `zod` |
| — | not reviewers | `mermaid-diagram`, `engineering-insights`, `pr-self-review` |

Never routed: `*.md`, `server/clones/**`, `server/src/db/migrations/**`, lock files.
Every other unmatched file is listed as **unrouted** in the report, so gaps in coverage are visible.
A skill folder that is neither routed nor excluded is reported too: add it to `ROUTES` or `EXCLUDED_SKILLS`.

**Deterministic checks** (no LLM, a failure is CRITICAL):

- `onion-architecture/scripts/check.sh`: when BE files changed (new dependency-cruiser violations only).
- Vendored shared drift: a file changed in `server/src/vendor/shared` but not in `client/src/vendor/shared`, or the other way round.
- Secret files in the diff: `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.p12`.

## How the gate works

1. `collect` hashes the diff (`git diff --binary <base>` + untracked file contents) and stores the
   plan in `.git/pr-self-review/pending.json` (inside `.git`, so never committed; per worktree).
2. `record` re-hashes; if anything changed during the review it refuses. It writes `last.json` with
   a verdict it computes itself (`PASS` / `FAIL` / `PARTIAL`).
3. `gate.mjs` (PreToolUse hook in `.claude/settings.json`, matcher `Bash|mcp__.*github.*`) runs on
   `git push`, `gh pr create`, `gh pr merge` and GitHub MCP write tools. It allows them only when
   `last.json` is a `PASS` for the current hash. `git commit` after a review keeps the hash
   (same content diff), so commit → push works without re-running.

## Related skills: what's different

| Skill | Relationship |
|---|---|
| `/code-review` | Reviews an existing diff/PR for bugs; generic, not routed by repo skills, no gate |
| `/ship`, `/steward` | After the PR exists: CI and comments. `/ship` opens the PR, so it passes through this gate |
| All reviewer skills above | Provide the rules; this skill only routes files to them and merges the results |

## Design decisions

- **Static routing table in code**, not derived from skill descriptions per run: deterministic, tested
  (`self-review.test.mjs`), and new skills are detected instead of silently ignored.
- **The script decides the verdict**, not the model: the model only lists criticals; failed checks are
  added by the script; partial runs can't produce PASS.
- **Every CRITICAL is verified** by a separate skeptic agent: a false block costs more trust than a missed warning.
- **The gate only governs Claude.** Pushing from your own terminal is not blocked. To block that too,
  add a git `pre-push` hook that pipes `{"tool_name":"Bash","tool_input":{"command":"git push"}}`
  into `gate.mjs`. Left out until someone wants it.
- **Fail closed**: if the gate can't compute the diff (no `origin/main`/`main`, broken git), it blocks
  with a reason. Override the base with `PR_SELF_REVIEW_BASE=<ref>`.
- **No override flag**, as requested: the way through is to fix the CRITICAL or prove it false (the verifier).
- **No evals**, like the other local skills; the scripts are covered by `node:test`.

## Known limits

- LLM review is not deterministic: two runs can differ on WARNING/SUGGESTION; CRITICAL is kept narrow to limit that.
- Large diffs fan out to many agents (≈ 20 for ~70 changed client files) and cost accordingly; use `--only` while iterating.
- The Bash matcher is a regex over the command string: a push hidden inside a script file is not seen,
  and the words appearing inside a quoted argument (e.g. an `echo` of test JSON) are blocked too. The
  false positive only blocks, it never lets a push through; pass such text via a file instead.

## Sources

- Claude Code docs: [Skills](https://code.claude.com/docs/en/skills), [Hooks: PreToolUse, exit code 2](https://code.claude.com/docs/en/hooks), [Subagents](https://code.claude.com/docs/en/sub-agents).
- Git: [`git merge-base`](https://git-scm.com/docs/git-merge-base), [`git diff`](https://git-scm.com/docs/git-diff), [`git ls-files --others --exclude-standard`](https://git-scm.com/docs/git-ls-files), [githooks: pre-push](https://git-scm.com/docs/githooks#_pre_push).
- Repo: `Severity` contract in `server/src/vendor/shared/contracts/findings.ts`; vendored-shared and
  migrations rules in the root `AGENTS.md`; the guard-hook pattern from `engineering-insights/scripts/guard-insights.mjs`;
  `onion-architecture/scripts/check.sh`.

## Changelog

- **1.0.0** (2026-11-28): first version. `collect`/`record` script with routing table and deterministic
  checks, PreToolUse gate, reviewer/verifier prompts, `node:test` suite.
