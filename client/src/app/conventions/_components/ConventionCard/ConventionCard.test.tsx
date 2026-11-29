import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent } from "@testing-library/react";
import { CANDIDATE, renderConventions } from "@/app/conventions/testUtils";
import { ConventionCard } from "./ConventionCard";

afterEach(cleanup);

const setup = (accepted = false) => {
  const h = { onToggleAccept: vi.fn(), onReject: vi.fn(), onSaveRule: vi.fn() };
  renderConventions(<ConventionCard c={{ ...CANDIDATE, accepted }} {...h} />);
  return h;
};

describe("ConventionCard", () => {
  it("shows the rule with its evidence path and snippet", () => {
    setup();
    expect(screen.getByText(CANDIDATE.rule)).toBeInTheDocument();
    expect(screen.getByText(CANDIDATE.evidence_path)).toBeInTheDocument();
    expect(screen.getByText(CANDIDATE.evidence_snippet)).toBeInTheDocument();
  });

  it("accept toggles, reject fires", () => {
    const h = setup();
    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(h.onToggleAccept).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(h.onReject).toHaveBeenCalled();
  });

  it("an accepted card toggles back off", () => {
    const h = setup(true);
    fireEvent.click(screen.getByRole("button", { name: "Accepted" }));
    expect(h.onToggleAccept).toHaveBeenCalledWith(false);
  });

  it("click on the rule edits it inline: Enter saves trimmed text, Escape discards", () => {
    const h = setup();
    fireEvent.click(screen.getByText(CANDIDATE.rule));
    const input = screen.getByRole("textbox", { name: "Rule" });
    fireEvent.change(input, { target: { value: "  New rule " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(h.onSaveRule).toHaveBeenCalledWith("New rule");

    fireEvent.click(screen.getByText(CANDIDATE.rule));
    fireEvent.change(screen.getByRole("textbox", { name: "Rule" }), { target: { value: "Other" } });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Rule" }), { key: "Escape" });
    expect(h.onSaveRule).toHaveBeenCalledTimes(1);
    expect(screen.getByText(CANDIDATE.rule)).toBeInTheDocument();
  });

  it("Save / Cancel buttons while editing", () => {
    const h = setup();
    fireEvent.click(screen.getByText(CANDIDATE.rule));
    fireEvent.change(screen.getByRole("textbox", { name: "Rule" }), { target: { value: "Discard me" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(h.onSaveRule).not.toHaveBeenCalled();
    expect(screen.getByText(CANDIDATE.rule)).toBeInTheDocument();

    fireEvent.click(screen.getByText(CANDIDATE.rule));
    fireEvent.change(screen.getByRole("textbox", { name: "Rule" }), { target: { value: "Saved rule" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(h.onSaveRule).toHaveBeenCalledWith("Saved rule");
  });

  it("shows confidence as a percentage", () => {
    setup();
    expect(screen.getByText("86%")).toBeInTheDocument();
  });

  it("evidence path links to the file on GitHub (default branch, new tab)", () => {
    renderConventions(
      <ConventionCard
        c={CANDIDATE}
        repo={{ full_name: "acme/shop", default_branch: "main" }}
        onToggleAccept={vi.fn()}
        onReject={vi.fn()}
        onSaveRule={vi.fn()}
      />,
    );
    const link = screen.getByRole("link", { name: CANDIDATE.evidence_path });
    expect(link).toHaveAttribute("href", `https://github.com/acme/shop/blob/main/${CANDIDATE.evidence_path}`);
    expect(link).toHaveAttribute("target", "_blank");
  });
});
