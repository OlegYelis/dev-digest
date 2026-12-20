import type { CSSProperties } from "react";

const field: CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: 7,
  border: "1px solid var(--border-strong)",
  background: "var(--bg-elevated)",
  color: "var(--text-primary)",
  fontSize: 13,
  lineHeight: 1.55,
  resize: "vertical",
};

const label: CSSProperties = { fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 };

/** Co-located styles for EvalCaseModal. */
export const s = {
  body: { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 24, padding: 24 } as CSSProperties,
  col: { display: "flex", flexDirection: "column", gap: 14, minWidth: 0 } as CSSProperties,
  label,
  field,
  mono: { ...field, fontFamily: "var(--font-mono, monospace)", fontSize: 12.5 } as CSSProperties,
  diffWrap: { position: "relative", borderRadius: 7, border: "1px solid var(--border-strong)", background: "var(--bg-elevated)", overflow: "hidden" } satisfies CSSProperties,
  diffMirror: { position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", padding: "10px 0", fontFamily: "var(--font-mono, monospace)", fontSize: 12.5, lineHeight: "20px", whiteSpace: "pre" } satisfies CSSProperties,
  diffInner: { minWidth: "max-content" } satisfies CSSProperties,
  diffLine: (kind: "hunk" | "add" | "del" | "ctx"): CSSProperties => ({
    padding: "0 12px",
    color: kind === "hunk" ? "var(--accent-text)" : kind === "add" ? "var(--ok)" : kind === "del" ? "var(--crit)" : "var(--text-secondary)",
    background: kind === "add" ? "var(--ok-bg)" : kind === "del" ? "var(--crit-bg)" : "transparent",
  }),
  diffInput: { position: "relative", display: "block", width: "100%", height: 20 * 14 + 20, padding: "10px 12px", border: 0, outline: "none", resize: "vertical", background: "transparent", color: "transparent", caretColor: "var(--text-primary)", fontFamily: "var(--font-mono, monospace)", fontSize: 12.5, lineHeight: "20px", whiteSpace: "pre", overflow: "auto" } satisfies CSSProperties,
  tabsWrap: { margin: "0 -4px" } satisfies CSSProperties,
  files: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 } as CSSProperties,
  fileRow: { display: "flex", gap: 10, justifyContent: "space-between", fontSize: 12.5 } satisfies CSSProperties,
  skeletonBtn: { marginLeft: "auto" } satisfies CSSProperties,
  muted: { color: "var(--text-muted)", fontSize: 13 } satisfies CSSProperties,
  expectedHead: { display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
    problem: { fontSize: 12.5, color: "var(--crit)" } satisfies CSSProperties,
  error: {
    padding: "10px 12px",
    borderRadius: 8,
    fontSize: 13,
    color: "var(--crit)",
    background: "var(--crit-bg)",
    border: "1px solid var(--crit)",
  } as CSSProperties,
  lastRun: (pass: boolean): CSSProperties => ({
    padding: "12px 14px",
    borderRadius: 8,
    border: `1px solid ${pass ? "var(--ok)" : "var(--crit)"}`,
    background: pass ? "var(--ok-bg)" : "var(--crit-bg)",
    fontSize: 13,
    display: "flex",
    alignItems: "center",
    gap: 10,
  }),
  footer: { display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-end" } satisfies CSSProperties,
  runOnSave: { display: "flex", alignItems: "center", gap: 8, marginRight: "auto", fontSize: 13 } satisfies CSSProperties,
} as const;
