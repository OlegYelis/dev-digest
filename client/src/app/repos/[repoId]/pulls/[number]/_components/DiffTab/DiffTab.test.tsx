import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { FindingRecord, PrFile, PrReviewComment, SmartDiffResponse } from "@devdigest/shared";
import prReview from "../../../../../../../../messages/en/prReview.json";
import shell from "../../../../../../../../messages/en/shell.json";

const mutate = vi.fn();
const state: { smart: SmartDiffResponse | undefined; comments: PrReviewComment[] } = {
  smart: undefined,
  comments: [],
};

vi.mock("@/lib/hooks/reviews", () => ({
  usePrComments: () => ({ data: state.comments }),
  useCreatePrComment: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSmartDiff: () => ({ data: state.smart }),
  useFindingAction: () => ({ mutate, isPending: false }),
}));

import { DiffTab } from "./DiffTab";

afterEach(() => {
  cleanup();
  mutate.mockClear();
  state.comments = [];
});

const PATCH = "@@ -1,2 +1,3 @@\n a\n+b\n c";
const file = (path: string, patch: string | null = PATCH): PrFile =>
  ({ path, additions: 1, deletions: 0, patch }) as PrFile;
const sf = (path: string) => ({ path, additions: 1, deletions: 0, finding_lines: [] });

const FILES = [
  file("src/a.ts"),
  file("src/b.ts", null), // null patch → findings go to the footer
  file("src/a.test.ts"),
  file("package-lock.json"),
];
const SMART: SmartDiffResponse = {
  groups: [
    { role: "core", files: [sf("src/a.ts"), sf("src/b.ts")] },
    { role: "tests", files: [sf("src/a.test.ts")] },
    { role: "boilerplate", files: [sf("package-lock.json")] },
  ],
  split_suggestion: { too_big: false, total_lines: 4, proposed_splits: [] },
};

const finding = (over: Partial<FindingRecord>): FindingRecord =>
  ({
    id: "f1",
    severity: "CRITICAL",
    category: "security",
    title: "Hardcoded secret",
    file: "src/a.ts",
    start_line: 2,
    end_line: 2,
    rationale: "Secret rationale text.",
    suggestion: null,
    confidence: 0.9,
    kind: "finding",
    trifecta_components: null,
    evidence: null,
    review_id: "r1",
    accepted_at: null,
    dismissed_at: null,
    ...over,
  }) as FindingRecord;

function renderTab(over: Partial<React.ComponentProps<typeof DiffTab>> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ prReview, shell }}>
      <DiffTab
        prId="pr1"
        filesCount={4}
        files={FILES}
        findings={[]}
        hasReviews
        additions={247}
        deletions={38}
        {...over}
      />
    </NextIntlClientProvider>,
  );
}

const toSmart = () => fireEvent.click(screen.getByRole("button", { name: "Smart order" }));

describe("DiffTab smart diff", () => {
  it("groups in role order, collapses boilerplate, hides empty groups, sticky header, summary", () => {
    state.smart = SMART;
    renderTab();
    toSmart();
    expect(screen.getByText("Reviewer-ordered diff")).toBeInTheDocument();
    expect(screen.getByText(/4 files ·/)).toBeInTheDocument();
    expect(screen.getByText("+247")).toBeInTheDocument();

    const labels = ["Core logic", "Tests", "Boilerplate"].map((l) => screen.getByText(l));
    expect(labels).toHaveLength(3);
    expect(screen.queryByText("Docs")).not.toBeInTheDocument();
    expect(screen.getByText("2 files")).toBeInTheDocument();

    const head = screen.getByRole("button", { name: /Core logic/ });
    expect(head.parentElement).toHaveStyle({ position: "sticky" });

    expect(screen.getByText("src/a.ts")).toBeInTheDocument(); // core open
    expect(screen.queryByText("package-lock.json")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Boilerplate/ }));
    expect(screen.getByText("package-lock.json")).toBeInTheDocument();
  });

  it("overlays findings: count, dot, label, card, X + reopen, footer, dismissed muted and uncounted", () => {
    state.smart = SMART;
    renderTab({
      findings: [
        finding({ id: "f1" }),
        finding({ id: "f2", file: "src/b.ts", title: "Outside one", start_line: 5, end_line: 5, severity: "WARNING" }),
        finding({ id: "f3", file: "src/a.test.ts", title: "Gone one", dismissed_at: "x" }),
      ],
    });
    toSmart();
    // 2 flagged files in core; tests file only has a dismissed finding → no count there
    expect(screen.getByLabelText("2 files with findings", { selector: "span" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("Has findings")).toHaveLength(2);
    expect(screen.getByText("blocker")).toBeInTheDocument();

    // cards are visible by default and gated by the toggle; bars/labels/dots stay
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
    expect(screen.getByText("Outside one")).toBeInTheDocument();
    expect(screen.getByText("1 finding(s) outside the diff")).toBeInTheDocument();
    expect(screen.getByText("dismissed")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Accept" })[0]!);
    expect(mutate).toHaveBeenCalledWith({ findingId: "f1", action: "accept", prId: "pr1" });

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]!);
    expect(screen.queryByText("Hardcoded secret")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("blocker")); // label reopens
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hide findings (3)" }));
    expect(screen.queryByText("Hardcoded secret")).not.toBeInTheDocument();
    expect(screen.queryByText("Outside one")).not.toBeInTheDocument();
    expect(screen.getByText("blocker")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Has findings")).toHaveLength(2);
  });

  it("original order by default (no groups, no findings, no toggle), not-run state, missing smart-diff", () => {
    state.smart = SMART;
    renderTab({ findings: [finding({ id: "f1" })] });
    expect(screen.getByRole("button", { name: "Original order" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Core logic")).not.toBeInTheDocument();
    expect(screen.getByText("package-lock.json")).toBeInTheDocument();
    expect(screen.queryByText("Hardcoded secret")).not.toBeInTheDocument();
    expect(screen.queryByText("blocker")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Has findings")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /findings \(/ })).not.toBeInTheDocument();
    cleanup();

    renderTab({ hasReviews: false });
    toSmart();
    expect(screen.getByRole("button", { name: "Smart order" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Review not run yet")).toBeInTheDocument();
    expect(screen.queryByLabelText(/files with findings/)).not.toBeInTheDocument();
    cleanup();

    state.smart = undefined; // loading / error → flat list, no groups
    renderTab({ findings: [] });
    toSmart();
    expect(screen.queryByText("Core logic")).not.toBeInTheDocument();
    expect(screen.getByText("src/a.ts")).toBeInTheDocument();
    expect(screen.queryByText("Review not run yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/files with findings/)).not.toBeInTheDocument();
  });

  it("R10: keeps the GitHub comment counter next to the findings dot", () => {
    state.smart = SMART;
    const gh = (id: number): PrReviewComment => ({
      id,
      path: "src/a.ts",
      line: 2,
      original_line: 2,
      side: "RIGHT",
      body: `gh ${id}`,
      user: "octo",
      created_at: `2026-01-0${id}T00:00:00Z`,
      html_url: "http://x",
      in_reply_to_id: null,
      is_outdated: false,
    });
    state.comments = [gh(1), gh(2)];
    renderTab({ findings: [finding({ id: "f1" })] });
    toSmart();

    const header = screen.getByLabelText("Has findings").parentElement!;
    expect(header).toHaveTextContent("src/a.ts");
    expect(header.querySelector("svg.lucide-message-square")).toBeInTheDocument();
    expect(header).toHaveTextContent(/2$/); // GitHub counter is the last element
    // the dot sits right after the file name, before the +/- stats
    expect(screen.getByLabelText("Has findings").previousElementSibling).toHaveTextContent("src/a.ts");

    // separate toggles: comments hide only GitHub threads, findings only finding cards
    expect(screen.getByText("gh 1")).toBeInTheDocument();
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide comments (2)" }));
    expect(screen.queryByText("gh 1")).not.toBeInTheDocument();
    expect(screen.getByText("Hardcoded secret")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide findings (1)" }));
    expect(screen.queryByText("Hardcoded secret")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show comments (2)" }));
    expect(screen.getByText("gh 1")).toBeInTheDocument();

    // original order: only the comments toggle
    fireEvent.click(screen.getByRole("button", { name: "Original order" }));
    expect(screen.getByRole("button", { name: "Hide comments (2)" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /findings \(/ })).not.toBeInTheDocument();
  });

  it("a collapsed-by-default group opens when it has findings", () => {
    state.smart = SMART;
    renderTab({ findings: [finding({ id: "f9", file: "package-lock.json", start_line: 2, end_line: 2 })] });
    toSmart();
    expect(screen.getByText("package-lock.json")).toBeInTheDocument(); // boilerplate open
  });

  it("group arrows collapse every file, then expand them all", () => {
    state.smart = SMART;
    renderTab();
    toSmart();
    const hunks = () => screen.queryAllByText("@@ -1,2 +1,3 @@").length;
    const before = hunks(); // core: src/a.ts open (src/b.ts has no patch); tests: src/a.test.ts open
    expect(before).toBe(2);
    const [coreBtn] = screen.getAllByRole("button", { name: "Collapse all files" });
    fireEvent.click(coreBtn!);
    expect(hunks()).toBe(1);
    expect(screen.getByText("src/a.ts")).toBeInTheDocument(); // header stays
    fireEvent.click(screen.getAllByRole("button", { name: "Expand all files" })[0]!); // core (boilerplate is collapsed too)
    expect(hunks()).toBe(2);
  });

  it("FM6: no files shows 'No changed files.' and no group headers", () => {
    state.smart = { groups: [], split_suggestion: SMART.split_suggestion };
    renderTab({ files: [], filesCount: 0 });
    expect(screen.getByText("No changed files.")).toBeInTheDocument();
    for (const l of ["Core logic", "Tests", "Docs", "Boilerplate"]) {
      expect(screen.queryByText(l)).not.toBeInTheDocument();
    }
  });
});
