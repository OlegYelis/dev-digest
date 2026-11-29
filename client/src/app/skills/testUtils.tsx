/* Test-only helpers for the /skills route: intl + query + toast providers and a
   fetch stub that routes by "METHOD /path". */
import React from "react";
import { vi } from "vitest";
import { render, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Skill } from "@devdigest/shared";
import messages from "../../../messages/en/skills.json";
import common from "../../../messages/en/common.json";
import { ToastProvider } from "@/lib/toast";

export const SKILL: Skill = {
  id: "sk1",
  name: "pr-quality-rubric",
  description: "Rubric for overall PR quality",
  type: "rubric",
  source: "manual",
  body: "# PR Quality\n\nBe concise.",
  enabled: true,
  version: 2,
  agents: [{ id: "ag1", name: "Security Reviewer" }],
  pull_rate: 0.71,
  accept_rate: null,
  injection: [],
};

export function renderSkills(ui: React.ReactElement): RenderResult {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ skills: messages, common }}>
        <ToastProvider>{ui}</ToastProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

type Route = (body: unknown) => { status?: number; json: unknown };

/** Stub global fetch. `routes` keys look like "GET /skills/sk1/stats". Unmatched → 404. */
export function mockFetch(routes: Record<string, Route>) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://x").pathname;
    const key = `${init?.method ?? "GET"} ${path}`;
    const route = routes[key];
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const res = route ? route(body) : { status: 404, json: { error: { message: "not found" } } };
    return new Response(JSON.stringify(res.json), {
      status: res.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

/** Calls made to fetch as "METHOD /path". */
export function calls(fn: ReturnType<typeof mockFetch>): string[] {
  return fn.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${new URL(url, "http://x").pathname}`);
}
