import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** blast data-access layer. The PR lookup is scoped by `workspaceId` (tenancy guard). */
export class BlastRepository {
  constructor(private db: Db) {}

  async findPull(workspaceId: string, prId: string) {
    const [row] = await this.db
      .select({ id: t.pullRequests.id, repoId: t.pullRequests.repoId })
      .from(t.pullRequests)
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /** Changed file paths of a PR (the caller has already checked the PR's workspace). */
  async changedPaths(prId: string): Promise<string[]> {
    const rows = await this.db.select({ path: t.prFiles.path }).from(t.prFiles).where(eq(t.prFiles.prId, prId));
    return rows.map((r) => r.path);
  }
}
