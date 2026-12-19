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

  it("keeps lines that sit between differing head and tail", () => {
    expect(kinds(lineDiff("x\nm\ny", "p\nm\nq"))).toEqual(["del:x", "add:p", "same:m", "del:y", "add:q"]);
  });

  it("handles a pure append and a pure prefix removal", () => {
    expect(kinds(lineDiff("a", "a\nb"))).toEqual(["same:a", "add:b"]);
    expect(kinds(lineDiff("a\nb", "b"))).toEqual(["del:a", "same:b"]);
  });

  it("handles empty old text", () => {
    expect(kinds(lineDiff("", "a"))).toEqual(["del:", "add:a"]);
  });
});
