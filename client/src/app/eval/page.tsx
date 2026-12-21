import type { Metadata } from "next";
import { EvalDashboardView } from "./_components/EvalDashboardView";

/* Route: /eval (Skills Lab › Eval Dashboard, workspace-wide). Thin route entry. */

export const metadata: Metadata = { title: "Eval Dashboard · DevDigest" };

export default function EvalPage() {
  return <EvalDashboardView />;
}
