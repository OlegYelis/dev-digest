import type { ContextDocType } from "@devdigest/shared";

/** Group order for documents that are not attached (AC-14). */
export const DOC_TYPE_ORDER: readonly ContextDocType[] = ["specs", "docs", "insights"];

/** Badge colours per document type (design: specs blue, docs green, insights amber). */
export const DOC_TYPE_COLORS: Record<ContextDocType, { color: string; bg: string }> = {
  specs: { color: "var(--accent)", bg: "var(--accent-bg)" },
  docs: { color: "var(--ok)", bg: "var(--ok-bg)" },
  insights: { color: "var(--warn)", bg: "var(--warn-bg)" },
};

/** Attached-token sum above which the picker warns that the context is getting large. */
export const TOKEN_WARN_THRESHOLD = 8000;
