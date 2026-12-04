import type { SmartDiffRole } from "@devdigest/shared";

/** Groups that start collapsed unless they contain findings. */
export const COLLAPSED_BY_DEFAULT: ReadonlySet<SmartDiffRole> = new Set(["docs", "boilerplate"]);

// Per the Smart Diff mockup; the kit has no purple/teal tokens, so those two are literals.
export const ROLE_COLOR: Record<SmartDiffRole, string> = {
  core: "var(--accent)",
  tests: "#8b5cf6",
  wiring: "var(--warn)",
  docs: "#14b8a6",
  boilerplate: "var(--info)",
};

/** Role → flat i18n keys under prReview.smartDiff. */
export const ROLE_LABEL_KEY = {
  core: "coreLabel",
  tests: "testsLabel",
  wiring: "wiringLabel",
  docs: "docsLabel",
  boilerplate: "boilerplateLabel",
} as const satisfies Record<SmartDiffRole, string>;

export const ROLE_SUBTITLE_KEY = {
  core: "coreSubtitle",
  tests: "testsSubtitle",
  wiring: "wiringSubtitle",
  docs: "docsSubtitle",
  boilerplate: "boilerplateSubtitle",
} as const satisfies Record<SmartDiffRole, string>;
