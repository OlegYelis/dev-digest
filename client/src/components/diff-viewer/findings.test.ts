import { describe, it, expect } from "vitest";
import type { FindingRecord } from "@devdigest/shared";
import { findingKey, markerFor, partitionFindings } from "./findings";
import { keysForLine } from "./comments";
import { parsePatch } from "./helpers";

const f = (over: Partial<FindingRecord>): FindingRecord =>
  ({
    id: "f",
    severity: "WARNING",
    category: "bug",
    title: "t",
    file: "a.ts",
    start_line: 2,
    end_line: 2,
    rationale: "r",
    suggestion: null,
    confidence: 0.9,
    kind: "finding",
    trifecta_components: null,
    evidence: null,
    review_id: "r",
    accepted_at: null,
    dismissed_at: null,
    ...over,
  }) as FindingRecord;

const keysOf = (patch: string | null) => {
  const keys = new Set<string>();
  for (const ln of parsePatch(patch)) for (const k of keysForLine(ln)) keys.add(k);
  return keys;
};

describe("diff findings", () => {
  it("anchors on RIGHT:start_line; deleted-only and null-patch lines go outside", () => {
    const patch = "@@ -1,2 +1,2 @@\n ctx\n-old\n+new";
    expect(findingKey(f({ start_line: 7 }))).toBe("RIGHT:7");

    const { matched, outside } = partitionFindings(
      [f({ id: "a", start_line: 2 }), f({ id: "b", start_line: 99 })],
      keysOf(patch),
    );
    expect([...matched.keys()]).toEqual(["RIGHT:2"]);
    expect(outside.map((x) => x.id)).toEqual(["b"]);

    // null patch → nothing rendered → everything outside
    expect(partitionFindings([f({})], keysOf(null)).outside).toHaveLength(1);
  });

  it("marker is the highest active severity; dismissed ones are ignored", () => {
    expect(markerFor([f({ severity: "SUGGESTION" }), f({ severity: "CRITICAL" })])).toBe("CRITICAL");
    expect(markerFor([f({ severity: "CRITICAL", dismissed_at: "x" }), f({ severity: "SUGGESTION" })])).toBe(
      "SUGGESTION",
    );
    expect(markerFor([f({ dismissed_at: "x" })])).toBeNull();
  });
});
