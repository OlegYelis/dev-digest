import { describe, it, expect } from "vitest";
import type { ConventionCandidate } from "@devdigest/shared";
import { buildSkillBody, defaultSkillName, evidenceFiles } from "./helpers";

const c = (rule: string, evidence_path: string): ConventionCandidate => ({
  id: rule,
  rule,
  evidence_path,
  evidence_snippet: "x",
  confidence: 0.9,
  accepted: true,
});

describe("conventions helpers", () => {
  it("defaultSkillName kebab-cases the repo name", () => {
    expect(defaultSkillName("My_Repo.JS")).toBe("my-repo-js-conventions");
    expect(defaultSkillName("___")).toBe("repo-conventions");
  });

  it("buildSkillBody lists each rule with its evidence path", () => {
    expect(buildSkillBody("shop conventions", [c("Use AppError ", "src/a.ts"), c("Kebab files", "src/b.ts")])).toBe(
      "# shop conventions\n\n- Use AppError (`src/a.ts`)\n- Kebab files (`src/b.ts`)\n",
    );
  });

  it("evidenceFiles dedupes paths", () => {
    expect(evidenceFiles([c("a", "x.ts"), c("b", "x.ts"), c("c", "y.ts")])).toEqual(["x.ts", "y.ts"]);
  });
});
