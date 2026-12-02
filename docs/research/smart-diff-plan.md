# Development Plan: Smart Diff — reviewer-ordered Files changed tab + findings overlay (v4)

Status: READY — D1–D9 confirmed by the user on 2026-12-02 with the recommended answers (D1 in its v4 wording, D3 = `start_line` only, D5 = local state, D6 = `package.json` → boilerplate).
Spec: request only (Step 1 writes `client/specs/smart-diff.md`, required by `client/AGENTS.md` Docs).
Packages: **server, client** (+ seed for demo data).

## Amendments (v4, after checking against the acceptance criteria P1–P3)
1. **(P2) The existing Show/Hide comments toggle also hides finding cards.** Both inline and outside-the-diff cards are gated by `commenting.showComments` (`diff-viewer/comments.ts:13`, the same flag that gates GitHub threads at `CodeLine.tsx:68` and `FileCard.tsx:91`). Line bars, labels, file dots and group counts stay visible, so the diff is clean but findings are still discoverable. This replaces "OutsideFindings independent of `showComments`" from v2/v3. New R18.
2. **(P2) D1 changed: dismissed findings stay as muted cards.** FindingCard already renders dismissed findings muted, with a "dismissed" tag and an active Dismiss toggle (`FindingCard.tsx:50-65,107`). So Dismiss visibly changes state and can be undone on this tab. Counts, dots and line markers count only **active** (non-dismissed) findings. New R19.
3. **(P3) Sticky group header:** `position: sticky; top: 0` plus an opaque background on the FileGroup header. New R20.
4. **(P3) Collapse a card to one line.** The FindingCard inline variant keeps its chevron next to the new X (v3 replaced it). Clicking the header still toggles expand (`FindingCard.tsx:56`); collapsed = the header row only. New R21.
5. **(P3) Empty state "Review not run yet".** If the PR has no review runs, the summary row shows a muted "Review not run yet" and no counts or dots. This is a new text element not in the mockups, explicitly requested by P3. New R22.
6. **(P2) Explicit test "PR without reviews → groups present"** in `reviews.it.test.ts`, plus "no LLM call": the route reads only `pr_files` and reviews. New R23.
7. **(P1) Demo data.** Seeded PR #482 has only core files and null patches, so P1 (five groups, comment under the line) can't be shown on it. New Step 12b extends the seed with a PR that has files of all five roles, real patches and findings on rendered lines. This assumes changing `server/src/db/seed.ts` is allowed; only migrations are "do not touch".

## Amendments (v3, after comparing with the reference implementation sketch)
1. **One client source for the overlay.** Group counts, file dots and inline cards all come from `usePrReviews` (latest-per-agent, non-dismissed — D1). The client does **not** read `finding_lines`. The server still fills `finding_lines` to satisfy the contract. This removes the client-vs-server filter-parity risk and the extra `smartDiff` cache invalidations: grouping depends only on files, not on findings. `DiffFindingApi.flaggedPaths` is dropped; FileCard shows the dot when it has ≥1 finding for its path.
2. **`classifyFile` is a standalone, route-independent export.** It lives in its own file `server/src/modules/reviews/smart-diff/classify.ts`, with no imports beyond `@devdigest/shared` and `reviews/constants.ts`. Reason: at L08 the same classifier becomes a pre-prompt filter in `reviews/run-executor.ts` (same module, so no cross-module import). The grouping/build logic lives separately in `smart-diff/build.ts`.
3. **Test-first for the classifier.** Step 3 is split: 3a writes the table test (path → role) and runs it red; 3b implements the rules until it is green. The rule order becomes an explicit, tested decision.
4. D9 hook now calls only `refetchReviews()`; there's no `smartDiff` invalidation to trigger.

## Amendments (v2, after the reference checklist)
1. **Classifier moved server-side.** New route `GET /pulls/:id/smart-diff` returns the existing `SmartDiffResponse` (`server/src/vendor/shared/contracts/review-api.ts:91-93`, same in client). Chain: route → `ReviewService.smartDiff` → existing `ReviewRepository.getPull/getPrFiles/reviewsForPull` (`server/src/modules/reviews/repository.ts:31-40,61-63`) → pure helper `server/src/modules/reviews/smart-diff.ts` (v3: split into `smart-diff/classify.ts` + `smart-diff/build.ts`).
   - Ring: module-local pure domain helper, not reviewer-core (single-module mapping, not review/grounding logic — skill `onion-architecture`, "Where does it go" step 3).
   - Lives in the existing `reviews` module, following the intent precedent (`reviews/routes.ts:48`, `reviews/intent.ts`) → `server/src/modules/index.ts` does **not** change. A separate `smart-diff` module (the "intent/smart-diff" note at `modules/index.ts:23`) would need the reviews repository, which onion rule 7 and depcruise `no-cross-module-internals` forbid; intent already lives in `reviews`.
   - The v1 client-side classifier (DiffTab constants/helpers rules) is **removed**.
2. **Contract change.** `SmartDiffRole` → `['core','tests','wiring','docs','boilerplate']` in **both** `brief.ts` copies, byte-identical (identical today, verified with `diff`). Update `server/test/contracts.test.ts:107`. `pseudocode_summary` omitted (`.nullish()`, `brief.ts:94`). `split_suggestion` is **required** (`brief.ts:113-117`) → smallest valid value `{ too_big: false, total_lines: Σ(additions+deletions), proposed_splits: [] }`; no UI.
3. **Client data.** New `useSmartDiff(prId)` + `queryKeys.smartDiff`, invalidated by the existing invalidators (`useFindingAction`, `useDeleteRun`, `useInvalidatePrRuns().history()` — already called when a run finishes).
   - ~~Superseded by v3 #1.~~ **One source of truth for "which files have findings": server `finding_lines`** (= `start_line` of latest-per-agent, non-dismissed findings). Group counts and file dots read only `finding_lines`.
   - Inline cards need full records → `usePrReviews`, filtered by the same rule (`latestAgentFindings` minus dismissed). Parity of the two filters pinned by tests on both sides (see Risks).
4. **Anchor = `start_line`.** Key `lineKey('RIGHT', f.start_line)`, mirroring `keysForLine` + `partitionThreads` (`diff-viewer/comments.ts:34-36,63-74,89-106`). Replaces the v1 `Map<newNo>` + "last rendered line of the range". D3 rewritten: default = bar + label + card only on the `start_line` row; whole-range marking is an option.
5. **Severity visuals** from `SEV` (`client/src/vendor/ui/primitives/tokens.ts:6-14`, used by `SeverityBadge` in `Badge.tsx:52-77`). `SEV` labels are "Critical/Warning/Suggestion" (no "blocker"), so the only addition is 3 i18n keys for marker words. No own palette.
6. **i18n.** All existing `prReview.json` `smartDiff` keys kept (`coreLabel`, `wiringLabel`, `boilerplateLabel`, `largeTitle`, `largeBody`, `filesCount`, `findingLines`, `groupedByRole`). Added as flat keys: `testsLabel`, `docsLabel`, subtitles, toggle labels and the other missing ones (Step 11). No `roles.*` restructure.
7. Skill map rerun for the server files; verification now includes server typecheck, unit tests, onion check, `.it` tests.
8. D1–D9 kept (still unconfirmed); D1/D2/D3 reworded for the server source and the `start_line` anchor.

## Decisions (confirmed by the user, 2026-12-02)
| # | What | Where | Checked | Decision (recommendation in **bold**) |
|---|---|---|---|---|
| D1 | Which findings count and get cards | `client/src/components/findings-summary/helpers.ts:5`; server equivalent `server/src/modules/pulls/routes.ts:131-139`; `client/INSIGHTS.md:19` | PR list uses latest-per-agent | **Latest review per agent (`kind==='review'`, key `agent_id ?? review.id`). (v4) Cards show all of them; dismissed and accepted are muted by FindingCard, and Dismiss can be undone right there. Counts, dots, line markers and server `finding_lines` use only active (non-dismissed) findings.** |
| D2 | `start_line` not a rendered RIGHT line, or patch null | `comments.ts:84-106`, `server/src/db/seed.ts:186-191` (seeded patches are null) | — | **File keeps dot + count; card goes to a file-body footer "N finding(s) outside the diff" (mirrors `OutdatedComments`). One section not in the mockups, so findings are never silently dropped. Findings on files not in `pr_files` aren't shown on this tab.** |
| D3 | Range findings | mockups 1 & 3 | — | **Bar, label, card all at `start_line` only.** Option: bar + label on every rendered RIGHT line in `[start_line, end_line]`, card still at `start_line`. |
| D4 | Collapse defaults | `FileCard.tsx:35-37`, `diff-viewer/constants.ts:4` | Mockup 1 shows small files collapsed | **Keep FileCard ≤200-line auto-open. docs/boilerplate groups start collapsed even with findings (header count is the signal). Local state, not reset on data refresh.** |
| D5 | Toggle persistence | `PrDetailView.tsx:55-63` | — | **Local `useState`, default Smart order.** Alt: `?order=original`. |
| D6 | `package.json` group | mockup 1 vs the rules | — | **Boilerplate (basename, any depth), pinned in the server table test.** Alt: rules as given → core. |
| D7 | Copy/colours for tests & docs groups | mockups show only core/wiring/boilerplate | — | **"Tests — Checks the change — verify coverage", "Docs — Documentation — skim". Colours: core `var(--accent)`, wiring `var(--warn)`, tests `var(--code-add-text)`, docs `var(--info)`, boilerplate `var(--text-muted)`** (inference) |
| D8 | Inline card X | mockup 3; FindingCard has no X (`FindingCard.tsx:74`) | — | **X hides the card for this view; the line's label becomes a button that reopens it. (v4) The chevron stays next to X, so the card can also be collapsed to one line (P3).** |
| D9 | Auto-refresh while on the diff tab | RunStatus mounts only in FindingsTab (`FindingsTab.tsx:104`); `usePrActiveRuns` polls while active (`client/src/lib/hooks/reviews.ts:30-36`) | — | **Small hook in PrDetailView: when `reviewRunning` goes true→false, call `refetchReviews()`.** (v3: smart-diff grouping doesn't depend on findings, so no smart-diff refetch.) |

## Goal
On the PR "Files changed" tab: group files by role in reviewer order (computed on the server), add a Smart/Original toggle, and overlay the latest agent findings — per-group count of files with findings, per-file dot, per-line severity bar + label + inline FindingCard (Accept/Dismiss/close).

## Out of scope
`pseudocode_summary` / "What this does" (mockup 3); split-suggestion UI (`largeTitle`/`largeBody` stay unused); any Agent runs tab change; diff filters; findings on LEFT (deleted) lines; schema/migration changes.

## Requirements
| R# | Requirement | Steps | Tests (case) |
|---|---|---|---|
| R1 | "first match wins" rules | 3 | `server/test/smart-diff.test.ts` table: one row per rule + `__tests__/__snapshots__/x.snap`→boilerplate, `.claude/skills/security/SKILL.md`→wiring, `e2e/README.md`→tests (decision in a comment), `src/config.ts`→core, `src/vite.config.ts`→wiring, `src/api/index.ts`→wiring, `package.json`→D6, `Makefile`→core |
| R2 | order core→tests→wiring→docs→boilerplate | 3, 7 | smart-diff.test: `groups` in role order, `pr_files` order inside a group |
| R3 | group header: chevron, square, label + subtitle, "N files" | 6, 7, 11 | DiffTab.test: "Core logic", subtitle, "2 files" |
| R4 | empty groups not rendered | 3, 7 | smart-diff.test: no docs files → no docs group; DiffTab.test: no "Docs" |
| R5 | docs & boilerplate collapsed by default | 6 | DiffTab.test: boilerplate file hidden until header click; core visible |
| R6 | "REVIEWER-ORDERED DIFF", "9 files · +247 -38" | 7, 10, 11 | DiffTab.test header text |
| R7 | Smart / Original toggle (Original = GitHub order, no groups) | 5, 7 | DiffTab.test: "Original order" → no headers, `pr.files` order, `aria-pressed` |
| R8 | lock files → boilerplate | 3 | smart-diff.test: `yarn.lock`, `package-lock.json`, `pnpm-lock.yaml`, `Cargo.lock` |
| R9 | group count = files with findings | 3, 7 | client `DiffTab/helpers.test.ts` `countFlagged`: 2 files with 5 findings → 2; smart-diff.test: those two files have non-empty `finding_lines` (contract); DiffTab.test: "2" before "2 files" |
| R10 | file dot; GitHub counter kept | 8 | DiffTab.test: flagged file has "Has findings" dot; MessageSquare counter still renders |
| R11 | inline FindingCard under the line, with X | 4, 8, 9 | FindingCard.test (`onClose`); DiffTab.test: card under `start_line`, Accept → `mutate`, X hides, label reopens |
| R12 | bar + label blocker/warning/suggestion | 4, 9, 11 | findings.test `markerFor` = highest severity; DiffTab.test shows "blocker" |
| R13 | auto-refresh after a run | 2, 10 | `useRefetchWhenRunsSettle.test`: true→false once, other transitions none |
| R14 | Agent runs tab unchanged | 9 | existing FindingCard/FindingsPanel tests green |
| R15 | `/pulls/:id/smart-diff` returns a valid `SmartDiffResponse`, workspace-scoped | 3, 4 | `server/test/reviews.it.test.ts`: 200 + `SmartDiff.parse`; unknown id → 404 |
| R16 | role enum extended in both copies | 2 | `contracts.test.ts:107` parses all five roles, rejects `'foo'` |
| R17 | e2e 05 keeps passing | 12 | `e2e/specs/05-pr-diff.flow.json` |
| R18 | (P2) finding cards hidden by the same toggle as GitHub comments | 7, 8, 9 | DiffTab.test: click "Hide comments" → finding title gone (inline + outside footer); bar/label/dot/count still present; "Show comments" brings them back |
| R19 | (P2) Accept/Dismiss change state; dismissed stays visible muted, not counted | 7, 10 | DiffTab.test: dismissed finding → card with "dismissed" tag, file has no dot if it's the only one, group count excludes it; `countFlagged` ignores dismissed |
| R20 | (P3) sticky group header | 6 | DiffTab.test: group header style has `position: sticky` (jsdom can't scroll; visual check in the demo) |
| R21 | (P3) card collapses to one line | 9 | FindingCard.test (`onClose` variant): header click hides the rationale, the title stays; chevron present next to X |
| R22 | (P3) "Review not run yet" empty state instead of zero counters | 7, 10, 11 | DiffTab.test: `hasReviews=false` → text shown, no `●` counts; `hasReviews=true` + 0 findings → no text, no counts |
| R23 | (P2) grouping works before the first review, no model call | 4 | reviews.it.test: PR with files and no reviews → 200, groups present, all `finding_lines: []` |
| R24 | (P1) demo PR shows all five groups and a comment under a line | 12b | manual demo check + e2e 05 still green |

## Failure modes
| FM# | Input | Failure | Behaviour | Test |
|---|---|---|---|---|
| FM1 | `useSmartDiff` | loading / error | Flat Original-order diff, no groups/dots/counts; no toast in the component (`client/INSIGHTS.md:14`) | DiffTab.test: smart-diff undefined → flat list |
| FM2 | route | PR missing / other workspace | `NotFoundError` → 404 via `repo.getPull(workspaceId, prId)` | reviews.it.test |
| FM3 | finding `file` | not in `pr_files` | Ignored in `finding_lines`, no card | smart-diff.test |
| FM4 | `start_line` | not rendered / patch null | D2 footer | findings.test (`partitionFindings`, null patch → all outside); DiffTab.test seed-like case |
| FM5 | several findings on one line | — | Cards stacked; marker = highest severity | findings.test |
| FM6 | `pr_files` | empty | `groups: []`, `total_lines: 0`; client shows existing "No changed files." | smart-diff.test; DiffTab.test |
| FM7 | path drift (in `pr.files` but not in smart-diff, refresh race) | — | Client appends unmatched `pr.files` to core; smart-diff paths missing from `pr.files` skipped | client `DiffTab/helpers.test.ts` |
| FM8 | accept/dismiss | request fails | Global toast only; caches unchanged | none (existing) |
| FM9 | reviews | `[]` / no runs | `finding_lines: []` everywhere; no overlay | smart-diff.test |

## Constraints applied
- Rings: pure helper with no drizzle/db/fastify imports; service builds its own repository; thin route calls only its own service — skill `onion-architecture` rules 2–3; depcruise `application-no-infra`, `routes-go-through-service` (`.claude/skills/onion-architecture/scripts/onion.depcruise.cjs:26-41`).
- No cross-module reach → route in `reviews`, `modules/index.ts` unchanged — skill `onion-architecture` rule 7; `onion.depcruise.cjs:50-54`.
- Contracts: both vendored copies, byte-identical; reviewer-core reads the server copy — root `AGENTS.md`; skill `zod`.
- Errors via `AppError`/`NotFoundError` (`server/src/modules/reviews/service.ts:164-165` pattern).
- Route input validated with `IdParams` (`reviews/routes.ts:48`); workspace-scoped via `getPull(workspaceId, …)` — skill `security` (A01).
- Client: API only through `src/lib/hooks`, keys only via `queryKeys` (`client/AGENTS.md`; `client/INSIGHTS.md:17`; `client/src/lib/hooks/keys.ts:1-4`); `src/components/diff-viewer` must not import the route's `FindingCard` → render prop like `DiffCommentApi` (`comments.ts:9`), skill `frontend-ui-architecture`; strings in `messages/en`; severity visuals from `SEV` (`tokens.ts:6-14`); border longhands only (`client/INSIGHTS.md:36`); reset the ref before refetch (`client/INSIGHTS.md:35`); no toasts in components (`client/INSIGHTS.md:14`); latest-per-agent semantics (`client/INSIGHTS.md:19`).
- Follow the mockups strictly, no extra controls (user memory).
- `engineering-insights` before finishing (root `AGENTS.md`).

## Affected files
`PR` = `client/src/app/repos/[repoId]/pulls/[number]/_components`, `DV` = `client/src/components/diff-viewer`.

| File | New/Changed | Layer | Skills (from ROUTES) |
|---|---|---|---|
| `server/src/vendor/shared/contracts/brief.ts` | Changed | domain model | onion-architecture, security, typescript-expert, zod |
| `client/src/vendor/shared/contracts/brief.ts` | Changed | vendored contract | security, typescript-expert, zod |
| `server/test/contracts.test.ts` | Changed | test | typescript-expert |
| `server/src/modules/reviews/constants.ts` | Changed | domain values | onion-architecture, security, typescript-expert |
| `server/src/modules/reviews/smart-diff/classify.ts` | New | domain helper (pure, route-independent; reused by run-executor at L08) | onion-architecture, security, typescript-expert |
| `server/src/modules/reviews/smart-diff/build.ts` | New | domain helper (pure) | onion-architecture, security, typescript-expert |
| `server/test/smart-diff-classify.test.ts` | New | unit test (table, written first) | typescript-expert |
| `server/src/modules/reviews/service.ts` | Changed | application | onion-architecture, security, typescript-expert |
| `server/src/modules/reviews/routes.ts` | Changed | presentation | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/test/smart-diff.test.ts` | New | unit test | typescript-expert |
| `server/test/reviews.it.test.ts` | Changed | integration test | typescript-expert |
| `client/src/lib/hooks/keys.ts` | Changed | lib/hooks | frontend-ui-architecture, security, typescript-expert |
| `client/src/lib/hooks/reviews.ts` | Changed | lib/hooks | frontend-ui-architecture, security, typescript-expert |
| `DV/findings.ts`, `DV/constants.ts`, `DV/styles.ts`, `DV/index.ts` | New/Changed | shared component logic, styles, API | frontend-ui-architecture, security, typescript-expert |
| `DV/findings.test.ts` | New | test | frontend-ui-architecture, react-testing-library, typescript-expert |
| `DV/DiffViewer/DiffViewer.tsx`, `DV/FileCard/FileCard.tsx`, `DV/CodeLine/CodeLine.tsx` | Changed | shared components | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `DV/OutsideFindings/OutsideFindings.tsx` (+ `index.ts`) | New | shared component | .tsx: frontend-ui-architecture, react-best-practices, security, typescript-expert · index.ts: frontend-ui-architecture, security, typescript-expert |
| `PR/FindingCard/FindingCard.tsx` | Changed | route component | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `PR/FindingCard/styles.ts` | Changed | route styles | frontend-ui-architecture, security, typescript-expert |
| `PR/FindingCard/FindingCard.test.tsx` | Changed | test | frontend-ui-architecture, react-testing-library, typescript-expert |
| `PR/DiffTab/DiffTab.tsx` | Changed | route component | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `PR/DiffTab/{constants.ts,helpers.ts,styles.ts}` | New | route-local values, join logic, styles | frontend-ui-architecture, security, typescript-expert |
| `PR/DiffTab/{helpers.test.ts,DiffTab.test.tsx}` | New | tests | frontend-ui-architecture, react-testing-library, typescript-expert |
| `PR/DiffTab/_components/FileGroup/*`, `PR/DiffTab/_components/OrderToggle/*` | New | children (mirrors `RunHistory/_components`) | .tsx: frontend-ui-architecture, react-best-practices, security, typescript-expert · .ts: frontend-ui-architecture, security, typescript-expert |
| `PR/PrDetailView/PrDetailView.tsx` | Changed | route view | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `PR/PrDetailView/useRefetchWhenRunsSettle.ts` | New | route-local hook | frontend-ui-architecture, security, typescript-expert |
| `PR/PrDetailView/useRefetchWhenRunsSettle.test.ts` | New | test | frontend-ui-architecture, react-testing-library, typescript-expert |
| `client/messages/en/prReview.json`, `client/messages/en/shell.json` | Changed | strings | none |
| `client/specs/smart-diff.md` (new), `client/specs/README.md` | New/Changed | spec | none |
| `e2e/specs/05-pr-diff.flow.json` | Changed | e2e | none |
| `server/src/db/seed.ts` | Changed (v4, Step 12b) | infrastructure / seed data | per ROUTES (not re-checked) |
| `client/INSIGHTS.md`, `server/INSIGHTS.md` | Changed | insights | none |

## Contract changes
- Both `brief.ts` copies (`:89`): `SmartDiffRole = z.enum(['core', 'tests', 'wiring', 'docs', 'boilerplate'])`. Nothing else.
- `SmartDiffResponse` already exists in both `review-api.ts` copies (`:91-93`).
- Verify: `diff server/src/vendor/shared/contracts/brief.ts client/src/vendor/shared/contracts/brief.ts` → no output.

## Diagram
```mermaid
flowchart LR
  subgraph server
    R[GET /pulls/:id/smart-diff<br/>reviews/routes.ts] --> S[ReviewService.smartDiff]
    S -->|getPull, getPrFiles, reviewsForPull| Repo[(ReviewRepository)]
    S --> H[smart-diff/build.ts<br/>buildSmartDiff]
    H --> C[smart-diff/classify.ts<br/>classifyFile]
    RE[run-executor.ts<br/>L08 pre-prompt filter] -.-> C
  end
  subgraph client
    PDV[PrDetailView<br/>usePrReviews → latestAgentFindings − dismissed] --> DT[DiffTab<br/>useSmartDiff · toggle · join pr.files · countFlagged]
    DT -->|findingApi: findings,<br/>renderFinding=FindingCard| DV[DiffViewer → FileCard → CodeLine]
  end
  DT -.->|HTTP| R
```

## Steps

### Step 1 — Spec
- Files: `client/specs/smart-diff.md` (format of `client/specs/intent.md`), one index line in `client/specs/README.md`.
- Content: R1–R17, final D1–D9, classifier table, endpoint, source-of-truth note.
- Done when: listed in the index.

### Step 2 — Contract
- Files: both `brief.ts` copies; `server/test/contracts.test.ts:107`.
- Skills: zod, typescript-expert.
- Done when: files byte-identical, both typechecks pass.
- Tests: contracts test parses one group per role (all five) and asserts `SmartDiffRole.safeParse('foo').success === false`.

### Step 3 — Server pure helpers (test-first)
- Files: `reviews/constants.ts` (`SMART_DIFF_ROLE_ORDER`, `SMART_DIFF_RULES: {role, re: RegExp[]}[]` in first-match order boilerplate → tests → wiring → docs, core fallback), `reviews/smart-diff/classify.ts`, `reviews/smart-diff/build.ts`, `server/test/smart-diff-classify.test.ts`, `server/test/smart-diff.test.ts`.
- **3a — table test first.** Write `smart-diff-classify.test.ts` as an `it.each` table path → role (all R1/R8 rows + D6 + `Makefile`). Import `classifyFile` from `classify.ts` (a stub returning `'core'`) and run it red. The three ordering cases (`__tests__/__snapshots__/x.snap`, `.claude/skills/security/SKILL.md`, `e2e/README.md`) each get a one-line comment explaining which rule wins and why.
- **3b — implement** the rules until the table is green.
- `classify.ts` exports only `classifyFile(path): SmartDiffRole`. It imports only `SmartDiffRole` (type) from `@devdigest/shared` and the rules from `reviews/constants.ts`: no db, fastify, repository or HTTP types. Reason: L08 reuses it as a pre-prompt filter in `reviews/run-executor.ts`.
- Regexes, no glob dependency. Directory rules match any path segment `(^|/)dir/`; basename rules `(^|/)name$`.
  - boilerplate: `\.lock$`, `(^|/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$`, `(^|/)(dist|build)/`, `(^|/)__snapshots__/`, `\.snap$`, `\.generated\.`, `\.min\.js$`, `(^|/)package\.json$` (D6)
  - tests: `\.test\.tsx?$`, `\.spec\.ts$`, `(^|/)(test|tests|__tests__)/`, `^e2e/`
  - wiring: `(^|/)index\.(ts|js)$`, `\.config\.`, `(^|/)tsconfig[^/]*\.json$`, `(^|/)\.eslintrc`, `(^|/)\.env`, `(^|/)docker-compose[^/]*\.yml$`, `(^|/)\.(github|claude)/`
  - docs: `\.md$`, `(^|/)docs/`, `(^|/)(README|CHANGELOG)`, `(^|/)LICENSE$`
- `build.ts` exports:
  - `findingLinesByFile(reviews: {agentId: string|null; id: string; kind: string; findings: {file: string; startLine: number; dismissedAt: Date|null}[]}[]): Map<string, number[]>` — input newest-first; keep `kind==='review'`, first review per `agentId ?? id`, non-dismissed findings; lines unique, ascending.
  - `buildSmartDiff(files: {path; additions; deletions}[], linesByFile): SmartDiffResponse` — empty groups omitted; `split_suggestion = {too_big:false, total_lines:Σ, proposed_splits:[]}`.
- Input types are local structural types (no import from `src/db` — depcruise `application-no-infra`).
- Insights: `client/INSIGHTS.md:19` (mirror latest-per-agent).
- Done when: output passes `SmartDiff.parse`.
- Tests: `smart-diff-classify.test.ts` covers R1, R8 and FM8. `smart-diff.test.ts` covers R2, R4, R9, FM3, FM6 and FM9, plus: dismissed findings excluded; an older run of the same agent excluded; `SmartDiff.parse(result)` succeeds.

### Step 4 — Server service + route
- `reviews/service.ts`: `async smartDiff(workspaceId, prId)` — `getPull` → `NotFoundError('Pull request not found')`; `getPrFiles(prId)`; `reviewsForPull(prId)`; map rows to helper inputs; return `buildSmartDiff`.
- `reviews/routes.ts`: `app.get('/pulls/:id/smart-diff', { schema: { params: IdParams } }, …)` → `getContext` → `service.smartDiff` (mirrors `:48-51`).
- Reads persisted `pr_files` only, no GitHub call (DiffTab mounts after `GET /pulls/:id` refreshed them, `pulls/routes.ts:212-230`).
- Skills: onion-architecture, fastify-best-practices, security.
- Done when: `check.sh` reports no new violations.
- Tests: `server/test/reviews.it.test.ts` via `app.inject` (`:180-193`): PR with files + a review → 200, `SmartDiff.parse` OK, `finding_lines` contains the finding's `start_line`; PR with files and **no reviews** → 200, groups present, all `finding_lines` empty (R23); unknown id → 404.

### Step 5 — Client hook + keys
- `client/src/lib/hooks/keys.ts`: `smartDiff: (prId) => ["smart-diff", prId] as const`.
- `client/src/lib/hooks/reviews.ts`: `useSmartDiff(prId)` → `api.get<SmartDiffResponse>(\`/pulls/${prId}/smart-diff\`)`, `enabled: !!prId`, `import type` from `@devdigest/shared`. No extra invalidations: the client uses smart-diff only for grouping, which depends on files, not findings (v3).
- Insights: `client/INSIGHTS.md:17`.
- Done when: no literal keys outside `keys.ts`.
- Tests: via DiffTab.test (hook mocked).

### Step 6 — OrderToggle + FileGroup
- Files: `PR/DiffTab/_components/OrderToggle/*`, `PR/DiffTab/_components/FileGroup/*`, `PR/DiffTab/constants.ts` (`COLLAPSED_BY_DEFAULT = new Set(['docs','boilerplate'])`, `ROLE_COLOR` per D7, `ROLE_LABEL_KEY` / `ROLE_SUBTITLE_KEY` role → flat i18n key).
- OrderToggle: two `<button type="button" aria-pressed>` (kit `Toggle` is a switch, `primitives/Toggle.tsx`).
- FileGroup: header `<button aria-expanded>` — chevron, colour square, label, subtitle; right side `● N` (only N > 0, `aria-label` from `flaggedFiles`) then `filesCount`. Initial open = `!COLLAPSED_BY_DEFAULT.has(role)`.
- (v4, R20) Header wrapper is sticky: `position: 'sticky', top: 0, zIndex: 1, background: 'var(--bg)'` (an opaque background so code doesn't show through; use the page background token the PR page already uses).
- Done when: matches mockups 1, 2, 4. Tests in DiffTab.test.

### Step 7 — DiffTab composition
- Files: `PR/DiffTab/DiffTab.tsx`, `PR/DiffTab/helpers.ts` + `helpers.test.ts`, `PR/DiffTab/styles.ts`.
- New props: `findings` (all latest-per-agent, incl. dismissed — D1), `hasReviews: boolean`, `additions`, `deletions`, `repoFullName`, `headSha`.
- (v4) `activeFindings = findings.filter(f => !f.dismissed_at)` feeds `flaggedPaths`/`countFlagged` (R19). All `findings` go to `findingApi` for cards.
- (v4, R22) If `!hasReviews`, the summary row shows muted `t("smartDiff.reviewNotRun")` and no group counts are rendered.
- (v4, R18) Cards follow the existing `showComments` state, which is already passed in `DiffCommentApi.showComments`; no new state.
- Data: `const { data: smart } = useSmartDiff(prId)`; `const action = useFindingAction()`.
- helpers: `joinGroups(smart, prFiles)` (maps group paths to `PrFile` by path for the patch, skips unknown, appends unmatched `prFiles` to core — FM7); `flaggedPaths(findings)` (Set of `f.file` from the client findings, v3); `countFlagged(groupFiles, flagged)`.
- Header: `SectionLabel icon="Code"` `t("smartDiff.title")`; keep the existing Show/Hide comments button in `right` (strings moved to i18n). Below: summary row + OrderToggle.
- Smart + data → FileGroup + `DiffViewer` per group. Original, or smart-diff missing (FM1) → one flat `DiffViewer files={files}`.
- `findingApi = { findings, renderFinding: (f, onClose) => <FindingCard f={f} defaultExpanded onClose={onClose} onAction={(a) => action.mutate({findingId: f.id, action: a, prId})} pending={action.isPending} repoFullName headSha/> }` (mirrors `FindingsPanel.tsx:28,93-96`).
- Insights: `client/INSIGHTS.md:14`.
- Done when: R3–R7, R9, R18, R19, R22, FM1 hold.
- Tests: `helpers.test.ts` (FM7, `countFlagged` ignoring dismissed); `DiffTab.test.tsx` (NextIntl with `prReview` + `shell`; `vi.mock` hooks as in `FindingsPanel.test.tsx:7-9`) — 4 flow tests:
  - (a) grouping/order/collapse/empty group/sticky style;
  - (b) overlay: count, dot, label, card, Accept, X + reopen, null-patch footer, dismissed muted and not counted;
  - (c) Hide comments hides finding cards (inline + footer) while bar/label/dot/count stay;
  - (d) Original order, smart-diff missing, and the "Review not run yet" empty state.

### Step 8 — diff-viewer findings API + FileCard
- Files: `DV/findings.ts` + `findings.test.ts`, `DV/constants.ts`, `DV/index.ts`, `DV/DiffViewer/DiffViewer.tsx`, `DV/FileCard/FileCard.tsx`, `DV/OutsideFindings/*`, `DV/styles.ts`.
- `findings.ts`: `interface DiffFindingApi { findings: FindingRecord[]; renderFinding: (f, onClose) => ReactNode }`; `findingKey(f) = lineKey('RIGHT', f.start_line)`; `partitionFindings(fileFindings, renderedKeys) → { matched: Map<string, FindingRecord[]>, outside }` (mirror of `partitionThreads`); `markerFor(list)` = highest severity by `COUNTED_SEVERITIES` order from `@/components/findings-summary`.
- `DV/constants.ts`: `MARKER_KEY: Record<Severity, 'markerBlocker'|'markerWarning'|'markerSuggestion'>` — the only severity map added.
- FileCard: hoist `renderedKeys` into its own `useMemo` (shared by threads and findings); `fileFindings = findingApi?.findings.filter(f => f.file === file.path)`; dot when at least one of them is not dismissed (v4), next to the comment counter, same pattern (`FileCard.tsx:63-74`), `aria-label` `diffViewer.hasFindings`; per line pass `keysForLine(ln)` lookups into `matched` to CodeLine; render `<OutsideFindings>` (title `diffViewer.outsideDiffTitle`) at the end of the body **only when `commenting?.showComments !== false`** (v4, R18; same gate as `OutdatedComments` at `FileCard.tsx:91`).
- `markerFor(list)` ignores dismissed findings; a line whose only findings are dismissed gets no bar or label, but its muted card still renders (v4, R19).
- Without `findingApi` behaviour unchanged (`client/src/test/smoke.test.tsx:27-45`).
- Done when: R10, D2, D3 hold.
- Tests: `findings.test.ts`: key = `RIGHT:start_line`; DEL-only line doesn't match; null patch → all outside; mixed severities → CRITICAL wins.

### Step 9 — CodeLine marker + FindingCard inline variant
- Files: `DV/CodeLine/CodeLine.tsx`, `PR/FindingCard/{FindingCard.tsx, styles.ts, FindingCard.test.tsx}`.
- CodeLine with findings: row `borderLeftWidth/Style/Color = SEV[marker].c` (longhands); right-aligned `<button>` label `Icon[SEV[marker].icon]` + `t(\`diffViewer.${MARKER_KEY[marker]}\`)` in `SEV[marker].c`, click reopens closed cards (D8); local `closed: Set<string>`; cards in the `cs.thread` rail after GitHub threads, rendered only when `commenting?.showComments !== false` (v4, R18; same gate as `CodeLine.tsx:68`). The bar and label are not gated.
- FindingCard optional `onClose`: when set, `IconBtn icon="X" label={t("finding.close")}` is added **next to** the chevron (v4, R21; wrapped with `stopPropagation`), and the header click still toggles expand, so collapsed = one line; meta row shows `t("finding.lineRef", {line: lineLabel(f)})` instead of the file `MonoLink` (mockup 3); otherwise unchanged (R14).
- Insights: `client/INSIGHTS.md:36-37`.
- Tests: FindingCard.test `onClose` case — "line 11" shown, no file link, X calls `onClose` once and the body stays expanded; chevron is present; header click collapses to the title row (rationale hidden) and clicking again expands (R21).

### Step 10 — PrDetailView
- Files: `PR/PrDetailView/PrDetailView.tsx`, `PR/PrDetailView/useRefetchWhenRunsSettle.ts` (+ test).
- `const diffFindings = useMemo(() => latestAgentFindings(runs), [runs])` (D1 v4: dismissed are kept; DiffTab filters them out for counts).
- Pass `findings`, `hasReviews={runs.some(r => r.kind === 'review')}` (R22), `additions={pr.additions}`, `deletions={pr.deletions}`, `repoFullName`, `headSha={pr.head_sha}` to DiffTab.
- `useRefetchWhenRunsSettle(reviewRunning, refetchReviews)` — ref updated before the callback (D9, `client/INSIGHTS.md:35`).
- Done when: on the diff tab a finishing run refreshes counts, dots and cards.
- Tests: `renderHook` + `rerender`: true→false → 1 call; false→false, true→true → 0; new callback identity alone doesn't fire.

### Step 11 — Strings
- `prReview.json` `smartDiff`: keep all existing keys; `coreLabel` value → "Core logic" (mockup); add `testsLabel` "Tests", `docsLabel` "Docs"; `coreSubtitle`, `testsSubtitle`, `wiringSubtitle`, `docsSubtitle`, `boilerplateSubtitle` (mockup copy + D7); `title` "Reviewer-ordered diff", `summary` "{files} files · ", `smartOrder` "Smart order", `originalOrder` "Original order", `flaggedFiles` "{count} files with findings", `reviewNotRun` "Review not run yet" (v4), `showComments` "Show comments ({count})", `hideComments` "Hide comments ({count})".
- `prReview.json` `finding`: `close` "Close", `lineRef` "line {line}".
- `shell.json` `diffViewer`: `hasFindings` "Has findings", `markerBlocker` "blocker", `markerWarning` "warning", `markerSuggestion` "suggestion", `outsideDiffTitle` "{count} finding(s) outside the diff".
- Done when: no inline user-visible strings in touched files. Tests: component tests render the real message files.

### Step 12 — e2e
- `e2e/specs/05-pr-diff.flow.json`: keep all steps, add `["wait","--text","Core logic"]` after the `tab=diff` wait.
- Seeded files are all core (`server/src/db/seed.ts:187-191`; `src/config.ts` doesn't match `\.config\.`); core is expanded → "src/config.ts" stays visible. The seeded CRITICAL finding (`seed.ts:219-228`) gives core "● 1" and the D2 footer (patch null).

### Step 12b — Demo data (v4, R24)
- File: `server/src/db/seed.ts`. Add one more seeded PR (do not change #482, which e2e 05 depends on).
  - Files of all five roles, each with a small real unified `patch`: e.g. `src/middleware/ratelimit.ts` (core), `src/middleware/ratelimit.test.ts` (tests), `src/api/public/index.ts` and `src/config/app.config.ts` (wiring), `docs/rate-limits.md` (docs), `package-lock.json` (boilerplate).
  - One review with findings whose `start_line` falls on a rendered RIGHT line of a patch, covering all three severities, and one dismissed finding.
- Reuse the existing seed helpers and patterns for PR #482 (`seed.ts:186-228`). Keep it idempotent the same way the existing seed is.
- Done when: `./scripts/dev.sh` shows on the new PR five groups, collapsed docs/boilerplate, counts, dots and a card under a line; e2e 05 still green.
- Tests: none new (demo data). Run the server `.it` tests to confirm the seed doesn't break fixtures that count PRs; if a test counts seeded PRs, update its expectation.

### Step 13 — engineering-insights
- Run the skill.
- `client/INSIGHTS.md`: findings reach diff-viewer only via `DiffFindingApi.renderFinding`; the overlay (counts, dots, cards) uses only `usePrReviews`, and `finding_lines` is not read by the client.
- `server/INSIGHTS.md`: smart-diff lives in the reviews module; `classifyFile` is route-independent in `smart-diff/classify.ts` (L08 reuses it from run-executor); role order + first-match rules are in `reviews/constants.ts`; latest-per-agent is also implemented in `smart-diff/build.ts`, next to `pulls/routes.ts:131-139`.

## Verification commands
| Package | Command |
|---|---|
| server | `pnpm typecheck` |
| server | `pnpm exec vitest run --exclude '**/*.it.test.ts'` |
| server | `.claude/skills/onion-architecture/scripts/check.sh` (from repo root) |
| server | `pnpm exec vitest run .it.test` (DB; new route in `reviews.it.test.ts`) |
| client | `pnpm typecheck` |
| client | `pnpm test` |
| contracts | `diff server/src/vendor/shared/contracts/brief.ts client/src/vendor/shared/contracts/brief.ts` (no output) |
| e2e (optional) | `./scripts/e2e.sh` |

## Risks / open questions
- D1–D9 unconfirmed.
- **Filter parity (reduced in v3).** The UI reads only the client filter, so a card can't appear without a dot or the reverse. The server copy in `smart-diff/build.ts` (for `finding_lines`) can still drift from `pulls/routes.ts:131-139` and the client; that's invisible on this tab but matters for future consumers. Promoting the rule to one shared place is a follow-up.
- `split_suggestion.too_big` always `false` — placeholder until a split feature exists; don't render it.
- `(^|/)build/` classifies source folders named `build` as boilerplate.
- (v4) The sticky header needs an opaque background token that matches the PR page; verify visually, since jsdom can't check scrolling.
- (v4) A new seeded PR could change counts that other e2e/it tests assert (PR list "7" etc.); Step 12b says to check this.
- (v4) The "Review not run yet" text is the only UI element not in the mockups besides the D2 footer; both come from explicit acceptance criteria.
- `pr_files` has no `ORDER BY` (`pulls/routes.ts:258`, `pull.repo.ts:33`); "GitHub order" is insertion order in practice (inference). Smart order uses the same order inside each group.
- Path equality is exact; no `./` normalisation.

## Left for reviewers
- Architecture: smart-diff inside `reviews` instead of a new module (`modules/index.ts:23` note); structural input types in `smart-diff/build.ts`; `classify.ts` free of route/db deps (no `db/rows` import); render-prop boundary between `components/diff-viewer` and the route's FindingCard; diff-viewer importing `COUNTED_SEVERITIES` from `components/findings-summary`.
- Security: new GET is workspace-scoped via `getPull(workspaceId, id)` + `IdParams`; read-only, no GitHub/LLM call. LLM rationale/suggestion still render only through the kit `Markdown` in FindingCard.

Not checked by the planner: exact `IdParams` definition; whether `SEV` is exported from the `@devdigest/ui` barrel (it is — `client/src/vendor/ui/primitives/index.ts:2`).
