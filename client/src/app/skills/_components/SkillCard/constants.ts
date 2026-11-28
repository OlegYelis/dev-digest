import type { IconName } from "@devdigest/ui";
import type { SkillSource } from "@devdigest/shared";

/** Skill source → badge icon. Labels come from `listItem.source.*`. */
export const SOURCE_ICON: Record<SkillSource, IconName> = {
  manual: "Edit",
  imported: "Upload",
  imported_url: "Link",
  community: "Globe",
  extracted: "Wrench",
};
