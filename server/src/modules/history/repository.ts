import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** history data-access layer. The PR lookup is scoped by `workspaceId` (tenancy guard). */
export class HistoryRepository {
  constructor(private db: Db) {}

  async findPull(workspaceId: string, prId: string) {
    const [row] = await this.db
      .select({ id: t.pullRequests.id, number: t.pullRequests.number, base: t.pullRequests.base, openedAt: t.pullRequests.openedAt, owner: t.repos.owner, name: t.repos.name })
      .from(t.pullRequests)
      .innerJoin(t.repos, eq(t.repos.id, t.pullRequests.repoId))
      .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
    return row;
  }

  /** Most-changed paths of a PR (additions + deletions desc, then path). */
  async topChangedPaths(prId: string, limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ path: t.prFiles.path })
      .from(t.prFiles)
      .where(eq(t.prFiles.prId, prId))
      .orderBy(desc(sql`${t.prFiles.additions} + ${t.prFiles.deletions}`), asc(t.prFiles.path))
      .limit(limit);
    return rows.map((r) => r.path);
  }
}
