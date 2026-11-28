import { describe, it, expect } from "vitest";
import type { PrCommit, RunSummary } from "@devdigest/shared";
import { outcomeOf, timelineItems, tsOf } from "./helpers";

const run = (o: Partial<RunSummary>) => ({ run_id: "r", status: "done", blockers: 0, findings_count: 0, ...o }) as RunSummary;

describe("outcomeOf", () => {
  it("uses the lifecycle while not settled", () => {
    expect(outcomeOf(run({ status: "running" })).key).toBe("running");
    expect(outcomeOf(run({ status: "failed" })).key).toBe("error");
    expect(outcomeOf(run({ status: "cancelled" })).key).toBe("cancelled");
  });

  it("colors a settled run by its outcome: blockers > findings > clean", () => {
    expect(outcomeOf(run({ blockers: 2, findings_count: 5 })).key).toBe("rejected");
    expect(outcomeOf(run({ findings_count: 3 })).key).toBe("reviewed");
    expect(outcomeOf(run({})).key).toBe("approved");
  });
});

describe("tsOf", () => {
  it("returns 0 for missing or unparseable timestamps", () => {
    expect(tsOf(null)).toBe(0);
    expect(tsOf("not a date")).toBe(0);
    expect(tsOf("2026-01-01T00:00:00Z")).toBe(Date.parse("2026-01-01T00:00:00Z"));
  });
});

describe("timelineItems", () => {
  it("interleaves runs and commits newest first", () => {
    const runs = [run({ run_id: "a", ran_at: "2026-01-02T00:00:00Z" })];
    const commits = [
      { sha: "c1", committed_at: "2026-01-01T00:00:00Z" },
      { sha: "c2", committed_at: "2026-01-03T00:00:00Z" },
    ] as PrCommit[];
    expect(timelineItems(runs, commits).map((i) => (i.kind === "run" ? i.run.run_id : i.commit.sha))).toEqual([
      "c2",
      "a",
      "c1",
    ]);
  });
});
