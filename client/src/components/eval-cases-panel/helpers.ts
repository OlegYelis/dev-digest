/** Pure helpers for the eval cases panel. */
import type { EvalCaseInput, EvalCaseListItem } from "@devdigest/shared";

/** "SEVERITY · category" of the first expectation, or null when the case expects nothing. */
export function expectationChip(expected: unknown): string | null {
  if (!Array.isArray(expected) || expected.length === 0) return null;
  const first = expected[0] as { severity?: string; category?: string; expectation?: string };
  const parts = [first.severity, first.category].filter(Boolean);
  return parts.length ? parts.join(" · ") : (first.expectation ?? "").replace("_", " ");
}

/** Badge tint: all passing → ok, some failing/never run → warn, no cases → neutral. */
export const passingTint = (passed: number, total: number): { color?: string; bg?: string } =>
  total === 0 ? {} : passed === total ? { color: "var(--ok)", bg: "var(--ok-bg)" } : { color: "var(--warn)", bg: "var(--warn-bg)" };

export const passingCount = (cases: EvalCaseListItem[]) => cases.filter((c) => c.status === "passed").length;

/** A listed case as the modal's edit input. */
export const toCaseInput = (c: EvalCaseListItem): EvalCaseInput => ({
  owner_kind: c.owner_kind,
  owner_id: c.owner_id,
  name: c.name,
  input_diff: c.input_diff,
  input_files: c.input_files,
  input_meta: c.input_meta,
  expected_output: c.expected_output,
  notes: c.notes,
});
