# Project Context (client)

UI for attaching and editing repository docs. Server behaviour (caps, prompt injection, edit model):
[../../server/docs/project-context.md](../../server/docs/project-context.md). Route/endpoint map:
[../README.md](../README.md).

| Surface | Code | Role |
|---|---|---|
| Project Context page `/repos/:repoId/context` | `src/app/repos/[repoId]/context/_components/ProjectContextView/` (`DocList`, `DocPane`, `EditDiffBlock`) | browse docs, Preview/Edit, local-edit diff, Discard |
| Agent Context tab | `src/app/agents/[id]/_components/AgentEditor/_components/ContextTab/` | wraps the shared picker for an agent |
| Skill Context tab | `src/app/skills/[id]/_components/SkillEditor/_components/ContextTab/` | the shared picker |
| Shared picker | `src/components/project-context-picker/` | check, filter and reorder attachments, preview drawer |
| Line diff | `src/components/line-diff/` | `+`/`-` diff shared with the skill version diff modal |
| Run trace | `RunTraceDrawer/_components/TraceBody/TraceBody.tsx` | "Specs read", "Specs skipped" rows and the labelled Project context block |

- Data goes through `src/lib/hooks/core.ts` (`useContextFiles`, `useContextDoc`, save/discard edit,
  `useContextAttachments`) with keys from `queryKeys`. Attachment changes persist immediately and optimistically.
- The doc text is rendered only through the kit `Markdown` (no raw HTML, no images).
- The "edited" label, diff block and Discard show only for an edited doc, in both Preview and Edit. When
  `base_changed` is true a header line appears inside the diff block. Unsaved edits are dropped when leaving Edit.
