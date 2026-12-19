# Project Context

Repository Markdown docs (specs, docs, insights) that a user attaches to agents and skills. At run time
they are read from the repo's checkout and injected into the review prompt as untrusted data. This page
explains how it works (explanation + reference). Endpoints and `PROJECT_CONTEXT_GLOBS` are in
[../README.md](../README.md); UI side in [../../client/docs/project-context.md](../../client/docs/project-context.md);
spec: [../../specs/2026-12-14-project-context.md](../../specs/2026-12-14-project-context.md).

Code: `src/modules/context/` (discovery, edits, attachments), `src/modules/reviews/run-executor.ts` +
`helpers.ts` (run-time), `reviewer-core/src/prompt.ts` (prompt assembly).

## Run-time flow

```mermaid
flowchart TD
  A[Agent context_paths + injected skills' context_paths] -->|resolveRunDocPaths| B[Deduped ordered path list]
  B -->|empty| Z[No section, specs null, specs_missing empty]
  B -->|projectContext.readForRun| C{Checkout?}
  C -->|clonePath null| N[Log: no checkout, run continues without context]
  C -->|yes| D[Per path: validate, read, apply local edit]
  D -->|refused / not found / empty| M[specs_missing + skip log line]
  D -->|ok| E[budgetProjectContext: 40k per doc, 120k per run]
  E -->|over total cap| M
  E -->|injected| F[assemblePrompt: Project context section]
  F --> G[Trace: specs_read, specs_missing, prompt_assembly.specs, log]
```

1. **Resolve.** `resolveRunDocPaths` (`reviews/helpers.ts:242`) = agent paths first, then each injected skill's
   paths (checked, enabled, not injection-flagged) in skill order; first occurrence wins. Resolved once at run
   start (`run-executor.ts:231-235`). No new LLM call is made.
2. **Read.** `ProjectContextService.readForRun` (`context/service.ts:156`) is reached through
   `container.projectContext`. Per path, in order: invalid path or no glob match → `refused`; read returns null
   (missing, escapes the checkout, too big) → `not found`; a local edit replaces the committed text; blank → `empty`.
   No `clonePath` → a single `no_checkout` result. It reads the working checkout, never the PR head.
3. **Caps.** `budgetProjectContext` (`reviews/helpers.ts:260`), limits `PROJECT_CONTEXT_LIMITS`:
   a doc over 40,000 chars is cut to 40,000 plus a `[… truncated: first 40000 of N characters]` marker (the
   marker is not charged to the run cap). The first doc that would push the total past 120,000 chars, and every
   later doc, is dropped with reason `over total cap`.
4. **Inject.** Only when at least one doc survives, `specs: [{path, content}]` is passed to reviewer-core
   (`run-executor.ts:257`). `assemblePrompt` (`reviewer-core/src/prompt.ts:118-124,148`) adds
   `## Project context` to the user message: a fixed rules line (`PROJECT_CONTEXT_RULES`, `prompt.ts:42`), then
   one `<untrusted source="project-context:<path>">…</untrusted>` block per doc, in order. `</untrusted>` inside
   a doc is escaped; `"`, `<`, `>`, `\` and control chars in the path label are replaced. `INJECTION_GUARD`
   (`prompt.ts:16-18`) names project context documents as data. With no docs the user message is unchanged.
5. **Trace and log** (`run-executor.ts:361-362`, `:456-475`):
   - `specs_read` = injected paths in order; `specs_missing` = skipped paths (default `[]`; older stored traces
     are normalized on read, `run.repo.ts:190-195`); `prompt_assembly.specs` = the section body.
   - Log lines carry paths and sizes only, never doc text:
     `Project context: skipped <path> (<reason>)`, `Project context: truncated <path> (first N of M characters)`,
     `Project context: <path> (edited) (~n tokens), … (~total tokens)`, and
     `Project context unavailable — repository has no checkout`.
   - A read failure does not fail the run: all attempted paths go to `specs_missing`.

Skip reasons: `refused`, `not found`, `empty`, `over total cap`.

## Local-edit model

Edits are DevDigest-side only; the checkout, git and GitHub are never written.

```mermaid
sequenceDiagram
  participant UI
  participant Svc as ProjectContextService
  participant FS as Checkout file
  participant DB as project_context_edits
  UI->>Svc: PUT doc (path, content)
  Svc->>FS: read committed text
  alt content equals committed
    Svc->>DB: delete edit
  else differs
    Svc->>DB: upsert content + sha256(committed)
  end
  UI->>Svc: GET doc
  Svc->>FS: read committed text
  Svc->>DB: get edit
  Svc-->>UI: content (edit), committed_content, base_changed
```

- Table `project_context_edits`, primary key `(repo_id, path)`, columns `content`, `base_sha256`, `updated_at`
  (`src/db/schema/context.ts`); rows cascade with the repo.
- Save (`service.ts:102-113`): 400 if the path is not valid or not found, or content exceeds 200,000 chars.
  Saving text identical to the committed file deletes the edit.
- Effective text = the edit if present, else the committed file. It is used for the list (size, tokens), the doc
  view and the run injection.
- Diff: `GET doc` returns `committed_content` (only when edited) so the UI diffs it against `content`.
- `base_changed` (`service.ts:98`) is `sha256(current committed text) !== base_sha256`: the file changed upstream
  after the edit was saved. The edit is kept, nothing is merged; the UI shows a header line in the diff block.
- `DELETE doc` discards the edit and the committed text applies again.

## Attachments

`context_paths text[]` on `agents` and `skills` (max 50 paths, 512 chars each, deduped). Validated in the service,
not by Zod, so failures are 400 `invalid_context_paths`. Attached paths need not exist in a checkout. Writing them
does not bump the agent version or create a skill version.
