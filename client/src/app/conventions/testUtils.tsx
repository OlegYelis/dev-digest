/* Test-only helpers for the /conventions route: intl + query + toast providers.
   Reuses the fetch stub from the skills route tests. */
import React from "react";
import { render, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ConventionCandidate } from "@devdigest/shared";
import conventions from "../../../messages/en/conventions.json";
import skills from "../../../messages/en/skills.json";
import common from "../../../messages/en/common.json";
import { ToastProvider } from "@/lib/toast";

export { mockFetch, calls } from "../skills/testUtils";

export const CANDIDATE: ConventionCandidate = {
  id: "c1",
  rule: "Throw AppError instead of sending error replies",
  evidence_path: "src/modules/skills/service.ts",
  evidence_snippet: "throw new AppError('conflict', msg, 409);",
  confidence: 0.86,
  accepted: false,
};

export function renderConventions(ui: React.ReactElement): RenderResult {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ conventions, skills, common }}>
        <ToastProvider>{ui}</ToastProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}
