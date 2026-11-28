import { describe, it, expect } from "vitest";
import { lineDiff } from "./helpers";

const kinds = (d: ReturnType<typeof lineDiff>) => d.map((l) => `${l.kind}:${l.text}`);

describe("lineDiff", () => {
  it("returns only 'same' lines for identical input", () => {
    expect(kinds(lineDiff("a\nb", "a\nb"))).toEqual(["same:a", "same:b"]);
  });

  it("marks added lines", () => {
    expect(kinds(lineDiff("a\nc", "a\nb\nc"))).toEqual(["same:a", "add:b", "same:c"]);
  });

  it("marks removed lines", () => {
    expect(kinds(lineDiff("a\nb\nc", "a\nc"))).toEqual(["same:a", "del:b", "same:c"]);
  });

  it("shows a changed line as delete + add", () => {
    expect(kinds(lineDiff("a\nold\nc", "a\nnew\nc"))).toEqual(["same:a", "del:old", "add:new", "same:c"]);
  });
});
