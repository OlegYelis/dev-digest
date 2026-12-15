# PR Brief (client)

Overview tab card that shows the cached brief and generates it on demand. Server side: [../../server/docs/pr-brief.md](../../server/docs/pr-brief.md).

## Pieces (reference)
- Hooks `src/lib/hooks/brief.ts`: `usePrBrief(prId)` (`GET /pulls/:id/brief`, may be `null`), `useGenerateBrief(prId)` (`POST`, writes the response into the query cache).
- Components `pulls/[number]/_components/PrBrief/`: `BriefBanner` (summary, generate/refresh, `stale` badge, `missing` inputs), `BriefRiskAreas`, `ReviewFocusCard`. Composed in `OverviewTab`.
- Strings: `messages/en/brief.json`.

## Deep links into the diff
Risk and focus items open the Diff tab at a file/line via `?tab=diff&file=<path>&line=<n>`. `PrDetailView` parses `file`/`line` (`parseTarget`) and passes the target to `DiffTab`; switching tab clears both params.

On arrival `DiffTab` starts in Smart order (instead of the default GitHub order), opens the target group and card, outlines it, and scrolls the exact code row (`CodeLine` `lineRef`, not its inline finding cards) to the viewport center with `scrollIntoView({ block: "center" })`. Center rather than top: `--pr-header-h` is not published yet on first load, and the sticky Smart group header would cover a top-aligned row (`FileCard.tsx`).
