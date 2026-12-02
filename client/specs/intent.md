# PR intent — client

INTENT card on the PR Overview tab (`_components/IntentCard`), in the left cell of a `1fr 1fr` grid row at the top; the right cell is reserved for Blast radius; Description stays below. Strings are in `messages/en/brief.json` (`intent.*`).

- **Header.** Target icon + "INTENT" label, then the badges and one `Button kind="secondary" icon="RefreshCw"` (loading while detecting): "Detect intent" when empty, "Re-detect" otherwise. No other controls.
- **Body.** The intent text quoted in italics; two columns "IN SCOPE" (green label) and "OUT OF SCOPE" (muted) with small muted-dot bullets; when `risk_areas` is not empty, a divider, a "RISK AREAS" section label (warning-triangle icon) and outlined pill chips with a kind icon (security → Shield, dependency → Boxes, performance → Zap, data → Database, other → AlertTriangle). Empty array hides the divider and the section.
- **Indicators.** Badge "Low confidence" when `confidence === 'low'`; muted line "Missing context: <refs of unavailable sources>" or "PR description is empty" (body source skipped); Badge "Outdated — PR updated" when `stale`.
- **Empty.** No record: short text and the Detect button. Loading: a skeleton.
- Hooks `usePrIntent(prId)` / `useDetectIntent(prId)` in `src/lib/hooks/reviews.ts`, key `queryKeys.prIntent`. The detect response is written into the cache; mutation errors are toasted by the global handler only.
- The run trace drawer shows a "PR intent (dynamic)" prompt block when `prompt_assembly.intent` is set.
- Tests: `IntentCard.test.tsx` (loaded + re-detect, risk areas hidden, empty, low-confidence/stale/missing, empty body).
