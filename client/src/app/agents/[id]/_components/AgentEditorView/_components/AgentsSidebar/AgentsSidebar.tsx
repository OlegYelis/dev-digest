/* AgentsSidebar — the agent list beside the editor: switch agents (keeping the
   current tab), toggle enabled, and add a new one. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Dropdown } from "@devdigest/ui";
import { useAgents, useUpdateAgent } from "@/lib/hooks/agents";
import { useSkills } from "@/lib/hooks/skills";
import { AgentCard } from "@/app/agents/_components/AgentCard";
import { s } from "./styles";

export function AgentsSidebar({ activeId, tab }: { activeId: string; tab: string }) {
  const t = useTranslations("agents");
  const router = useRouter();
  const { data: agents } = useAgents();
  const update = useUpdateAgent();
  const { data: skills } = useSkills();

  return (
    <div style={s.wrap}>
      <div style={s.head}>
        <div style={s.titleRow}>
          <h1 style={s.title}>{t("editor.listTitle")}</h1>
          <Dropdown
            width={210}
            align="right"
            trigger={
              <Button kind="primary" size="sm" icon="Plus">
                {t("editor.add")}
              </Button>
            }
            items={[{ label: t("editor.createFromScratch"), icon: "Edit", onClick: () => router.push("/agents") }]}
          />
        </div>
      </div>
      <div style={s.list}>
        {(agents ?? []).map((a) => (
          <AgentCard
            key={a.id}
            ag={a}
            skillCount={skills?.filter((sk) => sk.agents.some((x) => x.id === a.id)).length}
            active={a.id === activeId}
            onClick={() => router.push(`/agents/${a.id}?tab=${tab}`)}
            onToggle={(enabled) => update.mutate({ id: a.id, patch: { enabled } })}
          />
        ))}
      </div>
    </div>
  );
}
