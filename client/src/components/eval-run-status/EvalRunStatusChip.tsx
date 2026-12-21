/* EvalRunStatusChip — status label for a run that has no (or partial) metrics. */
"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@devdigest/ui";
import type { EvalRunStatus } from "@devdigest/shared";

const COLOR: Partial<Record<EvalRunStatus, string>> = {
  queued: "var(--text-secondary)",
  running: "var(--accent)",
  failed: "var(--danger, #e5484d)",
  partial: "var(--warning, #f5a524)",
};

/** Renders nothing for `completed`. */
export function EvalRunStatusChip({ status }: { status: EvalRunStatus }) {
  const t = useTranslations("eval");
  if (status === "completed") return null;
  return (
    <Badge color={COLOR[status]} dot>
      {t(`dashboard.status.${status}`)}
    </Badge>
  );
}
