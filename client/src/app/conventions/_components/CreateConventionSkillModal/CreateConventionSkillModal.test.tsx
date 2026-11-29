import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { CANDIDATE, mockFetch, renderConventions } from "@/app/conventions/testUtils";
import { SKILL } from "@/app/skills/testUtils";
import { CreateConventionSkillModal } from "./CreateConventionSkillModal";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

const accepted = [{ ...CANDIDATE, accepted: true }];

describe("CreateConventionSkillModal", () => {
  it("pre-fills from accepted conventions and saves a convention/extracted skill", async () => {
    let posted: unknown;
    mockFetch({ "POST /skills": (b) => ((posted = b), { status: 201, json: SKILL }) });
    const onClose = vi.fn();
    renderConventions(<CreateConventionSkillModal accepted={accepted} repoName="Shop" onClose={onClose} />);

    const [name, description] = screen.getAllByRole("textbox");
    expect(name).toHaveValue("shop-conventions");
    expect(description).toHaveValue("House rules extracted from Shop");
    fireEvent.change(name!, { target: { value: "shop-rules" } });

    fireEvent.click(screen.getByRole("button", { name: "Save skill" }));
    await waitFor(() =>
      expect(posted).toEqual({
        name: "shop-rules",
        description: "House rules extracted from Shop",
        type: "convention",
        source: "extracted",
        body: `# Shop conventions\n\n- ${CANDIDATE.rule} (\`${CANDIDATE.evidence_path}\`)\n`,
        evidence_files: [CANDIDATE.evidence_path],
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/skills/${SKILL.id}?tab=config`));
    expect(onClose).toHaveBeenCalled();
  });

  it("cancel closes without saving", () => {
    const fetch = mockFetch({});
    const onClose = vi.fn();
    renderConventions(<CreateConventionSkillModal accepted={accepted} repoName="shop" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
