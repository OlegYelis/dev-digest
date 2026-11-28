/* ImportSkillDrawer — "From file" import: upload .md/.zip → server preview
   (nothing stored) → review/edit → Save creates the skill (source 'imported').
   Cancel or closing saves nothing. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Drawer, FormField, Icon, Markdown, SelectInput, TextInput } from "@devdigest/ui";
import type { SkillImportPreview, SkillType } from "@devdigest/shared";
import { useCreateSkill, useImportSkillPreview } from "@/lib/hooks/skills";
import { SKILL_TYPES } from "@/lib/skill-type";
import { readFileBase64 } from "./helpers";
import { s } from "./styles";

export function ImportSkillDrawer({ onClose }: { onClose: () => void }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const previewMut = useImportSkillPreview();
  const create = useCreateSkill();
  const [preview, setPreview] = React.useState<SkillImportPreview | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [type, setType] = React.useState<SkillType>("custom");
  const typeOptions = SKILL_TYPES.map((v) => ({ value: v, label: t(`listItem.type.${v}`) }));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const content_base64 = await readFileBase64(file);
    previewMut.mutate(
      { filename: file.name, content_base64 },
      {
        onSuccess: (p) => {
          setPreview(p);
          setName(p.name);
          setDescription(p.description);
          setType(p.type);
        },
      },
    );
  };

  const save = () => {
    if (!preview) return;
    create.mutate(
      { name: name.trim(), description, type, body: preview.body, source: "imported" },
      {
        onSuccess: (skill) => {
          onClose();
          router.push(`/skills/${skill.id}?tab=config`);
        },
      },
    );
  };

  const error = previewMut.error ?? create.error;

  return (
    <Drawer
      width={640}
      title={t("import.title")}
      subtitle={t("import.subtitle")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {t("import.cancel")}
          </Button>
          {preview && (
            <Button kind="primary" icon="Check" onClick={save} disabled={!name.trim() || create.isPending}>
              {create.isPending ? t("import.saving") : t("import.save")}
            </Button>
          )}
        </div>
      }
    >
      {!preview ? (
        <FormField label={t("import.fileLabel")} hint={t("import.fileHint")}>
          <input
            type="file"
            accept=".md,.zip"
            aria-label={t("import.fileLabel")}
            disabled={previewMut.isPending}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
          {previewMut.isPending && <div>{t("import.reading")}</div>}
        </FormField>
      ) : (
        <>
          <div role="note" style={s.banner}>
            <Icon.AlertTriangle size={15} style={s.bannerIcon} />
            <span>{t("preview.untrustedNotice")}</span>
          </div>
          <FormField label={t("create.name")} required>
            <TextInput value={name} onChange={setName} mono />
          </FormField>
          <FormField label={t("create.description")}>
            <TextInput value={description} onChange={setDescription} />
          </FormField>
          <FormField label={t("create.type")}>
            <SelectInput value={type} onChange={(v) => setType(v as SkillType)} options={typeOptions} />
          </FormField>
          <FormField label={t("import.bodyLabel")}>
            <div style={s.body}>
              <Markdown>{preview.body}</Markdown>
            </div>
          </FormField>
          {preview.ignored_files.length > 0 && (
            <FormField label={t("preview.ignoredFiles")} hint={t("preview.ignoredFilesHint")}>
              <ul style={s.ignored}>
                {preview.ignored_files.map((f) => (
                  <li key={f} className="mono">
                    {f}
                  </li>
                ))}
              </ul>
            </FormField>
          )}
        </>
      )}
      {error && <div style={s.error}>{error.message}</div>}
    </Drawer>
  );
}
