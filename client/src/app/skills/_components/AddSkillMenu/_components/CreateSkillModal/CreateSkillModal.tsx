"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, FormField, Icon, Modal, SelectInput, Textarea, TextInput } from "@devdigest/ui";
import type { SkillImportPreview, SkillSource, SkillType } from "@devdigest/shared";
import { useCreateSkill } from "@/lib/hooks/skills";
import { SKILL_TYPES } from "@/lib/skill-type";
import { s } from "./styles";

/** An import (file / URL) to review before saving: prefilled form + trust warnings. */
export interface ImportedSkill {
  preview: SkillImportPreview;
  source: Extract<SkillSource, "imported" | "imported_url">;
}

/**
 * Create-skill modal — name, description, type and the markdown body (like the agent's prompt).
 * With `imported` it is the review step of an import: prefilled, with the untrusted-source
 * notice, the injection warning (if the server scan flagged it) and the ignored archive files.
 */
export function CreateSkillModal({ onClose, imported }: { onClose: () => void; imported?: ImportedSkill }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const create = useCreateSkill();
  const p = imported?.preview;
  const [name, setName] = React.useState(p?.name ?? "");
  const [description, setDescription] = React.useState(p?.description ?? "");
  const [type, setType] = React.useState<SkillType>(p?.type ?? "rubric");
  const [body, setBody] = React.useState(p?.body ?? "");
  const injection = p?.injection ?? [];
  // Server requires all three (S5); don't offer a submit that can only 422.
  const ready = !!name.trim() && !!description.trim() && !!body.trim();
  const typeOptions = SKILL_TYPES.map((v) => ({ value: v, label: t(`listItem.type.${v}`) }));

  // Errors (e.g. 409 duplicate name) surface via the global mutation toast.
  const submit = () =>
    create.mutate(
      { name: name.trim(), description: description.trim(), type, body, source: imported?.source },
      {
        onSuccess: (skill) => {
          onClose();
          router.push(`/skills/${skill.id}?tab=config`);
        },
      },
    );

  const submitLabel = create.isPending
    ? t(imported ? "import.saving" : "create.creating")
    : injection.length
      ? t("injection.saveAnyway")
      : t(imported ? "import.save" : "create.create");

  return (
    <Modal
      width={560}
      title={t(imported ? "import.reviewTitle" : "create.title")}
      subtitle={t(imported ? "import.reviewSubtitle" : "create.subtitle")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {t("create.cancel")}
          </Button>
          <Button
            kind={injection.length ? "danger" : "primary"}
            icon={imported ? "Check" : "Plus"}
            onClick={submit}
            disabled={!ready || create.isPending}
          >
            {submitLabel}
          </Button>
        </div>
      }
    >
      <div style={s.body}>
        {injection.length > 0 && (
          <div role="alert" style={s.crit}>
            <Icon.Shield size={15} style={s.bannerIcon} />
            <div>
              <strong>{t("injection.importTitle")}</strong> — {t("injection.importBody")}
              <ul style={s.rules}>
                {injection.map((r) => (
                  <li key={r}>{t.has(`injection.rules.${r}`) ? t(`injection.rules.${r}`) : r}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {imported && (
          <div role="note" style={s.warn}>
            <Icon.AlertTriangle size={15} style={s.bannerIcon} />
            <span>{t("preview.untrustedNotice")}</span>
          </div>
        )}
        <FormField label={t("create.name")} required>
          <TextInput value={name} onChange={setName} placeholder={t("create.namePlaceholder")} mono />
        </FormField>
        <FormField label={t("create.description")} hint={t("config.descriptionHint")} required>
          <TextInput
            value={description}
            onChange={setDescription}
            placeholder={t("create.descriptionPlaceholder")}
          />
        </FormField>
        <FormField label={t("create.type")}>
          <SelectInput value={type} onChange={(v) => setType(v as SkillType)} options={typeOptions} />
        </FormField>
        <FormField label={t("create.body")} required>
          <Textarea value={body} onChange={setBody} rows={8} mono placeholder={t("create.bodyPlaceholder")} />
        </FormField>
        {p && p.ignored_files.length > 0 && (
          <FormField label={t("preview.ignoredFiles")} hint={t("preview.ignoredFilesHint")}>
            <ul style={s.ignored}>
              {p.ignored_files.map((f) => (
                <li key={f} className="mono">
                  {f}
                </li>
              ))}
            </ul>
          </FormField>
        )}
      </div>
    </Modal>
  );
}
