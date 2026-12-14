import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import prReview from "../../../../../../../messages/en/prReview.json";
import { StartHereCallout } from "./StartHereCallout";

let clonePath: string | null;
let tourStatus: number;
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ activeRepo: { full_name: "acme/api", clone_path: clonePath } }),
}));

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  clonePath = "/clones/acme-api";
  tourStatus = 404;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => (tourStatus === 200 ? json({ status: "full" }) : json({ error: "nf" }, 404))),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ prReview }}>
        <StartHereCallout repoId="r1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("StartHereCallout", () => {
  it("links to the onboarding page when there is a checkout and no tour (AC-47)", async () => {
    renderIt();
    const link = await screen.findByRole("link", { name: /Onboarding Tour/ });
    expect(link.getAttribute("href")).toBe("/repos/r1/onboarding");
  });

  it("is absent once a tour exists", async () => {
    tourStatus = 200;
    const { container } = renderIt();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("is absent when the repo has no checkout", async () => {
    clonePath = null;
    const { container } = renderIt();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.textContent).toBe("");
  });
});
