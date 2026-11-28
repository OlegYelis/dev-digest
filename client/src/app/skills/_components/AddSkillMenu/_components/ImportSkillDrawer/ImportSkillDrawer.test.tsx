import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { calls, mockFetch, renderSkills } from "@/app/skills/testUtils";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

import { ImportSkillDrawer } from "./ImportSkillDrawer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

const PREVIEW = {
  name: "flaky-test-patterns",
  description: "Flags flaky tests",
  type: "custom",
  body: "# Flaky tests\n\nFlag sleeps.",
  ignored_files: ["scripts/detect-flaky.sh"],
};

function setup() {
  const fetchFn = mockFetch({
    "POST /skills/import/preview": () => ({ json: PREVIEW }),
    "POST /skills": () => ({ json: { id: "sk9" } }),
  });
  const onClose = vi.fn();
  renderSkills(<ImportSkillDrawer onClose={onClose} />);
  const file = new File(["# Flaky tests"], "flaky.md", { type: "text/markdown" });
  fireEvent.change(screen.getByLabelText("Skill file"), { target: { files: [file] } });
  return { fetchFn, onClose };
}

describe("ImportSkillDrawer", () => {
  it("shows the preview, trust banner and ignored files without creating anything", async () => {
    const { fetchFn } = setup();
    expect(await screen.findByDisplayValue("flaky-test-patterns")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/untrusted source/);
    expect(screen.getByText("scripts/detect-flaky.sh")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Flaky tests" })).toBeInTheDocument();
    expect(calls(fetchFn)).toEqual(["POST /skills/import/preview"]);
    const sent = JSON.parse(String(fetchFn.mock.calls[0]![1]!.body));
    expect(sent).toEqual({ filename: "flaky.md", content_base64: btoa("# Flaky tests") });
  });

  it("Cancel closes without a create call", async () => {
    const { fetchFn, onClose } = setup();
    await screen.findByDisplayValue("flaky-test-patterns");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls(fetchFn)).not.toContain("POST /skills");
  });

  it("Save creates an imported skill and navigates to it", async () => {
    const { fetchFn } = setup();
    await screen.findByDisplayValue("flaky-test-patterns");
    fireEvent.click(screen.getByRole("button", { name: "Save skill" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/skills/sk9?tab=config"));
    const create = fetchFn.mock.calls.find(([, init]) => init?.method === "POST" && String(init.body).includes("imported"));
    expect(JSON.parse(String(create![1]!.body))).toMatchObject({ source: "imported", name: "flaky-test-patterns" });
  });
});
