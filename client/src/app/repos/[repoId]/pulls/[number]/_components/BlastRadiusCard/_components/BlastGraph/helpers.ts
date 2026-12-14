import type { BlastRadius } from "@/lib/types";
import { COL_GAP, COLUMNS, MAX_LABEL, NODE_H, NODE_W, PAD, ROW_H, type GraphColumn } from "./constants";

export type GraphNodeKind = GraphColumn;

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  /** Callers only: `basename:line`. */
  sub?: string;
  /** Native SVG tooltip (full text). */
  title: string;
}
export interface GraphEdge {
  id: string;
  from: GraphNode;
  to: GraphNode;
}
export interface GraphLayout {
  nodes: GraphNode[];
  edges: GraphEdge[];
  columns: { symbols: number; callers: number; endpoints: number; crons: number };
  /** Left x of every column, also for empty ones (headers are always drawn). */
  colX: Record<GraphColumn, number>;
  width: number;
  height: number;
}

export function truncateLabel(label: string): string {
  return label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL - 1)}…` : label;
}

/** Four top-aligned columns: symbols → callers → endpoints / crons (both hang off callers). Nodes are deduped. */
export function layoutGraph(downstream: BlastRadius["downstream"]): GraphLayout {
  const cols: Record<GraphColumn, GraphNode[]> = { symbol: [], caller: [], endpoint: [], cron: [] };
  const byId = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  const node = (kind: GraphColumn, id: string, label: string, extra?: { sub?: string; title?: string }) => {
    let n = byId.get(id);
    if (!n) {
      n = { id, kind, x: 0, y: 0, w: NODE_W[kind], h: NODE_H[kind], label: truncateLabel(label), title: extra?.title ?? label, sub: extra?.sub };
      byId.set(id, n);
      cols[kind].push(n);
    }
    return n;
  };
  const link = (from: GraphNode, to: GraphNode) => {
    const id = `${from.id}>${to.id}`;
    if (!edges.has(id)) edges.set(id, { id, from, to });
  };

  for (const d of downstream) {
    const sym = node("symbol", `s:${d.symbol}`, `${d.symbol}()`);
    for (const c of d.callers) {
      const base = c.file.split("/").pop() ?? c.file;
      const caller = node("caller", `c:${c.file}|${c.name}`, c.name, {
        sub: `${base}:${c.line}`,
        title: `${c.name} — ${c.file}:${c.line}`,
      });
      link(sym, caller);
      for (const e of c.endpoints ?? []) link(caller, node("endpoint", `e:${e}`, e));
      for (const k of c.crons ?? []) link(caller, node("cron", `k:${k}`, k));
    }
  }

  let x = PAD;
  let height = 0;
  const colX = {} as Record<GraphColumn, number>;
  for (const kind of COLUMNS) {
    colX[kind] = x;
    cols[kind].forEach((n, i) => {
      n.x = x;
      n.y = PAD + i * ROW_H[kind];
    });
    const len = cols[kind].length;
    if (len) height = Math.max(height, PAD * 2 + (len - 1) * ROW_H[kind] + NODE_H[kind]);
    x += NODE_W[kind] + COL_GAP;
  }
  const nodes = COLUMNS.flatMap((k) => cols[k]);
  return {
    nodes,
    edges: [...edges.values()],
    columns: { symbols: cols.symbol.length, callers: cols.caller.length, endpoints: cols.endpoint.length, crons: cols.cron.length },
    colX,
    width: nodes.length ? x - COL_GAP + PAD : 0,
    height,
  };
}

/** The node, all its ancestors and all its descendants (no sibling branches → no zig-zag). */
export function connected(layout: GraphLayout, nodeId: string): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set<string>([nodeId]);
  const edges = new Set<string>();
  for (const dir of ["up", "down"] as const) {
    const queue = [nodeId];
    const seen = new Set(queue);
    while (queue.length) {
      const cur = queue.shift()!;
      for (const e of layout.edges) {
        const [near, far] = dir === "up" ? [e.to, e.from] : [e.from, e.to];
        if (near.id !== cur) continue;
        edges.add(e.id);
        nodes.add(far.id);
        if (!seen.has(far.id)) {
          seen.add(far.id);
          queue.push(far.id);
        }
      }
    }
  }
  return { nodes, edges };
}
