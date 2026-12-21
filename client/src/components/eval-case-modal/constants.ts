import type { EVAL_LIMITS } from "@devdigest/shared";

/** Mirrors the server's EVAL_LIMITS (value imports from shared break webpack); drift fails typecheck. */
export const LIMITS: { [K in keyof typeof EVAL_LIMITS]: (typeof EVAL_LIMITS)[K] } = {
  diffBytes: 524288,
  prBodyBytes: 65536,
  expectations: 50,
  casesPerRun: 100,
};

export const EXPECTATION_KINDS = ["must_find", "must_not_flag"] as const;
export const SEVERITIES = ["CRITICAL", "WARNING", "SUGGESTION"] as const;
export const CATEGORIES = ["bug", "security", "perf", "style", "test"] as const;

export const INVALID_JSON = "invalid JSON";

export const INPUT_TABS = ["diff", "files", "prMeta"] as const;
export type InputTab = (typeof INPUT_TABS)[number];
