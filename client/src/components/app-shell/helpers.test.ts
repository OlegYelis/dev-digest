import { describe, expect, it } from "vitest";
import { activeKeyFor } from "./helpers";

describe("activeKeyFor", () => {
  it("maps the onboarding route to onboarding-tour", () => {
    expect(activeKeyFor("/repos/r1/onboarding")).toBe("onboarding-tour");
    expect(activeKeyFor("/repos/r1/onboarding/x")).toBe("onboarding-tour");
  });
  it("does not match onboarding outside the repo route", () => {
    expect(activeKeyFor("/repos/r1/pulls/onboarding-fix")).toBe("pulls");
    expect(activeKeyFor("/repos/r1/onboardingx")).toBe("");
    // AC-3: the Add-repository page must not highlight the tour item
    expect(activeKeyFor("/onboarding")).not.toBe("onboarding-tour");
  });
  it("keeps context and pulls unchanged", () => {
    expect(activeKeyFor("/repos/r1/context")).toBe("context");
    expect(activeKeyFor("/repos/r1/pulls/3")).toBe("pulls");
  });
});
