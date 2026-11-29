/* ImportSkillModal — import step for "From file" (.md/.zip) and "From URL".
   The server parses (and, for URLs, downloads) the skill and scans it for prompt
   injection; nothing is stored. The result opens in CreateSkillModal — the same
   form as a manual create — for review; Save creates it, Cancel saves nothing. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, FormField, Modal, TextInput } from "@devdigest/ui";
import { useImportSkillPreview, useImportSkillUrl } from "@/lib/hooks/skills";
import { CreateSkillModal, type ImportedSkill } from "../CreateSkillModal";
import { readFileBase64 } from "./helpers";
import { s } from "./styles";

export function ImportSkillModal({ mode, onClose }: { mode: "file" | "url"; onClose: () => void }) {
  const t = useTranslations("skills");
  const fromFile = useImportSkillPreview();
  const fromUrl = useImportSkillUrl();
  const [url, setUrl] = React.useState("");
  const [imported, setImported] = React.useState<ImportedSkill | null>(null);

  if (imported) return <CreateSkillModal imported={imported} onClose={onClose} />;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const content_base64 = await readFileBase64(file);
    fromFile.mutate(
      { filename: file.name, content_base64 },
      { onSuccess: (preview) => setImported({ preview, source: "imported" }) },
    );
  };
  const fetchUrl = () =>
    fromUrl.mutate(url.trim(), { onSuccess: (preview) => setImported({ preview, source: "imported_url" }) });

  const pending = fromFile.isPending || fromUrl.isPending;
  const error = (mode === "file" ? fromFile : fromUrl).error;

  return (
    <Modal
      width={560}
      title={t(mode === "file" ? "import.fileTitle" : "import.urlTitle")}
      subtitle={t(mode === "file" ? "import.fileSubtitle" : "import.urlSubtitle")}
      onClose={onClose}
      footer={
        <div style={s.footer}>
          <Button kind="ghost" onClick={onClose}>
            {t("import.cancel")}
          </Button>
          {mode === "url" && (
            <Button kind="primary" icon="Link" onClick={fetchUrl} disabled={!url.trim() || pending}>
              {pending ? t("import.reading") : t("import.fetch")}
            </Button>
          )}
        </div>
      }
    >
      <div style={s.body}>
        {mode === "file" ? (
          <FormField label={t("import.fileLabel")} hint={t("import.fileHint")}>
            <input
              type="file"
              accept=".md,.zip"
              aria-label={t("import.fileLabel")}
              disabled={pending}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            {pending && <div>{t("import.reading")}</div>}
          </FormField>
        ) : (
          <FormField label={t("import.urlLabel")} hint={t("import.urlHint")}>
            <TextInput
              value={url}
              onChange={setUrl}
              type="url"
              mono
              aria-label={t("import.urlLabel")}
              placeholder={t("import.urlPlaceholder")}
              onKeyDown={(e) => e.key === "Enter" && url.trim() && !pending && fetchUrl()}
            />
          </FormField>
        )}
        {error && <div style={s.error}>{error.message}</div>}
      </div>
    </Modal>
  );
}
