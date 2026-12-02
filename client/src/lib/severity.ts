import type { FindingRecord, Severity } from "@devdigest/shared";

const RANK: Record<Severity, number> = { CRITICAL: 3, WARNING: 2, SUGGESTION: 1 };

/** Findings-dot colour per severity (blocker red, warning amber, suggestion blue). */
export const SEVERITY_DOT_COLOR: Record<Severity, string> = {
  CRITICAL: "var(--crit)",
  WARNING: "var(--warn)",
  SUGGESTION: "var(--sugg)",
};

/** Highest severity among active (non-dismissed) findings; null when none. */
export function worstSeverity(findings: readonly FindingRecord[]): Severity | null {
  let worst: Severity | null = null;
  for (const f of findings) {
    if (f.dismissed_at) continue;
    if (!worst || RANK[f.severity] > RANK[worst]) worst = f.severity;
  }
  return worst;
}

/** The more severe of two (null = none). */
export function maxSeverity(a: Severity | null, b: Severity | null): Severity | null {
  if (!a) return b;
  if (!b) return a;
  return RANK[a] >= RANK[b] ? a : b;
}
