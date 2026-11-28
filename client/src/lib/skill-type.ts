/* skill-type.ts — skill type → badge colors. Shared by the Skills section and the
   agent editor's Skills tab (design: rubric blue, convention green, security red,
   custom grey). */
import type { SkillType } from "@devdigest/shared";

export interface SkillTypeColors {
  color: string;
  bg: string;
}

export const SKILL_TYPE_COLORS: Record<SkillType, SkillTypeColors> = {
  rubric: { color: "var(--accent)", bg: "var(--accent-bg)" },
  convention: { color: "var(--ok)", bg: "var(--ok-bg)" },
  security: { color: "var(--crit)", bg: "var(--crit-bg)" },
  custom: { color: "var(--text-muted)", bg: "var(--bg-hover)" },
};

export const SKILL_TYPES: readonly SkillType[] = ["rubric", "convention", "security", "custom"];

/** Rough token estimate shared with the server run log (chars / 4). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
