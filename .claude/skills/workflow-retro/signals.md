# Signals to check

Check every signal. For each: found / not found, evidence, and the fix it suggests.

## Cost and flow (mostly from metrics.py)
1. **Token spend and cost** — session total, per agent, main vs agents, top-level vs nested. Which agent cost most and was it worth it? With prices: **cost per useful output** ($ per spec, per fixed task, per accepted finding) — a better signal than raw spend.
2. **Cache hit ratio** — low ratio (< 0.7) on a long agent means its prompt prefix kept changing: huge tool outputs, or a dynamic block placed before a stable one.
3. **Order and parallelism** — `order`, `start`/`end`, `max_parallel`, `parallelism_factor` (1.0 = fully serial), `critical_path`. Which agents ran one after another with no dependency between them?
4. **Resumes** — `resumed` > 1 means the brief or the agent's output was incomplete. Why did it need another round?
5. **Failure taxonomy** — `failures` per agent and `main_failures`: `tool_denied` (permission/classifier), `tool_error`; plus `stopped_by_user`, API errors (429/overload) and "blocked on the user" seen in the transcript. Group recurring ones.

## Agent behaviour (from transcripts)
6. **Missing tools or permissions** — an agent wanted to ask the user, write a file, or search and couldn't, then guessed. (Example: a subagent without AskUserQuestion takes defaults for questions only the user can answer.)
7. **Duplicated work** — `duplicate_reads` plus the same facts rediscovered by several agents. Should the orchestrator read it once and pass an excerpt in the brief?
8. **Hard parts** — long tool loops on one problem, repeated failed commands, backtracking, "turned out that…".
9. **Easy parts** — steps done in one pass; the brief or skill that made them easy is worth keeping.
10. **Missed** — requirements, files, or callers the agent didn't cover and a later agent or the user had to catch.
11. **Wrong facts** — claims (by an agent or the main session) later corrected by code or by another agent. Note who caught it.
12. **User overrides** — defaults the user rejected. These show where agents mis-guess the user's preferences.
13. **Rule drift and scope drift** — output that broke project rules (CLAUDE.md/AGENTS.md, memory feedback such as "follow the design strictly", required skills not run), or an agent working outside the files/task it owned.

## Process
14. **Brief quality** — did the delegating prompt state the goal, scope, what was ruled out, and where to look? Which missing line caused a resume?
15. **Hand-offs** — information lost between agents (spec → plan → implement → verify).
16. **Delegation and topology** — did the right agent type take each task? Agents that always run back-to-back on the same files → merge candidates; one agent doing two unrelated jobs → split candidate; a nested fan-out that cost more than it found → do it inline.
