import type { Metadata } from "next";
import { AgentEditorView } from "./_components/AgentEditorView";

/* Route: /agents/:id (Agent editor). Thin route entry — the view, sidebar and
   editor tabs live under _components/AgentEditorView and _components/AgentEditor. */

export const metadata: Metadata = { title: "Agent · DevDigest" };

export default function AgentEditorPage() {
  return <AgentEditorView />;
}
