import type { Metadata } from "next";
import { PrDetailView } from "./_components/PrDetailView";

/* Route: /repos/:repoId/pulls/:number (PR detail). Thin route entry — the view,
   its tabs, drawer and run tracking live under _components/PrDetailView. */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ number: string }>;
}): Promise<Metadata> {
  const { number } = await params;
  return { title: `PR #${number} · DevDigest` };
}

export default function PrDetailPage() {
  return <PrDetailView />;
}
