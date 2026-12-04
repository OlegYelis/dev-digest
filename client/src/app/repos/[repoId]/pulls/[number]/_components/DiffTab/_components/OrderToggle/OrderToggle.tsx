/* OrderToggle — Smart order / Original order (two pressed-state buttons; the kit
   Toggle is a switch). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";

export type DiffOrder = "smart" | "original";

export function OrderToggle({
  value,
  onChange,
}: {
  value: DiffOrder;
  onChange: (v: DiffOrder) => void;
}) {
  const t = useTranslations("prReview");
  return (
    <div style={{ display: "inline-flex", gap: 6 }}>
      <Button
        kind={value === "smart" ? "primary" : "secondary"}
        size="sm"
        aria-pressed={value === "smart"}
        onClick={() => onChange("smart")}
      >
        {t("smartDiff.smartOrder")}
      </Button>
      <Button
        kind={value === "original" ? "primary" : "secondary"}
        size="sm"
        aria-pressed={value === "original"}
        onClick={() => onChange("original")}
      >
        {t("smartDiff.originalOrder")}
      </Button>
    </div>
  );
}
