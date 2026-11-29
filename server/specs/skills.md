# Skills — server (+ reviewer-core)

Reusable, user-editable text blocks ("skills") that are linked to review agents and
appended to the agent's system prompt in a fixed order. A skill is **text only**: it
cannot run anything, call tools or read files. Client side:
[`client/specs/skills.md`](../../client/specs/skills.md).

## Context (what already exists)
- **Schema:** `db/schema/skills.ts` (`skills`, `skill_versions` with PK `(skill_id, version)`)
  and `db/schema/agents.ts` (`agent_skills`: `agent_id`, `skill_id`, `order`, cascade on
  both sides). `skills.type` / `skills.source` are `text` columns with a TS-only enum, so
  new enum values do **not** need a migration.
- **Agent ↔ skill links:** `GET/POST /agents/:id/skills` (`skill_ids` = replace the
  ordered set, `skill_id` = link one) in `modules/agents/*`. `agentsRepo.linkedSkills()`
  returns rows ordered by `order`.
- **Contract:** `Skill`, `SkillType`, `SkillSource`, `AgentSkillLink` in
  `vendor/shared/contracts/knowledge.ts` (both vendored copies).
- **Engine:** `reviewer-core` `ReviewInput.skills?: string[]` → `assemblePrompt` puts them
  into the **user** message as `## Skills / rules` and records `assembly.skills`.
- **Trace:** `PromptAssembly.skills` exists, and the client trace drawer already renders
  it as its own block.
- **Gaps:** no `skills` module, no import, `run-executor.ts` never passes `skills`, the
  block sits in the user message, and `skill_versions` has no change message.

## Decisions (agreed with the user)
- **D1. Two switches.** `skills.enabled` is the global switch: a disabled skill is never
  injected, for any agent. The agent's Skills tab is ONE ordered list per agent
  (`agent_skills.order`); its checkbox is `agent_skills.enabled` (migration 0012).
  Unchecking keeps the row and its position; only drag changes the order. Injected =
  link `enabled` AND skill `enabled`, in list order. "Used by" counts checked links only.
  API: `POST /agents/:id/skills { items: [{ skill_id, enabled }] }` (full list);
  `skill_ids` is still accepted (= all checked).
- **D2. Placement.** The skills go into the **system** message, after the agent's system
  prompt and before the injection guard.
- **D3. Import** accepts `.md` and `.zip`. Only `SKILL.md` is read. Nothing else in an
  archive is extracted to disk, stored or executed.
- **D4. Order** in `agent_skills.order` = the order of the blocks in the prompt.
- **D5. Versions** (design: Versions tab). Every save that changes the body writes an
  immutable snapshot with a short change message. **Restore** copies an old body into a
  **new** version: history is never rewritten.
- **D6. Scope vs design.** Implemented: the Config, Preview, Stats and Versions tabs.
  Not implemented: the Evals tab and "Run on evals" (separate eval milestone).
- **D7. Stats come only from data we already store** (`agent_runs`, `reviews`,
  `findings.accepted_at/dismissed_at/category`), plus one new record: **which skills
  (and which versions) went into each run** (`agent_run_skills`). Findings are
  attributed to a skill by **co-occurrence**: a finding counts for a skill if it was
  produced in a run where the skill was injected. This is correlation, not causation, and
  the UI labels it that way. Window: the last 30 days. Runs from before this feature have
  no rows, so the stats start empty and fill as reviews run.

## Acceptance criteria
- **S1. CRUD.** Workspace-scoped `GET /skills`, `GET /skills/:id`, `POST /skills`,
  `PUT /skills/:id`, `DELETE /skills/:id`. Deleting a skill also removes its links and
  versions (FK cascade). A skill from another workspace → 404.
- **S2. Used by.** `GET /skills` and `GET /skills/:id` return each skill with
  `agents: { id, name }[]`: the agents linked to it, sorted by name. The list endpoint
  gets these with **one** grouped/joined query (no N+1).
- **S3. Versioning.**
  - `POST /skills` writes `skill_versions` v1 with message `"Initial version"`, or the
    `message` from the body if given.
  - A `PUT` that changes `body` → `version + 1` and a new `skill_versions` row
    `{ version, body, message }`. If the `message` from the body is empty, it falls back
    to `"Updated body"`.
  - A `PUT` that changes only `enabled` / `name` / `description` / `type` does not bump
    the version.
  - The skill update and the version insert run in one transaction.
- **S4. Version history.**
  - `GET /skills/:id/versions` → `SkillVersion[]` `{ version, body, message, created_at }`,
    newest first.
  - `POST /skills/:id/versions/:version/restore` → creates a new version with that
    version's body and the message `"Restored v{n}"`, then returns the updated `Skill`.
    Restoring the current version → 400.
- **S5. Validation.**
  - `name`: 1–64 chars, kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`), unique within the
    workspace (duplicate → 409 `ConflictError`).
  - `description`: 1–500 chars. `type` ∈ `SkillType`. `body`: 1–20 000 chars.
  - `message`: ≤ 200 chars, optional.
- **S6. Import preview.** `POST /skills/import/preview` with `{ filename, content_base64 }`
  → `SkillImportPreview { name, description, type, body, ignored_files: string[] }`.
  **Nothing is written to the DB.** Saving happens only afterwards through `POST /skills`
  with `source: 'imported'`, after the user has confirmed the preview.
- **S7. Import safety.** The server never writes archive contents to disk and never
  executes anything.
  - From a `.zip` it decompresses only the `SKILL.md` entry (at the root, or in one
    top-level folder).
  - Every other entry is listed in `ignored_files` without being decompressed.
  - Limits: upload ≤ 1 MB, `SKILL.md` uncompressed ≤ 64 KB (protects against zip bombs).
  - No `SKILL.md`, or a broken frontmatter/archive → 400 with a clear message.
- **S8. Frontmatter.**
  - If a `---` block has `name` and `description`, they come from there. `type` is
    optional; a missing or unknown `type` becomes `custom`. The body is everything after
    the frontmatter.
  - With no frontmatter: name = slug of the file name, description = empty, and the user
    fills it in on the preview screen.
- **S9. Prompt.** A review run loads the agent's linked skills, ordered by `order`, and
  drops those with `enabled = false`. Each skill becomes a block:
  ```
  ### Skill: <name>
  <description>

  <body>
  ```
  - The blocks are joined in order under `## Skills` in the system message:
    `<agent system prompt>\n\n## Skills\n<blocks>\n\n<INJECTION_GUARD>`.
  - `assembly.skills` holds exactly the joined blocks.
  - No linked enabled skills → no section and `assembly.skills = null`; the prompt is
    byte-identical to today's.
- **S10. Run log.** When skills are injected, the run log gets one `skills` event:
  `Skills: <name1>, <name2> (~N tokens)`, with `data: [{ id, name, version, tokens }]`.
  Disabled and unlinked skills do not appear. Tokens are estimated as
  `Math.ceil(chars / 4)`, the same estimate the client uses.
- **S11. Run ↔ skill record.** When the executor injects skills (S9), it writes one
  `agent_run_skills { run_id, skill_id, skill_version, order }` row per injected skill.
  Disabled and unlinked skills get no row. Deleting a run or a skill cascades.
- **S12. Stats.** `GET /skills/:id/stats` → `SkillStats`:
  - `used_by`: agents currently linked `{ id, name }[]` (same as `Skill.agents`);
  - `runs_30d`: runs in the last 30 days where the skill was injected (`agent_run_skills`
    ⋈ `agent_runs.ran_at`);
  - `pull_rate`: `runs_30d` / all runs in the same window by the agents in `used_by`.
    This is how often the skill actually reached the prompt; it drops when the skill is
    toggled off. `null` when there are no runs;
  - `findings_30d`: findings in `reviews` with `run_id` in those runs;
  - `accept_rate`: accepted / (accepted + dismissed) over those findings. `null` when
    there are no decisions;
  - `by_category`: `{ category, count }[]` over those findings, sorted by count.
  - It is computed in SQL with grouped queries (no per-row loops). For a skill with no
    runs it returns zeros/nulls with 200, not 404.
  - `GET /skills` additionally returns `pull_rate` and `accept_rate` per skill (card
    footer). These come from the same queries grouped by `skill_id` (no N+1).
- **S13. Seed.** `pnpm db:seed` idempotently (keyed by name) creates:
  - the **Test Quality Reviewer** agent;
  - 3 skills linked to it in this order: `branch-coverage-gate` (rubric),
    `corner-case-checklist` (rubric), `mocking-discipline` (convention). All have
    `source: 'manual'` and a v1 row in `skill_versions`.
  - The 4th skill, `flaky-test-patterns`, is **not** seeded: it is added through import.

## Implementation plan
1. **Migration** (one `pnpm db:generate` → `pnpm db:migrate`):
   - `db/schema/skills.ts`: add `message: text('message')` (nullable) to `skillVersions`.
   - New table `agentRunSkills` (`agent_run_skills`): `run_id` → `agent_runs.id`
     (cascade), `skill_id` → `skills.id` (cascade), `skill_version int not null`,
     `order int not null`, PK `(run_id, skill_id)`, index on `skill_id`. Export it from
     `db/schema.ts`.
   - The `'imported'` source value is a TS-only change and should not show up in the SQL.
2. **Contracts** (both vendored copies, `contracts/knowledge.ts`):
   - `SkillSource += 'imported'`.
   - `Skill += agents: z.array(z.object({ id, name })).default([])`,
     `pull_rate: z.number().nullish()`, `accept_rate: z.number().nullish()`.
   - New `SkillStats { used_by, runs_30d, pull_rate, findings_30d, accept_rate,
     by_category: { category, count }[] }`.
   - New `SkillVersion { version, body, message: string | null, created_at }`.
   - New `SkillImportPreview { name, description, type, body, ignored_files }`.
3. **reviewer-core** `src/prompt.ts` (`assemblePrompt`):
   - `system = skillsBlock ? \`${parts.system}\n\n## Skills\n${skillsBlock}\n\n${INJECTION_GUARD}\`
     : \`${parts.system}\n\n${INJECTION_GUARD}\``.
   - Remove `## Skills / rules` from `userSections`.
   - Update the prompt tests: skills are in `messages[0]`, the guard stays last, and with
     no skills the prompt is unchanged.
   - The CI runner goes through the same function, so check its fixtures.
4. **Module `modules/skills/`** (`routes.ts → service.ts → repository.ts`, following
   `modules/agents`), plus one line in `modules/index.ts`:
   - `repository.ts`: `list(ws)` (with linked agents), `get(ws, id)`, `getByName`,
     `insert`, `update`, `delete`, `insertVersion`, `listVersions`, `getVersion`,
     `stats(ws, id, since)` and `rates(ws, since)` (S12, grouped SQL; the
     `since = now - 30d` window is a constant in `constants.ts`).
   - `service.ts`: the S3/S4/S5 rules, mapping rows → DTOs (snake_case).
   - `import.ts` (pure, no I/O):
     - `parseSkillMarkdown(text)`: a flat `key: value` parser between `---` lines.
       Mark it `// shortcut: flat scalar keys only, switch to a YAML lib if skills need nested frontmatter`.
     - `extractSkillFromZip(bytes)`: uses **`fflate`** (new dependency: pure JS, ~8 KB)
       with `unzipSync(bytes, { filter })`. It checks `originalSize` and decompresses only
       `SKILL.md`.
   - `routes.ts`: Zod schemas. The preview route gets its own `bodyLimit` of about
     1.5 MB. Errors only via `AppError` subclasses.
5. **Agents module:** `setSkills` / `linkSkill` reject `skill_id`s outside the agent's
   workspace (404). Add the check if it is missing.
6. **Executor** `modules/reviews/run-executor.ts`:
   - Before `reviewPullRequest`, call `container.agentsRepo.linkedSkills(agent.id)`,
     filter by `skill.enabled`, map to blocks (S9) and pass `skills`.
   - Emit the `skills` run-log event (S10).
   - Write the `agent_run_skills` rows (S11) through the reviews module's own run
     repository (`recordRunSkills(runId, rows)`), because the run belongs to the reviews
     module. Write them right after the run row exists, so cancelled or failed runs still
     count as "pulled".
   - The failure trace keeps `skills: null`.
7. **Seed** `db/seed.ts`: the Test Quality Reviewer agent. Its system prompt covers
   **test quality** only: untested branches, missing edge cases, over-mocking, flaky
   patterns. It cites file:line and does not comment on production code style. Add the 3
   skills, their v1 versions and links with `order` 0..2.
8. **Tests**
   - unit `modules/skills/import.test.ts`:
     - frontmatter present / absent;
     - a zip with `SKILL.md` + `scripts/run.sh` → the body is extracted and
       `ignored_files = ['scripts/run.sh']`;
     - a zip without `SKILL.md` → error;
     - an oversized entry → error.
   - it `test/skills.it.test.ts`:
     - CRUD + workspace scoping; a duplicate name → 409;
     - a body edit → v2 with its message;
     - a toggle doesn't bump the version;
     - restore → a new version with the old body, and restoring the current version → 400;
     - `agents` in the list;
     - preview writes nothing.
   - it `test/skills-stats.it.test.ts`: seed 2 runs of an agent, one with the skill
     injected and one without (the skill disabled), and findings in the first run
     (1 accepted, 1 dismissed, 1 open, 2 categories) →
     - `runs_30d = 1`, `pull_rate = 0.5`, `findings_30d = 3`, `accept_rate = 0.5`;
     - `by_category` is correct;
     - a run older than 30 days is ignored;
     - a skill with no runs → zeros/nulls.
   - it (reviews), with the mock LLM: an agent with 2 linked skills, one of them
     disabled →
     - `trace.prompt_assembly.skills` has only the enabled one;
     - the system message contains `## Skills`;
     - the run log has exactly one `skills` event;
     - `agent_run_skills` has one row (enabled skill, current version).

## Demo assets (no app code)
- `docs/demo/skills/flaky-test-patterns/SKILL.md` (frontmatter name/description/type) and
  `docs/demo/skills/flaky-test-patterns/scripts/detect-flaky.sh`. The script is a harmless
  `echo`; it is there only to show that the import ignores it. For the demo:
  `cd docs/demo/skills && zip -r flaky-test-patterns.zip flaky-test-patterns`.
- `.claude/skills/pr-self-review/SKILL.md`: add `disable-model-invocation: true` to the
  frontmatter. Verify it by calling `/pr-self-review` by hand: it routes `client/` to the
  frontend skills and `server/`, `reviewer-core/` to the backend skills.

## Control experiment (manual, for the video)
1. A demo PR with a function that has a branch or edge case, plus a test that covers only
   the happy path.
2. Run **Test Quality Reviewer** with its skills unlinked → it is expected to miss the gap.
3. Link the skills and run again → it should flag the untested branch and the edge case.
4. Open the trace → Prompt assembly → the **Skills** block and its token estimate. The run
   log shows the `skills` line. Disable a skill globally and run again → it is gone from
   both.
5. Skill → Stats: runs, pull rate (it drops after the disabled run), findings and
   categories from the runs with the skill. Accept or dismiss a finding on the PR → the
   accept rate changes.

## Verification
- `pnpm typecheck`, server unit + it tests, reviewer-core tests.
- `.claude/skills/onion-architecture/scripts/check.sh` passes.
- The migration adds only `skill_versions.message` and the `agent_run_skills` table. Running `pnpm db:seed` twice →
  no duplicates.

## Out of scope
- Evals tab / "Run on evals".
- Causal attribution of findings to a skill (we count co-occurrence only), and
  backfilling stats for runs from before the feature.
- The community catalog, auto-extraction (`extracted`).

## Addendum — import by URL + injection scan
- `POST /skills/import/url { url }` → same `SkillImportPreview` as the file preview; stores nothing.
  Download via `container.fetchUrl` (`adapters/http/url-fetcher.ts`): http(s) only, no credentials,
  every hop's host must resolve to public IPs (≤3 redirects), 10 s timeout, 1 MB cap; GitHub
  `blob` links are rewritten to raw.
- `scanForInjection` (reviewer-core, regex signatures after OWASP LLM01 cheat sheet / Cisco
  skill-scanner / NVIDIA SkillSpector) is computed on read — `Skill.injection`, no column.
- Flagged skill: `POST /skills` forces `enabled=false`; the run executor never injects it
  (logs `Skills blocked (injection detected): …`), even if re-enabled.
- `POST /agents/:id/skills` refuses (400 `skill_injection`) to CHECK a flagged skill (items with
  `enabled: true`, or the single-link form); listing it unchecked is allowed.
- A per-agent enabled flag separate from the link.
- More than one `.md` file per archive.
