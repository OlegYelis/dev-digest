---
name: pr-self-review
version: "1.0.0"
description: "Local pre-PR self-review for DevDigest: collects every local change against main (commits, staged, unstaged, untracked), routes each file to the repo's review skills (frontend skills on client/, backend architecture skills on server/ and reviewer-core/, security/typescript/zod on both), runs one reviewer agent per skill, verifies CRITICAL findings and records a verdict. A hook blocks git push, gh pr create and gh pr merge until the current diff has a full PASS. Use when the user says /pr-self-review, 'self review', 'review my changes before the PR', 'is this ready to push', or when the pr-self-review gate blocked a push/PR — even if they only say 'check my changes'."
disable-model-invocation: true
---

# PR self-review

Goal: no PR is opened or merged from this machine while the local diff has a CRITICAL finding.
The scripts are deterministic (what changed, which skill sees which file, the verdict);
the agents only judge code against one skill each.

```
collect ─► routing table + deterministic checks ─► reviewer agent per (skill, chunk) ─► dedupe
        ─► verify every CRITICAL ─► record (re-hashes the diff) ─► report
gate (PreToolUse hook): git push / gh pr create|merge / GitHub MCP writes → allowed only on PASS for this exact diff
```

## Run

Script: `S=.claude/skills/pr-self-review/scripts/self-review.mjs` (run from the repo root).

1. **Collect.** `node $S collect` (manual narrowing: `--only fe|be`, `--skill <name>`; a narrowed
   run is recorded as `PARTIAL` and never unblocks the gate). It prints the plan JSON:
   `base`, `buckets.<skill>.{side, files, chunks}`, `unroutedFiles`, `unroutedSkills`, `checks`.
2. **Show the routing table** to the user before reviewing: one row per skill, side, file count,
   chunk count. Then list `unroutedFiles` (code nobody reviews) and `unroutedSkills` (a new skill
   in `.claude/skills/` missing from `ROUTES`/`EXCLUDED_SKILLS` in the script — say so, don't guess).
   Deterministic checks with `status: fail` are CRITICAL; `skipped` means the tool couldn't run — report it.
3. **Review.** Spawn one `general-purpose` agent per chunk using the template in
   [`reviewer-prompt.md`](reviewer-prompt.md). Send them in one message (if there are more than
   ~12, send in waves of 12). If no bucket has files, skip to step 6.
4. **Dedupe.** Same `file:line` + same problem from several skills → one finding, highest severity,
   all skill names kept.
5. **Verify every CRITICAL** with the verifier template in `reviewer-prompt.md` (one agent per
   CRITICAL, in parallel). `confirmed: false` → downgrade to WARNING with the verifier's reason.
6. **Record.** Pipe the result to `node $S record`:
   `{"critical":[{"skill","file","line","rule"}],"warning":<n>,"suggestion":<n>}`.
   The script re-hashes the diff (refuses if anything changed since `collect`), adds failed checks,
   and decides the verdict itself: any critical → `FAIL`, narrowed run → `PARTIAL`, else `PASS`.
   Never edit `.git/pr-self-review/*.json` by hand.
7. **Report** in this order: verdict line from `record`; CRITICAL (file:line, skill, rule, evidence,
   fix); WARNING; SUGGESTION count + list; skipped checks / unrouted files. On FAIL say plainly:
   the push / PR is blocked until these are fixed and the review is re-run.

Do not fix code during the review. Offer fixes after the report; any edit invalidates the verdict,
so the review must run again before pushing.

## Severity

Reviewers must use the repo's `Severity` contract (`server/src/vendor/shared/contracts/findings.ts`).
CRITICAL is narrow on purpose — a false CRITICAL blocks a PR.

| Severity | Only when | Examples |
|---|---|---|
| **CRITICAL** | merging would ship a real defect: exploitable vulnerability, data loss/corruption, a crash or wrong result on a normal path, a broken contract between packages, an inward-pointing dependency rule broken in new code | SQL/command injection, secret in code, unvalidated input reaching DB/shell/git, missing `await` on a write, route without Zod parsing of external input, domain importing an adapter, contract changed in one vendored copy only |
| **WARNING** | a clear violation of the skill's rules that will cost later but doesn't break now | wrong folder/layer, fat component, effect used for derived state, missing test for new logic, `any` leaking through a public type |
| **SUGGESTION** | style, naming, optional improvements | rename, extract constant, simplify |

Findings must point at changed lines (or code the change directly breaks). Pre-existing problems
in untouched code are not findings.

## Boundaries

| Need | Use instead |
|---|---|
| Review an already open GitHub PR / remote branch | `/code-review` |
| Watch CI and review comments after the PR is open | `/ship`, `/steward` |
| Fix structure/placement in code | `frontend-ui-architecture`, `onion-architecture` |
| Change which skill sees which files | edit `ROUTES` in `scripts/self-review.mjs` + its test |

## Files

- `scripts/self-review.mjs` — `collect` / `record`, routing table (`ROUTES`), deterministic checks.
- `scripts/gate.mjs` — PreToolUse hook registered in `.claude/settings.json`.
- `scripts/self-review.test.mjs` — `node --test .claude/skills/pr-self-review/scripts/self-review.test.mjs`.
- `reviewer-prompt.md` — reviewer and verifier agent prompts.
- `README.md` — for humans: routing table, design decisions, changelog.
