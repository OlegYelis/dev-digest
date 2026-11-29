/* SkillsTab — check / uncheck / reorder workspace skills for one agent (spec C10).
   One ordered list: unchecking keeps a skill in place; only drag changes order.
   Every change posts the full list via useSetAgentSkills (optimistic). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Checkbox, ErrorState, Icon, Skeleton } from "@devdigest/ui";
import { useAgentSkills, useSetAgentSkills, useSkills } from "@/lib/hooks/skills";
import { SKILL_TYPE_COLORS } from "@/lib/skill-type";
import { InjectionBadge } from "@/components/injection-badge";
import { buildRows, move, toItems, toggle, type SkillRow } from "./helpers";
import { s } from "./styles";

export function SkillsTab({ agentId }: { agentId: string }) {
  const t = useTranslations("agents");
  const skills = useSkills();
  const links = useAgentSkills(agentId);
  const setSkills = useSetAgentSkills(agentId);
  const [filter, setFilter] = React.useState("");
  const dragFrom = React.useRef<number | null>(null);

  if (skills.isLoading || links.isLoading) {
    return (
      <div style={s.skeletons}>
        <Skeleton height={40} />
        <Skeleton height={40} />
        <Skeleton height={40} />
      </div>
    );
  }
  if (skills.isError || links.isError) {
    return (
      <ErrorState
        body={t("skills.loadError")}
        onRetry={() => {
          skills.refetch();
          links.refetch();
        }}
      />
    );
  }

  const rows = buildRows(skills.data ?? [], links.data ?? []);
  const checked = rows.filter((r) => r.linked).length;
  const q = filter.trim().toLowerCase();
  const visible = q ? rows.filter((r) => r.skill.name.toLowerCase().includes(q)) : rows;
  const save = (next: SkillRow[]) => setSkills.mutate(toItems(next));
  // Indexes are into the full list, so reordering stays correct while filtered.
  const reorder = (from: number, to: number) => {
    if (from !== to) save(move(rows, from, to));
  };

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t("skills.title")}</h2>
        <Badge color="var(--accent)" bg="var(--accent-bg)">
          {t("skills.enabledCount", { linked: checked, total: rows.length })}
        </Badge>
        <div style={s.filter}>
          <Icon.Search size={13} style={s.filterIcon} />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("skills.filterPlaceholder")}
            aria-label={t("skills.filterPlaceholder")}
            style={s.filterInput}
          />
        </div>
      </div>
      <p style={s.hint}>{t("skills.orderHint")}</p>
      <div style={s.list}>
        {visible.map(({ skill, linked }) => {
          const idx = rows.findIndex((r) => r.skill.id === skill.id);
          const colors = SKILL_TYPE_COLORS[skill.type];
          return (
            <div
              key={skill.id}
              data-testid={`skill-row-${skill.name}`}
              style={s.row(linked, skill.injection.length > 0)}
              draggable
              onDragStart={() => (dragFrom.current = idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom.current != null) reorder(dragFrom.current, idx);
                dragFrom.current = null;
              }}
            >
              <span style={s.handle} aria-hidden>
                <Icon.Menu size={14} />
              </span>
              <Checkbox
                checked={linked}
                disabled={skill.injection.length > 0}
                onChange={() => save(toggle(rows, skill.id))}
                label={
                  <span className="mono" style={s.name}>
                    {skill.name}
                  </span>
                }
              />
              <div style={s.right}>
                {!skill.enabled && <Badge color="var(--text-muted)">{t("editor.disabled")}</Badge>}
                <Badge color={colors.color} bg={colors.bg}>
                  {skill.type}
                </Badge>
                <InjectionBadge rules={skill.injection} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
