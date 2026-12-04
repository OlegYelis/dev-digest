/* Findings overlay for the DiffViewer (Files changed tab). Pure helpers + the
   API shape the viewer needs; the card itself is a render prop so this folder
   never imports the route's FindingCard. */
import type { ReactNode } from "react";
import type { FindingRecord } from "@devdigest/shared";
import { COUNTED_SEVERITIES } from "@/components/findings-summary";
import { lineKey } from "./comments";

/** What the viewer needs to overlay agent findings on the diff. */
export interface DiffFindingApi {
  /** Latest-per-agent findings of the PR, dismissed ones included (shown muted). */
  findings: FindingRecord[];
  /** `onClose` is set for inline cards (X button); outside-the-diff cards omit it. */
  renderFinding: (f: FindingRecord, onClose?: () => void) => ReactNode;
  /** False hides the cards (inline + outside-the-diff); bars, labels and dots stay. */
  showCards: boolean;
}

/** Findings anchor on their `start_line` (RIGHT side), like GitHub comment threads. */
export function findingKey(f: Pick<FindingRecord, "start_line">): string | null {
  return lineKey("RIGHT", f.start_line);
}

/** Split a file's findings into ones on a rendered RIGHT line and the rest. */
export function partitionFindings(
  fileFindings: FindingRecord[],
  renderedKeys: Set<string>,
): { matched: Map<string, FindingRecord[]>; outside: FindingRecord[] } {
  const matched = new Map<string, FindingRecord[]>();
  const outside: FindingRecord[] = [];
  for (const f of fileFindings) {
    const key = findingKey(f);
    if (key && renderedKeys.has(key)) {
      const list = matched.get(key) ?? [];
      list.push(f);
      matched.set(key, list);
    } else {
      outside.push(f);
    }
  }
  return { matched, outside };
}

/** Highest severity among the active (non-dismissed) findings, or null. */
export function markerFor(list: FindingRecord[]): (typeof COUNTED_SEVERITIES)[number] | null {
  const active = list.filter((f) => !f.dismissed_at);
  return COUNTED_SEVERITIES.find((sev) => active.some((f) => f.severity === sev)) ?? null;
}
