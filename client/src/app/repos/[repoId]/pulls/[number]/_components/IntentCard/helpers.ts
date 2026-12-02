import type { IconName } from "@devdigest/ui";
import type { IntentSource, RiskAreaKind } from "@devdigest/shared";

/** Refs of sources the classifier could not reach (shown as "Missing context"). */
export function missingSources(sources: IntentSource[]): string[] {
  return sources.filter((x) => x.status === "unavailable").map((x) => x.ref);
}

export const RISK_ICON: Record<RiskAreaKind, IconName> = {
  security: "Shield",
  dependency: "Boxes",
  performance: "Zap",
  data: "Database",
  other: "AlertTriangle",
};
