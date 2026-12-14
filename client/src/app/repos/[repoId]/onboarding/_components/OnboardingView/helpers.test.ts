import { describe, it, expect } from "vitest";
import type { Onboarding } from "@/lib/types";
import { isOutOfDate, shortSha, statusLine } from "./helpers";

const base: Onboarding = {
  sections: [], status: "full", reason: null, index_reason: null,
  files_indexed: 10, files_skipped: 2, index_sha: "abc", hotness_available: true, generated_at: "2026-01-01T00:00:00Z",
};

describe("onboarding helpers", () => {
  it("shortSha keeps 7 chars", () => expect(shortSha("0123456789")).toBe("0123456"));
  it("isOutOfDate: differing SHAs flag, equal and empty do not", () => {
    expect(isOutOfDate("aaa", "bbb")).toBe(true);
    expect(isOutOfDate("aaa", "aaa")).toBe(false);
    expect(isOutOfDate("aaa", "")).toBe(false);
    expect(isOutOfDate(null, "bbb")).toBe(false);
  });
  it("statusLine: none for full, partial counts, skeleton reason", () => {
    expect(statusLine(base)).toEqual([]);
    expect(statusLine({ ...base, status: "partial" })).toEqual([
      { key: "status.partial", values: { indexed: 10, skipped: 2 } },
    ]);
    expect(statusLine({ ...base, status: "skeleton", reason: "no_api_key" })[0]?.key).toBe("status.skeleton.no_api_key");
  });
});
