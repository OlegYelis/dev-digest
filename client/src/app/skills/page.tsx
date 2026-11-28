import type { Metadata } from "next";
import { SkillsHomeView } from "./_components/SkillsHomeView";

/* Route: /skills (Skills list). Thin route entry — sidebar + "select a skill" pane. */

export const metadata: Metadata = { title: "Skills · DevDigest" };

export default function SkillsPage() {
  return <SkillsHomeView />;
}
