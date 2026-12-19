import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Risk } from "@devdigest/shared";
import brief from "../../../../../../../../../../messages/en/brief.json";
import { BriefRiskAreas } from "./BriefRiskAreas";

afterEach(cleanup);

const RISKS: Risk[] = [
  { kind: "security", title: "Auth surface touched", explanation: "Because <b>reasons</b>", severity: "high", file_refs: ["src/mw/rl.ts:12-18", "x.ts:1"] },
  { kind: "made-up", title: "No refs", explanation: "e", severity: "low", file_refs: [] },
];

function renderRisks(risks: Risk[], onOpen = vi.fn()) {
  const r = render(
    <NextIntlClientProvider locale="en" messages={{ brief }}>
      <BriefRiskAreas risks={risks} onOpenTarget={onOpen} />
    </NextIntlClientProvider>,
  );
  return { onOpen, ...r };
}

describe("BriefRiskAreas", () => {
  it("renders title, first ref only; unknown kind does not crash (AC-28/29)", () => {
    renderRisks(RISKS);
    expect(screen.getByText("Auth surface touched")).toBeInTheDocument();
    expect(screen.getByText("No refs")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Open .* in Files changed/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /x\.ts:1/ })).toBeNull();
  });

  it("empty -> noRisks (AC-17)", () => {
    renderRisks([]);
    expect(screen.getByText("No notable risks flagged.")).toBeInTheDocument();
  });

  it("chevron toggles the explanation as plain text (AC-42, FM4)", () => {
    const { container } = renderRisks(RISKS);
    expect(screen.queryByText(/Because/)).toBeNull();
    const [toggle] = screen.getAllByRole("button", { name: "Expand risk" });
    fireEvent.click(toggle!);
    expect(screen.getByText("Because <b>reasons</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByRole("button", { name: "Collapse risk" })).toHaveAttribute("aria-expanded", "true");
  });

  it("ref click opens path + first line of the range (AC-43)", () => {
    const { onOpen } = renderRisks(RISKS);
    fireEvent.click(screen.getByRole("button", { name: "Open src/mw/rl.ts:12-18 in Files changed" }));
    expect(onOpen).toHaveBeenCalledWith("src/mw/rl.ts", 12);
  });
});
