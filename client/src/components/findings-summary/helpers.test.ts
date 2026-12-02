import { describe, it, expect } from "vitest";
import type { FindingRecord, ReviewRecord } from "@devdigest/shared";
import { latestAgentFindings } from "./helpers";

// Keep in sync with the server twin: server/test/smart-diff.test.ts
// (same newest-first fixture, same expected active (file:start_line) set).
const fnd = (file: string, start_line: number, dismissed_at: string | null = null) =>
  ({ file, start_line, dismissed_at }) as FindingRecord;
const rev = (id: string, agent_id: string | null, kind: "review" | "summary", findings: FindingRecord[]) =>
  ({ id, agent_id, kind, findings }) as ReviewRecord;

describe("latestAgentFindings filter parity (client/server twin)", () => {
  it("yields exactly the shared expected active (file, start_line) pairs", () => {
    const out = latestAgentFindings([
      rev("r1", "A", "review", [fnd("a.ts", 3), fnd("a.ts", 9, "x")]), // A newest
      rev("r2", "A", "review", [fnd("old.ts", 1)]), // A older -> ignored
      rev("r3", "B", "review", [fnd("d.ts", 7), fnd("b.ts", 4)]),
      rev("r4", "C", "summary", [fnd("sum.ts", 5)]), // not a review
      rev("r5", null, "review", [fnd("n.ts", 2)]), // null agent keyed by review id
    ]);
    const pairs = out
      .filter((f) => !f.dismissed_at)
      .map((f) => `${f.file}:${f.start_line}`)
      .sort();
    expect(pairs).toEqual(["a.ts:3", "b.ts:4", "d.ts:7", "n.ts:2"]);
  });
});
