import { describe, it, expect } from "vitest";
import { appendSkeleton, filesFromDiff, parseExpected, skeletonItem } from "./helpers";

const item = (over: Record<string, unknown> = {}) => ({ expectation: "must_find", file: "a.ts", start_line: 1, ...over });

describe("parseExpected", () => {
  it("accepts a valid list and an empty list", () => {
    // Expected: both parse, items returned as given.
    expect(parseExpected(JSON.stringify([item()]))).toEqual({ ok: true, items: [item()] });
    expect(parseExpected("[]")).toEqual({ ok: true, items: [] });
  });

  it("reports malformed JSON", () => {
    // Expected: the fixed "invalid JSON" message.
    expect(parseExpected("[{")).toEqual({ ok: false, message: "invalid JSON" });
  });

  it("rejects start_line 0 with the first message", () => {
    const r = parseExpected(JSON.stringify([item({ start_line: 0 })]));
    // Expected: names the item and the field.
    expect(r).toEqual({ ok: false, message: "item 1: start_line must be an integer >= 1" });
  });

  it("rejects end_line before start_line", () => {
    const r = parseExpected(JSON.stringify([item({ start_line: 5, end_line: 3 })]));
    // Expected: an end_line message.
    expect(r.ok === false && r.message).toContain("end_line");
  });

  it("rejects more than 50 items", () => {
    const r = parseExpected(JSON.stringify(Array.from({ length: 51 }, () => item())));
    // Expected: cap message.
    expect(r).toEqual({ ok: false, message: "at most 50 items are allowed" });
  });

  it("rejects non-arrays and unknown expectation kinds", () => {
    // Expected: shape errors rather than a throw.
    expect(parseExpected("{}").ok).toBe(false);
    expect(parseExpected(JSON.stringify([item({ expectation: "x" })])).ok).toBe(false);
  });
});

describe("appendSkeleton", () => {
  it("appends one skeleton to a valid list and replaces broken text", () => {
    // Expected: valid list grows by one; broken text becomes a one-item list.
    const grown = appendSkeleton(JSON.stringify([item()]));
    expect(JSON.parse(grown)).toEqual([item(), skeletonItem()]);
    expect(JSON.parse(appendSkeleton("nope"))).toEqual([skeletonItem()]);
  });
});

describe("filesFromDiff", () => {
  it("lists both files of a two-file diff with their added ranges", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -1,2 +1,4 @@",
      " keep",
      "+add1",
      "+add2",
      " tail",
      "diff --git a/src/b.ts b/src/b.ts",
      "--- a/src/b.ts",
      "+++ b/src/b.ts",
      "@@ -10,1 +10,2 @@",
      " ctx",
      "+x",
    ].join("\n");
    // Expected: a.ts lines 2-3 added; b.ts line 11 added.
    expect(filesFromDiff(diff)).toEqual([
      { path: "src/a.ts", ranges: [[2, 3]] },
      { path: "src/b.ts", ranges: [[11, 11]] },
    ]);
  });

  it("returns no files for text that is not a diff", () => {
    // Expected: empty list.
    expect(filesFromDiff("hello")).toEqual([]);
  });
});

import { diffLineKind } from "./helpers";
describe("diffLineKind", () => {
  it("classifies diff lines", () => {
    // Expected: file headers are context, not add/del.
    expect(["@@ -1 +1 @@", "+x", "-x", "+++ b/a", "--- a/a", " x"].map(diffLineKind)).toEqual(["hunk", "add", "del", "ctx", "ctx", "ctx"]);
  });
});
