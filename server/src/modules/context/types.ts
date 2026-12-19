/** Outcome of reading one attached document for a review run. */
export type RunDocRead =
  | { path: string; status: 'ok'; content: string; edited: boolean }
  | { path: string; status: 'skipped'; reason: 'refused' | 'not found' | 'empty' }
  | { status: 'no_checkout' };

/** Port the run executor uses to fetch attached project-context documents. */
export interface ProjectContextReader {
  readForRun(repo: { id: string; clonePath: string | null }, paths: string[]): Promise<RunDocRead[]>;
}
