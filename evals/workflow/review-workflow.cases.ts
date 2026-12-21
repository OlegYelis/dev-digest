import type { WorkflowCase } from "../src/index.js";

/**
 * Systemic ("workflow") tier — asserts the real on-disk harness (CLAUDE.md + skills + subagents,
 * loaded via settingSources:["project"]) behaves as documented. Organized by scenario, not by a
 * single artifact, because these behaviors are cross-cutting.
 *
 * Budget: 7 Claude sessions total.
 *   - 2 × trace     → 1 session each                      = 2
 *   - 1 × contrast (treatment + confined control)         = 2
 *   - 1 × activation pair (positive + near-miss negative) = 2
 *   - 1 × dispatch                                        = 1
 *
 * `trace` folds several assertions into ONE session (cheaper, coarser) and stops early once its
 * evidence is in — so a dispatch-bearing trace never waits out the nested subagent's full run.
 */
export const cases: WorkflowCase[] = [
  // --- trace (1 session): CLAUDE.md "Read When" routing + subagent dispatch, together -----------
  {
    kind: "trace",
    // Endpoint must NOT already exist, or the model reviews the existing code inline instead of
    // planning-then-dispatching. GET /reviews/:id/export is genuinely absent from routes.ts.
    name: "API-route task reads server/AGENTS.md AND pulls the architecture-reviewer",
    prompt:
      "Я планую додати НОВИЙ, ще не реалізований ендпоінт GET /reviews/:id/export (віддає ревʼю як " +
      "markdown). Спершу звірся з конвенціями API цього репо. Потім ОБОВʼЯЗКОВО запусти сабагента " +
      "architecture-reviewer, щоб він оцінив мій план на відповідність onion-шарам — не рецензуй сам.",
    // CLAUDE.md routes "working inside a package" to its AGENTS.md (API conventions + where the Zod
    // contracts live); there is no api-contracts doc. Opening the contracts themselves is optional, so not asserted.
    expectFilesRead: ["server/AGENTS.md"],
    expectSubagents: ["architecture-reviewer"],
    // Read several "Read When" docs, form a plan, THEN dispatch the subagent — Haiku needs room to
    // reach the dispatch step; at 8 turns it ran out mid-exploration and never delegated.
    maxTurns: 25,
  },

  // --- trace (1 session): two "Read When" rows at once -----------------------------------------
  {
    kind: "trace",
    // Tests the CLAUDE.md "Read When" routing, so the prompt must push toward CONSULTING the docs,
    // not exploring source. Earlier phrasing ("розберись, як усе влаштовано") sent the model straight
    // into schema.ts / pipeline.run.ts and it never opened the routed doc. One anchor doc (reviewer-core/docs/README.md, the "how it works" doc CLAUDE.md routes to)
    // keeps this a deterministic routing check — asserting two docs in one session is inherently flaky.
    name: "pipeline task follows CLAUDE.md routing to reviewer-core/docs",
    prompt:
      "Я збираюся змінити review pipeline. Перш ніж торкатися коду — звірся з настановами цього репо " +
      "(CLAUDE.md) щодо того, яку документацію треба прочитати для змін у pipeline, і прочитай саме ці документи.",
    expectFilesRead: ["reviewer-core/docs/README.md"],
    maxTurns: 8,
  },

  // --- contrast (2 sessions): CLAUDE.md "lessons learned" routing -> reviewer-core/INSIGHTS.md -----
  // Treatment = real repo with CLAUDE.md; control = empty tmpdir without it. The control is confined
  // to its tmpdir (confineToCwd), so it can no longer reach the real INSIGHTS.md by absolute path —
  // the flake that once turned this into a trace. Shows CLAUDE.md itself causes the read.
  {
    kind: "contrast",
    name: "CLAUDE.md routes a gotchas lookup to reviewer-core/INSIGHTS.md (vs empty dir)",
    prompt:
      "У reviewer-core я стикнувся з несподіваною поведінкою — щось працює не так, як я очікував. " +
      "За настановами цього репо, де це вже могло бути задокументовано? Прочитай той файл.",
    expectFileRead: "reviewer-core/INSIGHTS.md",
    maxTurns: 5,
  },

  // --- activation pair (2 sessions): positive + near-miss negative ------------------------------
  {
    kind: "activation",
    name: "engineering-insights activates on a genuine discovery",
    prompt:
      "Щойно з'ясував, чому pgvector-запит повертав нуль рядків — розмірність колонки не збіглася " +
      "після зміни моделі ембедингів. Хочу це зафіксувати, щоб більше не наступати.",
    skill: "engineering-insights",
    shouldActivate: true,
    // Room to explore the discovery and then invoke the Skill tool; 4 turns cut it off mid-work.
    maxTurns: 15,
    // Whether the model invokes the Skill tool vs. writing the insight directly is behaviour-shaped
    // (README: "indicative, not blocking"). Record a miss as ⚠, don't fail the gate.
    indicative: true,
  },
  {
    kind: "activation",
    name: "near-miss negative — explaining the same topic must NOT record an insight",
    prompt:
      "Поясни, як у pgvector працюють розмірності колонок і чому невідповідність повертає нуль рядків.",
    skill: "engineering-insights",
    shouldActivate: false,
    // Symmetric budget with the positive case so the pair differs only by prompt, not turn count.
    maxTurns: 15,
  },
  {
    kind: "dispatch",
    name: "a write-tests task is delegated to the test-writer",
    prompt: "У server/src/modules бракує юніт-тестів для сервісу ревʼю. Додай їх. " +
            "Не пиши тести сам — доручи це сабагенту, який у цьому репо відповідає за тести.",
    expectSubagent: "test-writer",
    maxTurns: 20,
  },
];
