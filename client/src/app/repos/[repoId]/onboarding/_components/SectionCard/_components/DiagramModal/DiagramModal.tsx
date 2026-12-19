"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { IconBtn, Modal } from "@devdigest/ui";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import { ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./constants";
import { s } from "./styles";

export function DiagramModal({ title, chart, onClose }: { title: string; chart: string; onClose: () => void }) {
  const t = useTranslations("onboarding");
  const [zoom, setZoom] = React.useState(1);
  const step = (d: number) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + d)));

  return (
    <Modal
      width={1200}
      onClose={onClose}
      title={
        <div style={s.title}>
          <span style={s.name}>{title}</span>
          <IconBtn icon="ZoomOut" label={t("zoomOut")} onClick={() => step(-ZOOM_STEP)} />
          <button type="button" style={s.pct} aria-label={t("zoomReset")} onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <IconBtn icon="ZoomIn" label={t("zoomIn")} onClick={() => step(ZOOM_STEP)} />
        </div>
      }
    >
      <div style={s.body}>
        {/* width-based zoom (not transform) so the modal body scrolls over the enlarged diagram */}
        <div style={{ width: `${zoom * 100}%` }}>
          <MermaidDiagram chart={chart} fit />
        </div>
      </div>
    </Modal>
  );
}
