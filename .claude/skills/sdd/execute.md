# Phases 3–5 — Implement, review, finish

**Base ref** = `git merge-base HEAD main`, computed once at the start of Phase 3.

## Phase 3 — Implement and gate

1. Read the plan file: execution mode (a `mode:` argument overrides it), steps, `Depends-on`, parallel groups. Status `NEEDS_INPUT` → stop and tell the user to finish Phase 2. Print one line: "<N> steps, <mode>, groups G1…Gk; fix loop max <max-fix>".
2. **Single-agent:** one `implementer` with the plan path. **Multi-agent:** for each parallel group in dependency order, start one `implementer` per step of the group **in a single message** (step ID + plan path); wait for the group before the next one.
3. Any `BLOCKED`/`PARTIAL` → don't start groups that depend on it. Relay its Blockers to the user; a plan conflict → start `implementation-planner` fresh with the plan path and the conflict; it adds an amendment, then resume the affected steps.
4. `plan-verifier` (plan path, spec path, base ref, Implementation Reports). Gaps routed to implementer → one fresh `implementer` with only those gap IDs, then `plan-verifier` re-verification (gap IDs + files changed). Max 2 rounds, then ask the user. Gaps routed to test-writer → keep for Phase 5.

## Phase 4 — Review and fix loop

1. Start `architecture-reviewer` and `security-reviewer` **in a single message** (base ref, changed-file list, plan path for "Left for reviewers").
2. Collect findings. **CRITICAL and WARNING → fix automatically. SUGGESTION → keep for the end.**
3. **Fix loop, max `max-fix` iterations (default 2):**
   - Group the findings by package into fix tasks with disjoint files. Start one fresh `implementer` per task, **in a single message**, each with: plan path, its findings (ID, severity, `file:line`, rule source, suggested fix), "fix only these findings; targeted tests per fix, full package checks once at the end; a fix that contradicts the plan → BLOCKED".
   - Re-run only the reviewers that had CRITICAL/WARNING, scoped to the files the fixes changed plus the previous finding IDs ("re-review: confirm these are fixed, report new problems in these files only").
   - A finding with the same rule and `file` as in the previous iteration is stuck: don't retry it, move it to the user list.
   - Clean → leave the loop.
4. **Gate 3** (only if something is left after the last iteration, or a fix was BLOCKED): show the remaining findings; ask fix (one more round) / accept / change the plan.
5. Show the SUGGESTION list (multi-select: which to fix). Selected → one more fix iteration with the same loop rules.

## Phase 5 — Tests, final check, docs

1. Test gaps from plan-verifier → `test-writer` with the gap rows. Its "Bugs found" → one fresh `implementer` with those rows.
2. `plan-verifier` re-verification with all gap IDs reported so far and the files changed since.
3. **Final full run, yourself**, once, in every touched package: server `pnpm typecheck` · `pnpm exec vitest run --exclude '**/*.it.test.ts'` · `pnpm exec vitest run .it.test` (if the DB or an `.it` test changed; no Docker → say so) · onion `check.sh`; client `pnpm typecheck` · `pnpm test`; reviewer-core `npm run typecheck` · `npm test`. A failure → one fresh `implementer` with the failing output, then re-run that suite.
4. `doc-writer` with the spec path, plan path and the last Traceability Report.

## Final report

```markdown
## SDD run — <feature>
- Spec: <path> · Plan: <path> · Mode: single | multi (<groups>)
- Implemented: <N> steps · plan-verifier: COMPLETE | INCOMPLETE (<gap IDs>)

### Review
- architecture-reviewer: <verdict> · security-reviewer: <verdict>
- Fix loop: <i>/<max-fix> iterations · fixed: <IDs> · stuck / accepted by user: <IDs or "none">
- Suggestions fixed: <IDs or "none">

### Final run
| Package | Command | Exit |

### Docs
<files written, or "none">

### Next
Run `/pr-self-review` before pushing (it can't be started by the orchestrator). Nothing was committed or pushed.
```
