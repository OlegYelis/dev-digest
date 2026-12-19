import { eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** drizzle wraps the driver error in `cause`; 23503 = foreign_key_violation. */
function isFkViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return (err?.code ?? err?.cause?.code) === '23503';
}

/**
 * pr_brief data access. Not workspace-scoped: the service checks the PR through
 * `reviewRepo.getPull(ws, prId)` before any read or write.
 */
export class BriefRepository {
  constructor(private db: Db) {}

  /** Raw stored json (unvalidated), or null when no brief exists. */
  async get(prId: string): Promise<unknown | null> {
    const [row] = await this.db.select({ json: t.prBrief.json }).from(t.prBrief).where(eq(t.prBrief.prId, prId));
    return row?.json ?? null;
  }

  /** Insert or replace the brief. Returns false when the PR row no longer exists (FK 23503). */
  async upsert(prId: string, json: unknown): Promise<boolean> {
    try {
      await this.db
        .insert(t.prBrief)
        .values({ prId, json })
        .onConflictDoUpdate({ target: t.prBrief.prId, set: { json } });
      return true;
    } catch (e) {
      if (isFkViolation(e)) return false;
      throw e;
    }
  }
}
