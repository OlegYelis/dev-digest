import { describe, it, expect } from "vitest";
import type { FindingRecord, Severity } from "@devdigest/shared";
import { maxSeverity, worstSeverity } from "./severity";

const f = (severity: Severity, dismissed = false) =>
  ({ severity, dismissed_at: dismissed ? "x" : null }) as FindingRecord;

describe("worstSeverity", () => {
  it("blocker beats warning beats suggestion; dismissed ignored", () => {
    expect(worstSeverity([f("SUGGESTION"), f("WARNING"), f("CRITICAL")])).toBe("CRITICAL");
    expect(worstSeverity([f("SUGGESTION"), f("WARNING"), f("SUGGESTION")])).toBe("WARNING");
    expect(worstSeverity([f("SUGGESTION")])).toBe("SUGGESTION");
    expect(worstSeverity([f("CRITICAL", true), f("SUGGESTION")])).toBe("SUGGESTION");
    expect(worstSeverity([f("CRITICAL", true)])).toBeNull();
  });
  it("maxSeverity picks the more severe", () => {
    expect(maxSeverity(null, "WARNING")).toBe("WARNING");
    expect(maxSeverity("CRITICAL", "WARNING")).toBe("CRITICAL");
    expect(maxSeverity(null, null)).toBeNull();
  });
});
