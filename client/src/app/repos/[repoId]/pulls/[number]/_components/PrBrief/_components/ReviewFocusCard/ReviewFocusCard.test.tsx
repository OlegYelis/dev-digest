import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import brief from "../../../../../../../../../../messages/en/brief.json";
import { ReviewFocusCard } from "./ReviewFocusCard";

afterEach(cleanup);

function renderCard(items: { file: string; line: number; reason: string }[], onOpen = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={{ brief }}>
      <ReviewFocusCard items={items} onOpenTarget={onOpen} />
    </NextIntlClientProvider>,
  );
  return onOpen;
}

describe("ReviewFocusCard", () => {
  it("renders title, count, rows and opens the target on click (AC-30/31)", () => {
    const onOpen = renderCard([
      { file: "src/a.ts", line: 12, reason: "secret in plaintext" },
      { file: "src/b.ts", line: 3, reason: "N+1" },
    ]);
    expect(screen.getByText(/Review focus/)).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText(/secret in plaintext/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open src/a.ts:12 in Files changed" }));
    expect(onOpen).toHaveBeenCalledWith("src/a.ts", 12);
  });

  it("empty -> empty text, count 0 (NFR-6)", () => {
    renderCard([]);
    expect(screen.getByText("No specific lines to read first.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders model text as plain text, never markup (FM4)", () => {
    const { container } = render(
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <ReviewFocusCard items={[{ file: "a.ts", line: 1, reason: "<img src=x onerror=alert(1)> **bold**" }]} onOpenTarget={vi.fn()} />
      </NextIntlClientProvider>,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("strong")).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=alert(1)> **bold**");
  });
});
