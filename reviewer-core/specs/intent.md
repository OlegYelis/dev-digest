# PR intent — reviewer-core

Pure functions in `src/intent.ts` (no I/O besides the injected `LLMProvider`):

- `outlineDiff(diff, caps)`: one line per file `path (+a −d)` plus its `@@ … @@` hunk headers; built only from `diff --git` / `@@` lines, so no added, removed or context lines reach the classifier. Caps: 200 files, 20 hunks per file.
- `buildIntentPrompt({title, body, sources, unavailable, outline})`: wraps every untrusted part with `wrapUntrusted`. Body cap `INTENT_BODY_MAX_CHARS = 16000` (separate from the reviewer's 4000), each source `MAX_SOURCE_CHARS = 8000`. The system prompt asks for short bullets, at most 5 grounded risk areas, no invented goals, and to say when context is missing. Sources labelled `Plan/spec: …` are authoritative for scope; unavailable ones are listed and must not be guessed.
- `classifyIntent({llm, model, input, timeoutMs, sessionId})` calls `completeStructured` with the `Intent` schema (`intent`, `in_scope`, `out_of_scope`, `risk_areas`).
- `renderIntent(intent)`: text for the `## PR intent` prompt section, including "Risk areas: …".
- `applyScopeFilter(findings)` (`scope` null counts as in_scope): out-of-scope security findings ≥ WARNING are kept; of the other out-of-scope findings only the most severe CRITICAL/WARNING (then highest confidence) survives as the signal; SUGGESTIONs are dropped.

`assemblePrompt` renders `## PR intent` (wrapped, followed by a trusted line to set each finding's `scope`; scope never lowers severity) after `## PR description` and before memory; without an intent the prompt is byte-identical. `reviewPullRequest` runs the scope filter after grounding only when `intent` is given, emits an info line, recomputes the score and returns `scopeFiltered`.
