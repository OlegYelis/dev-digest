// DEMO ONLY — Smart Diff showcase. This file is intentionally clean.
import { describe, expect, it } from "vitest";
import { slugify } from "./slugify";

describe("slugify", () => {
  it.each([
    ["Hello, World!", "hello-world"],
    ["  spaced  out  ", "spaced-out"],
    ["Ünïcödé", "unicode"],
    ["---", ""],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });
});
