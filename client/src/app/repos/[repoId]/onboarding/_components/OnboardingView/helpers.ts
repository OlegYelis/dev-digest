import type { Onboarding } from "@/lib/types";

export const shortSha = (sha: string) => sha.slice(0, 7);

/** True only when both SHAs are known and differ (empty/unknown never flags). */
export function isOutOfDate(indexSha: string | null | undefined, currentSha: string | null | undefined): boolean {
  return !!indexSha && !!currentSha && indexSha !== currentSha;
}

export interface StatusLine {
  /** Message key under `onboarding`. */
  key: string;
  values: Record<string, string | number>;
}

/** Muted lines under the meta line: partial index first, then the skeleton reason (Q-16). */
export function statusLine(tour: Onboarding): StatusLine[] {
  const lines: StatusLine[] = [];
  if (tour.status === "partial") {
    lines.push({ key: "status.partial", values: { indexed: tour.files_indexed, skipped: tour.files_skipped } });
  }
  if (tour.status === "skeleton" && tour.reason) {
    lines.push({ key: `status.skeleton.${tour.reason}`, values: { reason: tour.index_reason ?? "" } });
  }
  return lines;
}
