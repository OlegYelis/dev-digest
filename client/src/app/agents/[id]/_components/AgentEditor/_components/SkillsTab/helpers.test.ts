import { describe, it, expect } from "vitest";
import type { Skill } from "@devdigest/shared";
import { buildRows, move, toItems, toggle } from "./helpers";

const sk = (id: string, name: string): Skill =>
  ({ id, name, description: "", type: "rubric", source: "manual", body: "", enabled: true, version: 1, agents: [], injection: [] }) as Skill;

describe("SkillsTab helpers", () => {
  it("buildRows: saved list in order (checked or not), then never-listed by name; ignores dangling links", () => {
    const skills = [sk("a", "zeta"), sk("b", "alpha"), sk("c", "mid"), sk("d", "beta")];
    const links = [
      { agent_id: "ag", skill_id: "c", order: 1, enabled: false },
      { agent_id: "ag", skill_id: "a", order: 0, enabled: true },
      { agent_id: "ag", skill_id: "gone", order: 2, enabled: true },
    ];
    expect(buildRows(skills, links).map((r) => [r.skill.id, r.linked])).toEqual([
      ["a", true],
      ["c", false],
      ["b", false],
      ["d", false],
    ]);
  });

  it("buildRows: a skill flagged by the injection scan is never checked", () => {
    const evil = { ...sk("e", "evil"), injection: ["role_hijack"] };
    const rows = buildRows([evil], [{ agent_id: "ag", skill_id: "e", order: 0, enabled: true }]);
    expect(toItems(rows)).toEqual([{ skill_id: "e", enabled: false }]);
  });

  it("toggle flips a row in place — order never changes", () => {
    const rows = [sk("a", "a"), sk("b", "b"), sk("c", "c")].map((skill) => ({ skill, linked: true }));
    expect(toItems(toggle(rows, "b"))).toEqual([
      { skill_id: "a", enabled: true },
      { skill_id: "b", enabled: false },
      { skill_id: "c", enabled: true },
    ]);
  });

  it("move reorders and ignores out-of-range targets", () => {
    expect(move(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(move(["a", "b"], 1, 2)).toEqual(["a", "b"]);
  });
});
