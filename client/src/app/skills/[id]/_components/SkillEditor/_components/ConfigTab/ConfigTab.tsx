"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, FormField, SelectInput, TextInput, Toggle } from "@devdigest/ui";
import type { Skill, SkillType } from "@devdigest/shared";
import { useUpdateSkill, type UpdateSkillInput } from "@/lib/hooks/skills";
import { useToast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { SKILL_TYPES } from "@/lib/skill-type";
import { FileEditor } from "@/components/file-editor";
import { s } from "./styles";

/** Config tab — name/description/type/body + enabled. Seeded from `skill` once;
    the parent keys it by skill id. Only a body change creates a new version, so
    `body` + `message` are sent only when the body is dirty. */
export function ConfigTab({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const toast = useToast();
  const update = useUpdateSkill();
  const [name, setName] = React.useState(skill.name);
  const [description, setDescription] = React.useState(skill.description);
  const [type, setType] = React.useState<SkillType>(skill.type);
  const [enabled, setEnabled] = React.useState(skill.enabled);
  const [body, setBody] = React.useState(skill.body);
  const [message, setMessage] = React.useState("");
  const [nameError, setNameError] = React.useState<string | null>(null);
  const bodyDirty = body !== skill.body;
  const typeOptions = SKILL_TYPES.map((v) => ({ value: v, label: t(`listItem.type.${v}`) }));

  const reset = () => {
    setName(skill.name);
    setDescription(skill.description);
    setType(skill.type);
    setEnabled(skill.enabled);
    setBody(skill.body);
    setMessage("");
    setNameError(null);
  };

  const save = () => {
    const patch: UpdateSkillInput["patch"] = { name: name.trim(), description, type, enabled };
    if (bodyDirty) {
      patch.body = body;
      if (message.trim()) patch.message = message.trim();
    }
    // Non-409 failures are toasted by the global mutation error handler.
    update.mutate(
      { id: skill.id, patch },
      {
        onSuccess: (data) => {
          setMessage("");
          toast.success(t("config.savedToast", { version: data.version }));
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409) setNameError(err.message);
        },
      },
    );
  };

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{t("config.title")}</h2>
        <Badge icon="GitCommit" mono>
          {t("editor.version", { version: skill.version })}
        </Badge>
        <label style={s.enabledLabel}>
          {t("config.enabled")}
          <Toggle on={enabled} onChange={setEnabled} size={16} />
        </label>
      </div>
      <FormField label={t("config.name")} required>
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v);
            setNameError(null);
          }}
          mono
        />
        {nameError && (
          <div role="alert" style={s.fieldError}>
            {nameError}
          </div>
        )}
      </FormField>
      <FormField label={t("config.description")} hint={t("config.descriptionHint")}>
        <TextInput value={description} onChange={setDescription} />
      </FormField>
      <FormField label={t("config.type")}>
        <SelectInput value={type} onChange={(v) => setType(v as SkillType)} options={typeOptions} />
      </FormField>
      <FormField label={t("config.body")} required>
        <FileEditor fileName={`${name || skill.name}.md`} value={body} onChange={setBody} dirty={bodyDirty} />
      </FormField>
      {bodyDirty && (
        <FormField label={t("config.changeNote")}>
          <TextInput
            value={message}
            onChange={setMessage}
            placeholder={t("config.whatChanged")}
            aria-label={t("config.changeNote")}
          />
        </FormField>
      )}
      <div style={s.actions}>
        <Button kind="primary" icon="Check" onClick={save} disabled={!name.trim() || update.isPending}>
          {update.isPending ? t("config.saving") : t("config.save")}
        </Button>
        <Button kind="ghost" onClick={reset} disabled={update.isPending}>
          {t("config.cancel")}
        </Button>
      </div>
    </div>
  );
}
