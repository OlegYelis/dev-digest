/* SkillsSidebar — the skill list beside the editor on /skills/:id: search,
   switch skills (keeping the current tab), toggle enabled, create or import. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Skeleton, TextInput } from "@devdigest/ui";
import { useSkills, useUpdateSkill } from "@/lib/hooks/skills";
import { SkillCard } from "../SkillCard";
import { AddSkillMenu } from "../AddSkillMenu";
import { filterSkills } from "../../helpers";
import { s } from "./styles";

export function SkillsSidebar({ activeId, tab = "config" }: { activeId?: string; tab?: string }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const { data: skills, isLoading } = useSkills();
  const update = useUpdateSkill();
  const [query, setQuery] = React.useState("");

  return (
    <div style={s.wrap}>
      <div style={s.head}>
        <div style={s.titleRow}>
          <h1 style={s.title}>{t("page.heading")}</h1>
          <AddSkillMenu />
        </div>
        <TextInput value={query} onChange={setQuery} placeholder={t("page.searchPlaceholder")} />
      </div>
      <div style={s.list}>
        {isLoading && <Skeleton height={110} />}
        {filterSkills(skills ?? [], query).map((sk) => (
          <SkillCard
            key={sk.id}
            skill={sk}
            active={sk.id === activeId}
            onClick={() => router.push(`/skills/${sk.id}?tab=${tab}`)}
            onToggle={(enabled) => update.mutate({ id: sk.id, patch: { enabled } })}
          />
        ))}
      </div>
    </div>
  );
}
