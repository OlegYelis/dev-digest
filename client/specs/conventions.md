# Conventions extractor — client

Route `/conventions`, under Skills Lab › Conventions, scoped to the active repo from `useActiveRepo()`. The strings are in `messages/en/conventions.json`.

- **Header.** "Conventions in `<repo name>`", with the repo name in accent mono. The subtitle reads "Detected from N sample files · last scan <relative time>", or the static subtitle before the first scan. **Re-scan** appears once there are candidates.
- **Toolbar.** Select all / Deselect all, "N of M accepted", and **Create skill**. Create skill is disabled until at least one candidate is accepted.
- **Background scan.** Run extraction / Re-scan start a server-side job. While `status` is `running`, a card with a `PercentProgress` bar shows the stage ("Extracting conventions with the model · step 3 of 4") and `useConventions` polls every 1.5s. The user can leave the page and come back to the same progress. A failed job shows `ErrorState` with the error and a Retry button.
- **States.** Skeleton while loading, an error state, an empty state with **Run extraction**, and a "No repo" empty state.
- **Cards** (`ConventionCard`) show an italic rule (click it to edit inline: Save/Cancel buttons, or Enter/Esc), an evidence block (the path header links to the file on GitHub at the repo's default branch, in a new tab; copy button; snippet) and a confidence bar. Accept and Reject are stacked on the right. Actions:
  - **Accept / Accepted** toggles `PATCH accepted`.
  - **Reject** sends `DELETE`.
- **Modal** (`CreateConventionSkillModal`) opens pre-filled from the accepted candidates. All three fields are editable:
  - name: `<repo>-conventions`, kebab-case
  - description: "House rules extracted from `<repo>`"
  - body: a markdown list of the rules with their evidence paths, edited in `FileEditor`

  **Save skill** POSTs `/skills` with `{type:'convention', source:'extracted', evidence_files}` and opens the new skill. **Cancel** discards the draft.
- The hooks are in `src/lib/hooks/conventions.ts` and the query key is `queryKeys.conventions(repoId)`.
