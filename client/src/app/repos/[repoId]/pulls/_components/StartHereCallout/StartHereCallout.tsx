/* StartHereCallout — one-line pointer to the Onboarding Tour, shown on the PR list
   while the repo has a checkout and no tour yet (AC-47). */
"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Icon } from "@devdigest/ui";
import { useOnboarding } from "@/lib/hooks";
import { useActiveRepo } from "@/lib/repo-context";
import { s } from "./styles";

export function StartHereCallout({ repoId }: { repoId: string }) {
  const t = useTranslations("prReview.startHere");
  const { activeRepo } = useActiveRepo();
  const { data } = useOnboarding(repoId);

  if (data !== null || !activeRepo?.clone_path) return null;

  return (
    <div style={s.root}>
      <span>{t("text")}</span>
      <Link href={`/repos/${repoId}/onboarding`} style={s.link}>
        <Icon.Workflow size={14} />
        {t("link")}
      </Link>
    </div>
  );
}
