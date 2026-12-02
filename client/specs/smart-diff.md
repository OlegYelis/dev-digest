# Smart diff — client

Files changed tab (`_components/DiffTab`): files grouped by role in reviewer order, plus an overlay of the latest agent findings. Strings: `messages/en/prReview.json` (`smartDiff.*`, `finding.close|lineRef`) and `shell.json` (`diffViewer.*`).

## Endpoint
`GET /pulls/:id/smart-diff` → `SmartDiffResponse` (server `reviews` module). Roles: `core, tests, wiring, docs, boilerplate` (both `brief.ts` copies). Computed from persisted `pr_files` only: no GitHub or LLM call, works before any review. Hook `useSmartDiff(prId)`, key `queryKeys.smartDiff`.

## Classifier (first match wins, server `reviews/constants.ts`)
boilerplate (lock files, `dist|build/`, `__snapshots__`, `.snap`, `.generated.`, `.min.js`, `package.json` at any depth) → tests (`.test.ts(x)`, `.spec.ts`, `test|tests|__tests__/`, `e2e/`) → wiring (`index.ts|js`, `.config.`, tsconfig, eslintrc, `.env*`, docker-compose, `.github|.claude/`) → docs (`.md`, `docs/`, README/CHANGELOG, LICENSE) → else core. Group order: core, tests, wiring, docs, boilerplate; empty groups omitted; file order inside a group is `pr_files` order.

## Behaviour
- Group header (sticky, opaque background): chevron, colour square, label + subtitle, `● N` files with findings (only N > 0, only when a review exists), "N files", then a bordered arrows button that collapses every file in the group and, on the next click, expands them all (opening the group if needed). docs and boilerplate start collapsed unless they contain findings (they also open when a finished review adds findings).
- Summary row: "N files · +A −D", "N files with findings", or muted "Review not run yet" when the PR has no review run (no counts then). Smart order / Original order toggle (`aria-pressed`, selected one is the primary button); **Original order is the default** and is a flat list in `pr.files` order with **no findings overlay**. While smart-diff loads or fails: flat list, no toast.
- Findings come only from `usePrReviews` (latest review per agent). Counts, dots and line markers use non-dismissed findings; dismissed ones stay as muted cards. `finding_lines` from the server is not read by the client.
- File dot ("Has findings") right after the file name; the GitHub comment counter stays. A finding anchors on the RIGHT line `start_line`: severity bar + label (blocker/warning/suggestion) on that row, and an inline FindingCard under it (Accept/Dismiss, X hides it for this view, the label reopens it, chevron collapses to one line). A start line that is not a rendered line (or a null patch) goes to a footer "N finding(s) outside the diff".
- Two separate toggles, both default to shown: "Hide comments (N)" (N = GitHub comments; in both orders, only when comments exist; hides inline threads and outdated comments, the file counter stays) and "Hide findings (N)" (N = findings shown, dismissed included; Smart order only, when findings exist; hides finding cards, bars/labels/dots/counts stay). Deliberate deviation from the P2 "same toggle" wording: each button counts exactly what it hides.
- Group and file dots are red (`var(--crit)`, 8px); the file dot sits right after the file name. Role square colours: core blue, tests purple, wiring orange, docs teal, boilerplate gray.
- Finishing a run refetches reviews on this tab (`useRefetchWhenRunsSettle`).

## Out of scope
`pseudocode_summary`, split-suggestion UI, findings on deleted lines, filters.

## Tests
`DiffTab.test.tsx`, `DiffTab/helpers.test.ts`, `diff-viewer/findings.test.ts`, `FindingCard.test.tsx` (inline variant), `useRefetchWhenRunsSettle.test.ts`; server `smart-diff-classify.test.ts`, `smart-diff.test.ts`, `reviews.it.test.ts`, `contracts.test.ts`.
