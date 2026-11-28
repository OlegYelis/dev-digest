import type { Metadata } from "next";
import { PullsView } from "./_components/PullsView";

/* Route: /repos/:repoId/pulls (PR list). Thin route entry — the view lives in
   _components/PullsView; route-shared constants/helpers/styles sit next to this file. */

export const metadata: Metadata = { title: "Pull Requests · DevDigest" };

export default function PullsPage() {
  return <PullsView />;
}
