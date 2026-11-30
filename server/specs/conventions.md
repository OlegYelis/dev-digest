# Conventions extractor — server

Turn a repo's unwritten house rules into a draft Skill. The model proposes
candidate rules, each backed by evidence from real code. The user curates them
and saves the ones they keep as a skill.

## Endpoints (`src/modules/conventions/`)
- `GET /repos/:id/conventions` returns a `ConventionScan` `{candidates, sample_files, scanned_at}`. `sample_files` is the number of files the last scan read, stored per row in `conventions.sample_files`. `scanned_at` is `max(created_at)`, or null if the repo was never scanned.
- `POST /repos/:id/conventions/extract` checks the repo and returns 404/409 right away. Otherwise it enqueues a `conventions.extract` job (`JobRunner`) and returns **202** with the current `ConventionScan` (`status: 'running'`). When the job finishes it **replaces** the repo's candidates. A second POST while a scan is running starts nothing new.
- Job state lives in memory, like `RunBus`: `status` (`idle | running | failed`), `progress` `{stage, step, total}` with stages `selecting → reading → extracting → saving`, and `error`. GET merges this state into the response, and the client polls while the status is `running`. After an API restart the state is forgotten and reads as `idle`.
- Failures are not rethrown to `JobRunner`, so the paid model calls are not retried. Each model call has `timeoutMs` 55s, so both calls fit inside the 120s job timeout.
- `PATCH /conventions/:id` takes `{rule?, accepted?}`. At least one field is required.
- `DELETE /conventions/:id` rejects a candidate by deleting the row.

## Extraction
1. Samples come from `repoIntel.getConventionSamples(repoId, 40)`, which returns ranked paths without tests, configs or migrations. If it returns nothing, the scan fails with `not_indexed` and the error shows on the page.
2. The provider and model come from `container.featureModel(ws, 'conventions')`, which is set in Settings → Feature Models.
3. The model is called twice:
   - `ConventionFileSelection`: picks up to 8 paths. Only paths from the sample pool are kept. If the model picks none, the top-ranked 8 are used.
   - `ConventionExtraction`: proposes rules with `evidence_path` + `evidence_snippet` + `confidence`. The files are read with `readContainedFile`, so reads can't escape the clone, and each is capped at 6k characters.
4. **Grounding.** A candidate is dropped unless its path was one of the files sent and its snippet appears in that file. Whitespace is ignored when matching.
5. Candidates are stored in `conventions` with `accepted=false`.

## Saving as a skill
The client saves with the existing `POST /skills`, using `type: 'convention'`, `source: 'extracted'` and `evidence_files` (an optional new field, persisted to `skills.evidence_files`). Linking the skill to an agent and injecting it into prompts work through the existing skills flow.

## Tests
- `test/conventions-helpers.test.ts` covers grounding.
- `test/conventions.it.test.ts` mocks the LLM through `structuredBySchema` and stubs repoIntel. It covers both model calls, grounding, PATCH and DELETE, re-scan replacing candidates, and saving the skill with evidence files.
