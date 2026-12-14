import { describe, it, expect } from "vitest";
import { connected, layoutGraph, truncateLabel } from "./helpers";

const D = [
  {
    symbol: "a",
    callers: [
      { name: "c1", file: "src/x.ts", line: 1, endpoints: ["GET /x", "GET /y"], crons: ["nightly"] },
      { name: "c2", file: "y.ts", line: 2 },
    ],
    endpoints_affected: [],
    crons_affected: [],
  },
  {
    symbol: "b",
    callers: [
      { name: "c1", file: "src/x.ts", line: 1, endpoints: ["GET /x", "GET /y"], crons: ["nightly"] },
      { name: "c3", file: "z.ts", line: 3, endpoints: ["GET /x"] },
    ],
    endpoints_affected: [],
    crons_affected: [],
  },
];

describe("layoutGraph", () => {
  const g = layoutGraph(D);
  it("4 columns with counts; endpoints and callers deduped", () => {
    expect(g.columns).toEqual({ symbols: 2, callers: 3, endpoints: 2, crons: 1 });
    expect(g.nodes).toHaveLength(8);
    expect(g.width).toBeGreaterThan(0);
    expect(g.height).toBeGreaterThan(0);
  });
  it("caller called from 2 symbols = 1 node with 2 incoming edges", () => {
    expect(g.nodes.filter((n) => n.kind === "caller" && n.label === "c1")).toHaveLength(1);
    expect(g.edges.filter((e) => e.to.label === "c1")).toHaveLength(2);
  });
  it("caller → cron edge; caller has sub and full title", () => {
    expect(g.edges.some((e) => e.from.label === "c1" && e.to.kind === "cron")).toBe(true);
    const c1 = g.nodes.find((n) => n.label === "c1")!;
    expect(c1.sub).toBe("x.ts:1");
    expect(c1.title).toBe("c1 — src/x.ts:1");
  });
  it("columns are top-aligned", () => {
    for (const k of ["symbol", "caller", "endpoint", "cron"] as const) {
      expect(Math.min(...g.nodes.filter((n) => n.kind === k).map((n) => n.y))).toBe(8);
    }
  });
  it("truncates long labels", () => {
    expect(truncateLabel("a".repeat(26))).toBe("a".repeat(26));
    expect(truncateLabel("a".repeat(27))).toBe(`${"a".repeat(25)}…`);
  });
  it("empty input", () => {
    expect(layoutGraph([])).toMatchObject({
      nodes: [],
      edges: [],
      columns: { symbols: 0, callers: 0, endpoints: 0, crons: 0 },
      width: 0,
      height: 0,
    });
  });
});

describe("connected", () => {
  const g = layoutGraph(D);
  const ids = (id: string) => [...connected(g, id).nodes].sort();
  it("symbol → all descendants", () => {
    expect(ids("s:a")).toEqual(["c:src/x.ts|c1", "c:y.ts|c2", "e:GET /x", "e:GET /y", "k:nightly", "s:a"]);
  });
  it("endpoint → its callers and their symbols, not sibling endpoints", () => {
    const r = ids("e:GET /y");
    expect(r).toEqual(["c:src/x.ts|c1", "e:GET /y", "s:a", "s:b"]);
  });
  it("caller → both symbols, its endpoints and cron", () => {
    expect(ids("c:src/x.ts|c1")).toEqual(["c:src/x.ts|c1", "e:GET /x", "e:GET /y", "k:nightly", "s:a", "s:b"]);
  });
  it("cron → its caller and symbols", () => {
    expect(ids("k:nightly")).toEqual(["c:src/x.ts|c1", "k:nightly", "s:a", "s:b"]);
  });
  it("returns edges on the path only", () => {
    expect(connected(g, "e:GET /y").edges.size).toBe(3);
  });
});

describe("layoutGraph column positions", () => {
  it("gives an empty column (no crons) its own x, right of endpoints", () => {
    const layout = layoutGraph([
      { symbol: "s", callers: [{ name: "c", file: "a.ts", line: 1, endpoints: ["GET /x"] }], endpoints_affected: ["GET /x"], crons_affected: [] },
    ]);
    expect(layout.columns.crons).toBe(0);
    expect(layout.colX.symbol).toBeLessThan(layout.colX.caller);
    expect(layout.colX.cron).toBeGreaterThan(layout.colX.endpoint);
  });
});
