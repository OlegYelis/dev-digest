import { describe, it, expect } from "vitest";
import type { FindingRecord, PrFile, SmartDiffResponse } from "@devdigest/shared";
import { countFlagged, flaggedPaths, joinGroups, parseTarget } from "./helpers";

const file = (path: string): PrFile => ({ path, additions: 1, deletions: 0, patch: null }) as PrFile;
const sf = (path: string) => ({ path, additions: 1, deletions: 0, finding_lines: [] });
const finding = (file: string, dismissed = false, severity = "WARNING"): FindingRecord =>
  ({ file, severity, dismissed_at: dismissed ? "x" : null }) as FindingRecord;

describe("joinGroups", () => {
  it("maps paths to PrFiles, skips unknown ones, appends unmatched PrFiles to core (FM7)", () => {
    const smart: SmartDiffResponse = {
      groups: [
        { role: "tests", files: [sf("a.test.ts"), sf("ghost.ts")] },
        { role: "docs", files: [sf("README.md")] },
      ],
      split_suggestion: { too_big: false, total_lines: 0, proposed_splits: [] },
    };
    const out = joinGroups(smart, [file("a.test.ts"), file("README.md"), file("late.ts")]);
    expect(out.map((g) => [g.role, g.files.map((f) => f.path)])).toEqual([
      ["core", ["late.ts"]],
      ["tests", ["a.test.ts"]],
      ["docs", ["README.md"]],
    ]);
  });
});

describe("flaggedPaths / countFlagged", () => {
  it("counts files, not findings, and ignores dismissed ones", () => {
    const flagged = flaggedPaths([
      finding("a.ts"),
      finding("a.ts"),
      finding("b.ts"),
      finding("c.ts", true),
    ]);
    expect([...flagged.keys()].sort()).toEqual(["a.ts", "b.ts"]);
    expect(countFlagged([file("a.ts"), file("b.ts"), file("c.ts")], flagged).count).toBe(2);
  });

  it("group severity is the worst file severity; dismissed blockers don't count", () => {
    const flagged = flaggedPaths([
      finding("a.ts", false, "SUGGESTION"),
      finding("b.ts", false, "WARNING"),
      finding("b.ts", true, "CRITICAL"),
    ]);
    expect(flagged.get("b.ts")).toBe("WARNING");
    expect(countFlagged([file("a.ts"), file("b.ts")], flagged)).toEqual({ count: 2, severity: "WARNING" });
    expect(countFlagged([file("a.ts")], flagged)).toEqual({ count: 1, severity: "SUGGESTION" });
  });
});

describe("parseTarget", () => {
  it("parses file + line; bad or missing line falls back to the header; no file → null (FM12)", () => {
    expect(parseTarget("a.ts", "12")).toEqual({ path: "a.ts", line: 12 });
    expect(parseTarget("a.ts", "abc")).toEqual({ path: "a.ts", line: null });
    expect(parseTarget("a.ts", "0")).toEqual({ path: "a.ts", line: null });
    expect(parseTarget("a.ts", null)).toEqual({ path: "a.ts", line: null });
    expect(parseTarget(null, "3")).toBeNull();
  });
});
