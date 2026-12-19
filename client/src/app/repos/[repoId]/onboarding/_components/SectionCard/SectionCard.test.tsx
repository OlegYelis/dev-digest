import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import onboarding from "../../../../../../../messages/en/onboarding.json";
import type { OnboardingSection } from "@/lib/types";
import { SectionCard } from "./SectionCard";

vi.mock("mermaid", () => ({
  default: {
    initialize: vi.fn(),
    parse: vi.fn(async (src: string) => !src.includes("??")),
    render: vi.fn(async () => ({ svg: '<svg data-testid="diagram-svg"></svg>' })),
  },
}));

const base: OnboardingSection = { kind: "architecture", title: "x", body: "", links: [], files: [], commands: [] };

function ui(section: Partial<OnboardingSection>, hotness = true) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ onboarding }}>
      <SectionCard
        section={{ ...base, ...section }}
        repoFullName="acme/payments-api"
        indexSha="sha1"
        hotnessAvailable={hotness}
      />
    </NextIntlClientProvider>,
  );
}

const writeText = vi.fn();
beforeEach(() => {
  writeText.mockReset();
  Object.assign(navigator, { clipboard: { writeText } });
});
afterEach(cleanup);

describe("SectionCard", () => {
  it("AC-40 renders the body as Markdown with inline code and the diagram as SVG", async () => {
    const { container } = ui({ body: "See `src/server.ts` **now**", diagram: "graph TD; A-->B" });
    expect(screen.getByText("src/server.ts").tagName).toBe("CODE");
    await waitFor(() => expect(container.querySelector("[data-testid=diagram-svg]")).not.toBeNull());
  });

  it("clicking the diagram opens it in a modal; Close dismisses it", async () => {
    const { container } = ui({ diagram: "graph TD; A-->B" });
    const open = await screen.findByRole("button", { name: "Open diagram in a larger view" });
    fireEvent.click(open);
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(dialog.querySelector("[data-testid=diagram-svg]")).not.toBeNull());
    // the modal copy is scaled to the modal width, not capped at mermaid's natural size
    expect((dialog.querySelector("[data-testid=diagram-svg]") as SVGElement).style.width).toBe("100%");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.querySelectorAll("[data-testid=diagram-svg]")).toHaveLength(1);
  });

  it("zoom buttons in the diagram modal enlarge, shrink and reset the diagram", async () => {
    ui({ diagram: "graph TD; A-->B" });
    fireEvent.click(await screen.findByRole("button", { name: "Open diagram in a larger view" }));
    const dialog = screen.getByRole("dialog");
    const zoomed = () =>
      (dialog.querySelector("[data-testid=diagram-svg]")!.closest("div")!.parentElement as HTMLElement).style.width;
    await waitFor(() => expect(dialog.querySelector("[data-testid=diagram-svg]")).not.toBeNull());
    expect(zoomed()).toBe("100%");
    fireEvent.click(within(dialog).getByRole("button", { name: "Zoom in" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Zoom in" }));
    expect(zoomed()).toBe("150%");
    expect(within(dialog).getByRole("button", { name: "Reset zoom" })).toHaveTextContent("150%");
    fireEvent.click(within(dialog).getByRole("button", { name: "Zoom out" }));
    expect(zoomed()).toBe("125%");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset zoom" }));
    expect(zoomed()).toBe("100%");
  });

  it("an invalid diagram leaves no open-diagram button", async () => {
    ui({ body: "Text stays", diagram: "graph ??" });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Open diagram in a larger view" })).toBeNull());
  });

  it.each([
    "Read more at https://evil.example/login",
    "Read more at www.evil.example",
    "> [r]: https://evil.example\n\n[click][r]",
    "- [r]: https://evil.example\n\n[click][r]",
    "[a\\]b]: https://evil.example\n\n[x][a\\]b]",
    "[a \\] b](https&#58;//evil.example)",
    "[a [b [c]] d](https&#x3A;//evil.example)",
    "[a \\] b](https\\://evil.example)",
    "[x](https://evil.example)",
  ])("AC-35 bypass %j renders no external anchor", (body) => {
    const { container } = ui({ body });
    // a mangled target may only ever resolve inside this repo at this sha on github.com
    expect(container.querySelectorAll("a[href]:not([href^='https://github.com/acme/payments-api/blob/sha1/'])")).toHaveLength(0);
  });

  it("AC-45 a known-file link still renders as the blob link", () => {
    ui({ body: "See [server](src/server.ts) and [x](https://evil.example)" });
    expect(screen.getByRole("link", { name: "server" })).toHaveAttribute(
      "href",
      "https://github.com/acme/payments-api/blob/sha1/src/server.ts",
    );
    expect(screen.queryByRole("link", { name: "x" })).toBeNull();
  });

  it("AC-34 an invalid diagram is omitted and the text stays", async () => {
    const { container } = ui({ body: "Text stays", diagram: "graph ??" });
    // mermaid.parse is the gate: once it has rejected the source, nothing may render
    const mermaid = (await import("mermaid")).default;
    await waitFor(() => expect(mermaid.parse).toHaveBeenCalledWith("graph ??", expect.anything()));
    const verdict = vi.mocked(mermaid.parse).mock.results.at(-1)!.value;
    expect(await verdict).toBe(false);
    await act(async () => {}); // let the component consume the verdict
    expect(container.querySelector("[data-testid=diagram-svg]")).toBeNull();
    expect(screen.getByText("Text stays")).toBeInTheDocument();
  });

  it("AC-41/42 critical paths: one row per file with Open link to the index SHA in a new tab; no note → path only", () => {
    ui({
      kind: "critical_paths",
      files: [
        { path: "src/server.ts", note: "entry point", percentile: null, importers: null },
        { path: "src/b.ts", note: null, percentile: null, importers: null },
      ],
    });
    const open = screen.getAllByRole("link", { name: /Open/ });
    expect(open).toHaveLength(2);
    expect(open[0]).toHaveAttribute("href", "https://github.com/acme/payments-api/blob/sha1/src/server.ts");
    expect(open[0]).toHaveAttribute("target", "_blank");
    expect(open[0]).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByText(/— entry point/)).toBeInTheDocument();
    expect(screen.queryByText(/— null/)).toBeNull();
  });

  it("AC-41 4 files: 4 rows each with file icon, monospace path, '— description' when present, and an Open button", () => {
    ui({
      kind: "critical_paths",
      files: ["a", "b", "c", "d"].map((x, i) => ({
        path: `src/${x}.ts`, note: i === 3 ? null : `note ${x}`, percentile: null, importers: null,
      })),
    });
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    rows.forEach((row, i) => {
      const path = within(row).getByText(`src/${"abcd"[i]}.ts`);
      expect(path.className).toContain("mono");
      expect(row.querySelector("svg")).not.toBeNull(); // file icon
      expect(within(row).getByRole("link", { name: /Open/ })).toBeInTheDocument();
    });
    expect(rows[0]).toHaveTextContent("src/a.ts — note a");
    // skeleton row without description shows the path only
    expect(rows[3]).toHaveTextContent(/^src\/d\.tsOpen$/);
  });

  it("AC-43 / NFR-6 local run: numbered rows; copy copies exactly that command", () => {
    ui({ kind: "local_run", commands: ["pnpm dev", "pnpm test", "pnpm build"] });
    expect(screen.getByText("2")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Copy command" }).at(1)!);
    expect(writeText).toHaveBeenCalledWith("pnpm test");
  });

  it("AC-44 reading path shows the reason and 'top 3% · imported by 14 files'", () => {
    ui({ kind: "reading_path", files: [{ path: "src/a.ts", note: "start here", percentile: 97, importers: 14 }] });
    expect(screen.getByText("start here")).toBeInTheDocument();
    expect(screen.getByText("top 3% · imported by 14 files")).toBeInTheDocument();
  });

  it("AC-18 hotness note shown only when hotness is unavailable", () => {
    const { unmount } = ui({ kind: "reading_path" }, false);
    // literal text from AC-18, not the i18n key
    expect(screen.getByText("hotness unavailable: shallow clone")).toBeInTheDocument();
    unmount();
    ui({ kind: "reading_path" }, true);
    expect(screen.queryByText("hotness unavailable: shallow clone")).toBeNull();
  });

  it("AC-45 first tasks renders a list with links as Markdown", () => {
    ui({ kind: "first_tasks", body: "- fix [a](src/a.ts)\n- fix [b](src/b.ts)" });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "a" })).toHaveAttribute(
      "href",
      "https://github.com/acme/payments-api/blob/sha1/src/a.ts",
    );
  });

  it("AC-46 raw HTML / script in the body never reaches the DOM", () => {
    const { container } = ui({ kind: "first_tasks", body: "hi <script>alert(1)</script>" });
    expect(container.querySelector("script")).toBeNull();
  });

  it("unavailable section shows the index-unavailable line instead of content", () => {
    ui({ kind: "critical_paths", unavailable: "no_index", body: "hidden body" });
    expect(screen.getByText(onboarding.indexUnavailable)).toBeInTheDocument();
    expect(screen.queryByText("hidden body")).toBeNull();
  });

  it("NFR-6 collapse chevron has an accessible name and toggles aria-expanded", () => {
    ui({ body: "Body text" });
    const btn = screen.getByRole("button", { name: "Collapse section" });
    expect(btn).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(btn);
    expect(screen.getByRole("button", { name: "Expand section" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Body text")).toBeNull();
  });
});
