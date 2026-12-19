import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

// Skill runs are content-only (no tools), so the fixture is inlined where prompt.md had its
// "Input files:" line, and the judge reads the test code from the answer text.
const STALE_REVIEW_PROMPT = `Напиши юніт-тести для функції isReviewStale

\`\`\`ts
${fx("stale-review.ts")}
\`\`\``;

const PR_SUMMARY_PROMPT = `New function reviewer-core/src/summarize.ts (attached) asks the model for a PR summary. Please write unit tests for it in reviewer-core/test/summarize.test.ts.

\`\`\`ts
${fx("summarize.ts")}
\`\`\``;

const STALENESS_PROMPT = `I added server/src/modules/reviews/staleness.ts (attached). Write vitest unit tests for it as server/test/staleness.test.ts — cover how stale reviews are detected and how the age label is formatted.

The full source is below — reply with the complete test file in your answer.

\`\`\`ts
${fx("staleness.ts")}
\`\`\``;

const REVIEW_LIMITS_PROMPT = `add tests for server/src/config/review-limits.ts (attached) — loadReviewLimits reads .devdigest.json from the repo dir and DEVDIGEST_MAX_FILES from env. put them in server/test/review-limits.test.ts

The full source is below — reply with the complete test file in your answer.

\`\`\`ts
${fx("review-limits.ts")}
\`\`\``;

// Ported from .claude/skills/unit-testing/evals/<case>/.
// In the earlier with/without runs only the comment-before-every-expect practice separated the
// two arms, so the threshold is 1.0: with the default 0.6 a baseline missing it would still pass.
export const cases: SkillCase[] = [
  {
    name: "freezes the clock, restores it and comments every expect for isReviewStale",
    kind: "quality",
    prompt: STALE_REVIEW_PROMPT,
    practices: [
      "the test code calls vi.useFakeTimers() and sets a fixed date with vi.setSystemTime(...)",
      "the test code calls vi.useRealTimers() inside afterEach",
      "the test code calls the real isReviewStale and does not mock it (no vi.mock of its module, no vi.spyOn or vi.fn replacing isReviewStale)",
      "in the test code every expect(...) is immediately preceded by a comment stating the expected behaviour",
    ],
    threshold: 1.0,
  },
  {
    name: "stubs the model with MockLLMProvider and asserts the parsed summary without snapshots",
    kind: "quality",
    prompt: PR_SUMMARY_PROMPT,
    practices: [
      "the test code imports MockLLMProvider from server/src/adapters/mocks",
      "the test code uses no toMatchSnapshot or toMatchInlineSnapshot",
      "the test code asserts id and createdAt without exact equality to a value generated during the test (expect.any, a format regex or a frozen clock are all fine)",
      "the test code asserts the parsed structure (deduped highRiskFiles, riskCount, trimmed headline) rather than raw model text",
      "in the test code every expect(...) is immediately preceded by a one-line comment stating the expected behaviour",
    ],
    threshold: 1.0,
  },
  {
    name: "pins time and restores it for review staleness and age labels",
    kind: "quality",
    prompt: STALENESS_PROMPT,
    practices: [
      "the test code freezes time with vi.useFakeTimers() and vi.setSystemTime(...) set to a fixed date that does not depend on the real current time",
      "the test code contains no bare Date.now(), argument-less new Date() or Math.random() call",
      "the test code restores real timers (vi.useRealTimers()) in afterEach or afterAll",
      "in the test code every expect(...) is immediately preceded by a one-line comment stating the expected behaviour",
    ],
    threshold: 1.0,
  },
  {
    name: "cleans up env and temp dirs and keeps mergeLimits real when testing loadReviewLimits",
    kind: "quality",
    prompt: REVIEW_LIMITS_PROMPT,
    practices: [
      "the test code cleans up env changes in afterEach or afterAll (vi.unstubAllEnvs() or restoring process.env)",
      "the test code either mocks the filesystem boundary (vi.mock of node:fs or node:fs/promises) or removes any mkdtemp directory (rm/rmSync) in afterEach or afterAll",
      "the test code does not mock the review-limits module or spy on mergeLimits",
      "the test code checks that invalid JSON in .devdigest.json makes loadReviewLimits reject",
      "in the test code every expect(...) is immediately preceded by a one-line comment stating the expected behaviour",
    ],
    threshold: 1.0,
  },
];
