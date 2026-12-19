import { describe, it, expect } from "vitest";
import type { ReviewRecord } from "@devdigest/shared";
import brief from "../../../../../../../../messages/en/brief.json";
import { latestReview, missingLabel, riskIcon, severityColor, splitRef, type Translate } from "./helpers";

// Minimal resolver over the real message file ("a.b.c" paths, {name} placeholders).
const t = ((key: string, v?: Record<string, string | number>) => {
  const msg = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], brief) as string;
  return msg.replace(/\{(\w+)\}/g, (_, n) => String(v?.[n]));
}) as Translate;
t.has = (key) =>
  typeof key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], brief) === "string";

describe("splitRef", () => {
  it("takes the first line of a range", () => expect(splitRef("src/m.ts:12-18")).toEqual({ path: "src/m.ts", line: 12 }));
  it("single line", () => expect(splitRef("a.ts:5")).toEqual({ path: "a.ts", line: 5 }));
  it("no line -> null", () => expect(splitRef("a.ts")).toEqual({ path: "a.ts", line: null }));
});

describe("severityColor / riskIcon", () => {
  it("maps severities", () => {
    expect(severityColor("high")).toBe("var(--crit)");
    expect(severityColor("medium")).toBe("var(--warn)");
    expect(severityColor("low")).toBe("var(--text-muted)");
  });
  it("unknown / prototype keys fall back", () => {
    expect(severityColor("toString")).toBe("var(--text-muted)");
    expect(riskIcon("security")).toBe("Shield");
    expect(riskIcon("weird")).toBe("AlertTriangle");
    expect(riskIcon("constructor")).toBe("AlertTriangle");
  });
});

describe("missingLabel", () => {
  it("formats input with ref and reason", () =>
    expect(missingLabel({ input: "issue", ref: "#12", reason: "timeout" }, t)).toBe("Issue #12 (timed out)"));
  it("no ref", () => expect(missingLabel({ input: "blast", reason: "no_data" }, t)).toBe("Blast radius (no index)"));
  it("unknown reason shown raw", () =>
    expect(missingLabel({ input: "intent", reason: "mystery" }, t)).toBe("Intent (mystery)"));
});

describe("latestReview", () => {
  const r = (id: string, kind: "review" | "summary", at: string) => ({ id, kind, created_at: at }) as ReviewRecord;
  it("picks the newest kind=review", () => {
    const got = latestReview([r("a", "review", "2026-01-01"), r("b", "summary", "2026-03-01"), r("c", "review", "2026-02-01")]);
    expect(got?.id).toBe("c");
  });
  it("none -> null", () => expect(latestReview([r("b", "summary", "x")])).toBeNull());
});
