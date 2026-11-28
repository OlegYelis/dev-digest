import type { Metadata } from "next";
import { SkillEditorView } from "./_components/SkillEditorView";

/* Route: /skills/:id (Skill editor). Thin route entry — the view, header and
   editor tabs live under _components/SkillEditorView and _components/SkillEditor. */

export const metadata: Metadata = { title: "Skill · DevDigest" };

export default function SkillEditorPage() {
  return <SkillEditorView />;
}
