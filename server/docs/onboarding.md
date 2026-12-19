# Onboarding Generator

A per-repo "tour" for a new contributor: five fixed sections built from facts about the checkout and the
repo-intel index, narrated by at most one LLM call. This page explains how it works (explanation +
reference). UI side: [../../client/docs/onboarding.md](../../client/docs/onboarding.md); spec:
[../../specs/2026-12-14-onboarding-generator.md](../../specs/2026-12-14-onboarding-generator.md).

Code: `src/modules/onboarding/` (`routes.ts`, `service.ts`, `facts.ts`, `helpers.ts`, `merge.ts`,
`constants.ts`, `repository.ts`), system prompt `src/prompts/onboarding.system.md`, repo-intel facade
`src/modules/repo-intel/service.ts` (`getTopFilesByRank`, `getFileStats`, `getEndpoints`, `getCriticalPaths`).

## The tour

Five sections, always in this order, with server-written titles (`SECTION_KINDS`, `SECTION_TITLES`,
`constants.ts:5-18`; an LLM title is ignored):

| kind | title | content |
|---|---|---|
| `architecture` | Architecture overview | languages, frameworks, top-level structure, optional Mermaid diagram |
| `critical_paths` | Critical paths | files on the longest import chains (graph section) |
| `local_run` | How to run locally | commands, compose files, `.env.example` |
| `reading_path` | Guided reading path | most central files first, with percentile and importer count (graph section) |
| `first_tasks` | First tasks | LLM-only; the skeleton holds a placeholder |

One row per repo is stored in the `onboarding` table (`repository.ts`); regenerating replaces it.

## Endpoints

| Method | Path | Result |
|---|---|---|
| GET | `/repos/:repoId/onboarding` | the stored tour; never generates. `404` when the repo or the tour does not exist |
| POST | `/repos/:repoId/onboarding/generate` | generates synchronously, stores and returns the tour |

`POST` errors (`routes.ts:6-9`, `service.ts:97-115`): `404` repo not found (also when deleted mid-generation);
`409 no_checkout` (no `clone_path`, or the directory is gone); `409 in_progress` (a generation for that repo
is already running; in-memory set, single API instance assumed).

## Pipeline

```mermaid
sequenceDiagram
  participant C as Client
  participant S as OnboardingService
  participant F as Checkout facts
  participant R as repoIntel facade
  participant L as LLM
  participant D as DB
  C->>S: POST /repos/:id/onboarding/generate
  S->>S: in-flight check, repo and checkout checks (404/409)
  S->>R: getIndexState
  alt index full or partial
    S->>R: getTopFilesByRank, getFileRank, getFileStats, getCriticalPaths, getEndpoints
  end
  S->>F: capped walk, package.json, README, compose
  S->>S: build skeleton (five sections, facts only)
  alt index unusable
    S->>S: status skeleton, reason index_unavailable
  else index usable
    S->>L: one structured call, wrapped facts
    alt no key / error / timeout
      S->>S: status skeleton, reason no_api_key or llm_failed
    else ok
      S->>S: mergeNarrative: filter links, commands, files
    end
  end
  S->>D: upsert tour
  S-->>C: Onboarding
```

1. **Deterministic facts.** `collectCheckoutFacts` (`facts.ts`) does one sorted, capped walk of the checkout
   (skipping `.git`, `node_modules`, `dist`, `build`, `.next`, `coverage`, `out`, `clones`), then reads each
   `package.json` (scripts, dependency names, nearest lockfile -> package manager), the root README excerpt, the
   `readmes` fact (`README*` present at the root or a package root, sent as "README files: …"), compose
   files and `.env.example`. A walk that hits the cap is flagged `walkTruncated`. From the index (only when
   usable): top files, ranks, stats, critical-path chains and endpoints.
2. **Reading path.** `getTopFilesByRank` returns the top 10 paths ordered by `rank x (1 + hotness)` DESC,
   ties by path ASC, minus tests, configs and migrations (`repo-intel/service.ts:636-657`).
   `getFileStats` supplies per-path `hotness` and distinct `importers`; `getEndpoints` the `{file, endpoint}`
   route list. All three return `[]` when `REPO_INTEL_ENABLED=false`. `hotness_available` on the tour is true
   when at least one reading-path file has non-zero hotness (`helpers.ts` `hotnessAvailable`).
3. **Skeleton.** `buildSkeleton` always produces all five sections from facts alone. A graph section without a
   usable index carries `unavailable: <reason>` and no files.
4. **One LLM call.** `narrate` (`service.ts:177-208`) calls `completeStructured` once with the feature model
   `onboarding`, schema `OnboardingNarrative`, `maxRetries: 1` (one parse repair) and `timeoutMs: 60000`; the
   service also enforces the 60 s timeout itself (`withTimeout`) because not every provider honours it. Only
   the error name is logged, never fact text.
5. **Merge.** `mergeNarrative` (`merge.ts`) overlays the narrative on the skeleton per kind (first section per
   kind wins; unknown or duplicate kinds are dropped). The deterministic file list is never reordered,
   extended or shortened; the LLM only adds a one-line note per file. Graph sections without an index stay as
   the skeleton. At most 4 links per section. `local_run` keeps `No run scripts detected.` when the checkout
   has no scripts or compose files.

### Status and honest fallback

The tour records what it actually is (`status`, `reason`, `index_reason`, `files_indexed`, `files_skipped`,
`index_sha`):

| status | reason | meaning |
|---|---|---|
| `full` | null | complete index, LLM narrative merged |
| `partial` | null | partial index (some files skipped), LLM narrative merged; UI shows indexed/skipped counts |
| `skeleton` | `index_unavailable` | index not `full`/`partial` (or repo-intel flag off); no LLM call is made |
| `skeleton` | `no_api_key` | the provider key is missing (`ConfigError` from `container.llm`) |
| `skeleton` | `llm_failed` | call failed, timed out or returned unparsable output after the repair |

A skeleton is still stored and returned with `200`. `index_reason` carries the index reason (`flag_off`,
`no_data`, `index_failed`, ...).

## Caps

| Cap | Value | Where |
|---|---|---|
| Checkout walk | 50,000 entries | `WALK_MAX_ENTRIES` |
| Structure entries / routes / scripts | 200 / 100 / 50 | `CAPS` |
| README | 4,000 chars (then `[readme truncated]`) | `CAPS.readme` |
| Reading path / critical paths | 10 / 15 files | `CAPS.reading`, `CAPS.critical` |
| Script command text | 200 chars | `SCRIPT_CMD_MAX` |
| Facts prompt | about 12,000 tokens (chars / 4) | `CAPS.promptTokens` |
| LLM call | 60 s, one parse repair | `LLM_TIMEOUT_MS`, `LLM_MAX_REPAIRS` |

Over the token budget, `buildFactsPrompt` halves (or drops) the README first, then structure entries, then
routes, until it fits; truncation is stated inside the prompt.

## Security boundaries

Repo text (README, script bodies, paths, routes) is untrusted data.

- **Wrapped input.** Every repo-derived block goes through `wrapUntrusted` with a fixed label (`stack`,
  `structure`, `scripts`, `routes`, `readme`, `reading_path`, `critical_paths`); the label never comes from
  repo content (`helpers.ts` `renderFacts`). Script names must match `^[\w:.-]+$`, otherwise they are never
  offered to the LLM or the skeleton.
- **Links.** Server side, inline links and images in an LLM body survive only when the target is a file of the
  checkout or the index (relative, no scheme); reference definitions and absolute autolinks are stripped
  (`filterBodyLinks`). `links[].path` must be a known file. The client then renders only GitHub blob URLs of
  this repo at the tour's `index_sha` as anchors (see the client doc).
- **Commands.** `filterCommands` keeps only `[cd <dir> &&] <pm> [run] <script> [args]` where `<pm>` is
  npm/pnpm/yarn/bun, the script exists in that directory's `package.json`, and args match a static pattern.
  Output is canonical `<pm> run <script> [args]`, so a package-manager built-in (`pnpm dlx x`) is never
  emitted. Names and args are compared with Sets and static patterns, never built into a RegExp.
- **Skeleton text.** Repo-derived names in skeleton code spans lose backticks, brackets, parentheses and angle
  brackets (`inert`).

## Not covered here

Multi-instance deployments: the in-flight guard is process-local. Tour language is fixed to English
(`systemPrompt`).
