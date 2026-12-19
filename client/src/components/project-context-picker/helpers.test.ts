import { describe, it, expect } from "vitest";
import type { SpecFile } from "@devdigest/shared";
import { attachedTokens, buildRows, filterRows, move, shift, splitPath, toggle } from "./helpers";

const doc = (path: string, type: SpecFile["type"], tokens: number): SpecFile => ({ path, type, tokens });
const DOCS = [
  doc("insights/z.md", "insights", 5),
  doc("docs/b.md", "docs", 20),
  doc("specs/b.md", "specs", 120),
  doc("specs/a.md", "specs", 197),
];

describe("project-context-picker helpers", () => {
  it("buildRows: attached first in saved order (missing flagged), rest grouped by type then path", () => {
    const rows = buildRows(DOCS, ["specs/b.md", "gone.md"]);
    expect(rows.map((r) => r.path)).toEqual(["specs/b.md", "gone.md", "specs/a.md", "docs/b.md", "insights/z.md"]);
    expect(rows.find((r) => r.path === "gone.md")).toMatchObject({ attached: true, notFound: true });
    expect(attachedTokens(rows)).toBe(120); // missing doc excluded (AC-16)
  });

  it("toggle appends or removes; move/shift only touch attached paths", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
    expect(move(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
    const same = ["a", "b"];
    expect(move(same, "a", "unattached")).toBe(same); // EC-18
    expect(move(same, "unattached", "a")).toBe(same);
    expect(shift(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(shift(["a", "b"], "a", -1)).toEqual(["a", "b"]);
  });

  it("filterRows is case-insensitive over the path; splitPath splits name and dir", () => {
    const rows = buildRows(DOCS, []);
    expect(filterRows(rows, " SPECS/A").map((r) => r.path)).toEqual(["specs/a.md"]);
    expect(splitPath("specs/x/y.md")).toEqual({ name: "y.md", dir: "specs/x/" });
    expect(splitPath("README.md")).toEqual({ name: "README.md", dir: "" });
  });
});
