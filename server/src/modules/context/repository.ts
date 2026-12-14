import { and, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

/**
 * Project-context data-access: `project_context_edits` plus the `context_paths`
 * columns of `agents` / `skills`. Workspace-scoped where the table has a workspace.
 * Writing paths never touches `version` / `skill_versions` / `agent_versions` (AC-42).
 */

export interface RepoRef {
  id: string;
  clonePath: string | null;
}
export interface ContextEdit {
  path: string;
  content: string;
  baseSha256: string;
  updatedAt: Date;
}
export interface UsedByInputs {
  agents: Array<{ id: string; contextPaths: string[] }>;
  skills: Array<{
    id: string;
    enabled: boolean;
    name: string;
    description: string;
    body: string;
    contextPaths: string[];
  }>;
  links: Array<{ agentId: string; skillId: string; enabled: boolean }>;
}

export class ProjectContextRepository {
  constructor(private db: Db) {}

  async repoById(workspaceId: string, repoId: string): Promise<RepoRef | null> {
    const [row] = await this.db
      .select({ id: t.repos.id, clonePath: t.repos.clonePath })
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, repoId)));
    return row ?? null;
  }

  editsForRepo(repoId: string): Promise<ContextEdit[]> {
    return this.db
      .select({
        path: t.projectContextEdits.path,
        content: t.projectContextEdits.content,
        baseSha256: t.projectContextEdits.baseSha256,
        updatedAt: t.projectContextEdits.updatedAt,
      })
      .from(t.projectContextEdits)
      .where(eq(t.projectContextEdits.repoId, repoId));
  }

  async getEdit(repoId: string, path: string): Promise<ContextEdit | null> {
    const [row] = await this.db
      .select({
        path: t.projectContextEdits.path,
        content: t.projectContextEdits.content,
        baseSha256: t.projectContextEdits.baseSha256,
        updatedAt: t.projectContextEdits.updatedAt,
      })
      .from(t.projectContextEdits)
      .where(and(eq(t.projectContextEdits.repoId, repoId), eq(t.projectContextEdits.path, path)));
    return row ?? null;
  }

  async upsertEdit(repoId: string, path: string, content: string, baseSha256: string): Promise<void> {
    const updatedAt = new Date();
    await this.db
      .insert(t.projectContextEdits)
      .values({ repoId, path, content, baseSha256, updatedAt })
      .onConflictDoUpdate({
        target: [t.projectContextEdits.repoId, t.projectContextEdits.path],
        set: { content, baseSha256, updatedAt },
      });
  }

  async deleteEdit(repoId: string, path: string): Promise<void> {
    await this.db
      .delete(t.projectContextEdits)
      .where(and(eq(t.projectContextEdits.repoId, repoId), eq(t.projectContextEdits.path, path)));
  }

  /** null = agent not in the workspace. */
  async agentPaths(workspaceId: string, agentId: string): Promise<string[] | null> {
    const [row] = await this.db
      .select({ p: t.agents.contextPaths })
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, agentId)));
    return row?.p ?? null;
  }

  async setAgentPaths(workspaceId: string, agentId: string, paths: string[]): Promise<string[] | null> {
    const [row] = await this.db
      .update(t.agents)
      .set({ contextPaths: paths })
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, agentId)))
      .returning({ p: t.agents.contextPaths });
    return row?.p ?? null;
  }

  /** null = skill not in the workspace. */
  async skillPaths(workspaceId: string, skillId: string): Promise<string[] | null> {
    const [row] = await this.db
      .select({ p: t.skills.contextPaths })
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, skillId)));
    return row?.p ?? null;
  }

  async setSkillPaths(workspaceId: string, skillId: string, paths: string[]): Promise<string[] | null> {
    const [row] = await this.db
      .update(t.skills)
      .set({ contextPaths: paths })
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, skillId)))
      .returning({ p: t.skills.contextPaths });
    return row?.p ?? null;
  }

  async usedByInputs(workspaceId: string): Promise<UsedByInputs> {
    const agents = await this.db
      .select({ id: t.agents.id, contextPaths: t.agents.contextPaths })
      .from(t.agents)
      .where(eq(t.agents.workspaceId, workspaceId));
    const skills = await this.db
      .select({
        id: t.skills.id,
        enabled: t.skills.enabled,
        name: t.skills.name,
        description: t.skills.description,
        body: t.skills.body,
        contextPaths: t.skills.contextPaths,
      })
      .from(t.skills)
      .where(eq(t.skills.workspaceId, workspaceId));
    const links = await this.db
      .select({
        agentId: t.agentSkills.agentId,
        skillId: t.agentSkills.skillId,
        enabled: t.agentSkills.enabled,
      })
      .from(t.agentSkills)
      .innerJoin(t.agents, eq(t.agents.id, t.agentSkills.agentId))
      .where(eq(t.agents.workspaceId, workspaceId));
    return { agents, skills, links };
  }
}
