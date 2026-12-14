# Data sources

All under `~/.claude/projects/<project-path with non-alphanumerics → "-">/`.

| File | Holds |
|---|---|
| `<session>.jsonl` | Main conversation. `assistant` rows carry `message.usage`, `message.model` and `tool_use` blocks (`Agent`, `SendMessage`, `AskUserQuestion`, …). |
| `<session>/subagents/agent-<id>.jsonl` | One subagent's full transcript, same row format. Stored **flat**: nested agents sit next to top-level ones. |
| `<session>/subagents/agent-<id>.meta.json` | `agentType`, `description`, `model`, `toolUseId` (the spawning `Agent` call), `spawnDepth` (1 = spawned by main, > 1 = nested), `stoppedByUser`. |

## Gotchas
- **Streaming duplicates:** one model response is written as several rows with the same `message.id` and the same `usage`. Count usage once per id (metrics.py does), otherwise tokens are 2–4× too high. Other retro scripts that sum every row overcount.
- **Nested agents:** a parent agent's `<usage>` in a task notification covers only its own tokens, not its children's. Totals must add every journal; metrics.py does, and finds each nested agent's parent by its `toolUseId` in the parent's transcript.
- **`/clear` starts a new session id.** The `/tmp/claude-*/…/<id>/tasks/` folder of a background agent can carry the *old* id; trust the transcript that contains `subagents/agent-<id>.jsonl`.
- **Total input** = `input_tokens + cache_read_input_tokens + cache_creation_input_tokens`. Cached reads are much cheaper than fresh input, so report them separately; cost uses separate rates for each.
- **Resumes** are counted from `SendMessage` calls (main or a parent agent) whose `to` equals the agent id; a resume by name is not counted.
- **Failures** come from `tool_result` rows with `is_error`; text matching permission/denied/rejected is classed `tool_denied`. API errors are not classified by the script — look for them in the transcript.
- **`--since`** drops agents that started earlier and main-session rows written earlier; a resumed agent that started before the cut-off is dropped as a whole.
- **Workflow tool runs** may keep their own agent transcripts; if `agents_count` is 0 after a Workflow, look for the run's folder and pass `--project-dir`.
- Background-task notifications in the main transcript also carry `<usage>` (subagent tokens, tool uses, duration) — a cross-check for metrics.py.
