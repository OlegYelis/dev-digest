import { describe, it, expect } from "vitest";
import { passingTint } from "./helpers";

describe("passingTint", () => {
  it("green when all pass, amber otherwise, neutral with no cases", () => {
    // Expected: the badge colour follows pass state consistently on agent and skill tabs.
    expect(passingTint(5, 5).color).toBe("var(--ok)");
    expect(passingTint(3, 5).color).toBe("var(--warn)");
    expect(passingTint(0, 0)).toEqual({});
  });
});
