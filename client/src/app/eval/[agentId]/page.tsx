import type { Metadata } from "next";
import { AgentEvalView } from "./_components/AgentEvalView";

/* Route: /eval/:agentId (per-agent eval dashboard). Thin route entry. */

export const metadata: Metadata = { title: "Agent evals · DevDigest" };

export default function AgentEvalPage() {
  return <AgentEvalView />;
}
