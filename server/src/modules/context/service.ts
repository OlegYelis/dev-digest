import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { scanForInjection } from '@devdigest/reviewer-core';
import { PROJECT_CONTEXT_LIMITS, type ContextPaths, type IndexStatus, type SpecFile } from '@devdigest/shared';
import type { AppConfig } from '../../platform/config.js';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { listContainedFiles, readContainedFile } from '../../platform/contained-read.js';
import { ProjectContextRepository, type RepoRef } from './repository.js';
import { countUsedBy, docType, estimateTokens, isValidDocPath, matchesSearchGlobs, validatePathList } from './helpers.js';
import type { ProjectContextReader, RunDocRead } from './types.js';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const invalidPath = () => new AppError('invalid_context_path', 'Invalid document path', 400);

/** Project Context: discover, read, edit (DevDigest-side only) and attach Markdown docs. Never logs doc text. */
export class ProjectContextService implements ProjectContextReader {
  private repo: ProjectContextRepository;

  constructor(private deps: { db: ConstructorParameters<typeof ProjectContextRepository>[0]; config: Pick<AppConfig, 'projectContextGlobs'> }) {
    this.repo = new ProjectContextRepository(deps.db);
  }

  private get globs() {
    return this.deps.config.projectContextGlobs;
  }

  /** Valid path rules plus the configured globs; checked before any read. */
  private accepts(path: string): boolean {
    return isValidDocPath(path) && matchesSearchGlobs(path, this.globs);
  }

  private async repoWithCheckout(ws: string, repoId: string): Promise<RepoRef & { clonePath: string }> {
    const repo = await this.repo.repoById(ws, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    const dirOk = repo.clonePath ? await stat(repo.clonePath).then((s) => s.isDirectory(), () => false) : false;
    if (!repo.clonePath || !dirOk) throw new AppError('checkout_unavailable', 'Repository checkout is unavailable', 409);
    return { ...repo, clonePath: repo.clonePath };
  }

  async list(ws: string, repoId: string): Promise<SpecFile[]> {
    const repo = await this.repoWithCheckout(ws, repoId);
    const [files, edits, inputs] = await Promise.all([
      listContainedFiles(repo.clonePath, { accept: (rel) => this.accepts(rel) }),
      this.repo.editsForRepo(repo.id),
      this.repo.usedByInputs(ws),
    ]);
    const editByPath = new Map(edits.map((e) => [e.path, e]));
    const usedBy = countUsedBy(
      inputs.agents,
      inputs.skills.map((s) => ({
        id: s.id,
        enabled: s.enabled,
        contextPaths: s.contextPaths,
        flagged: scanForInjection(s.name, s.description, s.body).length > 0,
      })),
      inputs.links,
    );
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const rows: SpecFile[] = [];
    for (const f of files.slice(0, PROJECT_CONTEXT_LIMITS.maxDocs)) {
      const edit = editByPath.get(f.path);
      const text = edit ? edit.content : await readContainedFile(repo.clonePath, f.path);
      if (text === null) continue;
      rows.push({
        path: f.path,
        size: text.length,
        updated_at: (edit?.updatedAt ?? f.mtime).toISOString(),
        type: docType(f.path),
        tokens: estimateTokens(text.length),
        edited: !!edit,
        used_by: usedBy.get(f.path) ?? 0,
      });
    }
    return rows;
  }

  async reindex(ws: string, repoId: string): Promise<IndexStatus> {
    const docs = await this.list(ws, repoId);
    return { status: 'done', pct: 100, documents: docs.length };
  }

  async readDoc(ws: string, repoId: string, path: string): Promise<SpecFile> {
    if (!this.accepts(path)) throw invalidPath();
    const repo = await this.repoWithCheckout(ws, repoId);
    const committed = await readContainedFile(repo.clonePath, path);
    if (committed === null) throw new NotFoundError('Document not found');
    const edit = await this.repo.getEdit(repo.id, path);
    const content = edit ? edit.content : committed;
    return {
      path,
      content,
      size: content.length,
      updated_at: edit?.updatedAt.toISOString() ?? null,
      type: docType(path),
      tokens: estimateTokens(content.length),
      edited: !!edit,
      committed_content: edit ? committed : null,
      base_changed: edit ? sha256(committed) !== edit.baseSha256 : false,
    };
  }

  async saveEdit(ws: string, repoId: string, path: string, content: string): Promise<SpecFile> {
    if (!this.accepts(path)) throw invalidPath();
    if (content.length > PROJECT_CONTEXT_LIMITS.maxEditChars) {
      throw new AppError('invalid_context_edit', 'Document is too large', 400);
    }
    const repo = await this.repoWithCheckout(ws, repoId);
    const committed = await readContainedFile(repo.clonePath, path);
    if (committed === null) throw invalidPath();
    if (content === committed) await this.repo.deleteEdit(repo.id, path);
    else await this.repo.upsertEdit(repo.id, path, content, sha256(committed));
    return this.readDoc(ws, repoId, path);
  }

  async discardEdit(ws: string, repoId: string, path: string): Promise<void> {
    if (!this.accepts(path)) throw invalidPath();
    const repo = await this.repo.repoById(ws, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    await this.repo.deleteEdit(repo.id, path);
  }

  private checkPaths(paths: string[]): string[] {
    const v = validatePathList(paths);
    if ('error' in v) throw new AppError('invalid_context_paths', v.error, 400);
    const bad = v.ok.find((p) => !matchesSearchGlobs(p, this.globs));
    if (bad !== undefined) throw new AppError('invalid_context_paths', `Invalid document path: ${bad}`, 400);
    return v.ok;
  }

  async getAgentPaths(ws: string, agentId: string): Promise<ContextPaths> {
    const paths = await this.repo.agentPaths(ws, agentId);
    if (!paths) throw new NotFoundError('Agent not found');
    return { paths };
  }

  async setAgentPaths(ws: string, agentId: string, paths: string[]): Promise<ContextPaths> {
    const ok = this.checkPaths(paths);
    const saved = await this.repo.setAgentPaths(ws, agentId, ok);
    if (!saved) throw new NotFoundError('Agent not found');
    return { paths: saved };
  }

  async getSkillPaths(ws: string, skillId: string): Promise<ContextPaths> {
    const paths = await this.repo.skillPaths(ws, skillId);
    if (!paths) throw new NotFoundError('Skill not found');
    return { paths };
  }

  async setSkillPaths(ws: string, skillId: string, paths: string[]): Promise<ContextPaths> {
    const ok = this.checkPaths(paths);
    const saved = await this.repo.setSkillPaths(ws, skillId, ok);
    if (!saved) throw new NotFoundError('Skill not found');
    return { paths: saved };
  }

  async readForRun(repo: { id: string; clonePath: string | null }, paths: string[]): Promise<RunDocRead[]> {
    if (!repo.clonePath) return [{ status: 'no_checkout' }];
    const out: RunDocRead[] = [];
    for (const path of paths) {
      if (!this.accepts(path)) {
        out.push({ path, status: 'skipped', reason: 'refused' });
        continue;
      }
      const committed = await readContainedFile(repo.clonePath, path);
      if (committed === null) {
        out.push({ path, status: 'skipped', reason: 'not found' });
        continue;
      }
      const edit = await this.repo.getEdit(repo.id, path);
      const content = edit ? edit.content : committed;
      if (!content.trim()) out.push({ path, status: 'skipped', reason: 'empty' });
      else out.push({ path, status: 'ok', content, edited: !!edit });
    }
    return out;
  }
}
