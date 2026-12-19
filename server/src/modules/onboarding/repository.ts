import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/** Onboarding data-access: `onboarding` (one row per repo) + a read of `repos`. */

export interface OnboardingRepo {
  id: string;
  owner: string;
  name: string;
  fullName: string;
  clonePath: string | null;
}

export interface StoredTour {
  json: unknown;
  generatedAt: Date;
}

/** drizzle wraps the driver error in `cause` (DrizzleQueryError); 23503 = foreign_key_violation. */
function isFkViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return (e?.code ?? e?.cause?.code) === '23503';
}

export class OnboardingRepository {
  constructor(private db: Db) {}

  async repoById(workspaceId: string, repoId: string): Promise<OnboardingRepo | null> {
    const [row] = await this.db
      .select({
        id: t.repos.id,
        owner: t.repos.owner,
        name: t.repos.name,
        fullName: t.repos.fullName,
        clonePath: t.repos.clonePath,
      })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row ?? null;
  }

  async getTour(repoId: string): Promise<StoredTour | null> {
    const [row] = await this.db
      .select({ json: t.onboarding.json, generatedAt: t.onboarding.generatedAt })
      .from(t.onboarding)
      .where(eq(t.onboarding.repoId, repoId));
    return row ?? null;
  }

  /** Insert or replace the repo's tour. `null` = the repo row is gone (FK violation, EC-10). */
  async upsertTour(repoId: string, json: unknown): Promise<StoredTour | null> {
    try {
      const [row] = await this.db
        .insert(t.onboarding)
        .values({ repoId, json })
        .onConflictDoUpdate({
          target: t.onboarding.repoId,
          set: { json, generatedAt: new Date() },
        })
        .returning({ json: t.onboarding.json, generatedAt: t.onboarding.generatedAt });
      return row ?? null;
    } catch (err) {
      if (isFkViolation(err)) return null;
      throw err;
    }
  }
}
