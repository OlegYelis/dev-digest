import { describe, it, expect } from "vitest";
import { formatRunDate } from "./EvalMetricBar";

describe("formatRunDate", () => {
  it("prints YYYY-MM-DD HH:mm (24h)", () => {
    // Expected: ISO date, space, zero-padded 24-hour time in the given zone.
    expect(formatRunDate("2026-05-29T09:14:00.000Z", "UTC")).toBe("2026-05-29 09:14");
    expect(formatRunDate("2026-05-29T21:05:00.000Z", "UTC")).toBe("2026-05-29 21:05");
  });
});

import { deltaView } from "./EvalMetricBar";
describe("deltaView", () => {
  it("colours up green, down red, zero muted, null hidden (points, NFR-8)", () => {
    // Expected: sign glyph + whole points; colour by direction.
    expect(deltaView(4)).toEqual({ text: "▲4pt", color: "var(--ok)" });
    expect(deltaView(-2)).toEqual({ text: "▼2pt", color: "var(--crit)" });
    expect(deltaView(0)?.text).toBe("0pt");
    expect(deltaView(null)).toBeNull();
  });
});
