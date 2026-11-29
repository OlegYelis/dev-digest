import { CONFIDENCE_OK, CONFIDENCE_WARN } from "./constants";

export const confidenceColor = (v: number) =>
  v >= CONFIDENCE_OK ? "var(--ok)" : v >= CONFIDENCE_WARN ? "var(--warn)" : "var(--text-muted)";
