# Phases 1–2 — Spec and plan

## Phase 1 — Spec

1. Start `spec-creator` with the request text, every design source (Figma links, mockup paths, code paths) and the draft path if given.
2. `NEEDS_INPUT` → ask its blocking questions → `SendMessage` the answers. `DRAFTED` → ask its open questions and UX proposals (multi-select for proposals) → `SendMessage` the answers so it revises the draft. Repeat until nothing is open or the user stops.
3. **Gate 1.** Show the spec path and summary; ask: approve / request changes. Approve → set `Status: approved` in the spec (and its index line). Changes → back to step 2.

## Phase 2 — Plan

1. If the spec leaves more than one reasonable approach, run `brainstorm` with the spec path; ask the user to pick an option.
2. Start `implementation-planner` with the spec path, extra requirements from the arguments, and the chosen option. It writes `<spec-dir>/<spec-id>.plan.md` and returns the path plus questions.
3. Blockers marked "Needed from: spec-creator" (or `Route to: spec-creator`) go back to Phase 1: amend the spec with `spec-creator`, then re-run the planner. Relay the other Blockers, Recommendations (multi-select: which to accept) and the execution-mode question. `SendMessage` the answers; it updates the plan file with `## Amendments`. Repeat until `Status: READY`.
4. **Gate 2 — stop.** Tell the user: plan is at `<path>`; start a **new chat** and run `/sdd <path>` to implement (a clean context makes every later step cheaper). End the run here.
