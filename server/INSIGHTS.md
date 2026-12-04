# Insights — server

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.
If Claude keeps getting it wrong anyway, promote it to `server/AGENTS.md`.

- 2026-11-22 — `db:migrate` / `db:seed` silently did nothing on Windows — the CLI-entrypoint check built `file://${argv[1]}` by hand; use `pathToFileURL(argv[1]).href`.

## What Works

## What Doesn't Work

## Codebase Patterns
- 2026-12-02 — Smart diff lives in the `reviews` module: `GET /pulls/:id/smart-diff` reads only `pr_files` + reviews (no GitHub/LLM). `classifyFile` is route-independent in `smart-diff/classify.ts` (L08 can reuse it from run-executor); role order + first-match regexes are in `reviews/constants.ts` (boilerplate → tests → wiring → docs → core, so `e2e/README.md` is tests and `.claude/**/SKILL.md` is wiring); latest-per-agent is re-implemented in `smart-diff/build.ts` next to `pulls/routes.ts` and the client `latestAgentFindings` — keep the three in sync (src/modules/reviews/smart-diff/).
- 2026-12-01 — PR intent lives in the `reviews` module (IntentService); the review run reuses `pr_intent` when `head_sha` matches and never fails on a classifier error (logs "Intent unavailable — …" and reviews without the scope filter) — `stale` is computed on read, not stored (src/modules/reviews/intent.ts, run-executor.ts › resolveIntent).
- 2026-11-29 — the API Contract skills are seeded from `docs/demo/skills/<name>/SKILL.md` via `parseSkillMarkdown`, not inlined — edit the SKILL.md, then `pnpm db:seed` (only inserts missing names, never updates); seed fails if `docs/` is absent (src/db/seed.ts › API_CONTRACT_SKILLS).
- 2026-11-29 — A module needing a new external I/O (e.g. HTTP download) can't import `src/adapters/**` (onion `application-no-infra`) — put it in `src/adapters/<x>/`, expose a `container.<getter>` with a `ContainerOverrides` field so it.tests inject a canned response (src/platform/container.ts › fetchUrl)
- 2026-11-29 — Skill injection flags are computed on read, not stored — `toSkillDto` calls `scanForInjection`, so improving the rules re-flags old skills with no migration; the run executor re-scans and skips flagged skills even if enabled (src/modules/skills/helpers.ts › toSkillDto, src/modules/reviews/run-executor.ts › loadSkills)
- 2026-11-29 — In a `JobRunner` job that calls an LLM, record failures yourself instead of rethrowing — JobRunner retries a thrown handler twice (paying for the same model calls again) and `withTimeout` only rejects while the first attempt keeps running. Give each model call a `timeoutMs` so they all fit inside the 120s job timeout (src/modules/conventions/service.ts › runJob)
- 2026-11-29 — Resolve a feature's model with `container.featureModel(ws, id)`, not by importing `modules/settings/feature-models.ts` — the onion check fails a module importing another module's file (`no-cross-module-internals`), and only `platform/container.ts` may reference modules. This leaves one known type-only `no-circular` warning (feature-models ↔ container) (src/platform/container.ts › featureModel)
- 2026-11-29 — To test code that reads clone files, write fixtures to a `mkdtemp` dir and set `repos.clonePath` to it — `readContainedFile` reads real disk through `realpath`, so `MockGitClient.files` doesn't reach it (test/conventions.it.test.ts)
- 2026-11-28 — An agent's skills are ONE ordered list: unchecking sets `agent_skills.enabled=false` instead of deleting the row (deleting lost the position, so the skill jumped to the bottom — user-reported vs design); every "is it used" query must filter `agent_skills.enabled` AND `skills.enabled` (executor, Used-by, pull_rate denominator) (src/modules/agents/repository.ts › setSkills, src/modules/skills/repository.ts).
- 2026-11-28 — `RunEventKind` allows only `info|tool|result|error`, and the persisted `trace.log` keeps only `{t, kind, msg}` — event `data` reaches SSE/stdout but is dropped from the saved trace, so anything a user must see later goes in `msg` (the skills line is `info` "Skills: a, b (~N tokens)") (src/modules/reviews/run-executor.ts › loadSkills).
- 2026-11-28 — Skill stats attribute findings by co-occurrence via `agent_run_skills` (written before the LLM call); `pull_rate`'s denominator must add runs-with-skill of agents no longer linked, else it exceeds 1 after an unlink (src/modules/skills/repository.ts › counters).
- 2026-11-28 — `reviews.it.test.ts` "run all enabled agents" hits the REAL OpenRouter for every seeded agent (seed uses provider openrouter, only `openai` is mocked, and `platform/config.ts` loads `.env`) — each seeded agent adds a paid call (test/reviews.it.test.ts).
- 2026-11-24 — SUPERSEDES 2026-11-23 "PR-list per-severity counts" entry — count only each agent's LATEST review (key `prId:agentId ?? reviewId`, taken from the newest-first reviews query the score already runs), else every re-run adds the same findings again (src/modules/pulls/routes.ts › findings_by_severity).
- 2026-11-23 — PR-list per-severity counts = `count(*)` over findings ⨝ reviews (`kind='review'`) `GROUP BY pr_id, severity`, folded into `{CRITICAL,WARNING,SUGGESTION}`; the starter had deliberately removed this breakdown, so the UI's Findings column needed this server field (src/modules/pulls/routes.ts › findings_by_severity).
- 2026-11-22 — SUPERSEDES 2026-11-22 "latest review leftJoin" entry — PR-list COST is the TOTAL over all agent runs (user decision), computed as `sum(agent_runs.cost_usd) GROUP BY pr_id`; the leftJoin pattern still applies if you ever need data of the latest review's run (src/modules/pulls/routes.ts › GET /repos/:id/pulls).
- 2026-11-22 — Run cost already exists upstream: reviewer-core returns `outcome.costUsd` (OpenRouter `usage.cost` or price-book estimate, null if any chunk unpriced); the server only has to persist it — don't add a second pricing path (src/modules/reviews/run-executor.ts › runOne, agent_runs.cost_usd).
- 2026-11-22 — To attach run data to "the latest review" use `leftJoin(agentRuns, agentRuns.id = reviews.runId)` — `reviews.run_id` has no FK, so it must be a left join and may be null (src/modules/pulls/routes.ts › GET /repos/:id/pulls).
- 2026-11-22 — New fields on `RunStats` must be `.nullish()` — traces are stored as one jsonb doc, so rows written before the field existed lack it and would fail parsing (src/vendor/shared/contracts/trace.ts › RunStats).

## Tool & Library Notes
- 2026-12-01 — drizzle-kit 0.45 generates `check()` constraints (`CHECK … in ('high','low')`, `jsonb_typeof(...)='array'`) from the pgTable extra-config callback, so `pnpm db:generate` needs no hand-written SQL for them (src/db/schema/reviews.ts › prIntent).
- 2026-11-29 — `git worktree add -b demo/x <wt> origin/main` sets the new branch's upstream to `main`, so a plain `git push` (or IDE push) from it updates remote `main` — create demo branches with `--no-track`, or `git branch --unset-upstream` before pushing.
- 2026-11-28 — `pnpm add <anything>` re-resolves peers (e.g. drizzle-orm gained `supports-color`), which renames its `.pnpm/drizzle-orm@…` dir and makes the onion baseline's 5 known violations show as NEW — diff the normalized from→to/rule sets, and only if identical run `check.sh --baseline` (server/.onion-known-violations.json).
- 2026-11-28 — fflate `unzipSync` with a `filter` reads only the central directory for skipped entries and allocates exactly `originalSize` for kept ones, so checking `f.originalSize` in the filter is the zip-bomb guard (src/modules/skills/import.ts › extractSkillFromZip).
- 2026-11-28 — dependency-cruiser resolves pnpm deps to `node_modules/.pnpm/<pkg>@<ver>_…/node_modules/<pkg>/…`, so package rules must match the unanchored substring `node_modules/<pkg>/`, not `^node_modules/<pkg>` — reviewer-core is cruised as `../reviewer-core/src` from server/ through tsconfig paths (.claude/skills/onion-architecture/scripts/onion.depcruise.cjs › INFRA_PKGS)
- 2026-11-24 — pnpm `supportedArchitectures` REPLACES the host platform, it doesn't add to it — always list `current` (`os: [current, win32, linux]`, same for cpu/libc), else other platforms (e.g. macOS arm64) lose their native esbuild/rollup binaries (server/pnpm-workspace.yaml).
- 2026-11-24 — The repo sits on an NTFS drive shared by Windows and Linux (dual-boot), so one `node_modules` serves both OSes — `supportedArchitectures: os [win32, linux]` in pnpm-workspace.yaml makes pnpm install native binaries (esbuild, rollup, ripgrep, ast-grep) for both; without it Linux crashes on win32-only binaries. Install pnpm 11 first (`npm i -g pnpm@11`) (server/pnpm-workspace.yaml).
- 2026-11-24 — `scripts/*.sh` came out CRLF from the Windows checkout, so bash on Linux failed with `$'\r'` — `.gitattributes` `*.sh text eol=lf` forces LF; Git Bash runs LF scripts fine (.gitattributes).

## Recurring Errors & Fixes
- 2026-12-01 — it-tests can't see pino records: `buildApp` runs with `logger: false` (logLevel silent) and has no logger seam; services log via the `req.log` the route passes in, so swap `req.log` for a capturing object in an `app.addHook('onRequest', …)` registered after `buildApp` (test/intent.it.test.ts › two-call logging).
- 2026-12-01 — it-tests reading a run's trace right after `waitForPrRuns` flaked (`prompt_assembly` undefined): `agent_runs` flips to `done` just before `run_traces` is saved — poll the trace endpoint (test/intent.it.test.ts › runAgent).
- 2026-11-29 — web shows "Cannot reach the DevDigest engine at :3001" while `tsx watch` is still running — the API crashed while the tree was on a branch without some modules (e.g. `main` has no `skills`), and tsx watch only restarts on a change to a watched file; `touch server/src/server.ts` (or restart dev.sh) after switching back.
- 2026-11-29 — Zod route-schema failures (e.g. `z.string().url()`) return 422 `validation_error`, not 400; only service-thrown `AppError(..., 400)` gives 400 — assert accordingly in it.tests (test/skills.it.test.ts › import by URL)
- 2026-11-23 — `pathToFileURL(process.argv[1])` fails `pnpm typecheck` (noUncheckedIndexedAccess → `string | undefined`) — write `pathToFileURL(process.argv[1] ?? "")` (src/db/migrate.ts, src/db/seed.ts › CLI entrypoint).
- 2026-11-22 — Unit suite has 8 baseline failures on Windows (git-adapter-safety, indexer-pipeline, contained-read: POSIX path assumptions) — verified identical with changes stashed; not a regression signal (test/*.test.ts).

## Session Notes

## Open Questions
