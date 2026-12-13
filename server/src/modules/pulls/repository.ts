import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/**
 * pulls data-access layer for the read-only lookup. Every query is scoped by
 * `workspaceId` (tenancy guard).
 */
export class PullsRepository {
  constructor(private db: Db) {}

  /** Case-insensitive match on `owner/name`. */
  async findRepoByFullName(workspaceId: string, fullName: string) {
    const [row] = await this.db
      .select({ id: t.repos.id })
      .from(t.repos)
      .where(
        and(
          eq(t.repos.workspaceId, workspaceId),
          sql`lower(${t.repos.fullName}) = lower(${fullName})`,
        ),
      );
    return row;
  }

  async findPullByNumber(workspaceId: string, repoId: string, number: number) {
    const [row] = await this.db
      .select({ id: t.pullRequests.id, title: t.pullRequests.title, headSha: t.pullRequests.headSha })
      .from(t.pullRequests)
      .where(
        and(
          eq(t.pullRequests.workspaceId, workspaceId),
          eq(t.pullRequests.repoId, repoId),
          eq(t.pullRequests.number, number),
        ),
      );
    return row;
  }
}
