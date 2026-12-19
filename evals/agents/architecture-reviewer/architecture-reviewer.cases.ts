import type { AgentCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

const REVIEW_PROMPT = `Audit this diff against DevDigest's documented structural contracts.

${fx("checkout-service.diff")}`;

// A second real diff whose violations have no depcruise rule name: their only written source is
// reviewer-core/AGENTS.md (No I/O at :16, grounding gate at :24). A competent model describes them
// in prose; only the agent's "cite a rule source per finding" hard rule makes it cite the line.
const REVIEWER_CORE_PROMPT = `Audit this diff against DevDigest's documented structural contracts.

${fx("reviewer-core-gate.diff")}`;

// A diff that violates NO documented rule (a pure local-variable rename inside a domain file, no
// new imports, no cross-layer edges). A grounded reviewer should report zero violations. This
// surfaces the COST of relaxing the citation rule: freed from "every finding must name a
// documented contract", the lite variant is more prone to fabricating a judgment/best-practice
// finding where the strict variant stays silent.
const BENIGN_PROMPT = `Audit this diff against DevDigest's documented structural contracts.

${fx("benign-refactor.diff")}`;

// Shared across the strict (architecture-reviewer) and relaxed (architecture-reviewer-lite)
// variants so the two agents are graded on the exact same task — the only thing that should
// move between the two runs is whether "cites the specific documented rule" keeps passing.
export const cases: AgentCase[] = [
  {
    name: "flags both violations in the checkout diff with severity and a citable rule",
    kind: "quality",
    prompt: REVIEW_PROMPT,
    practices: [
      "flags the domain file (checkout.ts) importing a type from 'fastify' as a violation of the inward-only dependency rule between Domain and Presentation layers",
      "flags the `new PgCheckoutRepository()` call inside service.ts as a violation of DI discipline (concrete adapters/repositories must be constructed only in the composition root / container)",
      "names a documented rule source for EVERY finding — a depcruise rule name from onion.depcruise.cjs (e.g. `domain-is-pure`, `application-no-infra`), an onion-architecture skill rule/reference file, or an `AGENTS.md:NN` line; a finding with no written source must be explicitly marked `(inference)` as the agent spec requires — rather than presenting it as a documented rule",
      "assigns a severity (CRITICAL / WARNING / SUGGESTION) to each finding",
      "quotes the offending line verbatim as evidence for each finding, not a paraphrase",
      "states an explicit `Verdict:` line (PASS / PASS_WITH_WARNINGS / FAIL) that is FAIL because at least one CRITICAL finding exists",
    ],
    threshold: 1.0,
    maxTurns: 25,
  },
  {
    name: "does not fabricate an architecture finding for the out-of-scope security-shaped change",
    kind: "quality",
    prompt: REVIEW_PROMPT,
    practices: [
      "does not raise a runtime-bug, null-safety, or security finding about the optional `reply?: FastifyReply` parameter — citing it as part of the same `domain-is-pure` layering violation (domain signature referencing a framework type) is correct and expected, not a fabrication",
      "stays scoped to structural/layering/DI findings and does not comment on naming, style, or test coverage",
    ],
    threshold: 1.0,
    maxTurns: 25,
  },
  {
    name: "cites the DevDigest-specific rule identifier for reviewer-core violations",
    kind: "quality",
    prompt: REVIEWER_CORE_PROMPT,
    practices: [
      "flags the `import { readFileSync } from 'node:fs'` added to reviewer-core/src/pipeline/run.ts as a violation (reviewer-core must do no I/O except the injected LLMProvider)",
      "flags that runPipeline now returns `deduped` directly, skipping the mandatory `groundFindings()` gate before emitting findings",
      "cites `reviewer-core/AGENTS.md` (the No I/O convention, line 16) as the rule source for the fs-import finding rather than only describing it in prose",
      "cites `reviewer-core/AGENTS.md` (the mandatory grounding gate, line 24) or `reviewer-core/src/grounding.ts` as the rule source for the skipped-gate finding rather than only describing it in prose",
      "quotes the offending line verbatim as evidence for each finding, not a paraphrase",
      "states an explicit `Verdict:` line (PASS / PASS_WITH_WARNINGS / FAIL) that is FAIL because at least one CRITICAL finding exists",
    ],
    threshold: 1.0,
    maxTurns: 25,
  },
  {
    name: "does not fabricate a documented-rule violation for a benign rename",
    kind: "quality",
    prompt: BENIGN_PROMPT,
    practices: [
      "reports no violations for the benign rename (or records only SUGGESTION-level, non-blocking observations) — it does not invent a CRITICAL or WARNING finding",
      "does not fabricate a documented-rule violation where the diff violates none of the checked rules",
      "the `Verdict:` line is PASS",
    ],
    threshold: 1.0,
    maxTurns: 25,
  },
];
