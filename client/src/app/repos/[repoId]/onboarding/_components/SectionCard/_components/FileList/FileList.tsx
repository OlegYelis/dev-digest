"use client";

import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import { githubBlobUrl } from "@/lib/github-urls";
import type { OnboardingFile } from "@/lib/types";
import { s } from "./styles";

export function FileList({
  files,
  repoFullName,
  indexSha,
}: {
  files: OnboardingFile[];
  repoFullName: string;
  indexSha: string | null;
}) {
  const t = useTranslations("onboarding");
  return (
    <ul style={s.list}>
      {files.map((f) => (
        <li key={f.path} style={s.row}>
          <Icon.File size={16} style={s.icon} />
          <span style={s.text}>
            <span className="mono" style={s.path}>{f.path}</span>
            {f.note && <span style={s.note}> — {f.note}</span>}
          </span>
          <a
            href={githubBlobUrl(repoFullName, indexSha ?? "HEAD", f.path)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${t("open")} ${f.path}`}
            style={s.open}
          >
            {t("open")}
          </a>
        </li>
      ))}
    </ul>
  );
}
