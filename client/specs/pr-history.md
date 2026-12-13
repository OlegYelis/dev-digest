# PR history — client

"Prior PRs touching these files" accordion in the right Overview cell, under Blast radius after a divider. Design: `docs/plans/prior-prs/mockup-history.jsx` + `prior-prs.png`; plan: `docs/plans/prior-prs.md` (R1–R8, H1–H10, FM1–FM12). Strings: `brief.history.{title,error,noToken}`, `brief.noHistory`.

- **Data.** `usePrHistory(prId)` → `GET /pulls/:id/history` (contract `PrHistory`), key `queryKeys.prHistory`, `retry: false`, `staleTime` 5 min (H3).
- **Slot (R1).** `BlastRadiusCard` takes optional `children`, rendered after a divider outside the `data &&` block, so it shows while blast loads or fails. OverviewTab passes `<HistoryAccordion prId />`.
- **Header (R6, R7).** A real `<button type="button" aria-expanded>`: History icon, title, count `Badge` (only once data is loaded; may be 0), rotating chevron. Collapsed by default. The only control; rows have no links (H10).
- **Row (R5).** Timeline dot + line (none on the last row), mono accent `#N`, title, `Avatar` + author · `merged_at.slice(0,10)`, `notes` via kit `Markdown`.
- **States (R8, H7, FM12).** Expanded: loading → `Skeleton`; `ApiError.code === "github_not_configured"` → `history.noToken`; other error → `history.error`; empty → `noHistory`. No toast.
- **Tests.** `HistoryAccordion.test.tsx`, plus the children case in `BlastRadiusCard.test.tsx`.
