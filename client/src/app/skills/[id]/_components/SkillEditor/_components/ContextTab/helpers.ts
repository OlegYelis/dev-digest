import type { ContextDocType, SpecFile } from "@devdigest/shared";

const HEADINGS: Record<ContextDocType, string> = {
  specs: "## Project specifications",
  docs: "## Project docs",
  insights: "## Project insights",
};

/** SERIALIZES AS text: attached paths grouped by doc type (specs → docs → insights),
    each group keeping the saved attach order; empty groups are left out. */
export function serializeByType(attached: string[], docs: SpecFile[]): string {
  const typeOf = new Map(docs.map((d) => [d.path, d.type ?? "docs"]));
  return (Object.keys(HEADINGS) as ContextDocType[])
    .map((type) => {
      // Missing (not-found) paths fall back to "docs", as the picker rows do.
      const paths = attached.filter((p) => (typeOf.get(p) ?? "docs") === type);
      return paths.length ? [HEADINGS[type], ...paths.map((p) => `- ${p}`)].join("\n") : "";
    })
    .filter(Boolean)
    .join("\n\n");
}
