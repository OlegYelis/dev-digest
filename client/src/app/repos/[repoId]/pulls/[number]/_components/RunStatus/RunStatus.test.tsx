import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../../../../messages/en/prReview.json";

let running = false;
vi.mock("../../../../../../../lib/hooks/reviews", () => ({
  useRunEvents: () => ({ events: [], running }),
}));

import { RunStatus } from "./RunStatus";

afterEach(() => {
  cleanup();
  running = false;
});

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("RunStatus (smoke)", () => {
  it("renders nothing when there are no run ids", () => {
    const { container } = renderWithIntl(<RunStatus runIds={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("calls onDone once when the runs stop, even if the parent re-renders", () => {
    const onDone = vi.fn();
    running = true;
    const { rerender } = renderWithIntl(<RunStatus runIds={["r1"]} onDone={() => onDone()} />);
    expect(onDone).not.toHaveBeenCalled();

    running = false;
    const wrap = (ui: React.ReactElement) => (
      <NextIntlClientProvider locale="en" messages={{ prReview: messages }}>
        {ui}
      </NextIntlClientProvider>
    );
    rerender(wrap(<RunStatus runIds={["r1"]} onDone={() => onDone()} />));
    rerender(wrap(<RunStatus runIds={["r1"]} onDone={() => onDone()} />));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
