import type { Metadata } from "next";
import { ConventionsView } from "./_components/ConventionsView";

/* Route: /conventions (Skills Lab › Conventions for the active repo). Thin route entry. */

export const metadata: Metadata = { title: "Conventions · DevDigest" };

export default function ConventionsPage() {
  return <ConventionsView />;
}
