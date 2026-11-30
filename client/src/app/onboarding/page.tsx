import type { Metadata } from "next";
import { AddRepoView } from "./_components/AddRepoView";

/* Route: /onboarding (add a repository). Thin route entry; the screen lives in
   _components/AddRepoView. */

export const metadata: Metadata = { title: "Add a repository · DevDigest" };

export default function AddRepoPage() {
  return <AddRepoView />;
}
