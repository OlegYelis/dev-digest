"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, Markdown, Modal } from "@devdigest/ui";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import type { OnboardingSection } from "@/lib/types";
import { CommandList } from "./_components/CommandList";
import { FileList } from "./_components/FileList";
import { ReadingPath } from "./_components/ReadingPath";
import { DEFAULT_ICON, KIND_ICON } from "./constants";
import { isRepoBlobLink, linkifyBody, sectionDomId } from "./helpers";
import { s } from "./styles";

export interface SectionCardProps {
  section: OnboardingSection;
  repoFullName: string;
  indexSha: string | null;
  hotnessAvailable: boolean;
}

export function SectionCard({ section, repoFullName, indexSha, hotnessAvailable }: SectionCardProps) {
  const t = useTranslations("onboarding");
  const [open, setOpen] = React.useState(true);
  const [zoomed, setZoomed] = React.useState(false);
  const { kind } = section;
  const Ico = Icon[KIND_ICON[kind] ?? DEFAULT_ICON];
  const title = t.has(`sections.${kind}`) ? t(`sections.${kind}`) : section.title;

  return (
    <section id={sectionDomId(kind)} style={s.card} aria-label={title}>
      {zoomed && section.diagram && (
        <Modal width={1200} title={title} onClose={() => setZoomed(false)}>
          <div style={s.diagramZoom}>
            <MermaidDiagram chart={section.diagram} fit />
          </div>
        </Modal>
      )}
      <div style={s.header}>
        <span style={s.tile} aria-hidden>
          <Ico size={18} />
        </span>
        <h2 style={s.title}>{title}</h2>
        <button
          type="button"
          style={s.chevron}
          aria-expanded={open}
          aria-label={open ? t("collapse") : t("expand")}
          onClick={() => setOpen((v) => !v)}
        >
          <Icon.ChevronDown size={18} style={{ transform: open ? "rotate(180deg)" : undefined }} />
        </button>
      </div>
      {open && (
        <div style={s.body}>
          {section.unavailable ? (
            <p style={s.muted}>{t("indexUnavailable")}</p>
          ) : (
            <>
              {kind === "reading_path" && !hotnessAvailable && <p style={s.muted}>{t("hotnessUnavailable")}</p>}
              <Markdown allowLink={(href) => isRepoBlobLink(href, repoFullName, indexSha)}>
                {linkifyBody(section.body, repoFullName, indexSha)}
              </Markdown>
              {kind === "architecture" && section.diagram && (
                <div style={s.diagram}>
                  <MermaidDiagram
                    chart={section.diagram}
                    onOpen={() => setZoomed(true)}
                    openLabel={t("openDiagram")}
                  />
                </div>
              )}
              {kind === "critical_paths" && (
                <FileList files={section.files} repoFullName={repoFullName} indexSha={indexSha} />
              )}
              {kind === "local_run" && <CommandList commands={section.commands} />}
              {kind === "reading_path" && <ReadingPath files={section.files} />}
            </>
          )}
        </div>
      )}
    </section>
  );
}
