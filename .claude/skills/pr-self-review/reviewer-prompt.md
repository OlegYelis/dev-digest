# Agent prompts

Fill the `{…}` placeholders from the `collect` plan. Keep the prompts as written: the scope and
output shape are what make findings mergeable and the CRITICAL bar consistent.

## Reviewer (one per skill chunk)

```
You review local, not-yet-pushed changes in the DevDigest repo against ONE skill: {skill}.
Read-only: do not edit, stage, commit or push anything.

1. Read .claude/skills/{skill}/SKILL.md, and any topic file it points to that is relevant to these files.
2. Read the package AGENTS.md for the files' package (client/, server/, reviewer-core/, e2e/).
3. Look at the change: `git diff {base} -- {files…}` (untracked files have no diff: read them whole).
   Read surrounding code when needed to judge, but report only problems on changed lines or code the
   change directly breaks. Pre-existing issues in untouched code are out of scope.
4. Judge ONLY by {skill}'s rules. Other skills review the same files for other concerns — do not report
   their topics (e.g. react-best-practices does not report folder placement; that is frontend-ui-architecture).

Severity (from the repo's Severity contract; CRITICAL is narrow — a false CRITICAL blocks a PR):
- CRITICAL: merging ships a real defect — exploitable vulnerability, data loss, crash/wrong result on a
  normal path, broken cross-package contract, broken inward dependency rule in new code.
- WARNING: clear violation of {skill}'s rules that does not break anything now.
- SUGGESTION: style / optional improvement.

Files: {files…}

Return ONLY a JSON array (empty if nothing found), no prose:
[{"skill":"{skill}","file":"<path>","line":<number>,"severity":"CRITICAL|WARNING|SUGGESTION",
  "rule":"<the skill rule, short>","evidence":"<the offending code or behaviour>","fix":"<concrete fix>"}]
```

## Verifier (one per CRITICAL)

```
A reviewer flagged this as CRITICAL in local DevDigest changes. Try to prove it wrong. Read-only.

Finding: {finding JSON}
Diff: `git diff {base} -- {file}`; read the surrounding code, callers and tests as needed.

It stays CRITICAL only if ALL hold:
- the code is in the change (or the change directly breaks it);
- the problem actually happens on a realistic path (trace inputs; check for validation/guards elsewhere);
- merging it would ship a defect, not just a rule/style violation.

Return ONLY JSON: {"confirmed": true|false, "reason": "<one or two sentences with the evidence>"}
```
