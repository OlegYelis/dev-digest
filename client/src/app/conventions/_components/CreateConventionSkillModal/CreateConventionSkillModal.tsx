/* CreateConventionSkillModal — the accepted conventions pre-filled into an
   editable skill draft (name, description, body). Save → POST /skills as a
   Convention skill with source "extracted"; Cancel discards the draft. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, FormField, Modal, TextInput } from "@devdigest/ui";
import type { ConventionCandidate } from "@devdigest/shared";
import { FileEditor } from "@/components/file-editor";
import { useCreateSkill } from "@/lib/hooks/skills";
import { buildSkillBody, defaultSkillName, evidenceFiles } from "../../helpers";
import { s } from "./styles";

export function CreateConventionSkillModal({
  accepted,
  repoName,
  onClose,
}: {
  accepted: ConventionCandidate[];
  /** Short repo name (e.g. "shop"), used for the default name/heading. */
  repoName: string;
  onClose: () => void;
}) {
  const t = useTranslations("conventions.modal");
  const tSkills = useTranslations("skills");
  const router = useRouter();
  const create = useCreateSkill();
  const initialBody = React.useMemo(
    () => buildSkillBody(t("heading", { repo: repoName }), accepted),
    [accepted, repoName, t],
  );
  const [name, setName] = React.useState(() => defaultSkillName(repoName));
  const [description, setDescription] = React.useState(() => t("defaultDescription", { repo: repoName }));
  const [body, setBody] = React.useState(initialBody);
  const ready = !!name.trim() && !!description.trim() && !!body.trim();

  // Errors (e.g. 409 duplicate name, 422 non-kebab name) surface via the global mutation toast.
  const submit = () =>
    create.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        type: "convention",
        source: "extracted",
        body,
        evidence_files: evidenceFiles(accepted),
      },
      {
        onSuccess: (skill) => {
          onClose();
          router.push(`/skills/${skill.id}?tab=config`);
        },
      },
    );

  return (
    <Modal
      width={680}
      title={t("title")}
      subtitle={t("subtitle", { count: accepted.length })}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button kind="primary" icon="Check" onClick={submit} disabled={!ready || create.isPending}>
            {create.isPending ? t("saving") : t("save")}
          </Button>
        </div>
      }
    >
      <div style={s.body}>
        <FormField label={t("name")} required>
          <TextInput value={name} onChange={setName} placeholder={tSkills("create.namePlaceholder")} mono />
        </FormField>
        <FormField label={t("description")} hint={tSkills("config.descriptionHint")} required>
          <TextInput value={description} onChange={setDescription} />
        </FormField>
        <FormField label={t("body")} required>
          <FileEditor fileName="SKILL.md" value={body} onChange={setBody} dirty={body !== initialBody} />
        </FormField>
      </div>
    </Modal>
  );
}
