"use client";

import { useTranslations } from "next-intl";
import type { OnboardingFile } from "@/lib/types";
import { topPercent } from "../../helpers";
import { s } from "./styles";

export function ReadingPath({ files }: { files: OnboardingFile[] }) {
  const t = useTranslations("onboarding");
  return (
    <ol style={s.list}>
      {files.map((f, i) => (
        <li key={f.path} style={s.item}>
          <span style={s.badge} aria-hidden>{i + 1}</span>
          <div style={s.text}>
            <div className="mono" style={s.path}>{f.path}</div>
            {f.note && <div style={s.note}>{f.note}</div>}
            {f.percentile != null && f.importers != null && (
              <div style={s.meta}>
                {t("readingMeta", { percent: topPercent(f.percentile), count: f.importers })}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
