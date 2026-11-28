import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { SKILL, mockFetch, renderSkills } from "@/app/skills/testUtils";
import { ConfigTab } from "./ConfigTab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const bodyBox = () => screen.getByLabelText("pr-quality-rubric.md");

describe("ConfigTab", () => {
  it("unsaved badge and token counter follow body edits", () => {
    mockFetch({});
    renderSkills(<ConfigTab skill={SKILL} />);
    expect(screen.queryByText("unsaved")).toBeNull();
    expect(screen.getByText("7 tokens")).toBeInTheDocument(); // 26 chars / 4
    fireEvent.change(bodyBox(), { target: { value: "x".repeat(40) } });
    expect(screen.getByText("unsaved")).toBeInTheDocument();
    expect(screen.getByText("10 tokens")).toBeInTheDocument();
  });

  it("sends body + message only when the body changed", async () => {
    const puts: Record<string, unknown>[] = [];
    mockFetch({
      "PUT /skills/sk1": (body) => {
        puts.push(body as Record<string, unknown>);
        return { json: { ...SKILL, version: 3 } };
      },
    });
    renderSkills(<ConfigTab skill={SKILL} />);

    expect(screen.queryByLabelText("Change note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).not.toHaveProperty("body");
    expect(puts[0]).not.toHaveProperty("message");

    fireEvent.change(bodyBox(), { target: { value: "# New" } });
    fireEvent.change(screen.getByLabelText("Change note"), { target: { value: "Rewrote" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]).toMatchObject({ body: "# New", message: "Rewrote" });
  });

  it("shows a 409 under Name", async () => {
    mockFetch({
      "PUT /skills/sk1": () => ({ status: 409, json: { error: { code: "conflict", message: "Name already taken" } } }),
    });
    renderSkills(<ConfigTab skill={SKILL} />);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Name already taken");
  });
});
