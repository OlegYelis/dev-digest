import { describe, it, expect } from "vitest";
import type { PrMeta } from "./constants";
import { pullCounts, visiblePulls } from "./helpers";

const pr = (over: Partial<PrMeta>): PrMeta =>
  ({ number: 1, title: "t", status: "needs_review", updated_at: null, ...over }) as PrMeta;

const pulls = [
  pr({ number: 1, title: "Fix login", status: "needs_review", updated_at: "2026-01-02T00:00:00Z" }),
  pr({ number: 2, title: "Add rate limiting", status: "reviewed", updated_at: "2026-01-03T00:00:00Z" }),
  pr({ number: 3, title: "Old stuff", status: "merged", updated_at: "2026-01-01T00:00:00Z" }),
];

describe("visiblePulls", () => {
  it("filters by status unless 'all'", () => {
    expect(visiblePulls(pulls, { status: "reviewed", query: "", sort: "newest" }).map((p) => p.number)).toEqual([2]);
    expect(visiblePulls(pulls, { status: "all", query: "", sort: "newest" })).toHaveLength(3);
  });

  it("searches title case-insensitively and by number", () => {
    expect(visiblePulls(pulls, { status: "all", query: "  RATE ", sort: "newest" }).map((p) => p.number)).toEqual([2]);
    expect(visiblePulls(pulls, { status: "all", query: "3", sort: "newest" }).map((p) => p.number)).toEqual([3]);
  });

  it("sorts newest first by default and oldest first on 'oldest'", () => {
    expect(visiblePulls(pulls, { status: "all", query: "", sort: "newest" }).map((p) => p.number)).toEqual([2, 1, 3]);
    expect(visiblePulls(pulls, { status: "all", query: "", sort: "oldest" }).map((p) => p.number)).toEqual([3, 1, 2]);
  });

  it("does not mutate the input", () => {
    const copy = [...pulls];
    visiblePulls(pulls, { status: "all", query: "", sort: "oldest" });
    expect(pulls).toEqual(copy);
  });
});

describe("pullCounts", () => {
  it("counts open (non-merged/closed) and needs-review PRs", () => {
    expect(pullCounts(pulls)).toEqual({ open: 2, needsReview: 1 });
  });
});
