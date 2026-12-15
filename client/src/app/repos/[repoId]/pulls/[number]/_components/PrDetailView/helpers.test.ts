import { describe, it, expect } from "vitest";
import { targetHref } from "./helpers";

describe("targetHref (AC-37)", () => {
  it("builds tab=diff with encoded file and line", () => {
    const u = new URL(targetHref("r1", 7, "", "src/a b&c.ts", 12), "http://x");
    expect(u.pathname).toBe("/repos/r1/pulls/7");
    expect(u.searchParams.get("tab")).toBe("diff");
    expect(u.searchParams.get("file")).toBe("src/a b&c.ts");
    expect(u.searchParams.get("line")).toBe("12");
  });

  it("keeps other params, drops trace and a stale line", () => {
    const u = new URL(targetHref("r1", "7", "tab=overview&x=1&trace=t&line=3", "a.ts", null), "http://x");
    expect(u.searchParams.get("x")).toBe("1");
    expect(u.searchParams.has("trace")).toBe(false);
    expect(u.searchParams.has("line")).toBe(false);
    expect(u.searchParams.get("tab")).toBe("diff");
  });
});
