"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, ErrorState, Modal, Skeleton } from "@devdigest/ui";
import type { Skill, SkillVersion } from "@devdigest/shared";
import { useRestoreSkillVersion, useSkillVersions } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { VersionDiffModal } from "./_components/VersionDiffModal";
import { formatDate } from "./helpers";
import { s } from "./styles";

/** Versions tab — body snapshots newest first; Diff (→ current) and Restore. */
export function VersionsTab({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const { data: versions, isLoading, isError, refetch } = useSkillVersions(skill.id);
  const restore = useRestoreSkillVersion(skill.id);
  const [diffing, setDiffing] = React.useState<SkillVersion | null>(null);
  const [restoring, setRestoring] = React.useState<SkillVersion | null>(null);

  if (isError) return <ErrorState title={t("versions.loadError")} onRetry={() => refetch()} />;
  if (isLoading || !versions) return <Skeleton height={120} />;

  const confirmRestore = (v: SkillVersion) =>
    restore.mutate(v.version, {
      onSuccess: (data) => {
        setRestoring(null);
        toast.success(t("versions.restoredToast", { from: v.version, to: data.version }));
      },
    });

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t("versions.title")}</h2>
        <Badge>{t("versions.count", { count: versions.length })}</Badge>
      </div>
      <div style={s.subtitle}>{t("versions.subtitle")}</div>
      {versions.map((v) => {
        const current = v.version === skill.version;
        return (
          <div key={v.version} style={s.row}>
            <Badge mono color={current ? "var(--accent)" : undefined} bg={current ? "var(--accent-bg)" : undefined}>
              {t("editor.version", { version: v.version })}
            </Badge>
            <div style={s.rowText}>
              <div style={s.message}>{v.message || t("versions.noMessage")}</div>
              <div className="mono" style={s.date}>
                {formatDate(v.created_at)}
              </div>
            </div>
            {current ? (
              <Badge dot color="var(--ok)" bg="var(--ok-bg)">
                {t("versions.current")}
              </Badge>
            ) : (
              <div style={s.rowActions}>
                <Button kind="secondary" size="sm" icon="Eye" onClick={() => setDiffing(v)}>
                  {t("versions.diff")}
                </Button>
                <Button kind="secondary" size="sm" icon="History" onClick={() => setRestoring(v)}>
                  {t("versions.restore")}
                </Button>
              </div>
            )}
          </div>
        );
      })}

      {diffing && <VersionDiffModal version={diffing} skill={skill} onClose={() => setDiffing(null)} />}
      {restoring && (
        <Modal
          width={440}
          title={t("versions.restoreTitle", { version: restoring.version })}
          onClose={() => setRestoring(null)}
          footer={
            <div style={s.footer}>
              <Button kind="ghost" onClick={() => setRestoring(null)}>
                {t("versions.cancel")}
              </Button>
              <Button
                kind="primary"
                icon="History"
                onClick={() => confirmRestore(restoring)}
                disabled={restore.isPending}
              >
                {restore.isPending ? t("versions.restoring") : t("versions.restoreConfirm")}
              </Button>
            </div>
          }
        >
          <div style={s.modalBody}>{t("versions.restoreBody", { version: restoring.version })}</div>
        </Modal>
      )}
    </div>
  );
}
