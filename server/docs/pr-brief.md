# PR Brief (server)

One structured LLM call over PR **facts** (never hunks) → summary, risk areas and a "where to look" list, cached per PR in `pr_brief`. Module: `src/modules/brief/`. Spec: [../../specs/2026-12-14-pr-brief.md](../../specs/2026-12-14-pr-brief.md).

## API (reference)
| Route | Behaviour |
|---|---|
| `GET /pulls/:id/brief` | cached brief, or `null` when none / stored shape no longer parses. `stale = stored head_sha != current head sha` (`service.ts` `get`) |
| `POST /pulls/:id/brief` | generate or regenerate; returns the record. Rate-limited 10/min (`routes.ts`). `409 brief_in_progress` if one is already running for the PR, `400 config_error` when no provider is configured, `502 brief_failed` when the model call fails |

Model slot: `featureModel(workspaceId, 'risk_brief')`. System prompt: `src/prompts/brief.system.md`.

## Generate flow (explanation)
```mermaid
flowchart TD
  A[POST /pulls/:id/brief] --> B{in flight for PR?}
  B -- yes --> X[409 brief_in_progress]
  B -- no --> C[resolve model + LLM]
  C --> D[read in parallel, 10 s each]
  D --> D1[PR files + intent]
  D --> D2[blast radius via container.blast]
  D --> D3[up to 3 linked issues from GitHub]
  D --> D4[docs of enabled agents and skills via projectContext]
  D1 & D2 & D3 & D4 --> E[build prompt, 24k token budget]
  E --> F[one LLM call]
  F --> G[filter output to known files, clamp lengths]
  G --> H[upsert pr_brief]
```
Optional sources (blast, issues, docs) that fail or time out do not fail the brief: they are recorded in `missing` (`{input, ref?, reason}`), as are inputs dropped for budget (`over_budget`). Only the model call is fatal. Risks and focus items that reference files outside the PR / blast set are dropped (`filterOutput`); drops are logged, never the text.

## Line anchors (explanation)
Each changed-file row in the prompt carries the exact added/changed new-side line numbers, e.g. `src/a.ts +3 -1 [core] lines 11-12, 14, 79` (`hunkRanges` over the patch `+` lines, merged into ranges; at most `MAX_RANGES` = 8 per file, then `…`; a deletion-only hunk anchors on the preceding line). Only numbers reach the model, never hunk bodies (AC-6). After the allowed-file filter, `filterOutput` snaps each `review_focus.line` and each risk `file_ref` line suffix that falls outside the file's changed lines to the nearest changed line (tie goes to the lower; `snapLine`/`snapRef`). Files without ranges (blast-only) are left untouched.

Known limitation: the model sees no code, so it can attach a reason to a neighbouring changed line of the same file.

Limits live in `modules/brief/constants.ts` (e.g. `MAX_ISSUES`, `MAX_RISKS`, `MAX_FOCUS`, `SOURCE_TIMEOUT_MS`, `LLM_DEADLINE_MS`).

## Wiring notes
- `container.blast` is a `BlastReader` port (`modules/blast/types.ts`) shared by the blast route and the brief, so brief does not import the blast module.
- `extractIssueRefs` and the smart-diff classifier now live in `reviewer-core` (`src/issue-refs.ts`, `src/smart-diff.ts`) and are imported from `@devdigest/reviewer-core`.
- Contract: `PrBriefRecord` / `PrBriefStored` in `contracts/brief.ts`, in both vendored `shared` copies.
