import { describe, it, expect } from "vitest";
import type { SpecFile } from "@devdigest/shared";
import { serializeByType } from "./helpers";

const DOCS: SpecFile[] = [
  { path: "docs/arch.md", type: "docs" },
  { path: "specs/b.md", type: "specs" },
  { path: "insights/inc.md", type: "insights" },
  { path: "specs/a.md", type: "specs" },
] as SpecFile[];

describe("serializeByType", () => {
  it("groups specs → docs → insights, keeps attach order inside a group, drops empty groups", () => {
    expect(serializeByType(["docs/arch.md", "specs/b.md", "specs/a.md"], DOCS)).toBe(
      "## Project specifications\n- specs/b.md\n- specs/a.md\n\n## Project docs\n- docs/arch.md",
    );
  });

  it("AC-40 example: one attached spec", () => {
    expect(serializeByType(["specs/b.md"], DOCS)).toBe("## Project specifications\n- specs/b.md");
  });

  it("a missing path goes under docs; nothing attached → empty", () => {
    expect(serializeByType(["gone.md", "insights/inc.md"], DOCS)).toBe(
      "## Project docs\n- gone.md\n\n## Project insights\n- insights/inc.md",
    );
    expect(serializeByType([], DOCS)).toBe("");
  });
});
