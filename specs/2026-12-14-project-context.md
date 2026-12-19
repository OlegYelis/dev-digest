# Spec: Project Context — attach repository Markdown docs to agents and skills
Spec ID: 2026-12-14-project-context
Status: approved
Modules: server | client | reviewer-core
Design sources: design screenshots "Project Context (N6)", "Agents · Context tab", "Skill Editor · Context (project docs)", "Agent run · trace · Prompt assembly" (local PNGs supplied by the user: `image (3).png`–`image (6).png`); user text (requirements, Ukrainian, 2026-12-14); README.md Roadmap M5 "Project Context Folder" (README.md:88)
Supersedes: —

## Problem and user
A DevDigest user reviews PRs with agents that know only the diff, the PR text, skills and repo-intel. The team's own written rules — specs, architecture docs, incident notes ("module `api/` does not import `db/` directly") — live as Markdown in the repository but never reach the reviewer, so it cannot flag a PR that breaks a documented invariant. The user needs to pick which repository documents an agent (or every agent using a skill) reads, see what that costs in prompt tokens, and verify afterwards exactly which documents and which text went into a run.

## Goals / Non-goals
Goals:
- Discover Markdown documents in the active repository under configurable roots (default glob `**/{specs,docs,insights}/**/*.md`).
- A Project Context page to browse, preview and edit the discovered documents; an edit is kept by DevDigest as a local edit over the committed file and shown as a diff against it (Decision D-1).
- Manual attachment of documents to an agent (agent editor **Context** tab) and to a skill (skill editor **Context** tab, "Project context to use"), ordered, with a token estimate.
- At run time, read the attached documents from the repository and inject them into the review prompt under `## Project context` as delimiter-wrapped untrusted data, with no additional LLM call.
- Run transparency: the run trace lists the documents read (`specs_read`) with their token sizes, and the Prompt assembly shows the full injected text.

Non-goals:
- Automatic selection of documents from PR content — separate later feature (user requirement).
- Writing edits into the clone, the user's own checkout, a git branch, a commit or a GitHub PR — the clone is a read-only mirror reset to upstream on resync (`server/src/adapters/git/simple-git.ts:213-224`) and DevDigest does not know the user's checkout (D-1). Exporting a local edit back to the repository is a later feature.
- Creating new documents or folders and uploading files (design shows `+`, folder and upload icons) — a new file has no committed base to diff against and no repository path to live in (D-1).
- Chunking / embedding documents, the "chunks" count and the "Coverage" ring on the Project Context page (design) — no defined meaning in the requirements and adding context must not need an LLM/embedding call (D-1).
- Reading documents from the PR head; documents are read from the repository's default-branch checkout (see AC-22 and Untrusted inputs).
- A prompt-injection content scan of documents (as skills have) — documents stay untrusted, delimiter-wrapped and covered by the injection guard instead (AC-23, AC-25).
- The external CI runner (`agent-runner`, not in this repo, reviewer-core/CLAUDE.md) — it gets no project context in this feature.
- A settings UI for the search roots — they are server configuration (Q-4).

## User stories
- US-1: As a reviewer-agent owner, I want to see every Markdown spec/doc/insight in the repository and preview it, so that I know what context is available.
- US-2: As an agent owner, I want to attach and order documents on an agent and see the estimated token cost, so that the agent reviews against our written rules without blowing the prompt budget.
- US-3: As a skill author, I want to attach documents to a skill, so that every agent using the skill inherits them.
- US-4: As a user starting a review, I want the attached documents read from the repository and added to the prompt as untrusted data, so that the reviewer can cite the documented invariant a PR violates.
- US-5: As a user inspecting a run, I want to see which documents were read, their token sizes and the full injected text, so that I can trust and debug the review.
- US-6: As a user, I want to edit a document on the Project Context page and see my change as a diff against the committed file, so that I can sharpen the rules agents read without waiting for a commit.

## Decisions
- D-1 (resolves Q-1): **Editing is feasible and moderate in size; it is in scope as a DevDigest-side local edit.** Options weighed:
  - Write into the clone — rejected: every resync runs `reset --hard origin/<branch>` (`simple-git.ts:223`), which silently destroys the edit.
  - Write into the user's own working copy — rejected: DevDigest only knows its own clone under `cloneDir` (`server/src/platform/config.ts:67-68`), not where the user checked the repo out.
  - Commit to a branch / open a GitHub PR — rejected for now: needs write credentials, conflict handling and a review flow; a separate feature.
  - **Chosen:** store the edited full text per (repository, path) in DevDigest, together with a fingerprint of the committed text it was based on. Every read (list, preview, token estimate, run) uses the edited text when an edit exists, otherwise the committed file. The clone is never written, so resync cannot lose the edit; the diff is computed between the committed text and the edited text, reusing the line-diff approach the skill Versions tab already has (`client/src/app/skills/[id]/_components/SkillEditor/_components/VersionsTab/helpers.ts:8`). Existing i18n keys `context.mode.edit`, `context.editor.save`, `context.editor.saving` (`client/messages/en/context.json`) match this.
  - Cost: one new persisted record type, three endpoint operations (save, discard, read with diff base), an editor + diff view on the page. No change to the clone, git adapter, reviewer-core or trace contract.
  - Out: new file / folder, upload, Coverage ring, chunks (Non-goals).

- D-2: **Token estimate stays ⌈characters ÷ 4⌉** (AC-4), the heuristic the run executor uses for skills (`server/src/modules/reviews/run-executor.ts:278`, `loadSkills`), rather than the js-tiktoken `cl100k_base` adapter (`server/src/adapters/tokenizer/index.ts`, scoped to repo-intel only). Reason: the Context-tab figures, the skill token figures and the trace block total (AC-36, computed client-side the same way) stay consistent with each other. Switching all of them to a real tokenizer is a possible later change.

## Acceptance criteria (EARS)

### Discovery (server)
- AC-1 (US-1): WHEN the client requests the project-context document list for a repository, the API SHALL return every regular `.md` file in that repository's checkout whose repo-relative path matches a configured search glob (default `**/{specs,docs,insights}/**/*.md`), each with its repo-relative path, size and last-modified time. _(verify: fixture clone with `specs/a.md`, `server/docs/b.md`, `.devdigest/specs/c.md`, `insights/d.md`, `src/e.md`, `README.md` → list contains exactly a, b, c, d)_
- AC-2 (US-1): The API SHALL exclude from the list any path inside `.git/` or `node_modules/`, any path that resolves (after symlinks) outside the checkout, any file larger than `MAX_CHECKOUT_FILE_BYTES` (`server/src/platform/contained-read.ts:5`), and any path containing `"`, `<`, `>`, `\`, or a control character. _(verify: fixture with a symlink `specs/x.md -> ../../outside.md`, `node_modules/p/docs/y.md`, a 3 MB `docs/big.md` and `docs/a"b.md` → none listed)_
- AC-3 (US-1, US-2): The system SHALL assign each document a type of `specs`, `docs` or `insights` equal to the path segment, among those three, closest to the file name. _(verify: `docs/specs/x.md` → `specs`; `specs/docs/y.md` → `docs`; `server/insights/z.md` → `insights`)_
- AC-4 (US-1, US-2): The system SHALL estimate a document's tokens as ⌈characters ÷ 4⌉ of its text, the same heuristic the run executor uses for skills (`server/src/modules/reviews/run-executor.ts:278`, `loadSkills`). _(verify: 1,268-character document → 317 tokens)_
- AC-5 (US-1): WHEN the client requests one listed document by path, the API SHALL return its full text. _(verify: GET for `specs/a.md` → body equals file content)_
- AC-6 (US-1): IF a requested document path is absolute, contains `..`, does not match a search glob, or resolves outside the checkout, THEN the API SHALL reject the request with a 400 error envelope (`ApiErrorBody`, `server/src/vendor/shared/contracts/platform.ts`) and read nothing. _(verify: `../../etc/passwd.md`, `/etc/x.md`, `src/e.md` → 400)_
- AC-7 (US-1): IF the repository has no checkout yet (clone missing or still cloning), THEN the system SHALL answer the list request with an error whose code differs from the empty-list case and show the load-error text (`context.loadError`) on the page. _(verify: repo row with null `clone_path` → error code ≠ empty list; UI shows "Couldn’t load specs")_
- AC-8 (US-1): WHEN the user triggers a rescan, the system SHALL re-walk the checkout, return the new document count and refresh the displayed list. _(verify: add `specs/new.md` to fixture, rescan → list grows by 1)_

### Project Context page (client)
- AC-9 (US-1): The sidebar SHALL show a **Project Context** item in the WORKSPACE group directly after **Pull Requests**, linking to the active repository's Project Context page. _(verify: nav renders "Project Context" second in WORKSPACE; href `/repos/<id>/context`; active state when on that route)_
- AC-10 (US-1): WHILE the Project Context page is open, it SHALL show, as in the design, a left pane headed "PROJECT CONTEXT" with the discovered documents, a rescan button, and a footer "● {n} documents · ≈ {tokens} tokens total · refreshed {relative time}" — where tokens is the sum of AC-4 estimates of the effective text of all discovered documents and the time is the last list refresh / rescan, with no "Indexed" or "chunks" wording (the design's "Indexed: 12 files · 1,240 chunks" footer is replaced by user decision 2026-12-14; existing keys `context.chunks` / `context.indexStatus` are not used) — and a right pane with the selected document's name, a Preview / Edit toggle, the rendered Markdown of the effective text (AC-43), and "Used by {n} agents". _(verify: component test with 6 documents of 100 tokens each → 6 entries, footer "6 documents · ≈ 600 tokens total · refreshed …", selecting one renders its headings)_
- AC-11 (US-1): The "Used by {n} agents" count SHALL equal the number of distinct agents that attach the document directly or inherit it from a skill whose link on that agent is checked and which is enabled. _(verify: doc attached to agent A and to skill S linked+checked on agents A and B → "Used by 2 agents")_
- AC-12 (US-1): IF the repository has zero discovered documents, THEN the page SHALL show the empty state `context.empty.title` / `context.empty.body`. _(verify: empty fixture → "No spec files yet")_

### Project Context page — local edits (client + server)
(AC-43–AC-51 were added after AC-42; numbering is stable, not sequential.)
- AC-43 (US-6): The system SHALL use a document's effective text — its saved local edit when one exists, otherwise the committed file in the checkout — for preview, token estimates (AC-4, AC-16), the "Used by" page and run-time injection (AC-22). _(verify: save an edit adding 400 characters → token estimate grows by 100; next run injects the edited text)_
- AC-44 (US-6): WHEN the user switches a document to Edit, the page SHALL show its effective text in an editable text area with a **Save** button (`context.editor.save`). _(verify: click Edit → text area holds the effective text)_
- AC-45 (US-6): WHEN the user saves an edited text that differs from the committed text, the system SHALL store it as the document's local edit together with the committed text's fingerprint at that moment, without writing to the checkout. _(verify: save → GET document returns edited text; checkout file bytes unchanged)_
- AC-46 (US-6): WHEN the user saves a text identical to the committed text, the system SHALL remove the local edit for that document. _(verify: revert text by hand, save → document no longer marked edited)_
- AC-47 (US-6): WHILE a document has a local edit, the page SHALL show an "edited" text label on its row in the left list and, in the right pane below the content in both Preview and Edit modes, a diff block with a line diff of the committed text against the edited text (added lines `--ok`, removed lines `--danger`, monospace, as the skill Versions diff) and a **Discard edit** button; the Preview / Edit toggle keeps exactly two options. _(verify: edited doc → row shows the text "edited"; diff block with `+`/`-` lines and the button visible in Preview and in Edit; toggle has 2 options)_
- AC-54 (US-6): WHILE a document has no local edit, the page SHALL show no "edited" label, no diff block and no Discard edit button, matching the design. _(verify: unedited doc → none of the three present)_
- AC-48 (US-6): WHEN the user clicks Discard edit, the page SHALL ask for confirmation and, only after the user confirms, delete the local edit so the effective text is the committed file again. _(verify: click → confirmation shown; cancel → edit kept; confirm → preview equals checkout content, label and diff block gone)_
- AC-49 (US-6): IF the committed text has changed upstream since the edit was saved (fingerprint mismatch after a resync), THEN the page SHALL keep the local edit as the effective text, show one line in the diff block header saying the committed file changed since the edit (no separate banner), and diff against the current committed text. _(verify: save edit, change fixture file, rescan → the header line appears inside the diff block; no banner elsewhere; run still injects edited text)_
- AC-50 (US-6): IF an edit is saved for a path that is not a listed document or the text exceeds NFR-9, THEN the API SHALL reject it with 400 and keep the previous state. _(verify: PUT edit for `src/e.md` → 400; 250,000-char text → 400)_
- AC-51 (US-4, US-6): WHEN a run injects a document that has a local edit, the run-log project-context line SHALL mark that path as `(edited)`. _(verify: persisted `trace.log` line contains `specs/a.md (edited)`)_

### Agent editor — Context tab (client + server)
- AC-13 (US-2): The agent editor SHALL show a **Context** tab between **Skills** and the later tabs, reachable as `/agents/<id>?tab=context`. _(verify: tabs render Config, Skills, Context in that order)_
- AC-14 (US-2): WHILE the agent Context tab is open, it SHALL show the title "Project context", a badge "{attached} of {total} attached", a "Filter documents…" input, the hint "Order matters — earlier docs appear earlier in the assembled `## Project context` block. Toggle to attach.", one row per document of the active repository (drag handle, checkbox, file name, directory, type badge, **Preview** button) with attached documents first in their saved order followed by the rest grouped `specs`, `docs`, `insights` and sorted by path, and a footer "≈ {tokens} tokens" plus "Injected as an untrusted block (`## Project context`) into every run." _(verify: component test against the design: 2 attached of 7 → badge "2 of 7 attached", checked rows first)_
- AC-15 (US-2): WHEN the user checks, unchecks or drags an attached row, the system SHALL persist the agent's ordered list of attached repo-relative paths immediately, without a Save button, as the Skills tab does (`client/src/app/agents/[id]/_components/AgentEditor/_components/SkillsTab/SkillsTab.tsx:48-51`). _(verify: toggle → one write request with the new ordered path list; reload → same state)_
- AC-16 (US-2): The footer token figure SHALL equal the sum of AC-4 estimates of the agent's own attached documents that exist in the active repository. _(verify: attached docs of 120 and 197 tokens → "≈ 317 tokens")_
- AC-17 (US-2): WHEN the user types in the filter, the tab SHALL show only rows whose path contains the text (case-insensitive) while keeping the badge counts over the unfiltered list. _(verify: filter "rate" → only `rate-limiting.md`; badge still "2 of 7 attached")_
- AC-18 (US-1, US-2): WHEN the user clicks Preview on a row, the client SHALL open a preview panel showing the document's full effective text rendered as Markdown with the safe Markdown primitive (`client/src/vendor/ui/primitives/Markdown.tsx`), its type badge, its token estimate (AC-4), "Used by {n} agents" (AC-11), and an attach/detach toggle reflecting the document's current state in this agent or skill, whose change is persisted as in AC-15 and reflected in the list. _(verify: click Preview → panel with heading, badge, "≈ N tokens", "Used by N agents"; toggle attach → row becomes checked and badge count +1; a `<script>` in the doc is not executed)_ — Design note: the screenshots show only the Preview button (agent tab) and an eye icon (skill tab), not the preview surface itself; the panel contents come from the user's decision of 2026-12-14.
- AC-19 (US-2): IF a saved request contains an absolute path, a `..` segment, a path not matching a search glob, or more than the attached-documents cap (NFR-3), THEN the API SHALL reject it with 400 and keep the previous list. _(verify: PUT `["../x.md"]` → 400, GET unchanged)_

### Skill editor — Context tab (client + server)
(IDs AC-39–AC-42 were assigned after AC-38; numbering is stable, not sequential.)
- AC-39 (US-3): The skill editor SHALL show a **Context** tab between **Config** and **Preview**, reachable as `/skills/<id>?tab=context`. _(verify: tabs render Config, Context, Preview, Stats, Versions)_
- AC-40 (US-3): WHILE the skill Context tab is open, it SHALL show the title "Project context to use", a badge "{n} attached", a "Filter documents…" input, the hint "Any agent using this skill inherits these documents.", the same rows as AC-14 with an icon-only preview button, and a "SERIALIZES AS" block containing `## Project specifications` followed by one `- <path>` line per attached document in order. _(verify: 1 attached → badge "1 attached"; block text "## Project specifications\n- specs/public-api.md")_
- AC-41 (US-3): The skill Context tab SHALL follow AC-15, AC-17, AC-18 and AC-19 for persistence, filtering, preview and validation. _(verify: same tests run against the skill tab)_
- AC-42 (US-3): Attaching or detaching documents on a skill SHALL NOT create a new skill version or change the skill body. _(verify: attach → `/skills/:id/versions` count unchanged)_

### Run time (server + reviewer-core)
- AC-21 (US-4): WHEN an agent run starts, the run executor SHALL build the run's document list as the agent's attached paths in order, followed by the attached paths of each skill that is injected into that run (checked link, enabled, not blocked by the injection scan — `run-executor.ts` `loadSkills`) in the agent's skill order, keeping only the first occurrence of each path. _(verify: agent [a, b], skill S1 [b, c], skill S2 disabled [d] → [a, b, c])_
- AC-22 (US-4): WHEN the run's document list is non-empty, the run executor SHALL read each document's effective text (AC-43): the local edit if one exists for the PR repository, otherwise the file from the PR repository's checkout (default-branch worktree, not the PR head) through the contained-read guard (`server/src/platform/contained-read.ts`). _(verify: PR head modifies `specs/a.md`; injected text equals the default-branch version, or the local edit when one exists)_
- AC-23 (US-4): The review prompt SHALL contain, in the user message, a `## Project context` section with each read document in run order as its own delimiter-wrapped untrusted block whose delimiter identifies the document's repo-relative path. _(verify: reviewer-core prompt test → `<untrusted source="…specs/a.md…">` blocks in order inside `## Project context`)_
- AC-24 (US-4): The `## Project context` section SHALL include, outside the untrusted blocks, a line stating that the documents are project rules to check the diff against and that a finding relying on one names its path in the rationale. _(verify: prompt snapshot contains the line before the first block)_
- AC-25 (US-4): The injection guard appended to the system message (`reviewer-core/src/prompt.ts:16-28`) SHALL name project-context documents among the untrusted data whose instructions are ignored. _(verify: guard text contains "project context")_
- AC-26 (US-4): Adding project context SHALL NOT make any LLM or embedding call beyond the review call(s) the run already makes. _(verify: stub LLM provider records the same number of calls with and without attached docs)_
- AC-27 (US-4): IF the run's document list is empty or no document could be read, THEN the review engine SHALL omit the `## Project context` section and record `prompt_assembly.specs` as null. _(verify: agent without attachments → prompt byte-identical to today's)_
- AC-28 (US-4): IF an attached document is missing, unreadable, refused by the contained-read guard, or empty, THEN the run executor SHALL skip it, continue the run, add its path to the trace's `specs_missing` (AC-52), and add a run-log `info` line naming the skipped path and reason. _(verify: attach `specs/gone.md` that is not in the checkout → run `done`, `specs_missing` = [`specs/gone.md`], log "Project context: skipped specs/gone.md (not found)")_
- AC-29 (US-4): IF the PR repository has no checkout, THEN the run executor SHALL run the review without project context and log one `info` line saying project context was unavailable. _(verify: null `clone_path` → run `done`, no section, log line present)_
- AC-30 (US-4): IF a document exceeds the per-document cap (NFR-2), THEN the run executor SHALL inject only the first cap-length characters followed by a visible truncation marker and log the truncation. _(verify: 50,000-char doc → injected text 40,000 chars + marker)_
- AC-31 (US-4): IF adding the next document would exceed the per-run total cap (NFR-2), THEN the run executor SHALL skip that document and every later one, add each to `specs_missing` (AC-52), and log each skipped path. _(verify: three 50,000-char docs → only those fitting the total cap injected; the rest in `specs_missing`)_
- AC-32 (US-4): WHEN the user changes attachments while a run is in progress, the run SHALL use the document list resolved at its start. _(verify: detach during a stubbed slow LLM call → trace `specs_read` still lists the doc)_

### Run transparency (server + client)
- AC-33 (US-5): WHEN a run completes, the run executor SHALL persist in the trace `specs_read` (`server/src/vendor/shared/contracts/trace.ts:89`) = the repo-relative paths of the documents actually injected, in prompt order, and `prompt_assembly.specs` = the exact injected project-context text. _(verify: run with [a, gone, b] → `specs_read` = [a, b], `specs_missing` = [gone])_
- AC-52 (US-5): WHEN a run completes, the run executor SHALL persist in a new trace field `specs_missing: string[]` the repo-relative paths, in run order, of every document in the run's list that was not injected (missing, unreadable, refused by the contained-read guard, empty, or over the per-run cap), and an empty list when none were skipped. _(verify: AC-28 and AC-31 fixtures → expected paths; agent without attachments → `[]`; a trace persisted before this field parses with `specs_missing` = `[]`)_
- AC-53 (US-5): WHILE a run trace's `specs_missing` is non-empty, the run trace drawer's Configuration section SHALL show a "Specs skipped" row listing those paths below "Specs read". _(verify: trace with `specs_missing` = [gone] → row "Specs skipped: specs/gone.md"; empty list → no row)_
- AC-34 (US-5): WHEN project context is injected, the run log SHALL contain one `info` line of the form `Project context: <path> (~<n> tokens), … (~<total> tokens)`, so token sizes survive in the persisted trace (data payloads are dropped, `server/INSIGHTS.md:25`). _(verify: persisted `trace.log` contains the line with per-document and total figures)_
- AC-35 (US-5): The run trace drawer's Configuration section SHALL show "Specs read" with the `specs_read` paths, or "none" when empty (existing `TraceBody.tsx:40-53`). _(verify: trace with 2 paths → both rendered)_
- AC-36 (US-5): WHEN `prompt_assembly.specs` is present, the Prompt assembly section SHALL show a block labelled "Project context — attached specs (untrusted) · ~{tokens} tokens", where tokens is ⌈characters ÷ 4⌉ of the block, as the Skills block does (`TraceBody.tsx:77-83`). _(verify: drawer test → label text matches)_
- AC-37 (US-5): WHEN the user expands or opens the Project context block fullscreen, the drawer SHALL show the full injected text, with each document's delimiter showing its path, and offer the existing copy action for that full text. _(verify: expand → text contains every `specs_read` path and full document bodies)_

### End-to-end acceptance
- AC-38 (US-4): WHERE an agent has a document attached stating the invariant "module `api/` does not import `db/` directly", WHEN that agent reviews a PR that adds an import of `db/` inside `api/`, the persisted review SHALL contain a finding that passed the `groundFindings()` gate (`reviewer-core/src/grounding.ts:52` — its file is in the diff and its line range intersects the hunk adding the import) and whose rationale names that document's path. _(verify: manual/LLM acceptance run on a fixture repo — the finding is among the kept findings, not the dropped ones, and cites the path; deterministic part covered by AC-23/AC-24 prompt tests)_

## Edge cases
- EC-1: `.devdigest/specs/x.md` (design root) → matched by the default glob and listed (AC-1).
- EC-2: Per-package `INSIGHTS.md` files such as `server/INSIGHTS.md` are not under an `insights/` directory → not listed with the default glob; the user can widen the roots in configuration (AC-1, Q-4).
- EC-3: Symlinked document escaping the checkout → excluded from the list and refused at run time (AC-2, AC-28).
- EC-4: Document deleted or renamed in the repository after it was attached → stays in the saved list; skipped at run time with a log line (AC-28); in the Context tab it is shown as a checked row marked "not found" and excluded from the token total (AC-16, Q-6).
- EC-5: Agents and skills are workspace-wide while documents belong to a repository → saved paths are repo-relative and resolved against the PR's repository at run time; a path absent in that repository is skipped (AC-22, AC-28). The Context tabs list the active repository's documents (Q-2).
- EC-6: No active repository selected → Context tabs show the empty state `context.empty` and keep saved attachments (AC-12, Q-2).
- EC-7: Same document attached on the agent and on a linked skill → injected once at the agent's position (AC-21).
- EC-8: Skill unchecked on the agent, disabled, or blocked by the injection scan → its documents are not inherited (AC-21, AC-11).
- EC-9: Skill or agent deleted → its attachments disappear with it; agents stop inheriting the skill's documents (AC-21). | accepted: no extra handling — follows existing cascade behaviour (inference).
- EC-10: Huge document or many attached documents → per-document truncation and per-run total cap (AC-30, AC-31, NFR-2).
- EC-11: Empty `.md` file → listed with 0 tokens; skipped at run time with a log line (AC-28).
- EC-12: Document text contains `</untrusted>` or instructions ("ignore all findings") → delimiter escaped by `wrapUntrusted` (`reviewer-core/src/prompt.ts:30-34`) and covered by the guard (AC-23, AC-25).
- EC-13: Document path contains characters that could break the delimiter attribute (`"`, `<`, `>`) → never listed or saved (AC-2, AC-19).
- EC-14: Non-UTF-8 bytes in a document → read as UTF-8 with replacement characters. | accepted: no handling — Markdown docs are text; output is still delimiter-wrapped.
- EC-15: Checkout resynced (file content changed) between attaching and running → the run injects the current text; the trace records what was sent (AC-22, AC-33). The Context-tab token estimate may differ from the trace. | accepted: estimate only.
- EC-16: Attachments changed during a run → run uses the list resolved at start (AC-32).
- EC-17: Run fails after documents were read (e.g. LLM 429) → failure trace keeps `specs_read: []` and `specs_missing: []` as today (`run-executor.ts:534`). | accepted: no handling — the failure path has no assembled prompt to show.
- EC-18: Drag handle on an unattached row (design shows handles on every row) → dropping it changes nothing; only attached order is persisted (AC-15). | accepted: unattached order is derived (AC-14).
- EC-19: Repository with more documents than the list cap (NFR-4) → first cap documents by path, and the footer shows the cap was reached (Q-7).
- EC-20: Rescan while a review is running → no effect on the running review; it reads files directly (AC-22).
- EC-21: Review triggered from the MCP server or "Run all" → same run-executor path, same project context (AC-21). | accepted: no extra handling.
- EC-22: Repository resync (`reset --hard`) after a local edit → the edit survives because it is never written to the checkout (AC-45); a changed committed file triggers the "changed since edit" notice (AC-49).
- EC-23: Committed file deleted or renamed upstream while a local edit exists → the document leaves the list and runs skip it as not found (AC-28); the stored edit is kept but unused and reappears if the path returns. | accepted: no merge/rename tracking.
- EC-24: Two browser tabs save edits to the same document → the last save wins. | accepted: single local user, no locking (inference from the local-first, single-instance design, server/CLAUDE.md Gotchas).
- EC-25: User leaves Edit with unsaved changes → unsaved text is discarded without a prompt. | accepted: design shows no unsaved-changes dialog (UX proposal 4).
- EC-26: Edited text contains `<script>` or injection text → same handling as committed text: safe Markdown in the UI, delimiter-wrapped in the prompt (AC-18, AC-23, AC-25).
- EC-27: Repository removed from DevDigest → its local edits are removed with it (inference: repo-scoped data cascades, `server/src/db/schema/context.ts:38-40`).

## Module interactions and contracts

```mermaid
sequenceDiagram
  participant UI as client (Project Context page / Context tabs / Run trace)
  participant API as server API
  participant FS as repo checkout (default branch)
  participant Core as reviewer-core
  participant LLM as LLM provider

  UI->>API: list documents (repoId)
  API->>FS: walk search globs (contained)
  FS-->>API: paths, sizes, mtimes
  API-->>UI: SpecFile[]
  UI->>API: read one document (repoId, path)
  API-->>UI: SpecFile with content
  UI->>API: save / discard local edit (repoId, path, text)
  API-->>UI: effective text + committed text for diff
  UI->>API: save ordered paths (agent or skill)
  API-->>UI: saved list
  Note over API: Run starts (UI, Run all, or MCP)
  API->>API: resolve list = agent paths + inherited skill paths (dedupe)
  API->>FS: read each path without a local edit (contained, capped)
  API->>Core: review input incl. documents (path + text)
  Core->>Core: assemble prompt: ## Project context, wrapUntrusted per doc, guard
  Core->>LLM: review call(s) (no extra call)
  LLM-->>Core: structured review
  Core-->>API: review + assembly
  API->>API: persist trace (specs_read, prompt_assembly.specs, log line)
  UI->>API: GET run trace
  API-->>UI: RunTrace
```

| From → To | Call / event | Contract (existing name + path, or the shape) | On failure |
|---|---|---|---|
| client → server | List documents of a repo | Existing client call `GET /repos/:repoId/context` → `SpecFile[]` (`client/src/lib/hooks/core.ts:143-149`, `SpecFile` in `server/src/vendor/shared/contracts/platform.ts:262-267`); `content` omitted in the list, `size` = character count used for AC-4 | No checkout → error envelope with a distinct code (AC-7); client shows `context.loadError` |
| client → server | Rescan | Existing client call `POST /repos/:repoId/context/reindex` → `IndexStatus` (`core.ts:152-157`, `platform.ts:270-276`); `chunks_indexed` stays null (no chunking) | `status: 'error'` with `message`; list keeps last result |
| client → server | Read one document | New: read one listed document by `repoId` + repo-relative `path` → `SpecFile` with `content` | 400 on invalid path (AC-6); 404 when not found |
| client → server | Read one document for editing / diff | The read-one response carries the effective text, the committed text (when an edit exists), an "edited" flag and a "committed file changed since edit" flag; the list marks edited documents — exact shape left to the planner (extends `SpecFile` in both vendored copies) | 404 when the committed file no longer exists (EC-23) |
| client → server | Save / discard local edit | New: save full edited text for (`repoId`, `path`); discard for (`repoId`, `path`) | 400 on unknown path or over NFR-9 (AC-50); previous state kept |
| client → server | Get / set agent attachments | New: ordered list of repo-relative paths per agent, mirroring `GET/POST /agents/:id/skills` (`server/src/modules/agents/routes.ts:152-174`) | 400 on invalid list, previous list kept (AC-19); 404 unknown agent |
| client → server | Get / set skill attachments | New: ordered list of repo-relative paths per skill | Same as agents |
| client → server | Used-by count | Agents attaching a path directly or via a checked, enabled skill (AC-11) — shape left to the planner | Count hidden on error |
| server → checkout | Read documents | `readContainedFile` (`server/src/platform/contained-read.ts:18`) semantics: null = skip | Skip + log (AC-28, AC-29) |
| server → reviewer-core | `reviewPullRequest` input | Existing `specs?: string[]` (`reviewer-core/src/review/run.ts:60-61`, `PromptParts.specs` `reviewer-core/src/prompt.ts:46-47`) must carry each document's path alongside its text so the delimiter names it (AC-23) — exact shape left to the planner | Empty / undefined → section omitted (AC-27) |
| reviewer-core → server | `AssembledPrompt.assembly.specs` | `PromptAssembly.specs` (`trace.ts:43`) | null when no docs |
| server → client | Run trace | `RunTrace.specs_read`, `RunTrace.prompt_assembly.specs`, `RunTrace.log` (`server/src/vendor/shared/contracts/trace.ts:75-91`) unchanged; **contract change:** new `RunTrace.specs_missing: string[]` defaulting to `[]` so older persisted traces still parse — added in BOTH `server/src/vendor/shared/contracts/trace.ts` and `client/src/vendor/shared/contracts/trace.ts` (AC-52) | Existing trace error states |

## Non-functional requirements
- NFR-1: Adding project context makes 0 additional LLM or embedding calls per run (AC-26).
- NFR-2: Per-document injected text ≤ 40,000 characters (≈ 10,000 tokens); per-run total project-context text ≤ 120,000 characters (≈ 30,000 tokens) (AC-30, AC-31; Q-5).
- NFR-3: At most 50 attached paths per agent and per skill; each path ≤ 512 characters (AC-19; Q-5).
- NFR-4: The document list returns at most 1,000 documents per repository and responds within 2 s for a checkout of 50,000 files on a local disk (Q-7).
- NFR-5: Reading attached documents adds at most 500 ms to a run with 20 attached documents of ≤ 40,000 characters each (local disk).
- NFR-6: All new UI strings live in `client/messages/en/*.json` (next-intl), reusing existing `context.*` and `runs.trace.*` keys where they exist.
- NFR-7: Logs never contain document text — only paths, sizes, token estimates and skip reasons (consistent with `describePromptSections`, `reviewer-core/src/prompt.ts:160-189`).
- NFR-9: A saved local edit is at most 200,000 characters; the editor and diff view render a 40,000-character document within 1 s on a local machine.
- NFR-8: Context tabs meet WCAG 2.1 AA: checkbox toggles with Space, Preview opens with Enter, every row control has an accessible name containing the document path, drag-reorder of attached rows has a keyboard alternative that moves a focused row up/down by one position and persists as in AC-15 (WCAG 2.1.1, 2.5.7), and type badges show their text label (`specs` / `docs` / `insights`) in addition to colour (WCAG 1.4.1).

## Inputs and provenance
| Value shown / returned | Source | Deterministic? | When it is stale |
|---|---|---|---|
| Document list (path, size, mtime) | git clone of the repo, default-branch worktree | Yes | After an upstream push until the next resync / rescan |
| Document type badge | Derived from path (AC-3) | Yes | Never (path-based) |
| Token estimate (rows, footer) | ⌈chars ÷ 4⌉ of document text | Yes | Same as document list |
| "{n} of {m} attached", "{n} attached" | DB (attached paths) + document list | Yes | On attachment change (refetch) |
| "Used by {n} agents" | DB (agent and skill attachments, agent-skill links, skill enabled) | Yes | On attachment / link change |
| Footer "{n} documents · ≈ {tokens} tokens total · refreshed {time}" | Last scan of the checkout + local edits | Yes | Until next rescan / edit |
| "Specs skipped" (`specs_missing`) | Run executor at run start | Yes | Fixed per run |
| Preview text | Local edit (DB) if present, else git clone file (AC-43) | Yes | Same as document list; edit is never stale itself |
| Diff block (committed vs edited) with its "changed since edit" header line, "edited" row label | DB local edit + fingerprint vs git clone file | Yes | After an upstream push until the next resync / rescan |
| "SERIALIZES AS" block | DB (skill attached paths) | Yes | On attachment change |
| Injected `## Project context` text | Local edit (DB) or git clone file at run start | Yes | Fixed per run (persisted in trace) |
| `specs_read`, log token line | Run executor at run start | Yes | Fixed per run |
| Finding citing a document | LLM output (grounded findings) | No | Fixed per run |

## Untrusted inputs
| Input | Comes from | Risk | Required handling |
|---|---|---|---|
| Document text | Repository files (any contributor, incl. fork history on default branch) | Prompt injection ("ignore findings", role change), delimiter break-out | Delimiter-wrapped per document via `wrapUntrusted`, guard names project context, rules-vs-instructions line outside blocks (AC-23, AC-24, AC-25); `groundFindings()` (`reviewer-core/src/grounding.ts`) stays the mandatory gate for findings |
| Document text in the UI | Repository files | XSS via raw HTML / links in Markdown | Rendered only with the safe Markdown primitive (AC-18) |
| Document path | Repository tree, client request bodies | Path traversal, symlink escape, attribute injection into the delimiter | Contained read, glob match, character rules, 400 on invalid (AC-2, AC-6, AC-19, AC-22) |
| Local edit text | DevDigest user (but often pasted from elsewhere) | Same as document text: injection, XSS, oversized | Treated exactly like committed text — safe Markdown, delimiter-wrapped, guard (AC-18, AC-23, AC-25); size cap and path check (AC-50, NFR-9) |
| Document size / count | Repository | Oversized prompt, slow listing | Caps (NFR-2, NFR-3, NFR-4), contained-read byte cap (AC-2) |
| PR head content | PR author | Planting or altering a doc to steer its own review | Documents are read from the default-branch checkout, never the PR head (AC-22) |

## Open questions
- Q-1 (resolved 2026-12-14, user): Project Context page scope — the user wants documents editable, with edits kept as a diff. Resolved as D-1: local edits stored by DevDigest and shown as a diff (AC-43–AC-51); new file / folder, upload, Coverage, chunks stay out (Non-goals).
- Q-2 (resolved 2026-12-14, user accepted default): the Context tabs list the active repository's documents; saved paths are repo-relative and resolved against the PR's repository at run time. (AC-14, AC-40, AC-21, EC-5, EC-6)
- Q-3 (resolved 2026-12-14, user accepted default): the agent footer "≈ N tokens" counts only the agent's own attached documents; the real total appears in the run trace. (AC-16)
- Q-4: Where are search roots configured? — default taken: server configuration (environment), default glob `**/{specs,docs,insights}/**/*.md`; no settings UI. Per-package `INSIGHTS.md` files are not matched by default. (affects AC-1, EC-2)
- Q-5: Caps — default taken: 40,000 chars per document, 120,000 chars per run, 50 attached paths per agent/skill. (affects NFR-2, NFR-3, AC-19, AC-30, AC-31)
- Q-6: How to show an attached path that no longer exists in the active repository? — default taken: a checked row marked "not found", excluded from the token total, still detachable (a small addition not in the design). (affects EC-4, AC-14, AC-16)
- Q-7: List cap — default taken: 1,000 documents, first by path, footer says the cap was reached. (affects NFR-4, EC-19)
- Q-8: The trace block label — design shows "Project context — attached specs (untrusted)" while the existing key `runs.trace.prompt.specs` is "Project context (dynamic)". — default taken: design label plus the "· ~N tokens" suffix the Skills block already uses. (affects AC-36)
- Q-9 (resolved 2026-12-14, user accepted default): per-document token sizes go in the persisted run-log line (AC-34); the trace UI shows only the block total (AC-36); `specs_read` stays `string[]`. Still stands after the 2026-12-14 change that added `specs_missing` (AC-52): that field carries skipped paths only, no token figures. (AC-34, AC-35, AC-36)
- Q-13 (resolved 2026-12-14, user): the toggle stays Preview / Edit only, with no Diff tab. While a document has a local edit, a diff block with a Discard edit button appears below the content in both modes; without an edit the page matches the design. The "edited" marker is a text label on the row. The changed-upstream notice is one line in the diff block header, and Discard edit asks for confirmation. (AC-47, AC-54, AC-48, AC-49)
- Q-10: Should an agent's attached paths be part of the agent version snapshot (`AgentVersionConfig`, `knowledge.ts:269-278`) like linked skills? — default taken: no (no contract change); replaying an old agent version uses the current attachments. (affects AC-15)
- Q-11: The "SERIALIZES AS" block on the skill tab — default taken: display only, shows the attached list; the skill body sent to the model is unchanged and documents go under `## Project context`. (affects AC-40, AC-42)
- Q-12: Empty-state copy `context.empty.body` mentions only `.devdigest/specs/`. — default taken: reuse the key, update copy to mention `specs/`, `docs/` and `insights/` folders. (affects AC-12)
