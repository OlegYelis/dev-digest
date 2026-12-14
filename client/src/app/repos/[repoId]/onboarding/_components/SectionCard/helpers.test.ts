import { describe, it, expect } from "vitest";
import { linkifyBody, topPercent } from "./helpers";

describe("linkifyBody", () => {
  it("leaves https links untouched and rewrites a relative path to a blob URL at the index SHA", () => {
    const out = linkifyBody("[a](src/a.ts) and [b](https://example.com/x) and [c](#top)", "acme/api", "abc123");
    expect(out).toContain("[a](https://github.com/acme/api/blob/abc123/src/a.ts)");
    expect(out).toContain("[b](https://example.com/x)");
    expect(out).toContain("[c](#top)");
  });
});

describe("topPercent", () => {
  it("is 100 - percentile", () => expect(topPercent(97)).toBe(3));
});
