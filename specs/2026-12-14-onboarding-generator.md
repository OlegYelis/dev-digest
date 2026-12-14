# Spec: Onboarding Generator — five-part tour of an unfamiliar repository
Spec ID: 2026-12-14-onboarding-generator
Status: approved
Modules: server | client
Design sources: mockups supplied by the user, "Onboarding Tour" page (`image (7).png`: header, ON THIS PAGE, Architecture overview, Critical paths, How to run locally; `image (8).png`: How to run locally, Guided reading path); user text (requirements, Ukrainian, 2026-12-14) and answers to blocking questions B-1…B-6 (2026-12-14); README.md Roadmap M5 "Onboarding generator" (README.md:88); declared scaffolding: `Onboarding` contract (`server/src/vendor/shared/contracts/knowledge.ts:28-47`), `onboarding` table (`server/src/db/schema/context.ts:121-127`), prompt `server/src/prompts/onboarding.system.md`, feature model `onboarding` (`server/src/vendor/shared/contracts/platform.ts:44-49`), i18n `client/messages/en/onboarding.json`, nav key `onboarding-tour` (`client/messages/en/shell.json:19`, `client/src/components/app-shell/helpers.ts:29`), facade `getTopFilesByRank` / `getCriticalPaths` (`server/src/modules/repo-intel/types.ts:195-201`)
Supersedes: —

## Problem and user
A developer who has just added an unfamiliar repository to DevDigest (or who joins the team behind it) has no fast way to learn how the codebase is put together: what the architecture is, which files everything depends on, how to run it locally, in what order to read the code and what a sensible first task is. DevDigest already indexes the clone (`repo-intel`: symbols, import graph, PageRank file rank, routes per file — `server/src/modules/repo-intel/README.md`) but shows none of it as a guide. The user needs a per-repository **Onboarding Tour** built from those deterministic facts, written up as narrative by exactly one LLM call, and still useful — with an honest status — when the index is incomplete or the LLM is unavailable.

"Onboarding" in this spec means only this per-repository codebase tour. The existing `/onboarding` route is the Add-repository flow (`client/src/app/onboarding/page.tsx:4`) and keeps that meaning and URL (decision B-2).

## Goals / Non-goals
Goals:
- A per-repository Onboarding Tour page at `/repos/:repoId/onboarding` with five sections, in this order: Architecture overview (`architecture`), Critical paths (`critical_paths`), How to run locally (`local_run`), Guided reading path (`reading_path`), First tasks (`first_tasks`) (decision B-1).
- Deterministic collection of stack, structure, routes and run scripts from the repository checkout and the `repo-intel` index.
- A reading path ordered deterministically by `rank × (1 + hotness)` over the import graph.
- Exactly one structured LLM call that turns the facts into the narrative of the five sections, never reordering or changing the deterministic lists.
- A deterministic skeleton with an honest status when the index is degraded/failed, the LLM call fails or no API key is configured.
- A "Start here" call-out that leads to the tour (accepted UX proposal U-1).

Non-goals:
- Computing hotness (git churn) — the clone is shallow (`CLONE_DEPTH = 1`, `server/src/modules/repos/constants.ts:9`) and `rank.ts` stores `hotness = 0` by decision (`server/src/modules/repo-intel/pipeline/rank.ts:4-8`); the formula uses the stored value and the tour says hotness is unavailable (decision B-4).
- Building a tour without a checkout, e.g. from GitHub API metadata (decision B-6).
- Automatic generation after clone or index — generation is manual (Q-1).
- Writing the tour to the repository folder (`sync_to_folder`, `client/messages/en/settings.json:46`) — the clone is reset on resync, so a written file would be lost (Q-8).
- Exposing the tour over MCP (`get_onboarding`) — UX proposal U-3 rejected by the user.
- Editing the tour text in DevDigest.
- Import-graph support for languages beyond the parsed extensions (`SUPPORTED_EXT`, `server/src/modules/repo-intel/constants.ts:15`); such repositories get the index-unavailable skeleton for graph sections.
- Output in languages other than English (Q-2).
- A public or shareable hosted tour — "Share link" only copies the local page URL (Q-10).

## User stories
- US-1: As a developer new to a repository, I want an architecture overview with a diagram, so that I understand how the pieces connect before reading code.
- US-2: As a new developer, I want the critical files listed with what each does, so that I know which files the rest of the code depends on.
- US-3: As a new developer, I want copyable commands to run the project locally, so that I can start it without hunting through READMEs and package files.
- US-4: As a new developer, I want an ordered reading path ranked by importance in the import graph, with the reason and rank for each file, so that I read the foundational code first.
- US-5: As a new developer, I want a few suggested first tasks tied to real files, so that I can make a first contribution.
- US-6: As a user, I want to generate and regenerate the tour and see honestly what it was built from (index coverage, skeleton reasons, staleness), so that I can trust it.
- US-7: As a user who has just added a repository, I want a pointer to the tour, so that I find it without knowing it exists.

## Acceptance criteria (EARS)

### Navigation and naming (client)
- AC-1 (US-6): The sidebar SHALL show an **Onboarding Tour** item in the WORKSPACE group linking to `/repos/<activeRepoId>/onboarding`, placed between **Pull Requests** and **Project Context** as in the mockup (decision Q-9). _(verify: nav renders WORKSPACE items in order Pull Requests, Onboarding Tour, Project Context; href `/repos/r1/onboarding`)_
- AC-2 (US-6): WHILE the current route is `/repos/<id>/onboarding`, the sidebar SHALL mark **Onboarding Tour** as active. _(verify: `activeKeyFor("/repos/r1/onboarding")` → `onboarding-tour`)_
- AC-3 (US-6): WHILE the current route is the Add-repository page `/onboarding`, the sidebar SHALL NOT mark **Onboarding Tour** as active. _(verify: `activeKeyFor("/onboarding")` → not `onboarding-tour`; e2e `06-onboarding` still passes)_
- AC-4 (US-6): The Onboarding Tour page SHALL show the breadcrumb `<owner/name> › Onboarding Tour` and the heading "Onboarding for <repo name>" with the repository name in monospace accent, as in the mockup. _(verify: component test for repo `acme/payments-api` → breadcrumb "acme/payments-api", heading "Onboarding for payments-api")_

### Page states (client)
- AC-5 (US-6): WHILE the repository has a checkout and no tour has been generated, the page SHALL show the empty state with `onboarding.generate.title`, `onboarding.generate.body` and the `onboarding.generate.cta` button. _(verify: GET tour → none; page shows "Generate onboarding tour")_
- AC-6 (US-6): The `onboarding.generate.body` text SHALL name the five sections of this spec — architecture overview, critical paths, how to run locally, guided reading path and first tasks — instead of the current "overview, architecture, key modules, getting started, and conventions & gotchas". _(verify: `client/messages/en/onboarding.json` `generate.body` contains the five names)_
- AC-7 (US-6): IF the repository has no checkout (clone pending, cloning, failed or the clone directory missing), THEN the page SHALL disable the generate and **Regenerate** buttons and show a state saying the repository is not cloned yet or the clone failed. _(verify: repo with null `clone_path` → button disabled, state text visible)_
- AC-50 (US-6): IF a generate request arrives for a repository without a checkout, THEN the API SHALL reject it with 409 and code `no_checkout` without calling the LLM. _(verify: POST generate → 409 `no_checkout`; LLM mock not called)_
- AC-8 (US-6): WHILE a generation for the repository is in progress, the page SHALL show `onboarding.generate.generating` (first generation) or `onboarding.regenerating` (regeneration) and keep the button disabled. _(verify: pending request → "Generating…" / "Regenerating…", button disabled)_
- AC-9 (US-6): IF a generate request arrives while a generation for the same repository is in progress, THEN the API SHALL reject it with 409 and SHALL NOT start a second LLM call. _(verify: two concurrent POSTs → one 2xx, one 409; LLM mock called once)_
- AC-10 (US-6): IF loading the tour fails, THEN the page SHALL show `onboarding.loadError.title` with the error message, or `onboarding.unknownError` when none is given. _(verify: GET → 500 → "Couldn’t load the onboarding tour")_

### Page layout (client)
- AC-11 (US-1…US-5): WHILE a tour exists, the page SHALL show an "ON THIS PAGE" list of the five section titles in tour order, each scrolling to its section on click and the section in view marked active, and to its right the five sections as collapsible cards with an icon, the title and a collapse chevron, as in the mockup. _(verify: component test → 5 TOC entries in order; click "First tasks" scrolls to that card; chevron toggles card body)_
- AC-12 (US-6): WHILE a tour exists, the header SHALL show "Generated from index of {filesIndexed} files · last refreshed {relative time of generated_at}" and the **Regenerate** and **Share link** buttons. _(verify: tour with `files_indexed` 1,240, generated 2 h ago → "Generated from index of 1,240 files · last refreshed 2h ago")_
- AC-13 (US-6): WHEN the user clicks **Share link**, the page SHALL copy the tour page's URL to the clipboard and confirm with a short "copied" message. _(verify: click → clipboard holds `http://localhost:3000/repos/r1/onboarding`; confirmation visible)_
- AC-14 (US-6): WHEN the user clicks **Regenerate**, the system SHALL generate a new tour and keep showing the previous tour until the new generation replaces it on completion. _(verify: regenerate with slow LLM mock → old content visible during the request; afterwards `generated_at` newer)_

### Honest status (server + client)
- AC-15 (US-6): The API SHALL return with every tour its status — `full` (LLM narrative over a full index), `partial` (LLM narrative over a partial index) or `skeleton` (no LLM narrative) — the skeleton reason when the status is `skeleton`, the files indexed and skipped, the index SHA it was built from, and the generation time. _(verify: contract test on the GET response for each of the three statuses)_
- AC-16 (US-6): WHILE the tour status is `partial`, the page SHALL show under the header "Partial index: {filesIndexed} indexed, {filesSkipped} skipped". _(verify: tour with 5,000 / 7,450 → "Partial index: 5,000 indexed, 7,450 skipped")_
- AC-17 (US-6): WHILE the tour status is `skeleton`, the page SHALL show under the header a line naming the reason: LLM call failed, no API key for the Onboarding Tour model, or index unavailable with the index reason (`flag_off`, `index_failed`, `repo_too_large`, `no_data`, …, `server/src/modules/repo-intel/types.ts:28-34`). _(verify: skeleton with reason `no_api_key` → line mentions the missing key; with `index_failed` → "index unavailable: index_failed")_
- AC-18 (US-4, US-6): WHILE every reading-path file has a stored hotness of 0, the Guided reading path section SHALL show the note "hotness unavailable: shallow clone". _(verify: index with all `hotness = 0` → note visible; fixture with a non-zero hotness → note absent)_
- AC-19 (US-6): WHILE the repository's current index SHA differs from the SHA the tour was built from, the page SHALL show "out of date — generated for {short sha}, index now at {short sha}" next to **Regenerate**, without regenerating automatically. _(verify: resync moves `lastIndexedSha` → marker visible; LLM mock not called)_

### Deterministic facts (server)
- AC-20 (US-1, US-3): WHEN a tour is generated, the system SHALL collect from the checkout, without any LLM call: the stack (languages by file-extension count and frameworks named in `package.json` dependencies), the top-level structure (directories with file counts), and the run facts (each `package.json`'s scripts with its package path, and the presence of `docker-compose*.yml` / `compose*.yml`, `.env.example` and `README*` at the root or a package root). _(verify: fixture clone with `server/package.json` scripts `dev`,`test` and root `docker-compose.yml` → facts list both scripts under `server/` and the compose file)_
- AC-21 (US-1): WHEN a tour is generated over a `full` or `partial` index, the system SHALL include the HTTP routes already extracted per file by the index (`file_facts` endpoints, `server/src/modules/repo-intel/pipeline/full.ts:185-187`) in the facts. _(verify: indexed fixture with `app.get('/health')` → facts contain `GET /health`)_
- AC-22 (US-1…US-5): The facts sent to the LLM SHALL stay within the caps of NFR-1; WHEN a cap is reached, the system SHALL keep the highest-ranked or first-listed items and state in the facts that the list is truncated. _(verify: fixture with 300 routes → 100 routes sent and a "truncated: 300 total" marker)_

### Reading path and critical paths (server)
- AC-23 (US-4): The system SHALL order the reading path by the score `rank × (1 + hotness)` of each file as stored in the index, highest first, ties broken by path ascending, excluding tests, configs, declaration files and migrations (the existing exclusion of `getTopFilesByRank`, `server/src/modules/repo-intel/service.ts:639-660`), and SHALL take the top 10 files (Q-3). _(verify: fixture with ranks a=0.3, b=0.5, c=0.1 and hotness 0 → order b, a, c; `x.test.ts` never present)_
- AC-24 (US-4): The system SHALL give each reading-path file its rank percentile (`getFileRank`) and the number of distinct indexed files importing it. _(verify: file imported by 14 files with percentile 97 → item carries 97 and 14)_
- AC-25 (US-4): WHEN the LLM output is merged, the system SHALL keep the reading path files, their order and their count exactly as computed in AC-23, taking from the LLM only a one-line reason per file. _(verify: LLM mock returns reasons for all 10 files → stored list equals the deterministic list, each with its reason)_
- AC-51 (US-4): IF the LLM output reorders, adds or drops reading-path files, THEN the system SHALL store the deterministic list of AC-23 unchanged, with added files discarded and dropped files kept without a reason. _(verify: LLM mock returns files in reverse order plus an extra path and missing one → stored reading path equals the deterministic list; extra path absent; missing file present without reason)_
- AC-26 (US-2): The system SHALL build the critical-path file list from the dependency chains returned by `getCriticalPaths` (`server/src/modules/repo-intel/service.ts:663-700`), flattened in chain order without duplicates, taking from the LLM only a one-line description per file under the no-reorder, no-add, no-drop rule of AC-51. _(verify: chains [[a,b,c],[d,b]] → list a, b, c, d; LLM mock adding `e` → `e` absent)_
- AC-27 (US-2, US-4): WHILE the import graph is unusable (index `degraded` or `failed`, `REPO_INTEL_ENABLED=false`, or no ranked files / no edges), the Critical paths and Guided reading path sections SHALL be skeletons showing "index unavailable: {reason}" and no file list, while the other three sections are still produced from checkout facts — with the LLM narrative when AC-29 applies, as skeletons when AC-52 applies (decisions B-5, B-6; Q-17). _(verify: `REPO_INTEL_ENABLED=false` → both sections show "index unavailable: flag_off"; architecture/local_run/first_tasks present)_

### The single LLM call (server)
- AC-28 (US-1…US-5): WHEN a tour is generated and the LLM step runs, the system SHALL make exactly one structured LLM call per generation with the model chosen for the `onboarding` feature (`FEATURE_MODELS`, `server/src/vendor/shared/contracts/platform.ts:44-49`), with no retry call beyond the structured-output repair the shared parser already performs (`reviewer-core/src/llm/structured.ts` `parseWithRepair`) (Q-11). _(verify: LLM mock call count = 1 per successful generation)_
- AC-29 (US-6): WHILE the index status is `full` or `partial`, the system SHALL run the LLM step and set the tour status to that index status. _(verify: index `partial` → LLM called once, tour status `partial`)_
- AC-52 (US-6): WHILE the index status is `degraded` or `failed`, the system SHALL produce the skeleton only, with status `skeleton`, reason `index unavailable: <index reason>` and no LLM call (decision B-5). _(verify: index `failed` → LLM not called, status `skeleton`, reason mentions `index_failed`)_
- AC-30 (US-6): IF no API key is configured for the `onboarding` feature model's provider, THEN the system SHALL store the deterministic skeleton with status `skeleton` and reason `no_api_key` and make no LLM call. _(verify: secrets without the provider key → LLM mock not called; status `skeleton`, reason `no_api_key`)_
- AC-31 (US-6): IF the LLM call fails, times out (NFR-2) or returns output that does not match the tour schema after repair, THEN the system SHALL store the deterministic skeleton with status `skeleton` and reason `llm_failed`. _(verify: LLM mock throws / returns `{}` → status `skeleton`, reason `llm_failed`; five sections present)_
- AC-32 (US-1…US-5): The system SHALL deliver the five sections in the fixed order of Goals regardless of the LLM output; IF the LLM output lacks a section, has an unknown section kind or duplicates one, THEN the system SHALL drop the unknown/duplicate and fill a missing section from the skeleton. _(verify: LLM mock returns `architecture`, `routes_and_apis`, `architecture` → stored sections: LLM `architecture`, skeleton for the other four; no `routes_and_apis`)_
- AC-33 (US-1): The system SHALL accept a Mermaid diagram only in the `architecture` section and SHALL drop a diagram in any other section. _(verify: LLM mock puts a diagram on `local_run` → stored `diagram` null)_
- AC-34 (US-1): IF the architecture diagram fails to render in the client, THEN the page SHALL omit the diagram block and keep the section text. _(verify: invalid mermaid `graph ??` → section renders without diagram, no error overlay)_
- AC-35 (US-1, US-2, US-5): The system SHALL keep a file link or file reference from the LLM output only if its path is a file in the indexed or walked file set of the checkout, and SHALL drop the others. _(verify: LLM mock links `src/server.ts` (exists) and `src/ghost.ts` (missing) → only `src/server.ts` kept)_
- AC-36 (US-3): The system SHALL keep an LLM-produced local-run command that invokes a package-manager script (`<pm> run <x>`, `<pm> <x>`) only if script `<x>` is among the collected scripts of AC-20, and SHALL drop the others. _(verify: scripts {dev, test}; LLM commands `pnpm dev`, `pnpm start` → only `pnpm dev` kept)_
- AC-37 (US-1…US-5): The system SHALL render the prompt from `server/src/prompts/onboarding.system.md` with the five section kinds of this spec, the diagram rule limited to `architecture`, no `routes_and_apis` instructions, and the output language English (Q-2). _(verify: rendered system prompt lists the 5 kinds in order; contains no `routes_and_apis`)_

### Deterministic skeleton (server)
- AC-38 (US-6): The skeleton SHALL contain all five sections built only from facts: `architecture` lists the stack and top-level structure, `critical_paths` and `reading_path` list the files of AC-26 / AC-23 without descriptions (or the AC-27 index-unavailable text), `local_run` lists the collected scripts per package as `<package path>: <pm> run <script>` plus the detected compose/env files, and `first_tasks` says the task suggestions need the LLM step (Q-6). _(verify: skeleton for the fixture of AC-20 → `local_run` lists `server/: pnpm run dev`; `first_tasks` contains the "needs the LLM step" text and no tasks)_
- AC-39 (US-3): IF the checkout has no `package.json` scripts and no compose file, THEN the `local_run` section SHALL say "no run scripts detected" and list no commands. _(verify: fixture with only `main.go` → text present, 0 commands)_

### Section rendering (client)
- AC-40 (US-1): The Architecture overview card SHALL render the section body as Markdown with file paths as inline code and, when present, the diagram below it in a framed block, as in the mockup. _(verify: body with `` `src/server.ts` `` → inline code; diagram rendered as SVG)_
- AC-41 (US-2): The Critical paths card SHALL render one row per file with a file icon, the path in monospace, "— {description}" when present, and an **Open** button. _(verify: 4 files → 4 rows each with an Open button; skeleton row without description shows path only)_
- AC-42 (US-2, US-4): WHEN the user clicks **Open** on a file row, the page SHALL open the file on GitHub at the index SHA the tour was built from in a new tab (Q-12). _(verify: href `https://github.com/acme/payments-api/blob/<index_sha>/src/server.ts`, `target=_blank`)_
- AC-43 (US-3): The How to run locally card SHALL render each command as a numbered monospace row with a copy button that copies exactly that command text. _(verify: 4 commands → rows 1–4; click copy on row 2 → clipboard equals row 2 text)_
- AC-44 (US-4): The Guided reading path card SHALL render each file as a numbered badge, the path in monospace and, below it, the reason (when present) and a line "top {100 − percentile}% · imported by {n} files" (accepted UX proposal U-2). _(verify: item percentile 97, importers 14 → "top 3% · imported by 14 files")_
- AC-45 (US-5): The First tasks card SHALL render the section body as Markdown with its file links (Q-13). _(verify: body with a bullet list and two links → list rendered, links to existing paths only)_
- AC-46 (US-1…US-5): The client SHALL render section bodies as Markdown without raw HTML, so HTML or script tags in LLM text appear as text or are removed. _(verify: body `<script>alert(1)</script>` → no script element in the DOM)_

### Start-here call-out (client)
- AC-47 (US-7): WHILE the active repository has a checkout and no tour, the repository's Pull Requests page SHALL show a one-line "Start here: Onboarding Tour" call-out linking to `/repos/<id>/onboarding` (accepted UX proposal U-1, placement Q-14). _(verify: repo without tour → call-out visible with that href; after a tour exists → call-out absent)_

### Persistence (server)
- AC-48 (US-6): The system SHALL store at most one tour per repository — the latest successful generation, skeleton included — and return it on page load without regenerating. _(verify: generate twice → one stored tour; GET after reload returns it; LLM mock not called on GET)_
- AC-49 (US-6): WHEN a repository is removed from DevDigest, the system SHALL remove its tour. _(verify: delete repo → GET tour for that id → 404)_

## Edge cases
- EC-1: Index `full` but lagging main (`server/INSIGHTS.md:17`) → links use the tour's index SHA, not the default-branch head (AC-42); out-of-date marker after resync (AC-19).
- EC-2: Repository over 5,000 files / soft budget → index `partial` with reason `repo_too_large` or `index_partial` (`server/src/modules/repo-intel/constants.ts:51-56`) → LLM narrative over capped facts, "Partial index" line (AC-16, AC-22, AC-29).
- EC-3: Non-JS/TS repository → empty import graph → graph sections show "index unavailable" (AC-27); other sections from checkout facts (AC-20).
- EC-4: Monorepo without workspace (several `package.json`) → scripts listed per package path (AC-20, AC-38).
- EC-5: LLM invents a path, script, route or extra reading-path file → dropped (AC-25, AC-26, AC-35, AC-36).
- EC-6: LLM returns HTML / script in a body → not executed (AC-46).
- EC-7: LLM returns a diagram outside `architecture` or invalid Mermaid → dropped (AC-33, AC-34).
- EC-8: Double click on Generate / Regenerate during a run → 409, one LLM call (AC-9).
- EC-9: Regenerate fails (LLM error) while an older full tour exists → the new skeleton replaces it with status `skeleton` and reason `llm_failed` (AC-14, AC-31, AC-48); accepted: an older LLM narrative is not kept, because the stored tour must match the current facts (Q-15).
- EC-10: Repository deleted during generation → nothing stored (AC-49); the in-flight result is discarded.
- EC-11: Clone directory removed from disk after a tour exists → stored tour still shown; Regenerate disabled with the no-checkout state (AC-7).
- EC-12: Prompt injection in README, file content, path, script name or route → all facts are wrapped as untrusted data (NFR-4); the output is constrained by AC-25, AC-26, AC-32, AC-35, AC-36.
- EC-13: Very long path or description → accepted: no handling beyond the card's text wrapping — the mockup shows no truncation rule.
- EC-14: Repository with zero rankable files (only tests/configs) → reading path empty; the section shows "index unavailable: no_data" (AC-27).

## Module interactions and contracts

```mermaid
sequenceDiagram
  participant UI as client · Onboarding Tour page
  participant API as server · onboarding
  participant RI as repoIntel facade
  participant FS as clone checkout
  participant LLM as LLM · feature model "onboarding"
  UI->>API: GET tour (repoId)
  API-->>UI: tour + status, or none
  UI->>API: POST generate (repoId)
  alt no checkout / generation in progress
    API-->>UI: 409 no_checkout / in_progress
  else
    API->>RI: getIndexState, ranked files, getFileRank, getCriticalPaths, routes
    API->>FS: stack, structure, scripts, compose / env / README presence
    API->>API: deterministic lists + skeleton
    opt index full/partial and API key present
      API->>LLM: one structured call (facts wrapped untrusted)
      LLM-->>API: narrative JSON
      API->>API: merge, drop unknown kinds, bad links, bad scripts, extra files
    end
    API->>API: store latest tour
    API-->>UI: tour + status
  end
```

| From → To | Call / event | Contract (existing name + path, or the shape) | On failure |
|---|---|---|---|
| client → server | Read the repository's tour | `Onboarding` (`server/src/vendor/shared/contracts/knowledge.ts:44-47`, client copy identical) extended with: `status` (`full`/`partial`/`skeleton`), `reason` (skeleton only), `files_indexed`, `files_skipped`, `index_sha`, `generated_at`; 404 when none | Load-error state (AC-10) |
| client → server | Generate / regenerate the tour | Same response; 409 with code `no_checkout` or `in_progress` (`ApiErrorBody`, `server/src/vendor/shared/contracts/platform.ts`) | Button state / message (AC-7, AC-9) |
| server → repoIntel | `getIndexState`, `getTopFilesByRank`, `getFileRank`, `getCriticalPaths`, route facts | `server/src/modules/repo-intel/types.ts:173-202` (degraded contract: arrays `[]`, state always available) | Skeleton for graph sections (AC-27) |
| server → checkout | Read package files and root listing | contained reads under the clone (`server/src/platform/contained-read.ts`) | Missing files → "no run scripts detected" (AC-39) |
| server → LLM | One structured call | `OnboardingSection` per section (`kind`, `title`, `body`, `diagram`, `links`); per-item data the page needs crosses the boundary: critical-path items (path, description), local-run commands (text), reading-path items (path, reason, percentile, importer count) | Skeleton, reason `llm_failed` (AC-31) |

A contract change is made in both vendored copies (`server/src/vendor/shared`, `client/src/vendor/shared`).

## Non-functional requirements
- NFR-1: Facts sent to the LLM are capped at: top-level structure 200 entries, routes 100, scripts 50, README excerpt 4,000 characters, reading path 10 files, critical-path files 15; total prompt input ≤ 12,000 tokens (Q-4).
- NFR-2: The LLM call times out after 60 s; a skeleton-only generation completes in ≤ 2 s on a repository indexed at the 5,000-file cap (Q-5).
- NFR-3: At most 1 LLM call per generation (AC-28); 0 calls on page load (AC-48).
- NFR-4: Every fact derived from repository content (README excerpt, paths, script names and commands, routes, dependency names) reaches the prompt only inside `wrapUntrusted()` blocks (`reviewer-core/src/prompt.ts:30`), as the prompt's SECURITY rule expects.
- NFR-5: All new UI text comes from i18n keys (`client/messages/en/onboarding.json`, `shell.json`); LLM output language is English.
- NFR-6: Icon-only controls (copy, collapse chevron) have accessible names; the page meets WCAG 2.1 AA contrast in both themes.

## Inputs and provenance
| Value shown / returned | Source | Deterministic? | When it is stale |
|---|---|---|---|
| Repo name, breadcrumb | DB (`repos`) | yes | never |
| Files indexed / skipped, index SHA | repo-intel `getIndexState` | yes | after re-index (AC-19) |
| Last refreshed time | stored tour generation time | yes | n/a |
| Stack, structure | checkout (file extensions, `package.json` deps, top-level dirs) | yes | after resync until regenerate |
| Routes | repo-intel `file_facts` | yes | after re-index until regenerate |
| Run scripts, compose / env presence | checkout `package.json` files, root listing | yes | after resync until regenerate |
| Reading path files and order | repo-intel `file_rank` (rank, hotness) | yes | after re-index until regenerate |
| Percentile, "imported by N files" | repo-intel `getFileRank`, import graph | yes | after re-index until regenerate |
| Critical-path files | repo-intel `getCriticalPaths` | yes | after re-index until regenerate |
| Architecture prose and diagram, descriptions, reasons, commands text, first tasks | LLM (one call) | no | each regenerate |
| Status, reason | server merge outcome | yes | each regenerate |

## Untrusted inputs
| Input | Comes from | Risk | Required handling |
|---|---|---|---|
| README excerpt, `package.json` (deps, script names, script bodies), file paths, routes | repository checkout (third-party code) | prompt injection into the LLM call | wrapped untrusted (NFR-4); output constrained (AC-25, AC-26, AC-32, AC-35, AC-36) |
| LLM narrative (bodies, descriptions, reasons, tasks) | LLM | XSS via HTML/script, invented paths | Markdown without raw HTML (AC-46); paths validated (AC-35) |
| LLM Mermaid diagram | LLM | broken render, injected markup | only in `architecture` (AC-33); render failure omits the diagram (AC-34) |
| LLM commands | LLM | invented or harmful commands the user copies | only commands invoking collected scripts kept (AC-36); DevDigest never executes them (copy only, AC-43) |
| File path in Open link | LLM / index | path traversal in URL | only paths in the indexed/walked file set (AC-35), URL built from repo full name + index SHA (AC-42) |
| Oversized repository | repository | oversized prompt, cost | caps (NFR-1, AC-22) |

## Open questions
None — all resolved by the user on 2026-12-14 and recorded below as decisions (Q-n IDs kept for reference).

## Decisions
- Q-1: Generate automatically after index? — decided: manual Generate / Regenerate only (AC-5, AC-14).
- Q-2: Output language? — decided: English (AC-37, NFR-5).
- Q-3: Reading path length? — decided: 10 files (AC-23).
- Q-4: Fact caps? — decided: the numbers in NFR-1.
- Q-5: Latency budget? — decided: 60 s LLM timeout, ≤ 2 s skeleton (NFR-2).
- Q-6: First tasks without LLM? — decided: no invented tasks; "needs the LLM step" text (AC-38).
- Q-7: Stale marker? — decided: shown when index SHA ≠ tour SHA, no auto-regenerate (AC-19).
- Q-8: `sync_to_folder` writing the tour to disk? — decided: Non-goal.
- Q-9: Nav position — the mockup puts **Onboarding Tour** between Pull Requests and Project Context, the B-2 answer said "after Project Context". — decided: the mockup order (AC-1), since the mockup is the later design source.
- Q-10: Meaning of **Share link** (shown in the mockup, not defined; DevDigest is local-only) — decided: copy the local tour URL to the clipboard (AC-13).
- Q-11: Does the structured-output repair re-prompt count against "exactly one LLM call"? — decided: the single call may use the shared parser's repair, no separate retry (AC-28).
- Q-12: Target of **Open** on a file row — decided: the file on GitHub at the tour's index SHA in a new tab (AC-42).
- Q-13: First tasks layout — not visible in the mockups; default taken: Markdown body with file links, like the Architecture text (AC-45).
- Q-14: Placement of the "Start here" call-out (no mockup) — decided: one line on the repository's Pull Requests page while no tour exists (AC-47).
- Q-15: Regenerate failure replaces an older LLM tour with a skeleton — decided: yes, the stored tour always reflects the latest generation (EC-9).
- Q-17: B-5 says "degraded/failed → skeleton only", B-6 says "checkout but unusable index → LLM tour from checkout facts". `getIndexState` reports a never-indexed repo as `degraded` / `no_data` (`server/src/modules/repo-intel/service.ts:194-210`), so the two overlap. — decided: B-5 wins for index status `degraded`/`failed` (AC-52, skeleton only); the B-6 LLM path applies when the index status is `full`/`partial` but the graph is unusable (non-JS repo, flag off, no edges) (AC-27, AC-29).
- Q-16: Placement of the status lines (partial, skeleton reason, out of date, hotness note) — not in the mockup; default taken: one muted line each under the header (AC-16, AC-17, AC-19), the hotness note inside the reading-path card (AC-18).
