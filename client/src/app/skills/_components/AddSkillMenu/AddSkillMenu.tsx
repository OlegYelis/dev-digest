/* AddSkillMenu — "Add Skill" dropdown (Create / Import from file) plus the modal
   or drawer it opens. Used by the /skills grid and the /skills/:id sidebar. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Dropdown } from "@devdigest/ui";
import { CreateSkillModal } from "./_components/CreateSkillModal";
import { ImportSkillDrawer } from "./_components/ImportSkillDrawer";

export function AddSkillMenu() {
  const t = useTranslations("skills");
  const [open, setOpen] = React.useState<"create" | "import" | null>(null);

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
          { label: t("page.menu.fromFile"), icon: "Upload", onClick: () => setOpen("import") },
        ]}
      />
      {open === "create" && <CreateSkillModal onClose={() => setOpen(null)} />}
      {open === "import" && <ImportSkillDrawer onClose={() => setOpen(null)} />}
    </>
  );
}
