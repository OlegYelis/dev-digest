import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import context from "../../../messages/en/context.json";
import common from "../../../messages/en/common.json";
import { ProjectContextPicker } from "./ProjectContextPicker";

let repoId: string | null = "r1";
vi.mock("@/lib/repo-context", () => ({ useActiveRepo: () => ({ repoId }) }));

const DOCS = [
  { path: "specs/security-baseline.md", type: "specs", tokens: 120 },
  { path: "specs/public-api.md", type: "specs", tokens: 197 },
  { path: "specs/rate-limiting.md", type: "specs", tokens: 50 },
  { path: "docs/architecture.md", type: "docs", tokens: 30 },
];
let attached: string[];
let fetchMock: ReturnType<typeof vi.fn>;

const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  repoId = "r1";
  attached = ["specs/security-baseline.md", "specs/public-api.md"];
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/agents/ag1/context") && init?.method === "PUT") {
      attached = (JSON.parse(String(init.body)) as { paths: string[] }).paths;
      return json({ paths: attached });
    }
    if (url.endsWith("/agents/ag1/context")) return json({ paths: attached });
    if (url.includes("/repos/r1/context/doc"))
      return json({
        path: "specs/rate-limiting.md",
        type: "specs",
        tokens: 50,
        used_by: 3,
        content: "# Rate limits\n\n<script>window.__xss = 1</script>",
      });
    if (url.endsWith("/repos/r1/context")) return json(DOCS);
    return new Response("nf", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPicker(over: Partial<React.ComponentProps<typeof ProjectContextPicker>> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ context, common }}>
        <ProjectContextPicker
          kind="agent"
          ownerId="ag1"
          title="Project context"
          hint="Order matters."
          footer="Injected as an untrusted block."
          {...over}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function puts() {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "PUT")
    .map(([, init]) => (JSON.parse(String((init as RequestInit).body)) as { paths: string[] }).paths);
}

describe("ProjectContextPicker", () => {
  it("warns only when attached tokens exceed 8000", async () => {
    renderPicker();
    await screen.findByText("≈ 317 tokens");
    expect(screen.queryByText(/large context/)).toBeNull();
    cleanup();
    DOCS[0]!.tokens = 8000;
    try {
      renderPicker();
      await screen.findByText("≈ 8197 tokens");
      expect(screen.getByText("· large context (over 8000 tokens)")).toBeInTheDocument();
    } finally {
      DOCS[0]!.tokens = 120;
    }
  });

  it("renders badge, attached-first rows, accessible names, token footer; filter keeps badge counts", async () => {
    renderPicker();
    expect(await screen.findByText("2 of 4 attached")).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((b) => b.getAttribute("aria-checked"))).toEqual(["true", "true", "false", "false"]);
    expect(screen.getByRole("checkbox", { name: /specs\/public-api\.md/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview specs/public-api.md" })).toBeInTheDocument();
    expect(screen.getAllByText("specs").length).toBe(3); // type badge text, not colour only
    expect(screen.getByText("≈ 317 tokens")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter documents…"), { target: { value: "RATE" } });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByText("2 of 4 attached")).toBeInTheDocument();
  });

  it("toggle saves the ordered list; Alt+ArrowUp moves an attached row; drop on an unattached row sends nothing", async () => {
    renderPicker();
    await screen.findByText("2 of 4 attached");
    fireEvent.click(screen.getByRole("checkbox", { name: /rate-limiting\.md/ }));
    await waitFor(() => expect(puts()).toEqual([["specs/security-baseline.md", "specs/public-api.md", "specs/rate-limiting.md"]]));

    const row = screen.getByTestId("context-row-specs/public-api.md");
    fireEvent.keyDown(row, { key: "ArrowUp", altKey: true });
    await waitFor(() => expect(puts()[1]).toEqual(["specs/public-api.md", "specs/security-baseline.md", "specs/rate-limiting.md"]));

    const before = puts().length;
    fireEvent.dragStart(screen.getByTestId("context-row-specs/public-api.md"));
    fireEvent.drop(screen.getByTestId("context-row-docs/architecture.md"));
    expect(puts()).toHaveLength(before);
  });

  it("R15: dropping an attached row onto another attached row sends one PUT with the reordered list", async () => {
    renderPicker();
    await screen.findByText("2 of 4 attached");
    fireEvent.dragStart(screen.getByTestId("context-row-specs/security-baseline.md"));
    fireEvent.drop(screen.getByTestId("context-row-specs/public-api.md"));
    await waitFor(() => expect(puts()).toEqual([["specs/public-api.md", "specs/security-baseline.md"]]));
  });

  it("not-found attachment is a checked, detachable row excluded from tokens", async () => {
    attached = ["specs/gone.md", "specs/public-api.md"];
    renderPicker();
    expect(await screen.findByText("2 of 5 attached")).toBeInTheDocument();
    expect(screen.getByText("not found")).toBeInTheDocument();
    expect(screen.getByText("≈ 197 tokens")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /gone\.md/ }));
    await waitFor(() => expect(puts()).toEqual([["specs/public-api.md"]]));
  });

  it("preview drawer renders markdown without executing script, shows meta, and toggles attach", async () => {
    renderPicker();
    expect(await screen.findByText(/^2 of \d+ attached$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Preview specs/rate-limiting.md" }));
    expect(await screen.findByRole("heading", { name: "Rate limits" })).toBeInTheDocument();
    expect(screen.getByText("≈ 50 tokens")).toBeInTheDocument();
    expect(screen.getByText("Used by 3 agents")).toBeInTheDocument();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
    expect(document.querySelector("script[src], .dd-md script")).toBeNull();

    const dialog = screen.getByRole("dialog");
    fireEvent.click(dialog.querySelector('[role="checkbox"]')!);
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0]).toContain("specs/rate-limiting.md");
  });

  it("no active repo → empty state, no attachment request", async () => {
    repoId = null;
    renderPicker();
    expect(await screen.findByText("No spec files yet")).toBeInTheDocument();
    expect(puts()).toHaveLength(0);
  });
});
