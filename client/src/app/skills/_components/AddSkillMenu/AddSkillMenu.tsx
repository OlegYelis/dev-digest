/* AddSkillMenu — "Add Skill" dropdown (Create / Import from file / Import from URL)
   plus the modal it opens. Used by the /skills grid and the /skills/:id sidebar. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Dropdown } from "@devdigest/ui";
import { CreateSkillModal } from "./_components/CreateSkillModal";
import { ImportSkillModal } from "./_components/ImportSkillModal";

export function AddSkillMenu() {
  const t = useTranslations("skills");
  const [open, setOpen] = React.useState<"create" | "file" | "url" | null>(null);

  return (
    <>
      <Dropdown
        width={210}
        align="right"
        trigger={
          <Button kind="primary" size="sm" icon="Plus" iconRight="ChevronDown">
            {t("page.addSkill")}
          </Button>
        }
        items={[
          { label: t("page.menu.create"), icon: "Edit", onClick: () => setOpen("create") },
          { label: t("page.menu.fromFile"), icon: "Upload", onClick: () => setOpen("file") },
          { label: t("page.menu.fromUrl"), icon: "Link", onClick: () => setOpen("url") },
        ]}
      />
      {open === "create" && <CreateSkillModal onClose={() => setOpen(null)} />}
      {(open === "file" || open === "url") && <ImportSkillModal mode={open} onClose={() => setOpen(null)} />}
    </>
  );
}
