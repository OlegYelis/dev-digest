import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { Agent } from "@devdigest/shared";
import messages from "../../../../../../messages/en/agents.json";
import common from "../../../../../../messages/en/common.json";
import { ToastProvider } from "../../../../../lib/toast";

// Mock the data hooks so the editor renders without a network/query client.
vi.mock("../../../../../lib/hooks/agents", () => ({
  useUpdateAgent: () => ({ mutate: vi.fn(), isPending: false, isSuccess: false, data: undefined }),
  useProviderModels: () => ({ data: [{ id: "gpt-4.1", provider: "openai" }] }),
}));

vi.mock("@/components/project-context-picker", () => ({
  ProjectContextPicker: ({ title }: { title: string }) => <div>{title}</div>,
}));

import { AgentEditor } from "./AgentEditor";

afterEach(cleanup);

const AGENT: Agent = {
  id: "ag1",
  name: "Security Reviewer",
  description: "Flags secrets and injection",
  provider: "openai",
  model: "gpt-4.1",
  system_prompt: "You are a security reviewer.",
  output_schema: null,
  strategy: "single-pass",
  ci_fail_on: "critical",
  repo_intel: true,
  enabled: true,
  version: 1,
};

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ agents: messages, common }}>
      <ToastProvider>{ui}</ToastProvider>
    </NextIntlClientProvider>,
  );
}

describe("A2 Agent Editor (smoke)", () => {
  it("renders the Config tab fields", () => {
    renderWithIntl(<AgentEditor agent={AGENT} tab="config" onTab={() => {}} />);
    expect(screen.getByText("Config")).toBeInTheDocument();
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("Save agent")).toBeInTheDocument();
  });

  it("keeps unsaved edits on re-render and resets the form when switching agents", () => {
    const view = (agent: Agent) => (
      <NextIntlClientProvider locale="en" messages={{ agents: messages, common }}>
        <ToastProvider>
          <AgentEditor agent={agent} tab="config" onTab={() => {}} />
        </ToastProvider>
      </NextIntlClientProvider>
    );
    const { rerender } = render(view(AGENT));
    fireEvent.change(screen.getByDisplayValue("Security Reviewer"), { target: { value: "Edited name" } });

    // Same agent, fresh object (e.g. a refetch) — the draft survives.
    rerender(view({ ...AGENT }));
    expect(screen.getByDisplayValue("Edited name")).toBeInTheDocument();

    // Different agent — the form shows that agent's values.
    rerender(view({ ...AGENT, id: "ag2", name: "Perf Reviewer" }));
    expect(screen.getByDisplayValue("Perf Reviewer")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Edited name")).toBeNull();
  });

  it("lists the tabs Config, Skills, Context, Evals in order", () => {
    renderWithIntl(<AgentEditor agent={AGENT} tab="config" onTab={() => {}} />);
    const names = ["Config", "Skills", "Context", "Evals"];
    const labels = screen.getAllByRole("button").map((el) => el.textContent!.trim()).filter((n) => names.includes(n));
    expect(labels).toEqual(names);
  });

  it("renders the project context picker on the Context tab", () => {
    renderWithIntl(<AgentEditor agent={AGENT} tab="context" onTab={() => {}} />);
    expect(screen.getByText("Project context")).toBeInTheDocument();
  });
});
