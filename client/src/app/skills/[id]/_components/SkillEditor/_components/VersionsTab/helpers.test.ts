import { describe, it, expect } from "vitest";
import { formatDate } from "./helpers";

describe("formatDate", () => {
  it("keeps the UTC date part of an ISO timestamp", () => {
    expect(formatDate("2026-12-14T23:59:59.000Z")).toBe("2026-12-14");
  });
});
