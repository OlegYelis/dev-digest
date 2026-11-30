import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { calls, mockFetch, renderSkills } from "@/app/skills/testUtils";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

import { ImportSkillModal } from "./ImportSkillModal";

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
  injection: [],
};

function setupFile() {
  const fetchFn = mockFetch({
    "POST /skills/import/preview": () => ({ json: PREVIEW }),
    "POST /skills": () => ({ json: { id: "sk9" } }),
  });
  const onClose = vi.fn();
  renderSkills(<ImportSkillModal mode="file" onClose={onClose} />);
  const file = new File(["# Flaky tests"], "flaky.md", { type: "text/markdown" });
  fireEvent.change(screen.getByLabelText("Skill file"), { target: { files: [file] } });
  return { fetchFn, onClose };
}

describe("ImportSkillModal › file", () => {
  it("opens the create form prefilled, with the trust notice and ignored files, without creating anything", async () => {
    const { fetchFn } = setupFile();
    expect(await screen.findByDisplayValue("flaky-test-patterns")).toBeInTheDocument();
    expect(screen.getByText("Review imported skill")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/untrusted source/);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("scripts/detect-flaky.sh")).toBeInTheDocument();
    expect(screen.getByDisplayValue(/Flag sleeps\./)).toBeInTheDocument();
    expect(calls(fetchFn)).toEqual(["POST /skills/import/preview"]);
    const sent = JSON.parse(String(fetchFn.mock.calls[0]![1]!.body));
    expect(sent).toEqual({ filename: "flaky.md", content_base64: btoa("# Flaky tests") });
  });

  it("Cancel closes without a create call", async () => {
    const { fetchFn, onClose } = setupFile();
    await screen.findByDisplayValue("flaky-test-patterns");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls(fetchFn)).not.toContain("POST /skills");
  });

  it("Save creates an imported skill and navigates to it", async () => {
    const { fetchFn } = setupFile();
    await screen.findByDisplayValue("flaky-test-patterns");
    fireEvent.click(screen.getByRole("button", { name: "Save skill" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/skills/sk9?tab=config"));
    const create = fetchFn.mock.calls.find(([, init]) => init?.method === "POST" && String(init.body).includes("imported"));
    expect(JSON.parse(String(create![1]!.body))).toMatchObject({ source: "imported", name: "flaky-test-patterns" });
  });
});

describe("ImportSkillModal › URL", () => {
  it("fetches by URL, warns about injection, and 'Save anyway' creates an imported_url skill", async () => {
    const fetchFn = mockFetch({
      "POST /skills/import/url": () => ({ json: { ...PREVIEW, name: "skil-13", injection: ["instruction_override"] } }),
      "POST /skills": () => ({ json: { id: "sk13" } }),
    });
    renderSkills(<ImportSkillModal mode="url" onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Skill URL"), { target: { value: "https://x.test/SKILL.md" } });
    fireEvent.click(screen.getByRole("button", { name: "Fetch" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Injection detected.*override previous instructions/s);
    expect(JSON.parse(String(fetchFn.mock.calls[0]![1]!.body))).toEqual({ url: "https://x.test/SKILL.md" });
    fireEvent.click(screen.getByRole("button", { name: "Save anyway" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/skills/sk13?tab=config"));
    const create = fetchFn.mock.calls.find(([u, init]) => String(u).endsWith("/skills") && init?.method === "POST");
    expect(JSON.parse(String(create![1]!.body))).toMatchObject({ source: "imported_url", name: "skil-13" });
  });
});
