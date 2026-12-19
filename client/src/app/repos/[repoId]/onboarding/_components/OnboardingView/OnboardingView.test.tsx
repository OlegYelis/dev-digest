import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, act } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import onboarding from "../../../../../../../messages/en/onboarding.json";
import common from "../../../../../../../messages/en/common.json";
import { OnboardingView } from "./OnboardingView";

let repo: { name: string; full_name: string; clone_path: string | null };
vi.mock("next/navigation", () => ({ useParams: () => ({ repoId: "r1" }) }));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ activeRepo: repo }),
  useRepoNotFound: () => false,
}));
let crumb: { label: string; mono?: boolean }[] | undefined;
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children, crumb: c }: { children: React.ReactNode; crumb?: { label: string; mono?: boolean }[] }) => {
    crumb = c;
    return <div>{children}</div>;
  },
}));
vi.mock("@/components/mermaid-diagram", () => ({ MermaidDiagram: () => <div /> }));

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

const section = (kind: string) => ({ kind, title: kind, body: `body ${kind}`, links: [], files: [], commands: [] });
const KINDS = ["architecture", "critical_paths", "local_run", "reading_path", "first_tasks"];
let tour: Record<string, unknown> | null;
let tourStatus: number;
let indexSha: string;
let fetchMock: ReturnType<typeof vi.fn>;
let errorBody: unknown;
let genGate: Promise<void> | null;
let genResult: Record<string, unknown> | null;
let genStatus: number;

beforeEach(() => {
  repo = { name: "api", full_name: "acme/api", clone_path: "/c" };
  tourStatus = 200;
  errorBody = {};
  genGate = null;
  genResult = null;
  genStatus = 200;
  indexSha = "aaaaaaa1";
  tour = {
    sections: KINDS.map(section), status: "full", reason: null, index_reason: null,
    files_indexed: 12450, files_skipped: 0, index_sha: "aaaaaaa1", hotness_available: true,
    generated_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
  };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/onboarding/generate")) {
      await genGate;
      return json(genResult ?? tour, genStatus);
    }
    if (url.endsWith("/onboarding")) {
      if (tourStatus >= 400) return json(errorBody, tourStatus);
      return tour ? json(tour) : json({ error: "nf" }, 404);
    }
    if (url.endsWith("/index-state")) return json({ status: "full", filesIndexed: 1, filesSkipped: 0, lastIndexedSha: indexSha, updatedAt: "" });
    void init;
    return new Response("nf", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ onboarding, common }}>
        <OnboardingView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("OnboardingView", () => {
  it("renders heading, formatted meta, five TOC items and five cards (AC-4, 11, 12)", async () => {
    renderView();
    expect(await screen.findByRole("heading", { level: 1, name: "Onboarding for api" })).toBeTruthy();
    expect(screen.getByText(/index of 12,450 files/)).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(nav.querySelectorAll("button")).toHaveLength(5);
    expect(document.querySelectorAll("section[id^='onboarding-section-']")).toHaveLength(5);
  });

  it("shows the generate empty state and posts on click (AC-5, 6)", async () => {
    tour = null;
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Generate onboarding tour" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/onboarding/generate") && i?.method === "POST")).toBe(true),
    );
    expect(screen.getByText(/5-section guided tour/)).toBeTruthy();
  });

  it("shows no-checkout with Generate disabled (not hidden) when the repo has no clone (AC-7)", async () => {
    tour = null;
    repo = { name: "api", full_name: "acme/api", clone_path: null };
    renderView();
    expect(await screen.findByText("No checkout available")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Generate onboarding tour" })).toBeDisabled();
  });

  it("a 409 no_checkout on Regenerate shows the no-checkout note and disables Regenerate (AC-7, EC-11)", async () => {
    genStatus = 409;
    genResult = { error: { code: "no_checkout", message: "Repo has no checkout on disk" } };
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(await screen.findByRole("note")).toHaveTextContent("not cloned yet or the clone failed");
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeDisabled();
  });

  it("shows an error state when the load fails (FM10)", async () => {
    tourStatus = 500;
    renderView();
    expect(await screen.findByText("Couldn’t load the onboarding tour")).toBeTruthy();
  });

  it("regenerate posts and the Share link copies the page URL (AC-13, 14)", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    renderView();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u, i]) => String(u).endsWith("/onboarding/generate") && i?.method === "POST")).toBe(true),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share link" }));
    });
    expect(writeText).toHaveBeenCalledWith(window.location.origin + window.location.pathname);
    expect(await screen.findByRole("button", { name: "Link copied" })).toBeTruthy();
  });

  it("shows the partial and skeleton lines (AC-16, 17)", async () => {
    tour = { ...tour!, status: "partial", files_indexed: 5000, files_skipped: 7450 };
    const { unmount } = renderView();
    expect(await screen.findByText("Partial index: 5,000 indexed, 7,450 skipped")).toBeTruthy();
    unmount();
    tour = { ...tour!, status: "skeleton", reason: "no_api_key" };
    renderView();
    expect(await screen.findByText(/no API key is configured/)).toBeTruthy();
  });

  it("marks out of date only when the current index SHA differs (AC-19)", async () => {
    indexSha = "bbbbbbb2";
    const { unmount } = renderView();
    expect(await screen.findByText(/out of date — generated for aaaaaaa, index now at bbbbbbb/)).toBeTruthy();
    unmount();
    indexSha = "aaaaaaa1";
    renderView();
    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/index-state"))).toBe(true));
    expect(screen.queryByText(/out of date/)).toBeNull();
  });

  it("TOC: the section reported by IntersectionObserver gets aria-current (F7)", async () => {
    let cb: IntersectionObserverCallback = () => {};
    class IO {
      constructor(c: IntersectionObserverCallback) { cb = c; }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", IO);
    renderView();
    const item = await screen.findByRole("button", { name: "Critical paths" });
    expect(item.getAttribute("aria-current")).toBeNull();
    act(() => cb([{ isIntersecting: true, target: document.getElementById("onboarding-section-critical_paths")! } as unknown as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(screen.getByRole("button", { name: "Critical paths" }).getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("button", { name: "Architecture overview" }).getAttribute("aria-current")).toBeNull();
  });

  it("TOC works without IntersectionObserver (jsdom)", async () => {
    renderView();
    const item = await screen.findByRole("button", { name: "How to run locally" });
    const scroll = vi.fn();
    document.getElementById("onboarding-section-local_run")!.scrollIntoView = scroll;
    fireEvent.click(item);
    expect(scroll).toHaveBeenCalled();
    expect(item.getAttribute("aria-current")).toBe("true");
  });

  it("AC-8 first generation: the pending request shows 'Generating…' on a disabled button", async () => {
    tour = null;
    let release: () => void = () => {};
    genGate = new Promise<void>((r) => (release = r));
    genResult = { ...section("architecture"), sections: KINDS.map(section), status: "full", reason: null, index_reason: null, files_indexed: 1, files_skipped: 0, index_sha: "s", hotness_available: true, generated_at: "2026-01-01T00:00:00Z" };
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Generate onboarding tour" }));
    const busy = await screen.findByRole("button", { name: /Generating…/ });
    expect(busy).toBeDisabled();
    release();
    expect(await screen.findByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("AC-8/14 regeneration: 'Regenerating…' disabled, old tour stays visible, then the new one replaces it", async () => {
    let release: () => void = () => {};
    genGate = new Promise<void>((r) => (release = r));
    genResult = { ...tour!, files_indexed: 99 };
    renderView();
    expect(await screen.findByText(/index of 12,450 files/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(await screen.findByRole("button", { name: /Regenerating…/ })).toBeDisabled();
    expect(screen.getByText(/index of 12,450 files/)).toBeTruthy(); // previous tour still shown
    release();
    expect(await screen.findByText(/index of 99 files/)).toBeTruthy();
  });

  it("AC-10 load failure shows the title together with the server's error message", async () => {
    tourStatus = 500;
    errorBody = { error: { message: "database exploded" } };
    renderView();
    expect(await screen.findByText("Couldn’t load the onboarding tour")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("database exploded");
  });

  it("AC-7/EC-11 a stored tour with the clone gone: Regenerate disabled and the no-checkout state is visible", async () => {
    repo = { name: "api", full_name: "acme/api", clone_path: null };
    renderView();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("button", { name: "Regenerate" })).toBeDisabled();
    expect(screen.getByText(/not cloned yet or the clone failed/)).toBeTruthy();
  });

  it("AC-12 meta line shows the relative generation time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-01T12:00:00Z"));
    tour = { ...tour!, generated_at: "2026-06-01T10:00:00Z" };
    renderView();
    expect(await screen.findByText(/last refreshed 2h ago/)).toBeTruthy();
  });

  it("AC-11 TOC lists the five section titles in tour order", async () => {
    renderView();
    const nav = await screen.findByRole("navigation", { name: "On this page" });
    expect(Array.from(nav.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
      "Architecture overview", "Critical paths", "How to run locally", "Guided reading path", "First tasks",
    ]);
  });

  it("AC-17 skeleton with an index reason names it", async () => {
    tour = { ...tour!, status: "skeleton", reason: "index_unavailable", index_reason: "index_failed" };
    renderView();
    expect(await screen.findByText(/index unavailable: index_failed/)).toBeTruthy();
  });

  it("AC-6 the generate body names the five sections and not the old list", () => {
    const body = onboarding.generate.body.toLowerCase();
    for (const name of ["architecture overview", "critical paths", "how to run locally", "guided reading path", "first tasks"]) {
      expect(body).toContain(name);
    }
    expect(body).not.toContain("conventions & gotchas");
  });

  it("AC-4 repo acme/payments-api: breadcrumb 'acme/payments-api › Onboarding Tour', heading 'Onboarding for payments-api' with the name in monospace", async () => {
    repo = { name: "payments-api", full_name: "acme/payments-api", clone_path: "/c" };
    renderView();
    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent(/^Onboarding for payments-api$/);
    expect(screen.getByText("payments-api").style.fontFamily).toContain("mono");
    // AppShell renders the crumb items joined by "›"; the view must hand it exactly these two labels
    expect(crumb?.map((c) => c.label)).toEqual(["acme/payments-api", "Onboarding Tour"]);
  });

  it("AC-7 empty state: 409 no_checkout on Generate (clone dir gone, clone_path set) shows no-checkout with Generate disabled", async () => {
    tour = null;
    genStatus = 409;
    genResult = { error: { code: "no_checkout", message: "Repo has no checkout on disk" } };
    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Generate onboarding tour" }));
    expect(await screen.findByText("No checkout available")).toBeTruthy();
    expect(screen.getByText(/not cloned yet or the clone failed/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Generate onboarding tour" })).toBeDisabled();
  });

  it("AC-11 clicking 'First tasks' in the TOC scrolls to the First tasks card only", async () => {
    renderView();
    const item = await screen.findByRole("button", { name: "First tasks" });
    const scrolled: string[] = [];
    for (const k of KINDS) {
      document.getElementById(`onboarding-section-${k}`)!.scrollIntoView = () => void scrolled.push(k);
    }
    fireEvent.click(item);
    expect(scrolled).toEqual(["first_tasks"]);
  });
});
