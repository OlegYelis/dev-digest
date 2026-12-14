import { githubBlobUrl } from "@/lib/github-urls";

/** Anchor id of a section card; the TOC scrolls to it. */
export const sectionDomId = (kind: string) => `onboarding-section-${kind}`;

/** "top N%" shown on a reading-path row: percentile 97 → 3. */
export const topPercent = (percentile: number) => Math.max(0, Math.round(100 - percentile));

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
// Inline link targets `](target` — stops at whitespace or ")". Images are never loaded by the kit Markdown.
const INLINE_LINK = /\]\(([^)\s]+)/g;

/** Rewrites relative link targets to GitHub blob URLs at the index SHA; absolute, `#` and `//` targets stay. */
export function linkifyBody(body: string, fullName: string, indexSha: string | null): string {
  return body.replace(INLINE_LINK, (m, target: string) => {
    if (HAS_SCHEME.test(target) || target.startsWith("#") || target.startsWith("//")) return m;
    return `](${githubBlobUrl(fullName, indexSha ?? "HEAD", target.replace(/^\.?\//, ""))}`;
  });
}
