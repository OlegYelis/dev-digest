import type { PROJECT_CONTEXT_LIMITS, SpecFile } from "@devdigest/shared";

// Client imports `@devdigest/shared` as types only: Next's webpack can't resolve the
// vendored `./x.js` specifiers at runtime. The literal type keeps this in sync with the contract.
const MAX_DOCS: (typeof PROJECT_CONTEXT_LIMITS)["maxDocs"] = 1000;

/** Top-level folder of a repo path; the search globs only list docs inside a folder. */
export function topFolder(path: string): string {
  return path.split("/")[0] ?? "";
}

/** Sum of the token estimates of the listed documents (AC-10). */
export function totalTokens(docs: SpecFile[]): number {
  return docs.reduce((sum, d) => sum + (d.tokens ?? 0), 0);
}

/** True when the list hit the discovery cap, so more documents may exist (NFR-4). */
export function capReached(count: number): boolean {
  return count >= MAX_DOCS;
}

/** Selected path if it is still listed, else the first document (or null). */
export function effectiveSelection(docs: SpecFile[], selected: string | null): string | null {
  return docs.find((d) => d.path === selected)?.path ?? docs[0]?.path ?? null;
}
