import type { Metadata } from "next";
import { OnboardingView } from "./_components/OnboardingView";

/* Route: /repos/:repoId/onboarding (Onboarding Tour). Thin route entry — the view lives in
   _components/OnboardingView. */

export const metadata: Metadata = { title: "Onboarding Tour · DevDigest" };

export default function OnboardingPage() {
  return <OnboardingView />;
}
