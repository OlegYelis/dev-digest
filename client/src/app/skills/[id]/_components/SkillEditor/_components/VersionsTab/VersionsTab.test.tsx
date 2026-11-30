import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import type { SkillVersion } from "@devdigest/shared";
import { SKILL, calls, mockFetch, renderSkills } from "@/app/skills/testUtils";
import { VersionsTab } from "./VersionsTab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const VERSIONS: SkillVersion[] = [
  { version: 2, body: SKILL.body, message: "Tightened scope", created_at: "2026-05-30T10:00:00Z" },
  { version: 1, body: "# PR Quality", message: null, created_at: "2026-03-02T10:00:00Z" },
];

describe("VersionsTab", () => {
  it("current row has no actions; Restore posts after confirmation", async () => {
    const fetchFn = mockFetch({
      "GET /skills/sk1/versions": () => ({ json: VERSIONS }),
      "POST /skills/sk1/versions/1/restore": () => ({ json: { ...SKILL, version: 3 } }),
    });
    renderSkills(<VersionsTab skill={SKILL} />);

    expect(await screen.findByText("Current")).toBeInTheDocument();
    expect(screen.getByText("2 versions")).toBeInTheDocument();
    expect(screen.getByText("2026-03-02")).toBeInTheDocument();
    // Only the non-current row (v1) has Diff / Restore.
    expect(screen.getAllByRole("button", { name: "Restore" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(calls(fetchFn)).not.toContain("POST /skills/sk1/versions/1/restore");
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(calls(fetchFn)).toContain("POST /skills/sk1/versions/1/restore"));
  });

  it("Diff shows added lines against the current body", async () => {
    mockFetch({ "GET /skills/sk1/versions": () => ({ json: VERSIONS }) });
    const { container } = renderSkills(<VersionsTab skill={SKILL} />);
    fireEvent.click(await screen.findByRole("button", { name: "Diff" }));
    const added = container.ownerDocument.querySelectorAll('[data-kind="add"]');
    expect([...added].map((n) => n.textContent)).toEqual(["+ ", "+ Be concise."]);
  });
});
