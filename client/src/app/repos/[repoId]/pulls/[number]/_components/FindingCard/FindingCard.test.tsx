import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import evalMessages from "../../../../../../../../messages/en/eval.json";
import messages from "../../../../../../../../messages/en/prReview.json";
import { FindingCard } from "./FindingCard";

afterEach(cleanup);

const FINDING: FindingRecord = {
  id: "f1",
  severity: "CRITICAL",
  category: "security",
  title: "Hardcoded Stripe secret key",
  file: "src/config.ts",
  start_line: 11,
  end_line: 11,
  rationale: "A **live** Stripe key is committed in source.",
  suggestion: "Move the key to an environment variable.",
  confidence: 0.95,
  kind: "finding",
  trifecta_components: null,
  evidence: null,
  review_id: "r1",
  accepted_at: null,
  dismissed_at: null,
};

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages, eval: evalMessages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("FindingCard (smoke, both themes)", () => {
  (["dark", "light"] as const).forEach((theme) => {
    it(`renders severity + file:line + rationale in ${theme}`, () => {
      renderWithIntl(
        <div data-theme={theme}>
          <FindingCard f={FINDING} defaultExpanded onAction={() => {}} />
        </div>,
      );
      expect(screen.getByText("Hardcoded Stripe secret key")).toBeInTheDocument();
      expect(screen.getByText("src/config.ts:11")).toBeInTheDocument();
      // category label is shown alongside the severity badge
      expect(screen.getByText("security")).toBeInTheDocument();
    });
  });

  it("fires accept/dismiss actions", () => {
    const onAction = vi.fn();
    renderWithIntl(<FindingCard f={FINDING} defaultExpanded onAction={onAction} />);
    fireEvent.click(screen.getByText("Accept"));
    expect(onAction).toHaveBeenCalledWith("accept");
    fireEvent.click(screen.getByText("Dismiss"));
    expect(onAction).toHaveBeenCalledWith("dismiss");
  });

  it("inline variant: line ref instead of file link, X closes, header toggles to one line", () => {
    const onClose = vi.fn();
    renderWithIntl(<FindingCard f={FINDING} defaultExpanded onClose={onClose} />);
    expect(screen.getByText("line 11")).toBeInTheDocument();
    expect(screen.queryByText("src/config.ts:11")).not.toBeInTheDocument();
    expect(screen.getByText(/Stripe key is committed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    // X must not toggle the card
    expect(screen.getByText(/Stripe key is committed/)).toBeInTheDocument();

    // header click collapses to the title row, again expands
    fireEvent.click(screen.getByText("Hardcoded Stripe secret key"));
    expect(screen.queryByText(/Stripe key is committed/)).not.toBeInTheDocument();
    expect(screen.getByText("Hardcoded Stripe secret key")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Hardcoded Stripe secret key"));
    expect(screen.getByText(/Stripe key is committed/)).toBeInTheDocument();
  });
});

describe("FindingCard turn into eval case", () => {
  const accepted = { ...FINDING, accepted_at: "2026-01-01T00:00:00Z" };
  const dismissed = { ...FINDING, dismissed_at: "2026-01-01T00:00:00Z" };

  // R1: shown only for accepted or dismissed cards.
  it("shows the action for accepted and dismissed, not for neither", () => {
    const onTurn = vi.fn();
    for (const f of [accepted, dismissed]) {
      renderWithIntl(<FindingCard f={f} defaultExpanded evalSource="available" onTurnIntoEval={onTurn} />);
      fireEvent.click(screen.getByRole("button", { name: /Turn into eval case/ }));
      cleanup();
    }
    expect(onTurn).toHaveBeenCalledTimes(2);
    renderWithIntl(<FindingCard f={FINDING} defaultExpanded evalSource="available" onTurnIntoEval={onTurn} />);
    expect(screen.queryByText("Turn into eval case")).not.toBeInTheDocument();
  });

  // R5: unavailable source disables the button and explains why.
  it("disables the button with a tooltip when the source is unavailable", () => {
    renderWithIntl(<FindingCard f={accepted} defaultExpanded evalSource="unavailable" onTurnIntoEval={() => {}} />);
    const btn = screen.getByRole("button", { name: /Turn into eval case/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", evalMessages.finding.sourceUnavailable);
  });
});
