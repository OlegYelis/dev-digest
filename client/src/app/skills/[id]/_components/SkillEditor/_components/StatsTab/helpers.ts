import type { DonutSegment } from "@devdigest/ui";
import type { SkillStats } from "@devdigest/shared";
import { CATEGORY_COLOR, OTHER_CATEGORY_COLOR } from "./constants";

/** by_category → Donut segments (count values, category colors). */
export function toDonutSegments(byCategory: SkillStats["by_category"]): DonutSegment[] {
  return byCategory.map(({ category, count }) => ({
    label: category,
    value: count,
    color: CATEGORY_COLOR[category] ?? OTHER_CATEGORY_COLOR,
  }));
}
