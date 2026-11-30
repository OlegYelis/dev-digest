# Skills — client

UI for reusable review skills: a Skills section built like Agents (list on the left, a
skill editor with tabs on the right), file/archive import with preview, and a **Skills**
tab in the agent editor (link / unlink / reorder). Server side, decisions (D1–D7) and the
API: [`server/specs/skills.md`](../../server/specs/skills.md).

## Context (what already exists)
- `messages/en/skills.json` already has most strings: page, detail, add drawer, file
  import, list item, preview, versions note. The URL and community strings are **out of
  scope**: leave them unused, do not delete them.
  `messages/en/agents.json` has `editor.tabs.skills` and
  `skills.{title,enabledCount,filterPlaceholder,orderHint}`.
- `components/app-shell/helpers.ts` maps `/skills*` → the `skills` section, but there is
  **no nav item**: `vendor/ui/nav.ts` lists only Pull Requests + Agents.
- **Pattern to mirror:** `/agents/[id]`. `AgentEditorView` holds `AgentsSidebar` on the
  left and the header + `AgentEditor` on the right, with the tab in `?tab=`.
  `CreateAgentModal` handles creation.
- `AgentCard` accepts `skillCount`, but `AgentsListView` does not pass it.
- Agent editor `TABS` has only `config`.
- Trace drawer `TraceBody.tsx` already renders `prompt_assembly.skills` as its own
  `PromptBlock`.
- UI kit (`@devdigest/ui`): `Drawer`, `Modal`, `Dropdown`, `Checkbox`, `Toggle`, `Badge`,
  `Tabs`, `Textarea`, `SelectInput`, `ErrorState`, `Skeleton`, and charts
  `MetricCard` and `Donut` (`segments: { label, value, color }[]`). `react-markdown` is
  installed. No diff library is installed (see C8).

## Design → scope
| Design element | Status |
|---|---|
| Skills sidebar list + cards | ✅ Footer: `N agents · X% pull · Y% accept` (rates from the server, `—` when null) |
| Header: icon, name, type badge, `vN` chip | ✅ |
| "Run on evals" button, Evals tab | ❌ not rendered (D6) |
| Config tab | ✅ |
| Preview tab | ✅ |
| Stats tab | ✅ From existing data (server D7/S12). The donut shows **finding counts**, not the `$` values in the mockup |
| Versions tab (Diff, Restore, Current) | ✅ |
| Agent editor → Skills tab | ✅ |

## Acceptance criteria
- **C1. Nav.** A **SKILLS LAB** nav group holding "Skills" (icon `Sparkles`, `/skills`)
  and then Agents (moved there from WORKSPACE, as in the design).
- **C2. Routes.**
  - `/skills` looks like `/agents`: a header (title, subtitle, search, **Add Skill**)
    over a full-width grid of skill cards (`page.empty.*` when there are none).
    Clicking a card opens `/skills/[id]?tab=config`.
  - `/skills/[id]?tab=config|preview|stats|versions` shows the sidebar + the editor.
    An unknown tab falls back to `config`.
  - Breadcrumb: `Skills Lab › Skills` (› skill name).
- **C3. Skills sidebar on `/skills/[id]`** (like `AgentsSidebar`; same `SkillCard` as the grid): the heading "Skills", an **Add Skill**
  `Dropdown` (**Create** → C4, **Import from file** → C9) and search by name/description.
  Each card shows:
  - a type-colored icon and the monospace name;
  - an Enabled `Toggle` (global, `PUT { enabled }`, does not open the card);
  - a trash button, as on AgentCard: `ConfirmDeleteModal` (src/components) → `DELETE /skills/:id` (deleting the open
    skill returns to `/skills`);
  - a 2-line description;
  - a type badge (rubric = blue, convention = green, security = red, custom = grey);
  - a source badge with an icon (Manual / Imported / Community / Extracted);
  - footer: `{n} agents · {pull}% pull · {accept}% accept` (accept is colored like the
    agent card's accept %). A `null` rate is shown as `—`.
  A disabled skill's card is dimmed. The active card is highlighted.
- **C4. Create.** `CreateSkillModal` (pattern of `CreateAgentModal`) asks for name,
  description, type and the markdown **body** (like the agent's system prompt); Create
  is enabled only when name, description and body are filled. After `POST /skills` it
  navigates to `/skills/[id]?tab=config`.
- **C5. Header.** Sparkles icon, monospace name, type badge, `vN` chip, and Delete in an
  overflow menu. Delete asks for confirmation in a `Modal` (no `window.confirm`) and then
  goes to `/skills`.
- **C6. Config tab** (design "Skill Editor · Config"):
  - "Configuration" + the `vN` chip + an **Enabled** toggle on the right.
  - Name* (monospace) and Description. Under Description, the hint: *"Write it as a
    directive: when to apply the skill and what to flag (e.g. 'Flag tests that only cover
    the happy path…')"*.
  - Type (`SelectInput`).
  - **Skill body\*** in a file-style box:
    - header: a file icon + `<name>.md`, an **unsaved** badge when the body is dirty, and
      `N tokens` on the right (`Math.ceil(chars / 4)`);
    - the editor: a monospace `Textarea` with a line-number gutter that scrolls with it.
      Mark it `// shortcut: no markdown syntax highlighting; swap in a code editor if users ask`.
  - Save bar: an optional **"What changed?"** input (sent as `message`, shown only when
    the body is dirty), **Save** and **Cancel** (resets the form).
  - Errors: 409 → under Name; other errors → toast. A successful body save shows `v{n+1}`
    and a toast.
- **C7. Preview tab.** Title "Preview", subtitle "Rendered as the reviewing agent receives
  it.", and the **saved** body rendered with `react-markdown` inside a card. No raw HTML:
  `react-markdown` defaults, no `rehype-raw`.
- **C8. Versions tab.**
  - Header "Version history" + the badge `{n} versions` + the subtitle from the design.
  - Rows newest first: a `vN` chip, the message (or "—"), the date (`YYYY-MM-DD`).
  - The current version shows a **● Current** badge. Every other row has **Diff** and
    **Restore**.
  - **Diff** opens a `Modal` with a line diff of that version → current: `+` lines in
    `--ok`, `-` lines in `--danger`, monospace. The diff comes from a small LCS line-diff
    helper (no new dependency).
  - **Restore** asks for confirmation, then
    `POST /skills/:id/versions/:v/restore` → a new current version, and the list and
    header update.
- **C8a. Stats tab** (design "Skill Editor · Stats"), data from `GET /skills/:id/stats`:
  - 4 `MetricCard`s:
    - **Used by**: `{n} agents`;
    - **Pull frequency**: `pull_rate`%;
    - **Accept rate**: `accept_rate`%, with a small ring as in the design;
    - **Findings (30d)**: `findings_30d`.
    A `null` value shows `—`.
  - **Agents using this skill**: one row per agent in `used_by`; **Open** →
    `/agents/[id]?tab=skills`.
  - **Findings by category**: a `Donut` with a legend of counts, colored by category
    with the same colors as the PR findings UI. When there are no findings, show the
    empty text "No findings from runs with this skill in the last 30 days".
  - A note under the tiles: "Last 30 days. Findings are counted from runs where this
    skill was in the prompt — correlation, not causation." (D7)
- **C9. Import** (Drawer, "From file" only):
  - `<input type="file" accept=".md,.zip">` → the file is read as base64 →
    `POST /skills/import/preview`.
  - The preview step shows:
    - a **trust banner** (`preview.untrustedNotice`): someone else's instructions that
      will go into the agent's prompt; review them before saving;
    - editable name / description / type;
    - the body rendered read-only;
    - an **Ignored files** list (`ignored_files`: "not imported, never executed"), shown
      only when it is non-empty.
  - **Save skill** → `POST /skills` `{ source: 'imported' }` → navigates to the new skill.
  - **Cancel** or closing the drawer saves nothing.
- **C10. Agent editor → Skills tab** (design "Agent Editor · Skills"):
  - Header: "Skills" + the badge `{linked} of {total} enabled` + a filter input + the
    `orderHint` text.
  - Rows list all workspace skills as ONE list: the agent's saved list in its `order`
    (checked and unchecked), then never-listed skills by name. Each row has a drag handle, a `Checkbox` (linked), the monospace name
    and a type badge.
  - A skill that is globally disabled shows a muted "disabled" badge (it stays linked but
    is not injected).
  - Check / uncheck flips the row **in place** (the design: order never changes unless
    the user drags) → `POST /agents/:id/skills { items: [{ skill_id, enabled }] }` with
    the full list. Optimistic, with rollback on error.
  - Reorder: native HTML5 drag & drop only (no up/down buttons — not in the design). Any
    row can be dragged, checked or not. Each reorder sends the same `POST`.
- **C11. Agent cards** show `{count} skills`.
- **C12. Trace.** The Skills `PromptBlock` in the trace drawer shows `~N tokens` next to
  its label, using the same estimate. The live run log already shows the server's
  `skills` event.

## Implementation plan
1. **Contracts** (`src/vendor/shared/contracts/knowledge.ts`): the same changes as on the
   server (`SkillSource += 'imported'`, `Skill.agents/pull_rate/accept_rate`,
   `SkillVersion`, `SkillStats`, `SkillImportPreview`). Re-export through `src/lib/types.ts`.
2. **Hooks** `src/lib/hooks/skills.ts` (pattern of `hooks/agents.ts`):
   `useSkills`, `useSkill(id)`, `useCreateSkill`, `useUpdateSkill`, `useDeleteSkill`,
   `useSkillVersions(id)`, `useSkillStats(id)`, `useRestoreSkillVersion(id)`, `useImportSkillPreview`,
   `useAgentSkills(agentId)` and `useSetAgentSkills(agentId)` (optimistic). Mutations
   invalidate `skills`, `skill(id)`, `skill-versions(id)`, and `agents` /
   `agent-skills` where counts change.
3. **Nav:** `src/vendor/ui/nav.ts` (C1).
4. **Routes and components** (follow the `frontend-ui-architecture` skill; mirror
   `app/agents/`):
   ```
   app/skills/page.tsx                       → SkillsHomeView (header + card grid, like AgentsListView)
   app/skills/_components/SkillCard/         (grid + sidebar)
   app/skills/_components/AddSkillMenu/      (+ _components/CreateSkillModal, ImportSkillDrawer)
   app/skills/_components/SkillsSidebar/     (list beside the editor)
   app/skills/[id]/page.tsx                  → SkillEditorView (sidebar + header + SkillEditor)
   app/skills/[id]/_components/SkillEditor/  (TABS in constants.ts)
     _components/ConfigTab/  (body via src/components/file-editor — also used for the agent system prompt)
     _components/PreviewTab/
     _components/StatsTab/   (+ helpers.ts: formatRate, toDonutSegments)
     _components/VersionsTab/ (+ VersionDiffModal, helpers.ts: lineDiff)
   ```
   - `SkillCard` and `AddSkillMenu` are used by both routes, so they live in
     `app/skills/_components/`; `filterSkills` / `formatRate` live in `app/skills/helpers.ts`.
   - The type → color/icon map lives in `src/lib/skill-type.ts`, because the skills pages
     and the agent Skills tab both use it.
5. **Agent editor:** add `{ key: "skills", labelKey: "editor.tabs.skills", icon: "Sparkles" }`
   to `TABS`. Add `AgentEditor/_components/SkillsTab/` with `helpers.ts` (pure: build
   rows, toggle, move → `skill_ids`).
6. **AgentsListView:** pass `skillCount`, taken from `GET /skills` (sum of `agents` per
   agent id), so cards don't make one request each.
7. **TraceBody:** the token suffix on the skills block (C12).
8. **Strings:** reuse the keys in `skills.json` / `agents.json`. Add new ones for: the
   tabs, `page.menu.create`, the editor labels and the Description hint, "What changed?",
   `unsaved`, the Preview subtitle, the Versions header and actions, the Stats
   tiles, sections, empty text and the correlation note, `preview.ignoredFiles*`, `card.agents`, and the trace token suffix.
9. **Tests** (vitest + RTL, `fetch` mocked):
   - `VersionsTab/helpers.test.ts`: `lineDiff` handles add, remove, change and identical
     input.
   - `VersionsTab`: Current has no actions; Restore posts to the right URL after
     confirmation.
   - `ConfigTab`: the unsaved badge and token counter react to edits; Save sends `message`
     only when the body changed; a 409 shows the error under Name.
   - `ImportSkillDrawer`: after upload it shows the preview, the trust banner and the
     ignored files; **no** `POST /skills` before Save; Cancel → no create call.
   - `SkillsTab` (agent): `{linked} of {total}`; checking a skill appends it; dragging one
     posts the swapped order; the globally-disabled badge shows.
   - `SkillCard`: the toggle calls update `{ enabled }` and does not navigate; `null`
     rates show `—`.
   - `StatsTab`: renders the tiles from a mocked `SkillStats`, `null` → `—`, the empty
     donut state, and Open links to `/agents/[id]?tab=skills`.

## Verification
- `pnpm typecheck`, `pnpm test`.
- Manual run of the whole path:
  1. Create a skill.
  2. Edit its body with a message → the Versions tab shows v2.
  3. Open Diff, then Restore v1 → v3.
  4. Preview renders the body.
  5. Toggle the skill.
  6. Link it to Test Quality Reviewer and reorder → Stats shows "Used by 1 agent".
  7. Run a review → the trace Skills block shows its tokens. Stats now show 1 run, the
     findings and the categories; accept a finding → the accept rate updates.
  8. Import `docs/demo/skills/flaky-test-patterns.zip` → the preview lists
     `scripts/detect-flaky.sh` as ignored → save.

## Out of scope
- The Evals tab and "Run on evals".
- Trend sparklines and deltas on the stat tiles, and windows other than 30 days.
- The community catalog.

## Addendum — import by URL + injection scan
- Add Skill → Create / Import from file / Import from URL. Both imports are a small
  `ImportSkillModal` (file picker or URL + Fetch) that opens the result in `CreateSkillModal`
  (same form as a manual create, prefilled; untrusted notice; ignored files). The old drawer is gone.
- `Skill.injection` / `SkillImportPreview.injection` (rule ids, [] = clean) drive the red UI:
  import modal alert + "Save anyway"; card red border + `InjectionBadge` + "blocked — injection
  detected"; skill page full-width banner + badge; agent Skills tab row red border + badge.
- Agent Skills tab: a flagged skill's checkbox is disabled and `buildRows` treats it as unchecked,
  so the next save also unchecks a skill that was flagged after being linked.
- Markdown syntax highlighting in the body editor.
- Per-agent overrides of skill text.
- The agent editor's Evals/Stats/CI tabs.
