import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import context from "../../../../../../../messages/en/context.json";
import common from "../../../../../../../messages/en/common.json";
import { ProjectContextView } from "./ProjectContextView";

vi.mock("next/navigation", () => ({ useParams: () => ({ repoId: "r1" }) }));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ activeRepo: { full_name: "acme/api" } }),
  useRepoNotFound: () => false,
}));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

let list: unknown;
let listStatus: number;
let doc: Record<string, unknown>;
let fetchMock: ReturnType<typeof vi.fn>;

const six = Array.from({ length: 6 }, (_, i) => ({ path: `specs/d${i}.md`, type: "specs", tokens: 100 }));

beforeEach(() => {
  list = six;
  listStatus = 200;
  doc = { path: "specs/d0.md", content: "# Title\n\nbody", tokens: 100, used_by: 3, edited: false };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes("/context/doc")) {
      if (init?.method === "DELETE") return json({ ...doc, edited: false, content: "committed" });
      return json(doc);
    }
    if (url.endsWith("/context/reindex")) return json({ status: "done", pct: 100 });
    if (url.endsWith("/repos/r1/context")) return json(list, listStatus);
    return new Response("nf", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ context, common }}>
        <ProjectContextView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}
const calls = (method: string) => fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === method);

describe("ProjectContextView", () => {
  it("shows file name over its folder, with the top-level folder as a tag", async () => {
    list = [
      { path: "docs/agent-prompts/a.md", type: "docs", tokens: 10 },
      { path: "server/docs/b.md", type: "docs", tokens: 10 },
    ];
    renderView();
    const row = (await screen.findByText("b.md")).closest("button")!;
    expect(within(row).getByText("server/docs/")).toBeTruthy();
    expect(within(row).getByText("server")).toBeTruthy();
    const first = screen.getByText("a.md").closest("button")!;
    expect(within(first).getByText("docs")).toBeTruthy();
  });

  it("lists documents with a footer and renders the selected doc", async () => {
    renderView();
    expect(await screen.findByRole("heading", { name: "Title" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^specs\/d\d\.md$/ })).toHaveLength(6);
    expect(screen.getByText(/6 documents · ≈ 600 tokens total · refreshed/)).toBeTruthy();
    expect(screen.getByText("Used by 3 agents")).toBeTruthy();
    expect(screen.queryByText(/chunks/i)).toBeNull();
  });

  it("shows the load error text", async () => {
    listStatus = 409;
    list = { error: { code: "checkout_unavailable", message: "x" } };
    renderView();
    expect(await screen.findByText("Couldn’t load specs")).toBeTruthy();
  });

  it("shows the empty state for no documents", async () => {
    list = [];
    renderView();
    expect(await screen.findByText("No spec files yet")).toBeTruthy();
    // R63: the empty state points users at the folders that are scanned.
    expect(screen.getByText(/specs\/.*docs\/.*insights\//)).toBeTruthy();
  });

  it("rescan refetches the list", async () => {
    renderView();
    await screen.findByRole("heading", { name: "Title" });
    const before = fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/repos/r1/context")).length;
    fireEvent.click(screen.getByRole("button", { name: "Rescan" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/repos/r1/context")).length).toBe(before + 1),
    );
    expect(calls("POST")).toHaveLength(1);
  });

  it("shows new document / folder / upload as disabled toolbar stubs", async () => {
    renderView();
    await screen.findByRole("heading", { name: "Title" });
    for (const name of ["New document", "New folder", "Upload"]) {
      const btn = screen.getByRole("button", { name }) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      expect(btn.title).toBe(`${name} — not available yet`);
    }
  });

  it("shows the cap note at 1000 documents", async () => {
    list = Array.from({ length: 1000 }, (_, i) => ({ path: `docs/f${i}.md`, type: "docs", tokens: 1 }));
    renderView();
    expect(await screen.findByText("Showing the first 1000 documents.")).toBeTruthy();
  });

  it("Edit shows a textarea with the effective text and saves it", async () => {
    renderView();
    await screen.findByRole("heading", { name: "Title" });
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    const ta = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(ta.value).toBe("# Title\n\nbody");
    fireEvent.change(ta, { target: { value: "new" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls("PUT")).toHaveLength(1));
    expect(JSON.parse(String((calls("PUT")[0]![1] as RequestInit).body))).toEqual({ path: "specs/d0.md", content: "new" });
  });

  it("EC-25: unsaved edits are dropped when leaving Edit mode, nothing is sent", async () => {
    renderView();
    await screen.findByRole("heading", { name: "Title" });
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "unsaved" } });
    fireEvent.click(screen.getByRole("button", { name: "preview" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "edit" }));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("# Title\n\nbody");
    expect(calls("PUT")).toHaveLength(0);
  });

  it("unedited doc has no label, diff block or Discard", async () => {
    renderView();
    await screen.findByRole("heading", { name: "Title" });
    expect(screen.queryByText("edited")).toBeNull();
    expect(screen.queryByRole("button", { name: "Discard edit" })).toBeNull();
  });

  describe("edited doc", () => {
    beforeEach(() => {
      list = [{ ...six[0], edited: true }, ...six.slice(1)];
      doc = { ...doc, edited: true, content: "a\nB", committed_content: "a\nb", base_changed: true };
    });

    it("shows label, diff with header line, toggle of two options, Discard in both modes", async () => {
      renderView();
      expect(await screen.findByText("edited")).toBeTruthy();
      const header = await screen.findByText("The committed file changed since this edit was saved.");
      expect(screen.getAllByText("The committed file changed since this edit was saved.")).toHaveLength(1);
      const block = header.parentElement!.parentElement!;
      expect(within(block).getByRole("button", { name: "Discard edit" })).toBeTruthy();
      expect(block.querySelector('[data-kind="add"]')).toBeTruthy();
      expect(block.querySelector('[data-kind="del"]')).toBeTruthy();
      expect(screen.getAllByRole("button", { name: /^(preview|edit)$/ })).toHaveLength(2);
      fireEvent.click(screen.getByRole("button", { name: "edit" }));
      expect(screen.getByRole("button", { name: "Discard edit" })).toBeTruthy();
    });

    it("cancel keeps the edit, confirm sends DELETE", async () => {
      renderView();
      fireEvent.click(await screen.findByRole("button", { name: "Discard edit" }));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(calls("DELETE")).toHaveLength(0);
      fireEvent.click(screen.getByRole("button", { name: "Discard edit" }));
      const dialog = await screen.findByText("Discard local edit?");
      fireEvent.click(within(dialog.closest("[role=dialog]") ?? document.body).getByRole("button", { name: "Discard edit" }));
      await waitFor(() => expect(calls("DELETE")).toHaveLength(1));
    });
  });
});
