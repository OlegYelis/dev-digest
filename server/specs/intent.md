# PR intent — server

A separate, cheap classifier call derives what a PR is meant to do. The result is stored per PR, injected into the reviewer prompt, and used by a deterministic out-of-scope filter. Code lives in `src/modules/reviews/` (`intent.ts`, `helpers.ts`, `constants.ts`); no new module.

## Endpoints
- `GET /pulls/:id/intent` returns `PrIntentRecord | null` (404 if the PR is not in the workspace). `stale` is computed on read: `head_sha !== pull.head_sha`.
- `POST /pulls/:id/intent/detect` (rate limit 10/min) detects and stores, returns the record. A classifier failure is `AppError('intent_failed', …, 502)`.
- The model is `container.featureModel(ws, 'review_intent')` (default openrouter `deepseek/deepseek-v4-flash`), changed via `PUT /settings` `feature_models.review_intent`.

## Record (`pr_intent`)
`intent`, `in_scope[]`, `out_of_scope[]`, `risk_areas[] {label, kind: security|dependency|performance|data|other}`, `head_sha`, `confidence: high|low`, `sources[] {kind: pr_title|pr_body|issue|doc|files, ref, status: used|unavailable|skipped, reason?}`, `provider`, `model`, `detected_at`. Migration generated with `pnpm db:generate` (CHECK on confidence and on `sources` being an array).

## Inputs
1. PR title, body, and the files outline (`outlineDiff`: file paths, +/- counts and `@@` hunk headers only, never diff body lines; max 200 files, 20 hunks per file).
2. Linked issues (max 5): closing keywords first, then issue URLs, then plain `#N`. A "issue" that is a pull request is `skipped` (`is_pull_request`); an error is `unavailable`.
3. Plan/spec docs (max 5, each capped at 8000 chars in the prompt, 200 KB download):
   - github blob links of the PR's own owner and relative repo links (`[plan](docs/x.md)`, `./specs/x.md`, `/server/specs/x.md`) are read through `getFileText` (relative ones at the PR head sha; `..` is rejected); a blob link to a different owner never uses the PAT: it is rewritten to `raw.githubusercontent.com/<o>/<r>/<ref>/<path>` and downloaded via `fetchUrl`;
   - any `https` URL ending in `.md/.mdx/.txt`, or a gist, is downloaded with `container.fetchUrl` (SSRF guard, no credentials); failure is `unavailable` with `fetch_failed: <status>`;
   - notion.so, notion.site, *.atlassian.net, linear.app, docs.google.com, drive.google.com, and any https URL shaped like `/browse/ABC-123` or `/wiki/` (any host) are never fetched: `unavailable`, reason `auth_required`;
   - any other link whose path or markdown link text matches plan/spec/specification/design/rfc/adr/prd/ticket/issue is a doc source `unavailable` with reason `unsupported_link` (not fetched; counts toward low confidence and the "Missing context" line);
   - all other links (badges, CI) are ignored.
4. If `container.github()` is not configured, GitHub-backed sources are `unavailable` (`github_not_configured`) and detection continues.

Plans and specs are authoritative: sources are labelled `Plan/spec: <ref>` (issues `Ticket: <ref>`), and the system prompt tells the model to derive scope primarily from them, to say when one is unavailable, and not to guess its content. The body cap for the classifier is `INTENT_BODY_MAX_CHARS = 16000` (an inline plan in the body); the reviewer's own description cap stays 4000. Truncated body/doc gets `reason: 'truncated'`.

`confidence` is `low` when the body is empty, any source is `unavailable`, or any source is `truncated`; otherwise `high`.

## In the review run
Right after "Diff ready": "Detecting PR intent". A cached intent with the same head sha is reused ("Intent: cached (sha …)"); otherwise it is detected and an info line "Intent classifier: provider/model · ~N tokens in · sources: … · confidence=…" is logged. Any error logs "Intent unavailable — reviewing without scope filter: …" and the run continues. The reviewer prompt gets a `## PR intent` section (wrapped untrusted) after the description with intent, scope lists and "Risk areas: …"; findings carry `scope` (not persisted). After grounding, the scope filter drops out-of-scope findings except: security findings ≥ WARNING are always kept, and the single most severe (then most confident) CRITICAL/WARNING one is kept as the signal; SUGGESTIONs are never the signal. Score is recomputed. `prompt_assembly.intent` is written to the trace.

## Logging
Two pino records per run: `intent: classifier call` and `review: prompt components`, each with provider, model, per-component chars/tokens (chars/4 estimate), token counts and sources `{kind, ref, status}`. No body, issue or doc text; URLs are logged as host+path only.

## Tests
`test/intent-helpers.test.ts` (refs, links, confidence, stale), `test/intent.it.test.ts` (routes, source handling, staleness, run integration, classifier failure), `reviewer-core/test/intent.test.ts`.
