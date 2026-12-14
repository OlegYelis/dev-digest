import type { IconName } from "@devdigest/ui";

/** Card icon per section kind (mockup tour-1/2; first_tasks reuses the closest). */
export const KIND_ICON: Record<string, IconName> = {
  architecture: "Workflow",
  critical_paths: "Activity",
  local_run: "Command",
  reading_path: "ListChecks",
  first_tasks: "ListChecks",
};

export const DEFAULT_ICON: IconName = "File";
