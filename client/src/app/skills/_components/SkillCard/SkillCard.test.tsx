import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { SKILL, calls, mockFetch, renderSkills } from "@/app/skills/testUtils";
import { SkillCard } from "./SkillCard";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  push.mockReset();
});

describe("SkillCard", () => {
  it("toggle reports the new enabled value and does not open the card", () => {
    const onClick = vi.fn();
    const onToggle = vi.fn();
    renderSkills(<SkillCard skill={SKILL} onClick={onClick} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onToggle).toHaveBeenCalledWith(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows agents, pull and accept, with a null rate as —", () => {
    renderSkills(<SkillCard skill={SKILL} />);
    expect(screen.getByText("1 agent")).toBeInTheDocument();
    expect(screen.getByText("71% pull")).toBeInTheDocument();
    expect(screen.getByText("— accept")).toBeInTheDocument();
    expect(screen.getByText("Manual")).toBeInTheDocument();
    expect(screen.getByText(`v${SKILL.version}`)).toBeInTheDocument();
  });

  it("a skill flagged by the injection scan shows the badge and 'blocked' note", () => {
    renderSkills(<SkillCard skill={{ ...SKILL, source: "imported_url", injection: ["role_hijack"] }} />);
    expect(screen.getByText("Injection detected")).toBeInTheDocument();
    expect(screen.getByText("blocked — injection detected")).toBeInTheDocument();
    expect(screen.getByText("Imported (URL)")).toBeInTheDocument();
  });

  it("delete asks for confirmation in a modal, then DELETEs without opening the card", async () => {
    const fetch = mockFetch({ [`DELETE /skills/${SKILL.id}`]: () => ({ json: { ok: true } }) });
    const onClick = vi.fn();
    renderSkills(<SkillCard skill={SKILL} onClick={onClick} active />);
    fireEvent.click(screen.getByRole("button", { name: "Delete skill" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Delete skill?");
    expect(calls(fetch)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls(fetch)).toContain(`DELETE /skills/${SKILL.id}`));
    expect(onClick).not.toHaveBeenCalled();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/skills"));
  });

  it("cancelling the confirmation deletes nothing", () => {
    const fetch = mockFetch({});
    const onClick = vi.fn();
    renderSkills(<SkillCard skill={SKILL} onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete skill" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls(fetch)).toEqual([]);
    expect(onClick).not.toHaveBeenCalled();
  });
});
