"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Modal } from "@devdigest/ui";
import type { BlastRadius } from "@/lib/types";
import { BlastGraph } from "./BlastGraph";

/** Wide kit Modal around the graph. Closing = kit behaviour only (X button, backdrop click). Portaled so no ancestor style affects it. */
export function BlastGraphModal({ downstream, onClose }: { downstream: BlastRadius["downstream"]; onClose: () => void }) {
  const t = useTranslations("blast");
  return createPortal(
    <Modal width={1100} title={t("graph.title")} onClose={onClose}>
      <BlastGraph downstream={downstream} />
    </Modal>,
    document.body,
  );
}
