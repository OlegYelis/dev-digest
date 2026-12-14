# Insights — client

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.
If Claude keeps getting it wrong anyway, promote it to `client/AGENTS.md`.

## What Works

## What Doesn't Work
- 2026-12-13 — `direction: rtl` + `text-overflow: ellipsis` to clip a path from the start clipped both ends in Chrome — split the path into a shrinking folder span (ellipsis) and a `flex-shrink: 0` `file:line` span instead (…/BlastRadiusCard/_components/BlastTree › CallerPath)

## Codebase Patterns
- 2026-12-13 — `BlastRadiusCard` takes optional `children`, rendered after a divider OUTSIDE the `data &&` block (visible while blast loads/errors); OverviewTab passes `<HistoryAccordion prId />` there, so the card stays unaware of history. History errors are shown inline by `ApiError.code` (`github_not_configured` → noToken), never toasted (…/BlastRadiusCard/BlastRadiusCard.tsx, …/HistoryAccordion).
- 2026-12-13 — SUPERSEDES 2026-12-01 Overview entry — the right cell is now `BlastRadiusCard` (needs `prId, repoId, repoFullName, headSha`; `repoId` is for its Resync button → `useResyncRepoIntel`, which also invalidates `["blast-radius"]`). Heading text is `brief.block.blast`, the rest `blast.*`, so tests must provide both namespaces (_components/BlastRadiusCard/BlastRadiusCard.tsx).
- 2026-12-02 — Smart Diff finding cards have their own `DiffFindingApi.showCards` flag, separate from GitHub `commenting.showComments` in the diff-viewer API; DiffTab drives both from one `showNotes` state (one "Hide comments & findings" button, changed 2026-12-04 after PR feedback — two buttons was noise). Keep the two flags in the viewer: Original order passes no `findingApi`, so only comments are counted there (_components/DiffTab/DiffTab.tsx, src/components/diff-viewer/findings.ts)
- 2026-12-02 — Findings reach `components/diff-viewer` only through `DiffFindingApi.renderFinding` (render prop, so the viewer never imports the route's FindingCard); the diff-tab overlay (counts, dots, cards) reads only `usePrReviews` and never the server `finding_lines` (src/components/diff-viewer/findings.ts, _components/DiffTab/DiffTab.tsx).
- 2026-12-02 — A `position: sticky; top: 0` header inside a PR tab looks "not sticky" — PrDetailHeader is itself sticky at top 0 with zIndex 5, so it covers it; stick under it via `top: var(--pr-header-h, 0px)` (PrDetailHeader publishes its height with a ResizeObserver) and a zIndex below 5 (_components/PrDetailHeader/PrDetailHeader.tsx, DiffTab/_components/FileGroup/styles.ts)
- 2026-12-01 — Overview's top row is a `1fr 1fr` grid: INTENT card left, right cell reserved for Blast radius; `stale` comes from the server DTO, so the card only needs `prId` (src/app/repos/[repoId]/pulls/[number]/_components/OverviewTab).
- 2026-11-28 — Don't `removeQueries(skill(id))` in a delete mutation's onSuccess while the editor is still mounted — the observer refetches, gets 404 and flashes "not found" before `router.push`; just invalidate the list (src/lib/hooks/skills.ts › useDeleteSkill).
- 2026-11-28 — Every failed mutation is already toasted by the global `MutationCache.onError` (src/lib/providers.tsx) — components show only inline field errors (e.g. 409 under Name) and never toast errors themselves, or the user gets two toasts.
- 2026-11-28 — Kit `Donut` legend defaults to `$` + `toFixed(2)`; pass `valuePrefix="" decimals={0}` for counts (src/vendor/ui/charts/Donut.tsx).
- 2026-11-28 — Every route is a thin server `page.tsx` (+ `metadata` / `generateMetadata`) rendering a `"use client"` `_components/<Route>View` — a client `page.tsx` can't export metadata, so all tabs used to read just "DevDigest" (app/**/page.tsx).
- 2026-11-28 — Build React Query keys only through `queryKeys` and invalidate from components via hooks like `useInvalidatePrRuns(prId)` — the PR page used to repeat `["pr-runs", prId]` literals that would silently stop matching on a rename (src/lib/hooks/keys.ts).
- 2026-11-24 — SUPERSEDES 2026-11-23 "Per-run finding filters" entry — pill counts now follow "Hide low confidence" (`countBySeverity(visibleFindings(findings, hideLow))`) so a pill always matches its cards; the ACTIVE pill stays visible even at 0, otherwise hide-low could strand the user in an empty, uncleared severity filter (_components/FindingsPanel/FindingsPanel.tsx).
- 2026-11-24 — PR-list Findings popover must narrow reviews exactly like the server's `findings_by_severity` (latest review per agent) — use `latestAgentFindings`, or popover and counts disagree after a re-run (src/components/findings-summary/helpers.ts).
- 2026-11-23 — Task briefs may say a UI piece "already exists" when the starter stripped it (PR-list Findings column, timeline severity icons were missing) — grep/open the app before trusting it; both now come from `FindingsSummary` (src/components/findings-summary).
- 2026-11-23 — Hover popovers inside the PR table must use `position: fixed` from `getBoundingClientRect()` and stay DOM children of the trigger — the table card has `overflow: hidden` (clips absolute popovers) and a DOM-child popover keeps `mouseleave` from firing while hovering it (src/components/findings-summary/styles.ts › popover).
- 2026-11-23 — Per-run finding filters (hide-low, severity) live as state in FindingsPanel and go through `visibleFindings(findings, hideLow, severity)`; counts come from `countBySeverity` over the unfiltered run — `SeverityBadge` renders "icon Label count", so "N LABEL" pills read `SEV[sev].c/label` directly (_components/FindingsPanel/helpers.ts).
- 2026-11-22 — Show money via `formatCost` / `RunCostBadge` only — null means "no data" and renders `—` (never `$0.00`), a real 0 renders `$0.0000` (src/components/run-cost-badge).
- 2026-11-22 — Adding a PR-list column = `COLUMN_KEYS` + `GRID` in constants.ts + a cell in PRRow + `list.columns.<key>` in messages/en/prReview.json; header and rows share `GRID` (src/app/repos/[repoId]/pulls/constants.ts).

## Tool & Library Notes
- 2026-11-29 — Pass `now` explicitly to next-intl `useFormatter().relativeTime(date, new Date())` — the app sets no global `now`, so without it next-intl logs `IntlError: ENVIRONMENT_FALLBACK` (in tests too) (src/app/conventions/_components/ConventionsView/ConventionsView.tsx)
- 2026-11-24 — pnpm `supportedArchitectures` REPLACES the host platform, it doesn't add to it — always list `current` (`os: [current, win32, linux]`, same for cpu/libc), else e.g. macOS arm64 gets only win32/linux x64 binaries and `next dev` breaks (client/pnpm-workspace.yaml).
- 2026-11-24 — `node_modules` is shared by Windows and Linux (dual-boot NTFS drive) — `supportedArchitectures: os [win32, linux]` in pnpm-workspace.yaml installs next-swc, lightningcss, tailwind oxide and sharp for both OSes; without it `next dev` on Linux fails on win32-only binaries (client/pnpm-workspace.yaml).

## Recurring Errors & Fixes
- 2026-12-13 — SUPERSEDES 2026-12-01 Overview grid entry — `1fr 1fr` lets a wide child (fixed-width SVG) grow its column and squeeze the other card; use `minmax(0, 1fr) minmax(0, 1fr)` so wide content scrolls instead (…/OverviewTab/styles.ts › topRow)
- 2026-12-13 — Splitting link text into flex/inline-flex spans gives the link a spaced accessible name ("src/ a.ts:1"), breaking `getByRole("link", { name })` — render the full label in a visually-hidden span and mark the visual parts `aria-hidden` (…/BlastTree › CallerPath)
- 2026-11-29 — A kit `Modal` opened from inside a disabled card looked faded — the card's `opacity: 0.6` applies to all descendants, even `position: fixed`; the kit Modal isn't portaled, so portal it (`createPortal(..., document.body)`) when rendering inside dimmed/transformed containers (src/components/confirm-delete-modal/ConfirmDeleteModal.tsx)
- 2026-11-29 — `pnpm typecheck` TS2742 "inferred type of 's' cannot be named without a reference to csstype" when a styles.ts entry spreads a shared `CSSProperties` const with `satisfies` — use `as CSSProperties` on those entries (src/app/skills/_components/AddSkillMenu/_components/CreateSkillModal/styles.ts)
- 2026-11-28 — Native `<select>` option popups rendered white with light text (unreadable in dark theme) — the popup ignores the select's transparent bg; fixed once in the kit: `color-scheme` per `[data-theme]` in styles.css + themed `<option>` bg/color in SelectInput (src/vendor/ui/kit/SelectInput.tsx).
- 2026-11-28 — RunStatus re-fired `onDone` (invalidate runs + refetch reviews) on EVERY parent re-render after a run finished — the parent passes a fresh callback each render and the `wasRunning` ref was never reset; reset it before calling `onDone` (regression test in RunStatus.test.tsx) (_components/RunStatus/RunStatus.tsx).
- 2026-11-23 — SUPERSEDES 2026-11-23 borderColor entry — it was a real bug, not noise: `borderColor`/`borderWidth` are shorthands too, so changing `borderColor` next to `borderLeftColor` warns; use per-side longhands (`borderTopColor`… ) only (_components/FindingCard/styles.ts › card).
- 2026-11-23 — React "Updating a style property during rerender (borderColor)… (borderLeftColor)" stderr in FindingsPanel tests is pre-existing noise from FindingCard's focused-border style, not a test failure — ignore unless fixing FindingCard (_components/FindingCard).

## Session Notes
### 2026-11-23 — severity counters (Agent runs) + Findings column + timeline icons
- Built per-run severity pills + filter in FindingsPanel; then added the PR-list Findings column and timeline severity icons after the user pointed out the brief's "already exists" was wrong for this starter (needed a new server field `findings_by_severity`).
- `engineering-insights` was invoked by the model on its own (per CLAUDE.md "before finishing"), not by the user; later entries in this session were added by following the skill's rules without re-invoking it.
- Verified in the browser on a demo PR (#3, deliberately bad code): counts == cards per level, click filters, second click clears, zero levels hidden, no API request on click. Hide-low + severity combo is test-only — real findings were all ≥ 90% confidence.

## Open Questions
