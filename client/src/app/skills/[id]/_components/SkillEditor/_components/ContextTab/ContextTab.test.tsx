import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import skills from "../../../../../../../../messages/en/skills.json";
import context from "../../../../../../../../messages/en/context.json";
import common from "../../../../../../../../messages/en/common.json";
import { ContextTab } from "./ContextTab";
import { TABS } from "../../constants";

vi.mock("@/lib/repo-context", () => ({ useActiveRepo: () => ({ repoId: "r1" }) }));

const DOCS = [
  { path: "specs/public-api.md", type: "specs", tokens: 197 },
  { path: "docs/architecture.md", type: "docs", tokens: 30 },
];
let fetchMock: ReturnType<typeof vi.fn>;
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/skills/sk1/context") && init?.method === "PUT") return json(JSON.parse(String(init.body)));
    if (url.endsWith("/skills/sk1/context")) return json({ paths: ["specs/public-api.md"] });
    if (url.endsWith("/repos/r1/context")) return json(DOCS);
    return new Response("nf", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderTab() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ skills, context, common }}>
        <ContextTab skillId="sk1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("skill ContextTab", () => {
  it("R39: tab order is config, context, preview, stats, versions", () => {
    expect(TABS.map((t) => t.key)).toEqual(["config", "context", "preview", "evals", "stats", "versions"]);
  });

  it("R40: shows the '1 of 2 attached' badge and the inheritance hint", async () => {
    renderTab();
    expect(await screen.findByText("1 of 2 attached")).toBeInTheDocument();
    expect(screen.getByText("Any agent using this skill inherits these documents. Order matters — they follow the agent's own documents in the assembled `## Project context` block, in this order; later docs are dropped first if the context gets too large.")).toBeInTheDocument();
  });

  it("R40: SERIALIZES AS block shows attached docs grouped by type", async () => {
    renderTab();
    const block = await screen.findByRole("region", { name: "Serializes as" });
    expect(block.querySelector("pre")?.textContent).toBe("## Project specifications\n- specs/public-api.md");
  });

  it("R41: toggling a document PUTs to /skills/:id/context", async () => {
    renderTab();
    await screen.findByText("1 of 2 attached");
    fireEvent.click(screen.getByRole("checkbox", { name: /architecture\.md/ }));
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, i]) => (i as RequestInit | undefined)?.method === "PUT");
      expect(put?.[0]).toMatch(/\/skills\/sk1\/context$/);
      expect(JSON.parse(String((put![1] as RequestInit).body))).toEqual({ paths: ["specs/public-api.md", "docs/architecture.md"] });
    });
  });
});
