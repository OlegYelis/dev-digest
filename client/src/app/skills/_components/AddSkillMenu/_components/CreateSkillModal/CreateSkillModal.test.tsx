import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { SKILL, mockFetch, renderSkills } from "@/app/skills/testUtils";
import { CreateSkillModal } from "./CreateSkillModal";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

describe("CreateSkillModal", () => {
  it("needs a body like the agent's prompt, and sends it as typed", async () => {
    let posted: unknown;
    mockFetch({ "POST /skills": (b) => ((posted = b), { status: 201, json: SKILL }) });
    renderSkills(<CreateSkillModal onClose={vi.fn()} />);
    const create = screen.getByRole("button", { name: "Create skill" });
    const [name, description] = screen.getAllByRole("textbox");
    fireEvent.change(name!, { target: { value: "my-skill" } });
    fireEvent.change(description!, { target: { value: "Flag X" } });
    expect(create).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/# Rule/), { target: { value: "# Rule\nFlag X." } });
    expect(create).toBeEnabled();
    fireEvent.click(create);
    await waitFor(() =>
      expect(posted).toEqual({ name: "my-skill", description: "Flag X", type: "rubric", body: "# Rule\nFlag X." }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/skills/${SKILL.id}?tab=config`));
  });
});
