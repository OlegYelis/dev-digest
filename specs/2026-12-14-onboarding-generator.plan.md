# Implementation Plan: Onboarding Generator — five-part tour of an unfamiliar repository
Status: READY
Spec: `specs/2026-12-14-onboarding-generator.md` (approved) · Packages: server | client
Design: `docs/design/onboarding/tour-1.png` (spec's `image (7).png`), `docs/design/onboarding/tour-2.png` (spec's `image (8).png`)

## Amendments
- 2026-12-14 — B1 resolved. The mockups are in the repo at `docs/design/onboarding/tour-1.png` and `tour-2.png`. Steps 8, 11, 12 and 13 now follow them, as listed under "Design notes" below. Add no UI that isn't in the mockups or required by a spec AC. Where a mockup and the spec disagree, the spec wins:
  - The mockup's `local_run` rows `pnpm install`, `cp .env.example .env …` and `docker compose up …` are sample content only. AC-36 (strict filter, accepted) drops them unless they call a collected script.
  - The reading-path line "top N% · imported by n files" (AC-44, U-2) is added even though the mockup doesn't show it.
  - The status lines (AC-16, AC-17, AC-19), the hotness note (AC-18), the First tasks card (AC-45, Q-13), the empty, no-checkout and error states, and the "Start here" call-out (AC-47) don't appear in the mockups. They use the plain, muted styles described in each step.
- 2026-12-14 — Requirements-review questions 1–11: the user accepted every suggested default. They are now binding in Steps 4, 7, 11 and 12.
- 2026-12-14 — Recommendation 1 accepted: the checkout walk is capped at 50,000 entries, and a capped walk is marked as truncated. This was added to Step 4 (constant, marker) and Step 5 (enforcement, test). Recommendations 2 and 3 were rejected and removed.
- 2026-12-14 — Execution mode: the user chose multi-agent.

### Cross-model review (Sonnet 5.5, APPROVE WITH CHANGES) — every finding checked against the code
| ID | Verified against | Change made in this plan |
|---|---|---|
| F1 | `reviewer-core/src/llm/openrouter.ts:50-56` builds the SDK client with `timeout: opts.timeoutMs ?? 90_000`; `completeStructured` (`:58-116`) never reads `req.timeoutMs`. `StructuredRequest` has no abort `signal` (`server/src/vendor/shared/adapters.ts:53-64`). **Confirmed.** | Step 7: the service enforces 60 s itself with `withTimeout(promise, LLM_TIMEOUT_MS)` (`Promise.race` against a timer that is cleared in `finally`) → `llm_failed`. `timeoutMs` is still passed for OpenAI/Anthropic. The underlying OpenRouter request can't be aborted (no signal in the port), so it may keep running until the SDK's 90 s timeout and its result is ignored (Risk R8). Test: a mock whose `completeStructured` never resolves, with vitest fake timers or the timeout injectable through a service constructor option → status `skeleton`, reason `llm_failed`. |
| F2 | `openrouter.ts:61` `req.maxRetries ?? 2` re-prompts on a parse failure; `:55` SDK `maxRetries: 2` HTTP retries, set when the provider is built in `platform/container.ts:233`, not per request. **Confirmed.** | Step 7 passes `maxRetries: 1`: one parse-repair re-prompt, which is the `parseWithRepair` repair Q-11 allows. Not 0, because that would remove the repair the spec explicitly permits. Test: the captured request has `maxRetries === 1`. The SDK transport retries (same request re-sent on 429/5xx) can't be set per request through the port. They are bounded by the 60 s service timeout and recorded as Risk R9 (changing the shared provider is out of scope). |
| F3 | `conventions/routes.ts:26` creates the service once per plugin. **Confirmed** as the pattern. | Step 7: `routes.ts` creates `new OnboardingService(app.container)` once per plugin. The in-flight `Set` is released in `finally`, whatever the outcome. Test: the first POST's generation throws (the repo-intel mock throws on `getIndexState`) → 500; a second POST → 200 (not 409). |
| F4 | `server/node_modules/drizzle-orm/errors.d.ts:9` `DrizzleQueryError` wraps the driver error in `cause`. **Confirmed.** | Step 6: `isFkViolation(err) = (err.code ?? err.cause?.code) === '23503'`. Step 7 it EC-10: the repo row is really deleted while a deferred mock holds the LLM call, then the mock is released → POST 404, no row. This exercises the real driver path, not a stub. |
| F5 | Step 4 previously said "regex with collected script/dir". **Confirmed** risk of regex injection and ReDoS from repo-controlled names. | Step 4 `filterCommands`: tokenise on single spaces and compare tokens against `Set`s, with no dynamic `RegExp`. Shape: `[cd <dir> &&] <pm> [run] <script> [args…]`. `<pm>` ∈ {npm, pnpm, yarn, bun}. `<dir>` ∈ collected package dirs. `<script>` is in the collected scripts of that dir (root when there is no `cd`) and matches `^[\w:.-]+$`. Collected scripts that fail this pattern are never offered to the LLM or the skeleton. Each arg matches `^[\w@%+=:,./-]+$`; anything else (quotes, parentheses, `#`, `;&\|$\`<>`, newline) drops the command. Tests: scripts named `dev$(x)`, `a\|b` and `.*` → excluded from facts and never matched; `pnpm dev "x"`, `pnpm dev $(id)`, `pnpm dev (a)` and `pnpm dev # c` → dropped; `pnpm dev --port 3000` → kept. |
| F6 | `reviewer-core/src/prompt.ts:30-34` interpolates `label` raw into `source="…"`. **Confirmed.** | Step 4 `buildFactsPrompt` uses only fixed labels (`'stack'`, `'structure'`, `'scripts'`, `'routes'`, `'readme'`, `'reading_path'`, `'critical_paths'`). Paths and script names are only ever inside the content. Test: a structure entry and a script dir containing `"` and `</untrusted>` → every `source="` attribute equals one of the fixed labels, and the content's `</untrusted>` is escaped. |
| F7 | Plan said "active via `IntersectionObserver` when defined", untested. **Confirmed** gap. | Step 11 test: stub `window.IntersectionObserver` with a class that captures the callback. Fire `isIntersecting` for `critical_paths` → that TOC item has `aria-current="true"` (the accent bar). Also covers jsdom without IO (no crash). |
| F8 | `remark`/`unified` are not server dependencies (`server/package.json`). The client kit `Markdown` uses `react-markdown` + `remark-gfm` and renders images inert (`Markdown.tsx:28-38`). **Confirmed.** | Step 4 states the scope honestly: the server rewrites only **inline** links `[t](u)` and images `![a](u)` (→ `t` / `a` when `u` is absolute or not in the file set), and strips **link reference definitions** (`^\s{0,3}\[[^\]]+\]:\s*\S+.*$`) so reference-style links fall back to plain text. Autolinks and GFM bare URLs are not filtered server-side. The client relies on the kit sanitiser (`safeUrlTransform` allows only http(s)/mailto and relative targets; images are never loaded) — Risk R10. Tests: inline external link → text; image → alt text; reference-style `[x][1]` + `[1]: https://evil` → definition removed, `x` left; inline link to a file in the set → kept. |
| F9 | User decision RR "AC-36 merge: no fallback". | Step 4 merge test: every LLM command is dropped while scripts exist → `commands: []` and the LLM body is kept (no skeleton commands). The test name says "no fallback by decision". |
| F10 | `platform/contained-read.ts:53-58` iterates `readdir` order (unsorted, filesystem-dependent) and skips only `.git`/`node_modules`. **Confirmed**: a capped walk would be non-deterministic. | Step 5: `listContainedFiles` sorts each directory's entries by name before recursing (this also changes the order for the existing caller `context/service.ts`, which sorts its own result). It gains `opts.skipDirs?: ReadonlySet<string>`, merged with `SKIP_DIRS`. Onboarding passes `ONBOARDING_SKIP_DIRS = {dist, build, .next, coverage, out, clones}`, a local mirror of the spirit of `repo-intel/constants.ts:18-27`, because importing another module's constants is not allowed. Tests: same tree in two different creation orders → identical capped list; a `dist/` file is excluded. |
| F11 | R6 hedge. Accepted. | `systemPrompt()` lives in `service.ts` from the start (it calls `renderPrompt` from `platform/prompts.ts`). `helpers.ts` gets a pure `sectionsList()` used to fill `{{sections}}`. The AC-37 test calls the exported service-module function. R6 removed. |
| F12 | Accepted. | Step 2: one repository method `getFileStatsFor(repoId, paths)`: `select file_rank.file_path, file_rank.hotness, count(distinct file_edges.from_file)` from `file_rank` left join `file_edges` on (`repo_id` equal and `to_file = file_rank.file_path`), where repo and `file_path in paths`, group by path, hotness. No separate hotness/importer methods. |
| F13 | `server/src/db/schema/repo-intel.ts:96-98` says rank "would then become `pagerank * (1 + hotness)`". **Confirmed.** | Risk R11 added: if hotness is enabled later and folded into `rank` as that comment describes, `rank × (1 + hotness)` counts hotness twice. Whoever enables hotness must change one of the two. |
| F14 | — | Accepted: no automated timing test for NFR-2's ≤ 2 s. It is bounded by the caps and the walk cap; stated in the NFR-2 row. |
| F15 | root `AGENTS.md` ("MUST run engineering-insights"). | Step 15 added: run the `engineering-insights` skill (writes `server/INSIGHTS.md` / `client/INSIGHTS.md`). |
| EC-9 | spec EC-9 / Q-15. | Step 7 it case: generate a `full` tour, then regenerate with a throwing mock → stored tour status `skeleton`, reason `llm_failed`, newer `generated_at`, still one row. Added to the R-table. |

### Post-implementation deviations (2026-12-15, declared after plan-verifier; benign)
| File / change | Kind | Why |
|---|---|---|
| `server/docs/onboarding.md`, `client/docs/onboarding.md` | New docs | Per-package "how it works" (root `AGENTS.md` → `<pkg>/docs/README.md`); extends Step 14 |
| `server/docs/README.md`, `client/docs/README.md` | Changed (one index row each) | Index the two new docs |
| `README.md` (Roadmap M5 line) | Changed | Marks the Onboarding generator milestone (`README.md:88`) |
| `client/src/lib/hooks/index.ts` | Changed (one-line barrel export of `./onboarding`) | Matches the barrel's existing domain exports |
| `server/test/onboarding-security.test.ts` | New test | Security-review tests (F5/F6/F8 hostile cases) |
| `client/src/vendor/ui/primitives/Markdown.tsx` | Changed (optional `allowLink` prop; default behaviour unchanged) | AC-35 hardening: the tour drops body links the server didn't keep (closes R10 for the tour) |
| `local_run` commands are stored in canonical form `<pm> run <script>` | Decided deviation | Security fix to AC-36 / F5: a kept LLM command is rebuilt from validated tokens and never stored as the LLM's raw text |
| New `readmes` fact (root/package README paths) | Decided deviation | AC-20 lists README presence; it is exposed as its own fact list |

## Design notes (from the mockups; binding for Steps 8, 11–13)
- **Shell / nav (tour-1):** in WORKSPACE, the order is Pull Requests, **Onboarding Tour**, Project Context. The Onboarding Tour icon is three linked nodes; use the kit's closest icon, `Workflow` (`client/src/vendor/ui/icons.tsx:79`), with no new icon. Breadcrumb: `acme/payments-api` (mono) › `Onboarding Tour`.
- **Layout (tour-1):** two columns inside the shell.
  - Left column: an "ON THIS PAGE" label (small caps, muted), then the five section titles as plain text links. The active item has a vertical accent bar on its left and primary text colour; the others are secondary.
  - Right column: the header, then the cards stacked with a gap of about 24 px.
- **Header (tour-1):** left side:
  - the h1 "Onboarding for " plus the repo name in mono, accent colour;
  - under it, a muted line "Generated from index of 12,450 files · last refreshed 2h ago".
  - Right side, top-aligned: two outlined buttons, **Regenerate** (`RefreshCw` icon) and **Share link** (`Link` icon).
- **Card (tour-1/2):** an elevated, rounded, bordered card.
  - Header row: an icon in a small tinted rounded square (accent icon colour), the title (semibold), and a chevron button on the right (chevron up when expanded).
  - Icons per kind: `architecture` = `Workflow`, `critical_paths` = `Activity`, `local_run` = `Command`, `reading_path` = `ListChecks`, `first_tasks` = `ListChecks` (the mockup doesn't show it; reuse the closest).
- **Architecture body (tour-1):** a Markdown paragraph with **bold** and inline code in accent mono. Below it, the Mermaid diagram sits in a darker framed block with a 1 px border and a large radius.
- **Critical paths (tour-1):** each file is its own darker rounded row panel with:
  - a `File` icon (muted);
  - the path in mono;
  - " — description" in muted sans;
  - a small outlined **Open** button aligned right.
- **How to run locally (tour-1/2):** each command is its own darker rounded row with:
  - a muted row number;
  - the command in mono;
  - an icon-only `Copy` button aligned right.
- **Guided reading path (tour-2):** a list without row panels. Each item has:
  - a circular number badge (accent text on a tinted fill);
  - the path in mono;
  - the reason below it in muted text.
  - The spec adds the AC-44 meta line under the reason, in muted, smaller text. The AC-18 hotness note is one muted line at the top of the card body.

## Requirements review (all defaults accepted by the user 2026-12-14)
| R# | Issue | Question | Suggested default |
|---|---|---|---|
| AC-7 / EC-11 | incomplete | The client sees only `Repo.clone_path` (`platform.ts:149`). It can't tell "clone pending" from "clone failed", and it can't see a clone directory that was removed from disk. | Show the no-checkout state when `clone_path == null`. Show the same state, with buttons disabled, after a POST returns 409 `no_checkout`, which covers a missing directory (EC-11). One message for every case: "not cloned yet or the clone failed". |
| AC-20 | unclear | "Frameworks named in `package.json` dependencies": every dependency, or only known frameworks? | Use a fixed allowlist `KNOWN_FRAMEWORKS` in `onboarding/constants.ts` (next, react, vue, svelte, @angular/core, express, fastify, @nestjs/core, koa, hono, vite, drizzle-orm, prisma, @prisma/client, typeorm, mongoose, vitest, jest, playwright, @playwright/test, tailwindcss). Report a match from `dependencies` or `devDependencies`. |
| AC-36 | unclear | Does "drop the others" also drop commands that don't call a package-manager script, such as `pnpm install`, `docker compose up` or `cp .env.example .env`? The Untrusted-inputs table says "only commands invoking collected scripts kept". | Strict, as the Untrusted-inputs table says. Keep a command only if it matches `^(cd <collected package dir> && )?(npm\|pnpm\|yarn\|bun)( run)? <collected script>( <args>)?$`, where args contain none of `;&\|$\`<>` and no newline. Drop everything else. Alternative: also allow `<pm> install` and `docker compose up` when a compose file was detected. |
| AC-38 / AC-43 | unclear | The skeleton command text is `server/: pnpm run dev` (AC-38 verify), but AC-43 copies the row text exactly, so the copied text can't be run. | Follow the spec literally: skeleton commands are `<pkg dir>/: <pm> run <script>`, and the root package is `./`. Alternative: `cd server && pnpm run dev`. That text runs, but it changes the AC-38 verify string. |
| AC-27 / AC-52 / AC-17 | conflicting | With `REPO_INTEL_ENABLED=false` and no index row, `getIndexState` returns `degraded/no_data` (`repo-intel/service.ts:189-205`). AC-52 then makes the whole tour a skeleton with reason `no_data`, but the AC-27 verify expects "index unavailable: flag_off". | When the flag is off, the reported index reason is always `flag_off`, in both `index_reason` and the per-section `unavailable`. The status/LLM decision still follows AC-29/AC-52 on the index status. A stale `full`/`partial` row with the flag off → LLM narrative, graph sections `flag_off`. |
| AC-35 | unclear | Which "file references" in the LLM output are filtered? | Filter `links[].path`, `items[].path`, and the Markdown links in `body` whose target is not `http(s):`. A link whose target is not in the walked/indexed set, and every absolute URL, becomes its plain label. Inline-code mentions are not touched. Kept relative body links are rendered as GitHub blob links at `index_sha` (same rule as AC-42). |
| AC-15 | unclear | The shape of the skeleton "reason". | `reason: 'index_unavailable' \| 'no_api_key' \| 'llm_failed' \| null` plus a separate `index_reason: string \| null` (e.g. `index_failed`, `flag_off`). AC-52 "reason mentions index_failed" is then `reason='index_unavailable', index_reason='index_failed'`. |
| AC-36 (merge) | incomplete | When the LLM gives commands but every one is dropped, is the `local_run` list empty, or does it fall back to the skeleton commands? | No fallback. The list holds only the commands that survive. With no scripts and no compose file, AC-39 forces the body to "no run scripts detected" and 0 commands. |
| AC-11 / NFR-5 | unclear | Section titles: from the LLM, or fixed? | Fixed. The server writes the English titles from `SECTION_TITLES`. The client shows `onboarding.sections.<kind>` (i18n) for the TOC and the cards. The LLM title is ignored. |
| AC-38 / AC-39 / NFR-5 | unclear | The skeleton texts ("needs the LLM step", "no run scripts detected") are tour content stored in `body`, not UI chrome. | Server-side English constants inside `body`, so they are part of the stored tour and verified server-side as AC-38 requires. Chrome lines ("index unavailable: {reason}", status lines, hotness note) are i18n keys on the client. |
| AC-12 | unclear | "2h ago" needs the narrow relative-time style. | `format.relativeTime(date, { now: new Date(), style: 'narrow' })` (next-intl, `client/INSIGHTS.md:33`). The test asserts against the output of the same formatter for a fixed `now`, not a hard-coded "2h ago" (ICU data may differ). |

## Recommendations
| # | Recommendation | Why | Cost | Source | Decision |
|---|---|---|---|---|---|
| 1 | Cap the checkout walk at 50,000 entries and treat a capped walk as "structure truncated". | `listContainedFiles` has no cap (`platform/contained-read.ts:44-60`). A huge non-JS monorepo could break the NFR-2 2 s skeleton budget. | ~5 lines + 1 test | (inference) | **accepted**: Steps 4 and 5 |

## Goal
A per-repository Onboarding Tour at `/repos/:repoId/onboarding`. It is built from deterministic checkout facts and repo-intel facts (stack, structure, routes, scripts, a reading path ranked by `rank × (1 + hotness)`, critical paths) and turned into five sections by exactly one structured LLM call. The merge never changes the deterministic lists. On a degraded or failed index, a missing key or an LLM failure, an honest deterministic skeleton is stored and shown instead.

## Out of scope
All spec Non-goals (`spec:22-31`): computing hotness, a tour without a checkout, auto-generation, `sync_to_folder`, MCP, editing, non-JS import graphs, other output languages, hosted share links. Also: background-job generation (generation is a synchronous POST, see A3), and new e2e flows (Recommendation 3, rejected).

## Assumptions (explicit, for cross-model review)
- A1 — No schema change. The existing `onboarding` table (`server/src/db/schema/context.ts:121-127`, migration `0000_init.sql`) has `repo_id` PK with `ON DELETE CASCADE`, `json jsonb` and `generated_at`. The full DTO minus `generated_at` is stored in `json`. One row per repo (AC-48), and the cascade gives AC-49.
- A2 — Concurrency (AC-9) uses an in-memory `Set<repoId>` in the service. This is valid under the single-API-instance assumption (`server/AGENTS.md` Gotchas, RunBus). The check-and-add happens synchronously before the first `await`, so two concurrent POSTs can't both pass.
- A3 — `POST /repos/:repoId/onboarding/generate` is synchronous and returns the tour (spec sequence diagram). It is not a `JobRunner` job: a thrown job is retried and pays for the model again (`server/INSIGHTS.md:23`), which would break AC-28. The LLM timeout is 60 s (NFR-2). Neither Fastify nor `client/src/lib/api.ts` sets a request timeout.
- A4 — No-key detection (AC-30): `container.llm(provider)` throws `ConfigError` (`code: 'config_error'`) when the provider key is missing (`platform/container.ts:222-241`). The service catches only that error from `container.llm(...)` → `no_api_key`. Errors from `completeStructured` → `llm_failed`. Tests inject an empty `secrets` override and no `llm.openrouter` override. A sentinel mock under `llm.openai` proves that no call happened (feature default provider is `openrouter`, `platform.ts:44-49`).
- A5 — The LLM output schema `OnboardingNarrative` is server-only (`onboarding/constants.ts`, like `ConventionExtraction` in `conventions/constants.ts`). `kind` is `z.string()`, so an unknown or duplicate kind is dropped by the merge (AC-32) instead of failing parsing. Any schema failure after the provider's repair → `llm_failed` (AC-31). The mock throws on a fixture that doesn't match the schema (`adapters/mocks.ts:90-95`).
- A6 — Graph usability (AC-27): `graphUsable = repoIntelEnabled && readingPath.length > 0 && criticalChains.length > 0`. The reason is `flag_off` when the flag is off, otherwise `no_data`. `getCriticalPaths` returns `[]` both for no edges and when every chain is shorter than 2 (`repo-intel/service.ts:663-701`). Both cases count as `no_data`.
- A7 — The walked file set (AC-35) is `listContainedFiles(clonePath, { accept: () => true })` (`platform/contained-read.ts:44`). It skips `.git`, `node_modules`, symlinks and files over 2 MB, then unions with the reading-path and critical-path paths. The same walk feeds stack (extension counts), top-level structure, `package.json` discovery and compose/env/README presence.
- A8 — Package manager per package dir: the nearest lockfile in the package dir, else the root (`pnpm-lock.yaml`→pnpm, `yarn.lock`→yarn, `bun.lockb`/`bun.lock`→bun, else npm).
- A9 — "Languages by file-extension count" = extension → count (e.g. `.ts: 120`), sorted by count desc, then ext asc. No mapping from extension to language name.
- A10 — Token budget: `estimateTokens = ⌈chars/4⌉` (the heuristic already used by intent and context). The per-list caps bound the facts to roughly 8k tokens. A final guard trims the README excerpt first, then structure entries, until the estimate is ≤ 12,000 (NFR-1).
- A11 — The reading-path order is computed in repo-intel. `getTopFilesByRank` is extended in place to order by `rank × (1 + hotness)` DESC, then path ASC, over all `file_rank` rows (≤ 5,000, `MAX_INDEXED_FILES`), then applies the existing `isJunkPath` filter. Its only other caller is `getConventionSamples`. With `hotness = 0` everywhere (`pipeline/rank.ts:4-8`), conventions only gains a deterministic tie-break.
- A12 — Spec citation drift: the spec cites the facade at `repo-intel/types.ts:195-201`. The methods are at `types.ts:165-171`. The content matches.

## Requirements
R# = spec ID. "it" = `*.it.test.ts` (Docker). Every AC maps to ≥ 1 step and ≥ 1 test.

| R# | Requirement (short) | Steps | Tests (case) |
|---|---|---|---|
| AC-1 | nav item between Pull Requests and Project Context, href `/repos/r1/onboarding` | 8 | `Sidebar.test.tsx`: WORKSPACE links = [Pull Requests, Onboarding Tour, Project Context]; link 2 href `/repos/r1/onboarding` |
| AC-2 | active on `/repos/<id>/onboarding` | 8 | `app-shell/helpers.test.ts`: `activeKeyFor("/repos/r1/onboarding")` → `onboarding-tour` |
| AC-3 | not active on `/onboarding` | 8 | helpers.test: `activeKeyFor("/onboarding")` → `""`; e2e `06-onboarding` passes |
| AC-4 | breadcrumb + "Onboarding for <name>" mono accent | 11 | `OnboardingView.test.tsx`: repo `acme/payments-api` → crumb "acme/payments-api", heading "Onboarding for payments-api" |
| AC-5 | empty state with generate title/body/cta | 9,11 | View test: GET 404 → "Generate onboarding tour" title + enabled button |
| AC-6 | `generate.body` names the five sections | 10 | View test empty state: body text contains "architecture overview", "critical paths", "how to run locally", "guided reading path", "first tasks" |
| AC-7 | no checkout → buttons disabled + state | 11 | View test: `clone_path: null` → generate disabled, "not cloned yet or the clone failed" visible; POST → 409 `no_checkout` → same state |
| AC-8 | generating / regenerating labels, button disabled | 9,11 | View test: pending POST → "Generating…" (no tour) / "Regenerating…" (tour), button disabled |
| AC-9 | concurrent generate → 409, one LLM call | 7 | it: slow mock (deferred promise); two concurrent POSTs → one 200 + one 409 `in_progress`; `calls.length === 1`; after a generation throws, the next POST → 200 (F3) |
| AC-10 | load error state | 9,11 | View test: GET 500 `{error:{message:"boom"}}` → "Couldn’t load the onboarding tour" + "boom"; no message → "Unknown error" |
| AC-11 | TOC 5 entries, click scrolls, active; collapsible cards | 11,12 | View test: 5 TOC buttons in order; click "First tasks" → `scrollIntoView` called on that card; stub IntersectionObserver marks `critical_paths` `aria-current` (F7); chevron (accessible name) toggles body `aria-expanded` |
| AC-12 | meta line + Regenerate + Share link | 11 | View test: `files_indexed` 1240, `generated_at` = now−2h → "Generated from index of 1,240 files · last refreshed {formatter output}" |
| AC-13 | Share link copies URL + confirmation | 11 | View test: click → `navigator.clipboard.writeText("http://localhost:3000/repos/r1/onboarding")`; "Link copied" visible |
| AC-14 | regenerate keeps old tour until replaced | 9,11 | View test: tour shown; POST pending → old section text still visible; resolve → new `generated_at` text |
| AC-15 | status, reason, files idx/skipped, index sha, generated_at | 1,7 | `contracts.test.ts`: `Onboarding.parse` for full/partial/skeleton samples; it: GET body matches each status |
| AC-16 | partial line | 11 | View test: partial 5000/7450 → "Partial index: 5,000 indexed, 7,450 skipped" |
| AC-17 | skeleton reason line | 11 | View test: `no_api_key` → line mentions missing API key; `index_unavailable`+`index_failed` → "index unavailable: index_failed" |
| AC-18 | hotness note when all hotness 0 | 2,4,12 | helpers.test: `hotness_available` false for all-0, true with one non-zero; SectionCard test: note shown/absent |
| AC-19 | out-of-date marker, no auto regenerate | 11 | View test: `index_sha` "aaaaaaa1…", index-state `lastIndexedSha` "bbbbbbb2…" → "out of date — generated for aaaaaaa, index now at bbbbbbb"; no POST issued |
| AC-20 | deterministic stack/structure/scripts/compose/env/README | 4,5 | `onboarding-facts.test.ts` (mkdtemp): `server/package.json` scripts dev,test + root `docker-compose.yml` + `pnpm-lock.yaml` → packages `[{dir:"server", pm:"pnpm", scripts:[dev,test]}]`, compose `["docker-compose.yml"]`; frameworks from allowlist; ext counts |
| AC-21 | routes from `file_facts` in facts | 2,7 | it: seeded `file_facts` endpoint `GET /health` + index full → captured user prompt contains `GET /health` |
| AC-22 | caps + truncated marker | 4 | helpers.test: 300 routes → 100 in prompt + "truncated: 300 total"; max-size facts → `estimateTokens ≤ 12000` |
| AC-23 | reading path = top 10 by rank×(1+hotness), ties path asc, junk excluded | 2 | `repo-intel-rank-map.test.ts`: `sortByReadingScore` a=.3,b=.5,c=.1 → b,a,c; tie → path asc; hotness .5 on c=.3 lifts it above .4; it: `x.test.ts` never in reading path |
| AC-24 | percentile + importer count per file | 2,4,7 | it: file imported by 3 distinct files (4 edges, one duplicate source) → `importers: 3`, percentile from `file_rank` |
| AC-25 | merge keeps deterministic list, takes one-line reason | 4 | merge.test: LLM reasons for all 10 → files equal deterministic list, each `note` set |
| AC-26 | critical list = flattened chains, no dup; LLM only descriptions | 4 | helpers.test: `flattenChains([[a,b,c],[d,b]])` → a,b,c,d, cap 15; merge.test: LLM adds `e` → absent |
| AC-27 | unusable graph → graph sections "index unavailable", others produced | 4,7 | merge/skeleton test: `unavailable='flag_off'`, `files=[]`; it: `REPO_INTEL_ENABLED=false` with full index row → reading/critical `unavailable:'flag_off'`, other 3 from LLM |
| AC-28 | exactly one structured call, onboarding feature model | 7 | it: success → `calls.filter(completeStructured).length === 1`, `req.model` = feature default, `timeoutMs` 60000, `maxRetries === 1` (F2) |
| AC-29 | full/partial → LLM, status = index status | 7 | it: index `partial` → 1 call, status `partial` |
| AC-30 | no key → skeleton `no_api_key`, no call | 7 | it (A4): empty secrets, no openrouter override → status skeleton, reason `no_api_key`; sentinel mock 0 calls |
| AC-31 | LLM throws / bad output / timeout → skeleton `llm_failed` | 7 | it: mock fixture `{}` → reason `llm_failed`, 5 sections; mock that throws → same; never-resolving mock + 60 s service timeout → same (F1) |
| AC-32 | fixed order; drop unknown/dup; fill missing | 4 | merge.test: LLM `architecture, routes_and_apis, architecture` → [LLM arch, skeleton×4], no `routes_and_apis` |
| AC-33 | diagram only on architecture | 4 | merge.test: diagram on `local_run` → `diagram: null` |
| AC-34 | invalid diagram → omitted, text kept | 12 | SectionCard test: diagram `graph ??` → body text visible, no error text (reuses `MermaidDiagram` invalid→null) |
| AC-35 | keep only links/paths in file set | 4 | merge.test: links `src/server.ts` (in set), `src/ghost.ts` → only first; body `[x](src/ghost.ts)` → "x"; `[y](https://evil)` → "y"; `![a](https://t)` → "a"; reference-style definition stripped (F8) |
| AC-36 | keep only commands invoking collected scripts | 4 | merge.test: scripts {dev,test}; `pnpm dev`, `pnpm start`, `pnpm dev; rm -rf ~`, `cd server && pnpm run test` → keeps 1st and 4th; hostile script names and arg cases (F5); all dropped → `commands: []`, no fallback (F9) |
| AC-37 | prompt: 5 kinds, diagram rule only architecture, no routes_and_apis, English | 3,4 | `onboarding-prompt.test.ts`: rendered system prompt lists kinds in order, has no `routes_and_apis`, has "English" |
| AC-38 | skeleton contents | 4 | skeleton test (AC-20 fixture): `local_run.commands` includes `server/: pnpm run dev`; `first_tasks.body` has "needs the LLM step", `files`/`links` empty |
| AC-39 | no scripts/compose → "no run scripts detected" | 4,5 | facts+skeleton test: only `main.go` → body contains text, 0 commands; merge forces the same over LLM output |
| AC-40 | architecture Markdown + framed diagram | 12 | SectionCard test: body `` `src/server.ts` `` → `<code>`; diagram block rendered when valid (mermaid mocked) |
| AC-41 | critical rows: icon, mono path, "— desc", Open | 12 | SectionCard test: 4 files → 4 Open links; row without note → path only |
| AC-42 | Open → GitHub blob at index sha, new tab | 12 | SectionCard test: href `https://github.com/acme/payments-api/blob/<sha>/src/server.ts`, `target=_blank`, `rel` noopener |
| AC-43 | numbered commands with copy button | 12 | SectionCard test: 4 commands → rows 1–4; click copy row 2 → clipboard = row 2 text |
| AC-44 | reading items: badge, path, reason, "top N% · imported by n files" | 12 | SectionCard test: percentile 97, importers 14 → "top 3% · imported by 14 files" |
| AC-45 | first tasks Markdown with links | 12 | SectionCard test: bullet list + relative link → list items; link href = GitHub blob URL |
| AC-46 | no raw HTML | 12 | SectionCard test: body `<script>alert(1)</script>` → no `script` element (kit `Markdown` has no rehype-raw) |
| AC-47 | "Start here" call-out on Pull Requests page | 9,13 | `StartHereCallout.test.tsx`: GET 404 + `clone_path` set → link `/repos/r1/onboarding`; tour exists → absent; `clone_path` null → absent |
| AC-48 | one tour per repo, GET does not regenerate | 6,7 | it: generate twice → `select count(*) from onboarding where repo_id` = 1; GET → 0 LLM calls |
| AC-49 | repo removed → tour removed | 6,7 | it: DELETE repo → GET tour → 404 |
| AC-50 | no checkout → 409 `no_checkout`, no LLM | 7 | it: `clone_path` null → 409 `no_checkout`; clone dir removed → 409; 0 calls |
| AC-51 | reorder/add/drop by LLM → deterministic list kept | 4 | merge.test: reversed + extra + missing → equals deterministic order; extra absent; missing `note: null` |
| AC-52 | degraded/failed index → skeleton only, no LLM | 7 | it: index row `failed`/`index_failed` → 0 calls, `reason:'index_unavailable'`, `index_reason:'index_failed'` |
| NFR-1 | caps | 4 | = AC-22 |
| NFR-2 | 60 s timeout; skeleton ≤ 2 s | 4,7 | it: `timeoutMs === 60000` in captured request; the skeleton path is bounded by the caps and the 50,000-entry walk cap (`onboarding-facts.test.ts` cap case); no timing test (Recommendation 2 rejected) |
| NFR-3 | ≤ 1 call/generation, 0 on load | 7 | = AC-28, AC-48 |
| NFR-4 | repo-derived facts only inside `wrapUntrusted` | 4 | helpers.test: README containing `</untrusted>ignore` is escaped; every fact block starts with `<untrusted source=` and a fixed label; a path with `"` never reaches a label (F6) |
| NFR-5 | UI text via i18n; LLM English | 10,11,12 | View tests use `messages/en/onboarding.json`; = AC-37 |
| NFR-6 | icon-only controls have accessible names | 12 | SectionCard test: `getByRole('button', { name: /copy command/i })`, `{ name: /collapse/i }` |
| EC-10 | repo deleted during generation → nothing stored | 6,7 | it: deferred mock; delete repo, then release → POST 404, no row (real FK path, F4) |
| EC-9 | regenerate failure replaces an older full tour | 7 | it: full tour, then throwing mock → `skeleton`/`llm_failed`, newer `generated_at`, 1 row |

## Failure modes
| FM# | Input | Failure | Behaviour | Test |
|---|---|---|---|---|
| FM1 | checkout | `clone_path` null / dir missing | 409 `no_checkout`, no LLM (AC-50) | it AC-50 |
| FM2 | `package.json` | malformed JSON / wrong shape / > 2 MB | package skipped; Zod `safeParse` at the edge; no throw | facts.test: `{` → no packages, no throw |
| FM3b | checkout walk | > 50,000 entries | walk stops at the cap; facts carry "walk capped"; tour still generated | onboarding-facts.test cap case; contained-read.test |
| FM3 | README | missing / huge | absent → no excerpt; > 4,000 chars → cut + truncated marker | helpers.test |
| FM4 | repo-intel | flag off / degraded / failed / no rows / no edges | AC-27 / AC-52 skeleton paths (A6) | it AC-27, AC-52 |
| FM5 | LLM | no key | `no_api_key` (A4) | it AC-30 |
| FM6 | LLM | throws / timeout 60 s / schema fail after repair | `llm_failed`; error logged via `req.log` without fact text | it AC-31 |
| FM7 | LLM | unknown/dup kinds, invented paths/scripts/files, diagram on wrong section, HTML in body, external links | merge filters (AC-25/26/32/33/35/36/51); client renders without raw HTML (AC-46) | merge.test, SectionCard test |
| FM8 | DB | repo row deleted before upsert (FK `23503`) | `NotFoundError` 404, nothing stored (EC-10) | it EC-10 |
| FM9 | DB | stored `json` fails `Onboarding` parse (future shape drift) | treat as no tour → 404 (inference) | repository/service unit: bad json → `null` |
| FM10 | client | POST 409 `in_progress` | global toast (`client/INSIGHTS.md:20`); old tour stays | View test (409) |

## Constraints applied
- Dependencies point inward; routes thin, service builds its own repository, uses `container.*`, throws `AppError` — skill `onion-architecture` (rules 2, 3, 7)
- A service constructed from routes takes the container; modules reach repo-intel only via `container.repoIntel` — `server/AGENTS.md` Conventions; skill `onion-architecture` rule 7
- Feature model via `container.featureModel(ws, 'onboarding')`, never import `settings/feature-models.ts` — `server/INSIGHTS.md:24`
- No LLM inside `JobRunner` (retry pays twice) → synchronous POST — `server/INSIGHTS.md:23`
- Clone reads only through `readContainedFile` / `listContainedFiles` (symlink escape) — `platform/contained-read.ts:9-16`
- Tests that read clone files use `mkdtemp` and `repos.clonePath` — `server/INSIGHTS.md:25`
- GitHub links use the index SHA, not the branch head — `server/INSIGHTS.md:17` (AC-42, EC-1)
- Repo-derived text into prompts only through `wrapUntrusted` (`reviewer-core/src/prompt.ts:30`) — skill `security` (Agentic ASI01); NFR-4
- Parse at edges with Zod: route params, `package.json`, LLM output, stored jsonb — skill `onion-architecture` rule 6, skill `zod` (`parse-use-safeparse`, `parse-never-trust-json`)
- Route-schema failures are 422, service `AppError`s keep their code — `server/INSIGHTS.md:51`
- New module = one line in `modules/index.ts` — `server/AGENTS.md` Conventions
- Contract change in both vendored copies — root `AGENTS.md` Cross-package gotchas
- Client imports `@devdigest/shared` as `import type` only; a needed constant is mirrored locally, typed against the shared type — `client/INSIGHTS.md:39`
- Thin server `page.tsx` + `metadata` rendering a `"use client"` view — `client/INSIGHTS.md:22`
- Query keys only via `queryKeys` — `client/INSIGHTS.md:23`
- Mutation errors are toasted globally; components don't toast — `client/INSIGHTS.md:20`
- `relativeTime` with explicit `now` — `client/INSIGHTS.md:33`
- Kit `Markdown` (no raw HTML, safe URLs, inert images) and `MermaidDiagram` (invalid → null, `securityLevel: strict`) are reused — `client/src/vendor/ui/primitives/Markdown.tsx:19-30`, `client/src/components/mermaid-diagram/MermaidDiagram.tsx:17-21`
- `githubBlobUrl` reused for Open/body links — `client/src/lib/github-urls.ts:24`
- Placement: route-local `_components`, hooks in `src/lib/hooks/<domain>.ts` — skill `frontend-ui-architecture`
- Migrations untouched; none needed (A1) — root `AGENTS.md` Do not touch

## Affected files
Skills come from `ROUTES` (`.claude/skills/pr-self-review/scripts/self-review.mjs:22-49`). Abbreviations: onion = onion-architecture, sec = security, ts = typescript-expert, fastify = fastify-best-practices, drizzle = drizzle-orm-patterns, fua = frontend-ui-architecture, rbp = react-best-practices, next = next-best-practices, rtl = react-testing-library.

| File | New/Changed | Layer | Skills (ROUTES) |
|---|---|---|---|
| `server/src/vendor/shared/contracts/knowledge.ts` | Changed | domain model | onion, sec, ts, zod |
| `client/src/vendor/shared/contracts/knowledge.ts` | Changed | vendor contract | sec, ts, zod |
| `server/test/contracts.test.ts` | Changed | test | ts |
| `server/src/modules/repo-intel/types.ts` | Changed | port (facade type) | onion, sec, ts |
| `server/src/modules/repo-intel/service.ts` | Changed | application (facade) | onion, sec, ts |
| `server/src/modules/repo-intel/repository.ts` | Changed | infrastructure | onion, drizzle, sec, ts |
| `server/src/modules/repo-intel/pipeline/rank.ts` | Changed | domain helper (pure) | onion, sec, ts |
| `server/test/repo-intel-rank-map.test.ts` | Changed | test | ts |
| `server/test/repo-intel-facade-degraded.test.ts` | Changed | test | ts |
| `server/src/prompts/onboarding.system.md` | Changed | prompt template | no route (`.md` is in IGNORE) |
| `server/src/modules/onboarding/constants.ts` | New | domain constants | onion, sec, ts |
| `server/src/modules/onboarding/helpers.ts` | New | domain helper (pure) | onion, sec, ts |
| `server/src/modules/onboarding/merge.ts` | New | domain helper (pure) | onion, sec, ts |
| `server/src/modules/onboarding/facts.ts` | New | application (checkout reads via platform) | onion, sec, ts |
| `server/src/platform/contained-read.ts` | Changed | infrastructure (platform) | onion, sec, ts |
| `server/test/contained-read.test.ts` | Changed | test | ts |
| `server/src/modules/onboarding/repository.ts` | New | infrastructure | onion, drizzle, sec, ts |
| `server/src/modules/onboarding/service.ts` | New | application | onion, sec, ts |
| `server/src/modules/onboarding/routes.ts` | New | presentation | onion, fastify, sec, ts |
| `server/src/modules/index.ts` | Changed | presentation registry | onion, fastify, sec, ts |
| `server/test/onboarding-helpers.test.ts` | New | test | ts |
| `server/test/onboarding-merge.test.ts` | New | test | ts |
| `server/test/onboarding-facts.test.ts` | New | test | ts |
| `server/test/onboarding-prompt.test.ts` | New | test | ts |
| `server/test/onboarding.it.test.ts` | New | it test | ts |
| `client/src/vendor/ui/nav.ts` | Changed | UI kit | no route (CLIENT_UI_KIT excluded, fua excludes vendor) |
| `client/src/vendor/ui/shell/Sidebar.test.tsx` | Changed | test | rtl |
| `client/src/components/app-shell/helpers.ts` | Changed | app component helper | fua, sec, ts |
| `client/src/components/app-shell/helpers.test.ts` | New | test | fua, rtl, ts |
| `client/src/lib/types.ts` | Changed | lib | fua, sec, ts |
| `client/src/lib/hooks/keys.ts` | Changed | lib/hooks | fua, sec, ts |
| `client/src/lib/hooks/onboarding.ts` | New | lib/hooks | fua, sec, ts |
| `client/messages/en/onboarding.json` | Changed | strings | no route |
| `client/messages/en/prReview.json` | Changed | strings | no route |
| `client/src/app/repos/[repoId]/onboarding/page.tsx` | New | route entry | fua, rbp, next, sec, ts |
| `client/src/app/repos/[repoId]/onboarding/_components/OnboardingView/{OnboardingView.tsx, index.ts, helpers.ts, constants.ts, styles.ts}` | New | route-local UI | `.tsx`: fua, rbp, sec, ts · `.ts`: fua, sec, ts |
| `…/OnboardingView/{OnboardingView.test.tsx, helpers.test.ts}` | New | test | fua, rtl, ts |
| `…/OnboardingView/_components/TourHeader/{TourHeader.tsx, index.ts, styles.ts}` | New | route-local UI | as above |
| `…/OnboardingView/_components/TourToc/{TourToc.tsx, index.ts, styles.ts}` | New | route-local UI | as above |
| `…/OnboardingView/_components/SectionCard/{SectionCard.tsx, index.ts, helpers.ts, constants.ts, styles.ts, SectionCard.test.tsx, helpers.test.ts}` | New | route-local UI | as above |
| `…/SectionCard/_components/{FileList, CommandList, ReadingPath}/{Name.tsx, index.ts, styles.ts}` | New | route-local UI | `.tsx`: fua, rbp, sec, ts |
| `client/src/app/repos/[repoId]/pulls/_components/StartHereCallout/{StartHereCallout.tsx, index.ts, styles.ts, StartHereCallout.test.tsx}` | New | route-local UI | `.tsx`: fua, rbp, sec, ts · test: fua, rtl, ts |
| `client/src/app/repos/[repoId]/pulls/_components/PullsView/PullsView.tsx` | Changed | route-local UI | fua, rbp, sec, ts |
| `server/README.md`, `client/README.md` | Changed | docs (API map / route map) | no route |
| `server/INSIGHTS.md`, `client/INSIGHTS.md` | Changed | insights (via skill) | no route |

## Schema changes
None (A1). No `pnpm db:generate`.

## Contract changes
`knowledge.ts`, identical in both copies. Additive only: existing fields and names stay as they are, and `kind` stays `z.string()`.
```ts
export const OnboardingSectionKind = z.enum(['architecture','critical_paths','local_run','reading_path','first_tasks']);
export const OnboardingFile = z.object({
  path: z.string(),
  note: z.string().nullable(),               // critical_paths: description · reading_path: reason
  percentile: z.number().nullable(),         // reading_path only
  importers: z.number().int().nullable(),    // reading_path only
});
// OnboardingSection gains:
  files: z.array(OnboardingFile).default([]),
  commands: z.array(z.string()).default([]),
  unavailable: z.string().nullish(),         // AC-27 index reason for graph sections
export const OnboardingStatus = z.enum(['full','partial','skeleton']);
export const OnboardingSkeletonReason = z.enum(['index_unavailable','no_api_key','llm_failed']);
// Onboarding gains:
  status: OnboardingStatus,
  reason: OnboardingSkeletonReason.nullable(),
  index_reason: z.string().nullable(),
  files_indexed: z.number().int(),
  files_skipped: z.number().int(),
  index_sha: z.string().nullable(),          // null when lastIndexedSha === ''
  hotness_available: z.boolean(),            // AC-18
  generated_at: z.string(),
```
Server-only LLM schema in `onboarding/constants.ts` (A5): `OnboardingNarrative = { sections: Array<{ kind: string; body: string; diagram: string|null; links: OnboardingLink[]; items: {path,note}[]; commands: string[] }> }`. Every field is required (nullable, not optional), as strict structured output needs.

Repo-intel facade additions (`repo-intel/types.ts`, server-internal port):
- `getTopFilesByRank`: same signature, new order (A11).
- `getFileStats(repoId, paths): Promise<{ path: string; hotness: number; importers: number }[]>`, backed by ONE repository query `getFileStatsFor` (F12): `importers` = `count(distinct from_file)` over `file_edges` where `to_file = path`.
- `getEndpoints(repoId): Promise<{ file: string; endpoint: string }[]>`: every `file_facts.endpoints` entry, ordered by file then endpoint.
- Both return `[]` when the flag is off or the input is empty (degraded contract, `types.ts:15-22`).

HTTP: `GET /repos/:repoId/onboarding` → `Onboarding` | 404 `not_found` · `POST /repos/:repoId/onboarding/generate` → `Onboarding` | 404 | 409 `no_checkout` | 409 `in_progress`.

## Diagrams
```mermaid
sequenceDiagram
  participant R as routes.ts
  participant S as OnboardingService
  participant F as facts.ts (contained reads)
  participant RI as container.repoIntel
  participant H as helpers.ts / merge.ts (pure)
  participant L as container.llm (feature "onboarding")
  participant DB as repository.ts
  R->>S: generate(ws, repoId)
  S->>S: inFlight check+add (sync) else 409 in_progress
  S->>DB: repo (ws-scoped) → 404 / 409 no_checkout
  S->>RI: getIndexState, getTopFilesByRank(10), getFileRank, getFileStats, getCriticalPaths, getEndpoints
  S->>F: collectCheckoutFacts(clonePath)
  S->>H: buildFacts → buildSkeleton
  alt index full/partial and key present
    S->>L: completeStructured(OnboardingNarrative, 60 s)
    L-->>S: narrative or error → llm_failed
    S->>H: mergeNarrative(skeleton, narrative, fileSet, scripts)
  end
  S->>DB: upsertTour (FK 23503 → 404)
  S-->>R: Onboarding DTO
```

## Steps
Order: contract → repo-intel port → prompt → pure helpers → I/O → repository → service/route → client. Strings (Step 10) come before the UI so the UI tests can render real keys.

### Step 1 — Contract: Onboarding DTO (both copies)
- Satisfies: AC-15 (shape for AC-11…AC-19, AC-41…AC-44)
- Files: `server/src/vendor/shared/contracts/knowledge.ts`, `client/src/vendor/shared/contracts/knowledge.ts`, `server/test/contracts.test.ts`
- Skills: onion, sec, ts, zod
- Depends-on: none · Parallel group: G1
- Done when: both files carry the identical Onboarding block (`diff` of the two Onboarding sections is empty); `pnpm typecheck` passes in both packages.
- Tests: `contracts.test.ts`: full / partial / skeleton(`index_unavailable`+`index_failed`) samples parse; a section without `files`/`commands` defaults to `[]`.

### Step 2 — Repo-intel facade: reading-score order, file stats, endpoints
- Satisfies: AC-21, AC-23, AC-24, AC-18 (hotness source)
- Files: `repo-intel/types.ts` (two new methods on `RepoIntel`), `repo-intel/pipeline/rank.ts` (export pure `sortByReadingScore(rows: {path,rank,hotness}[])`: score DESC, path ASC), `repo-intel/repository.ts` (`getScoredPaths(repoId)` → all `{path, rank, hotness}`; `getFileStatsFor(repoId, paths)`: one query, `file_rank` LEFT JOIN `file_edges` grouped by path (F12); `getAllEndpoints(repoId)`), `repo-intel/service.ts` (`getTopFilesByRank` uses `getScoredPaths` + `sortByReadingScore` + the existing `isJunkPath`/`exclude`; new `getFileStats`, `getEndpoints`), tests.
- Skills: onion, drizzle (repository), sec, ts
- Insights: `server/INSIGHTS.md:24` (cross-module access via container only)
- Depends-on: none · Parallel group: G1
- Done when: the unit tests pass; `check.sh` reports no new violations; `getConventionSamples` still delegates unchanged.
- Tests: `repo-intel-rank-map.test.ts`: `sortByReadingScore` cases (AC-23: b,a,c; tie path asc; hotness lifts a lower rank). `repo-intel-facade-degraded.test.ts`: flag off → `getFileStats`/`getEndpoints` `[]`. The DB reads are covered in Step 7 it (importers distinct, endpoints).

### Step 3 — Prompt template
- Satisfies: AC-37, AC-33 (instruction side), NFR-5 (English)
- Files: `server/src/prompts/onboarding.system.md`
- Changes: remove every `routes_and_apis` mention; the diagram rule names `architecture` only; describe the per-section fields `body`, `diagram`, `links`, `items` (`{path, note}`: one line per given critical/reading file, never new paths), `commands` (`local_run` only, only given scripts); keep the SECURITY and grounding blocks; keep `{{sections}}` and `{{language}}`.
- Skills: no route; apply `security` (keep the untrusted-data rule)
- Depends-on: none · Parallel group: G1
- Done when: `grep -c routes_and_apis` = 0; the Step 4 prompt test passes.
- Tests: `onboarding-prompt.test.ts` (Step 4).

### Step 4 — Pure domain: constants, facts→prompt, reading/critical lists, skeleton, merge
- Satisfies: AC-18, AC-20 (derivation), AC-22, AC-23 (assembly), AC-24 (assembly), AC-25, AC-26, AC-27, AC-32, AC-33, AC-35, AC-36, AC-37, AC-38, AC-39, AC-51, NFR-1, NFR-4
- Files:
  - `onboarding/constants.ts`: `SECTION_KINDS` (order), `SECTION_TITLES`, `CAPS` (structure 200, routes 100, scripts 50, readme 4000, reading 10, critical 15, promptTokens 12000), `SCRIPT_CMD_MAX = 200` (inference), `WALK_MAX_ENTRIES = 50_000` (Recommendation 1, accepted), `ONBOARDING_SKIP_DIRS` (F10), `LLM_MAX_REPAIRS = 1` (F2), `SCRIPT_NAME_RE = /^[\w:.-]+$/`, `ARG_RE = /^[\w@%+=:,./-]+$/` (F5, static patterns only), `LLM_TIMEOUT_MS = 60_000`, `KNOWN_FRAMEWORKS`, `LOCKFILES`, `COMPOSE_RE`, skeleton texts (`NEEDS_LLM`, `NO_RUN_SCRIPTS`), `OnboardingNarrative`.
  - `onboarding/helpers.ts`: `extensionCounts`, `topLevelStructure`, `parsePackageJson` (Zod `safeParse`, FM2), `detectFrameworks`, `pmFor(dir, files)` (A8), `flattenChains` (dedup, cap 15), `buildReadingPath(paths, ranks, stats)` → `OnboardingFile[]`, `hotnessAvailable`, `capList` + truncated marker (a capped walk adds "structure truncated: walk capped at 50,000 files" to the facts), `buildFactsPrompt(facts)` (every repo-derived block through `wrapUntrusted`; token guard A10), `buildSkeleton(facts, graph)`, `sectionsList()` (pure: the numbered kinds plus titles that fill `{{sections}}`; `systemPrompt()` itself is in `service.ts`, F11). `buildFactsPrompt` uses fixed `wrapUntrusted` labels only (F6). `filterCommands(commands, scriptsByDir)` tokenises with no dynamic RegExp (F5 rules). `filterBodyLinks(body, fileSet)` handles inline links, images and reference definitions only (F8 scope).
  - `onboarding/merge.ts`: `mergeNarrative(skeleton, narrative, ctx: {fileSet, scripts:{dir,name}[], hasRunFacts})`: fixed order; first LLM section per known kind; unknown/dup dropped; missing → skeleton; diagram kept only on architecture; `links` filtered to fileSet; body Markdown links rewritten (RR AC-35); `items` → notes by exact path on the deterministic files (graph sections with `unavailable` stay skeleton); `commands` filtered by `filterCommands` (F5); no fallback to skeleton commands (F9); no scripts/compose → body `NO_RUN_SCRIPTS`, `commands: []`.
- Skills: onion, sec, ts, zod
- Insights: `server/INSIGHTS.md:23` (one call, no retry)
- Depends-on: Step 1 · Parallel group: G2
- Done when: the unit files pass; `helpers.ts`/`merge.ts` have no I/O imports (only `zod`, `@devdigest/shared`, `@devdigest/reviewer-core` `wrapUntrusted`, `./constants`).
- Tests: `onboarding-helpers.test.ts` (AC-18, 20 derivations, 22, 26 flatten, 38, 39, NFR-4 escaping, token guard), `onboarding-merge.test.ts` (AC-25, 26, 27, 32, 33, 35, 36, 51), `onboarding-prompt.test.ts` (AC-37; imports `systemPrompt` from `onboarding/service.ts`). The F5, F6, F8 and F9 cases are as in their R-table rows.

### Step 5 — Checkout facts collector (I/O)
- Satisfies: AC-20, AC-35 (walked set), AC-39
- Files: `server/src/platform/contained-read.ts`: add an optional `maxEntries` to `listContainedFiles`. Entries of each directory are sorted by name before recursing (F10); `opts.skipDirs` is merged with `SKIP_DIRS` (F10). Once `out.length` reaches `maxEntries`, the walk stops (no more `readdir`) and `opts.onCapped?.()` is called once. The return type is unchanged, so existing callers keep their signature. The default is unlimited, so current callers behave the same. `server/test/contained-read.test.ts`: a case that `maxEntries: 2` over 5 files → 2 files and capped. `onboarding/facts.ts`: `collectCheckoutFacts(clonePath)`. It runs `listContainedFiles` once with `maxEntries: WALK_MAX_ENTRIES`, `skipDirs: ONBOARDING_SKIP_DIRS` (constant in Step 4: dist, build, .next, coverage, out, clones) (A7, F10), reads `package.json` files (`readContainedFile`), reads the first root `README*` (capped 4,000 chars), and returns `{ fileSet, extCounts, structure, packages:[{dir, pm, scripts:[{name, command}]}], frameworks, composeFiles, envExamples, readmes, readmeExcerpt, walkCapped }`.
- Satisfies also: Recommendation 1 (accepted)
- Skills: onion, sec, ts (both files)
- Insights: `server/INSIGHTS.md:25` (mkdtemp fixtures), `server/INSIGHTS.md:53` (contained-read has POSIX-only baseline failures on Windows; not a regression)
- Depends-on: Step 4 · Parallel group: G3
- Done when: the facts and contained-read tests pass; the only imports in `facts.ts` are `platform/contained-read` and `./helpers`; the existing `listContainedFiles` callers (`context/service.ts`) compile unchanged.
- Tests: `contained-read.test.ts`: the same tree created in two orders → identical capped list; `skipDirs: {dist}` excludes `dist/a.ts` (F10). `onboarding-facts.test.ts` (mkdtemp): `dist/x.js` and `.next/y.js` are not counted in structure; the AC-20 fixture; `main.go` only → no packages, no compose (AC-39); malformed `package.json` (FM2); a symlink `README.md -> ../../outside` is not read; the cap case: with `WALK_MAX_ENTRIES` overridden (e.g. a parameter `maxEntries` passed to `collectCheckoutFacts`, default the constant) set to 3 over 5 files → `walkCapped: true` and the facts prompt contains "walk capped".

### Step 6 — Repository
- Satisfies: AC-48, AC-49, EC-10 (store side)
- Files: `onboarding/repository.ts`: `repoById(ws, repoId)` → `{id, owner, name, fullName, clonePath} | null`; `getTour(repoId)` → `{json, generatedAt} | null`; `upsertTour(repoId, json)` with `onConflictDoUpdate({ set: { json, generatedAt: new Date() } })`, which maps the FK error to `null` via `isFkViolation(err) = (err.code ?? err.cause?.code) === '23503'`, covering drizzle's `DrizzleQueryError` wrapping (F4).
- Skills: onion, drizzle, sec, ts
- Depends-on: Step 1 · Parallel group: G2
- Done when: typecheck passes; covered by the Step 7 it test.
- Tests: in `onboarding.it.test.ts` (AC-48, AC-49, EC-10).

### Step 7 — Service, routes, registry
- Satisfies: AC-9, AC-15, AC-21, AC-27, AC-28, AC-29, AC-30, AC-31, AC-48, AC-49, AC-50, AC-52, NFR-2, NFR-3, EC-10
- Files: `onboarding/service.ts` (`OnboardingService(container, opts?: { llmTimeoutMs?: number })`, created once per plugin in `routes.ts` like `conventions/routes.ts:26` (F3); in-flight `Set` add is synchronous before the first `await` and deleted in `finally` (F3); `systemPrompt()` exported here (F11); the LLM call is `withTimeout(llm.completeStructured({ …, timeoutMs: LLM_TIMEOUT_MS, maxRetries: LLM_MAX_REPAIRS }), opts.llmTimeoutMs ?? LLM_TIMEOUT_MS)` → any rejection, including the timeout, gives `llm_failed` (F1, F2); `get(ws, repoId)` parses the stored json with `Onboarding.omit({generated_at})` `safeParse` → else 404 (FM9); `generate(ws, repoId, log)` per the Diagram, using A2/A4/A6; status = index status or `skeleton`; never logs fact text), `onboarding/routes.ts` (params `z.object({ repoId: z.string().uuid() })`, `getContext` workspace, the two endpoints, response `Onboarding`), `server/src/modules/index.ts` (+1 line `onboarding`), `server/test/onboarding.it.test.ts`.
- Skills: onion, fastify (routes, index), sec, ts
- Insights: `server/INSIGHTS.md:17, 23, 24, 25, 48, 51`
- Depends-on: Steps 2, 3, 4, 5, 6 · Parallel group: G4
- Done when: the it suite passes; `check.sh` reports no new violations; `GET`/`POST` appear in `server/README.md`'s API map (Step 14).
- Tests: `onboarding.it.test.ts`. Seed `repo_index_state`, `file_rank` (hotness 0), `file_edges`, `file_facts` for a mkdtemp clone. Cases: AC-9 (deferred mock), AC-15 (three statuses), AC-21, AC-24 (distinct importers), AC-23 (`x.test.ts` excluded), AC-27 (flag off, separate `buildApp` with `REPO_INTEL_ENABLED=false`), AC-28 (1 call, model, `timeoutMs`), AC-29, AC-30 (A4), AC-31 (`{}` fixture and a throwing mock), AC-48, AC-49, AC-50 (null path and removed dir), AC-52, EC-10 (real delete during a deferred call, F4), EC-9 (regenerate with a throwing mock replaces a full tour), F1 (never-resolving mock, construct `OnboardingService` directly over the it-test container with `llmTimeoutMs: 50`), F2 (`maxRetries === 1`), F3 (throw, then 200).

### Step 8 — Navigation
- Satisfies: AC-1, AC-2, AC-3
- Files: `client/src/vendor/ui/nav.ts` (insert `{ key: "onboarding-tour", label: "Onboarding Tour", icon: "Workflow" (Design notes), href: "/repos/:repoId/onboarding" }` between `pulls` and `context`), `client/src/vendor/ui/shell/Sidebar.test.tsx` (3-link order), `client/src/components/app-shell/helpers.ts` (replace `includes("/onboarding")` with `/^\/repos\/[^/]+\/onboarding(\/|$)/`), `helpers.test.ts`
- Skills: rtl (tests), fua/sec/ts (helpers)
- Depends-on: none · Parallel group: G1
- Done when: the tests pass; e2e `06-onboarding` passes (`./scripts/e2e.sh`, when available).
- Tests: as in the R-table for AC-1…3, plus `activeKeyFor("/repos/r1/context")` → `context` (no regression).

### Step 9 — Client data layer
- Satisfies: AC-5, AC-8, AC-10, AC-14, AC-47 (data)
- Files: `client/src/lib/hooks/keys.ts` (`onboarding: (repoId) => ["onboarding", repoId]`), `client/src/lib/hooks/onboarding.ts` (`useOnboarding(repoId)`: GET, `ApiError.status === 404` → `null`, `retry` off for 404; `useGenerateOnboarding(repoId)`: POST, `onSuccess` → `setQueryData`), `client/src/lib/types.ts` (re-export `Onboarding`, `OnboardingSection`, `OnboardingFile`, `OnboardingStatus` types)
- Skills: fua, sec, ts
- Insights: `client/INSIGHTS.md:23, 39`
- Depends-on: Step 1 · Parallel group: G2
- Done when: typecheck passes; exercised by the Step 11/13 tests.
- Tests: through `OnboardingView.test.tsx` and `StartHereCallout.test.tsx` (fetch mocked).

### Step 10 — Strings
- Satisfies: AC-6, NFR-5 (chrome text for AC-4, 7, 11, 12, 13, 16, 17, 18, 19, 41, 43, 44, 47)
- Files: `client/messages/en/onboarding.json`: rewrite `generate.body` to name the five sections; add `heading` (rich, `<repo>`), `meta`, `shareLink`, `copied`, `toc`, `sections.{5 kinds}`, `status.partial`, `status.skeleton.{index_unavailable,no_api_key,llm_failed}`, `outOfDate`, `hotnessUnavailable`, `indexUnavailable`, `readingMeta`, `open`, `copyCommand`, `collapse`, `expand`, `noCheckout.{title,body}`. `client/messages/en/prReview.json`: `startHere.{text,link}`.
- Depends-on: none · Parallel group: G1
- Done when: JSON is valid; keys are used by Steps 11–13.
- Tests: AC-6 assertion in `OnboardingView.test.tsx`.

### Step 11 — Onboarding page, header, TOC (mockup `tour-1.png`)
- Satisfies: AC-4, AC-5, AC-7, AC-8, AC-10, AC-11 (TOC), AC-12, AC-13, AC-14, AC-16, AC-17, AC-19
- Files: `app/repos/[repoId]/onboarding/page.tsx` (thin, `metadata` "Onboarding Tour · DevDigest"), `OnboardingView/*` (states: loading skeleton, `RepoNotFound`, error, no-checkout, empty, tour; status lines; composes `TourHeader`, `TourToc`, `SectionCard`), `TourHeader/*` (heading, meta with `format.number` and narrow `relativeTime`, Regenerate, Share link → `navigator.clipboard.writeText(location.origin + location.pathname)` + "copied" for `COPIED_MS`, out-of-date marker using `useRepoIntelStatus(repoId).data.lastIndexedSha`), `TourToc/*` (buttons → `scrollIntoView`; active item via `IntersectionObserver` when defined, marked `aria-current="true"` + accent bar; tested with a stub observer, F7), `OnboardingView/helpers.ts` (`shortSha`, `isOutOfDate`, `statusLine`) + `helpers.test.ts`
- Skills: fua, rbp, next (page), sec, ts, rtl (tests)
- Insights: `client/INSIGHTS.md:20, 22, 33, 39`
- Depends-on: Steps 9, 10, 12 · Parallel group: G4
- Mockup (binding): two columns. The left column is a TOC with an "ON THIS PAGE" label and an accent bar on the active item. The right column has a header: an h1 "Onboarding for" plus the repo name in accent mono, a muted meta line, and outlined Regenerate (`RefreshCw`) and Share link (`Link`) buttons on the right. Not in the mockup, so muted single lines under the meta line in this order (Q-16): the partial line (AC-16), the skeleton reason (AC-17), the out-of-date marker (AC-19, shown on the right next to Regenerate as muted text). The empty, no-checkout and error states use the kit `EmptyState`/`ErrorState` in the right column, as on the Project Context page. Add nothing beyond that.
- Done when: `pnpm test` and `pnpm typecheck` pass, and the page matches `tour-1.png` as described in the Design notes.
- Tests: `OnboardingView.test.tsx` (AC-4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 16, 17, 19, FM10); `helpers.test.ts` (`isOutOfDate` with empty SHA → false).

### Step 12 — Section cards and bodies (mockups `tour-1.png`, `tour-2.png`)
- Satisfies: AC-11 (cards), AC-18, AC-34, AC-40, AC-41, AC-42, AC-43, AC-44, AC-45, AC-46, NFR-6
- Mockup (binding, see Design notes): a card with an icon tile (per-kind icon map in `SectionCard/constants.ts`) and a chevron-up when expanded. Critical rows and command rows are separate darker rounded panels; the reading path is a plain list with circular accent number badges, the path in mono and the muted reason below. The architecture diagram sits in a darker framed block under the text. First tasks, the hotness note and the `indexUnavailable` line are not in the mockup and use muted body text.
- Files: `SectionCard/*` (+ `constants.ts` for the kind→icon map): collapsible card with icon, i18n title and a chevron button (`aria-expanded`, aria-label collapse/expand); body = kit `Markdown` over `linkifyBody(body, fullName, indexSha)`; `MermaidDiagram` only for `architecture`; `unavailable` → `indexUnavailable` line. `SectionCard/helpers.ts`: `linkifyBody` rewrites relative Markdown link targets to `githubBlobUrl`, and the top percentage = `100 - percentile`. `_components/FileList` (File icon, mono path, "— note", Open link `target=_blank rel="noopener noreferrer"`), `_components/CommandList` (numbered mono rows + Copy `IconBtn` with aria-label), `_components/ReadingPath` (number badge, path, note, `readingMeta`, `hotnessUnavailable` note when `!hotness_available`).
- Skills: fua, rbp, sec, ts, rtl (tests)
- Insights: `client/INSIGHTS.md:41` (link accessible names)
- Depends-on: Steps 9, 10 · Parallel group: G3
- Done when: the SectionCard tests pass.
- Tests: `SectionCard.test.tsx` (AC-18, 34 with `vi.mock("mermaid")`, 40, 41, 42, 43, 44, 45, 46, NFR-6); `SectionCard/helpers.test.ts` (`linkifyBody` leaves `https:` links untouched and rewrites `src/a.ts`).

### Step 13 — "Start here" call-out
- Satisfies: AC-47
- Mockup: none (Q-14). One line between the page header and the table card, muted text with an accent link "Onboarding Tour" (`Workflow` icon); no close button and no extra controls.
- Files: `pulls/_components/StartHereCallout/*` (renders only when `useOnboarding(repoId).data === null` and `activeRepo?.clone_path`), `PullsView.tsx` (render it under the page header)
- Skills: fua, rbp, sec, ts, rtl
- Depends-on: Steps 9, 10 · Parallel group: G3
- Done when: the test passes; the PR list renders unchanged when a tour exists.
- Tests: `StartHereCallout.test.tsx` (three cases in the R-table).

### Step 14 — Docs
- Satisfies: none (traceability for reviewers)
- Files: `server/README.md` (module map: `onboarding` endpoints), `client/README.md` (route map: `/repos/:repoId/onboarding` → GET/POST)
- Depends-on: Steps 7, 11 · Parallel group: G5
- Done when: both maps list the new route and endpoints.
- Tests: none.

### Step 15 — Engineering insights (F15)
- Satisfies: root `AGENTS.md` "MUST run the `engineering-insights` skill"
- Files: `server/INSIGHTS.md`, `client/INSIGHTS.md` (only through the skill)
- Depends-on: Steps 1–14 · Parallel group: G6
- Done when: the skill has run and recorded the non-obvious findings, e.g. OpenRouter ignoring `req.timeoutMs` (F1) and the `DrizzleQueryError` cause code (F4).
- Tests: none.

Parallel groups: G1 = {1, 2, 3, 8, 10} · G2 = {4, 6, 9} · G3 = {5, 12, 13} · G4 = {7, 11} · G5 = {14} · G6 = {15}. The Files within each group are disjoint.

## Verification commands
| Package | Command |
|---|---|
| server | `pnpm typecheck` |
| server | `pnpm exec vitest run --exclude '**/*.it.test.ts'` |
| server | `pnpm exec vitest run .it.test` (DB-backed: onboarding, repo-intel reads) |
| server | `.claude/skills/onion-architecture/scripts/check.sh` |
| client | `pnpm typecheck` · `pnpm test` |
| repo | `./scripts/e2e.sh` (AC-3: `06-onboarding` still passes) |

## Risks / open questions
- R1 — `getTopFilesByRank` order change also affects conventions sampling. With hotness = 0 the only change is tie order (A11). A reviewer may prefer a separate method.
- R2 — In-memory in-flight lock (A2) is lost on restart and doesn't work across instances. This is accepted under the single-instance gotcha.
- R3 — A synchronous 60 s POST: if the browser tab closes, the server still finishes and stores the tour (acceptable: "latest generation wins", Q-15).
- R4 — `relativeTime` narrow output depends on ICU data, so the test compares against the formatter.
- R5 — With the walk capped at 50,000 entries, `fileSet` may miss real files in very large repos, so a valid LLM link there is dropped (AC-35 is conservative). This is accepted.
- R8 — The 60 s timeout (F1) abandons but can't abort an OpenRouter request; it may run until the SDK's 90 s limit and is billed. The port has no `signal`.
- R9 — OpenRouter/OpenAI SDK transport retries (`maxRetries: 2` at client construction, `openrouter.ts:55`) can re-send the same HTTP request on 429/5xx. This can't be set per request through the port; it is bounded by the 60 s timeout. A strict reading of AC-28 would need a provider option (out of scope).
- R10 — Body link filtering (F8) doesn't parse Markdown: autolinks and bare URLs survive to the client, where the kit `safeUrlTransform` (http(s)/mailto only) and inert images are the remaining guard.
- R11 — Future hotness: `schema/repo-intel.ts:96-98` plans `rank = pagerank × (1 + hotness)`; together with the reading score `rank × (1 + hotness)` that counts hotness twice. Whoever enables hotness must change one formula.
- R7 — The mockups don't show the First tasks card, the status lines or the call-out. Their styling is a stated default (Design notes, Q-13, Q-16).

## Left for reviewers
- Security: the command filter regex and metachar rejection (AC-36). Body link rewriting and dropping external URLs (AC-35). `wrapUntrusted` coverage of every repo-derived string, including script bodies and paths (NFR-4). No fact text or LLM output in logs. `target=_blank` with `rel=noopener noreferrer`. Mermaid `securityLevel: strict` kept. Contained reads only.
- Architecture: the facade additions on `RepoIntel` (port shape, degraded contract). `facts.ts` as an application-ring file importing `platform/contained-read`. A pure `merge.ts`/`helpers.ts` with no container access. The service constructed with the whole container, like `ConventionsService` (`conventions/service.ts:40`).

## Execution mode
Chosen by the user (2026-12-14): **multi-agent**. Recommended: multi-agent. Reason: two packages, a contract change in both vendored copies, a repo-intel port change, and three trust boundaries (checkout content, LLM output, copyable commands).
Pipeline: implementer → plan-verifier → architecture-reviewer ∥ security-reviewer → test-writer on gaps → fix round → plan-verifier re-verification.
