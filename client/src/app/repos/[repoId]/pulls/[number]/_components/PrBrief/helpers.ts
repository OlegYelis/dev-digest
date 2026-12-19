import type { IconName } from "@devdigest/ui";
import type { BriefMissingInput, ReviewRecord } from "@devdigest/shared";
import { RISK_ICON } from "../IntentCard/helpers";
import { SEVERITY_COLOR } from "./constants";

/** Translator surface the helpers need (next-intl's `useTranslations("brief")` satisfies it). */
export interface Translate {
  (key: string, values?: Record<string, string | number>): string;
  has: (key: string) => boolean;
}

/** 'src/m.ts:12-18' -> { path: 'src/m.ts', line: 12 }; no `:line` suffix -> line null. */
export function splitRef(ref: string): { path: string; line: number | null } {
  const m = /^(.*?):(\d+)(?:-\d+)?$/.exec(ref);
  return m ? { path: m[1] ?? ref, line: Number(m[2]) } : { path: ref, line: null };
}

export function severityColor(sev: string): string {
  return Object.hasOwn(SEVERITY_COLOR, sev) ? (SEVERITY_COLOR[sev] ?? "var(--text-muted)") : "var(--text-muted)";
}

/** Risk kind is a free string: unknown kinds (and prototype keys) fall back to the default icon. */
export function riskIcon(kind: string): IconName {
  return Object.hasOwn(RISK_ICON, kind) ? RISK_ICON[kind as keyof typeof RISK_ICON] : RISK_ICON.other;
}

/** "Issue #12 (timed out)"; an unknown reason is shown as the server sent it. */
export function missingLabel(m: BriefMissingInput, t: Translate): string {
  const name = t(`missing.input.${m.input}`, { ref: m.ref ?? "" });
  const key = `missing.reason.${m.reason}`;
  return `${name} (${t.has(key) ? t(key) : m.reason})`;
}

/** Newest review run of kind 'review' (summaries don't carry a verdict). */
export function latestReview(reviews: ReviewRecord[] | undefined): ReviewRecord | null {
  const rs = (reviews ?? []).filter((r) => r.kind === "review");
  return rs.reduce<ReviewRecord | null>((a, r) => (!a || r.created_at > a.created_at ? r : a), null);
}
