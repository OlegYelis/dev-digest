/** Thin re-export shim over the reviewer-core review entrypoint (see AGENTS.md: core is reached via platform/ shims). */
export { reviewPullRequest, parseUnifiedDiff } from '@devdigest/reviewer-core';
