import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { CANDIDATE, calls, mockFetch, renderConventions } from "@/app/conventions/testUtils";
import { ConventionsView } from "./ConventionsView";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/repo-context", () => ({
  useActiveRepo: () => ({ repoId: "r1", activeRepo: { name: "shop", full_name: "acme/shop" }, reposLoaded: true }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ConventionsView", () => {
  it("empty → Run extraction → progress while the job runs → candidates; accept enables Create skill; reject removes", async () => {
    const idle = { status: "idle", progress: null, error: null };
    let scanned = false;
    const fetch = mockFetch({
      "GET /repos/r1/conventions": () => ({
        json: scanned
          ? { ...idle, candidates: [CANDIDATE], sample_files: 8, scanned_at: new Date().toISOString() }
          : { ...idle, candidates: [], sample_files: 0, scanned_at: null },
      }),
      "POST /repos/r1/conventions/extract": () => {
        scanned = true; // the background job "finishes" before the next poll
        return {
          status: 202,
          json: {
            candidates: [],
            sample_files: 0,
            scanned_at: null,
            status: "running",
            progress: { stage: "extracting", step: 3, total: 4 },
            error: null,
          },
        };
      },
      "PATCH /conventions/c1": (b) => ({ json: { ...CANDIDATE, ...(b as object) } }),
      "DELETE /conventions/c1": () => ({ json: { ok: true } }),
    });
    renderConventions(<ConventionsView />);

    fireEvent.click(await screen.findByRole("button", { name: "Run extraction" }));
    // Job is running → stage progress instead of the empty state, then polling brings the result.
    expect(await screen.findByText("Extracting conventions with the model · step 3 of 4")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(await screen.findByText(CANDIDATE.rule, undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText("0 of 1 accepted")).toBeInTheDocument();
    expect(screen.getByText(/^Detected from 8 sample files · last scan/)).toBeInTheDocument();
    const toSkill = screen.getByRole("button", { name: "Create skill" });
    expect(toSkill).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() => expect(toSkill).toBeEnabled());
    expect(screen.getByText("1 of 1 accepted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deselect all" })).toBeInTheDocument();
    fireEvent.click(toSkill);
    expect(await screen.findByText("Create skill from conventions")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(screen.queryByText(CANDIDATE.rule)).not.toBeInTheDocument());
    expect(calls(fetch)).toEqual([
      "GET /repos/r1/conventions",
      "POST /repos/r1/conventions/extract",
      "GET /repos/r1/conventions",
      "PATCH /conventions/c1",
      "DELETE /conventions/c1",
    ]);
  });

  it("shows the failed job's error with a retry", async () => {
    mockFetch({
      "GET /repos/r1/conventions": () => ({
        json: {
          candidates: [],
          sample_files: 0,
          scanned_at: null,
          status: "failed",
          progress: null,
          error: "Repo has no indexed files to sample yet",
        },
      }),
    });
    renderConventions(<ConventionsView />);
    expect(await screen.findByText("Repo has no indexed files to sample yet")).toBeInTheDocument();
    expect(screen.getByText("Extraction failed")).toBeInTheDocument();
  });
});
