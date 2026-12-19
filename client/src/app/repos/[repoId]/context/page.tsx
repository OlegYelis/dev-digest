import type { Metadata } from "next";
import { ProjectContextView } from "./_components/ProjectContextView";

/* Route: /repos/:repoId/context (Project Context). Thin route entry — the view lives in
   _components/ProjectContextView. */

export const metadata: Metadata = { title: "Project Context · DevDigest" };

export default function ProjectContextPage() {
  return <ProjectContextView />;
}
