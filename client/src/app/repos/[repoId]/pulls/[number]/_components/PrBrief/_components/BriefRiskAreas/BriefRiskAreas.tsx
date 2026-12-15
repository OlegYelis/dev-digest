"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SectionLabel } from "@devdigest/ui";
import type { Risk } from "@/lib/types";
import { riskIcon, severityColor, splitRef } from "../../helpers";
import { s } from "../../styles";

function RiskRow({ risk, onOpenTarget }: { risk: Risk; onOpenTarget: (path: string, line: number | null) => void }) {
  const t = useTranslations("brief");
  const [open, setOpen] = React.useState(false);
  const I = Icon[riskIcon(risk.kind)];
  const ref = risk.file_refs[0];
  const parts = ref ? splitRef(ref) : null;
  const cut = ref ? ref.lastIndexOf("/") + 1 : 0;
  return (
    <div style={s.riskBox}>
      <div style={s.riskRow}>
        <div style={s.riskMain}>
          <div style={s.riskTitle}>
            <span style={{ color: severityColor(risk.severity), display: "inline-flex" }}>
              <I size={14} />
            </span>
            <span>{risk.title}</span>
          </div>
          {ref && parts && (
            <button
              type="button"
              className="mono"
              style={s.link}
              aria-label={t("risk.openRef", { target: ref })}
              onClick={() => onOpenTarget(parts.path, parts.line)}
            >
              <span style={s.pathDir}>{ref.slice(0, cut)}</span>
              <span style={s.pathFile}>{ref.slice(cut)}</span>
            </button>
          )}
        </div>
        <button
          type="button"
          style={s.riskToggle}
          aria-expanded={open}
          aria-label={open ? t("risk.collapse") : t("risk.expand")}
          onClick={() => setOpen((o) => !o)}
        >
          <span style={s.chevron(open)}>
            <Icon.ChevronDown size={14} />
          </span>
        </button>
      </div>
      {open && <p style={s.explanation}>{risk.explanation}</p>}
    </div>
  );
}

/** Risk areas slot for the Intent card; model text is rendered as plain React text. */
export function BriefRiskAreas({
  risks,
  onOpenTarget,
}: {
  risks: Risk[];
  onOpenTarget: (path: string, line: number | null) => void;
}) {
  const t = useTranslations("brief");
  return (
    <>
      <SectionLabel icon="AlertTriangle">{t("intent.riskAreas")}</SectionLabel>
      {risks.length === 0 ? (
        <p style={{ ...s.empty, marginTop: 10 }}>{t("noRisks")}</p>
      ) : (
        <div style={s.riskList}>
          {risks.map((r, i) => (
            <RiskRow key={`${r.kind}-${r.title}-${i}`} risk={r} onOpenTarget={onOpenTarget} />
          ))}
        </div>
      )}
    </>
  );
}
