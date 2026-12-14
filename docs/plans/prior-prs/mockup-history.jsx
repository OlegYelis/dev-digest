function HistoryRow({ h, last }) {
  return React.createElement("div", { style: { display: "flex", gap: 12, padding: "10px 14px", borderBottom: last ? "none" : "1px solid var(--border)" } },
    React.createElement("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 3 } },
      React.createElement("span", { style: { width: 8, height: 8, borderRadius: 99, background: "var(--text-muted)", border: "2px solid var(--bg-elevated)" } }),
      !last && React.createElement("span", { style: { width: 1, flex: 1, background: "var(--border)", marginTop: 2 } })),
    React.createElement("div", { style: { flex: 1 } },
      React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
        React.createElement("span", { className: "mono", style: { fontSize: 12, color: "var(--accent-text)" } }, "#" + h.pr_number),
        React.createElement("span", { style: { fontSize: 13, fontWeight: 600 } }, h.title)),
      React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, margin: "4px 0 6px", fontSize: 11.5, color: "var(--text-muted)" } },
        React.createElement(window.Avatar, { name: h.author, size: 15 }), h.author, "·", h.merged_at),
      React.createElement("div", { style: { fontSize: 12.5, lineHeight: 1.5, color: "var(--text-secondary)" } }, window.mdLite(h.notes))));
}

function HistoryAccordion() {
  const [open, setOpen] = React.useState(false);
  return React.createElement("div", { style: { border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden" } },
    React.createElement("div", { onClick: () => setOpen((o) => !o), style: { display: "flex", alignItems: "center", gap: 8, padding: "9px 12px", cursor: "pointer", background: open ? "var(--bg-surface)" : "transparent" } },
      React.createElement(window.Icon.History, { size: 14, style: { color: "var(--text-muted)" } }),
      React.createElement("span", { style: { fontSize: 12.5, fontWeight: 600 } }, "Prior PRs touching these files"),
      React.createElement(window.Badge, { color: "var(--text-secondary)" }, window.HISTORY.length),
      React.createElement(window.Icon.ChevronDown, { size: 15, style: { marginLeft: "auto", color: "var(--text-muted)", transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" } })),
    open && React.createElement("div", { style: { borderTop: "1px solid var(--border)", padding: "4px 0" } },
      window.HISTORY.map((h, i) => React.createElement(HistoryRow, { key: i, h, last: i === window.HISTORY.length - 1 }))));
}

const HISTORY = [
  { pr_number: 401, title: "Introduce public API namespace", merged_at: "2026-03-18", author: "deepak.r", files_overlap: ["src/api/public/index.ts", "src/server.ts"], notes: "Original `/api/public/*` split-out. Established the router this PR hooks into." },
  { pr_number: 356, title: "Add ioredis client for session cache", merged_at: "2026-02-02", author: "marisa.koch", files_overlap: ["package.json"], notes: "Redis client already lives here — **reuse `src/lib/redis.ts`** instead of constructing a second connection." },
  { pr_number: 288, title: "Webhook forwarding for connect accounts", merged_at: "2025-12-11", author: "tomek.w", files_overlap: ["src/api/public/webhooks.ts"], notes: "Last change to webhooks. SSRF concern was raised in review then but deferred — relevant to finding f2." },
];
