import type { Container } from '../../platform/container.js';
import type {
  Skill,
  SkillImportPreview,
  SkillSource,
  SkillStats,
  SkillType,
  SkillVersion,
} from '@devdigest/shared';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { SkillsRepository } from './repository.js';
import { acceptRate, pullRate, toSkillDto, toSkillVersionDto } from './helpers.js';
import { previewSkillImport, SkillImportError } from './import.js';
import {
  INITIAL_VERSION_MESSAGE,
  MAX_IMPORT_UPLOAD_BYTES,
  STATS_WINDOW_MS,
  UPDATED_BODY_MESSAGE,
} from './constants.js';

export interface CreateSkillInput {
  name: string;
  description: string;
  type: SkillType;
  body: string;
  source?: SkillSource;
  enabled?: boolean;
  message?: string;
  evidence_files?: string[];
}

export interface UpdateSkillInput {
  name?: string;
  description?: string;
  type?: SkillType;
  body?: string;
  enabled?: boolean;
  message?: string;
}

const since = () => new Date(Date.now() - STATS_WINDOW_MS);
const conflict = (name: string) =>
  new AppError('conflict', `A skill named "${name}" already exists`, 409);
const notFound = () => new NotFoundError('Skill not found');

/** Skills: CRUD (S1–S3), versions (S4), import preview (S6–S8), stats (S12). */
export class SkillsService {
  private repo: SkillsRepository;

  constructor(container: Container) {
    this.repo = new SkillsRepository(container.db);
  }

  async list(workspaceId: string): Promise<Skill[]> {
    const [rows, agents, counters] = await Promise.all([
      this.repo.list(workspaceId),
      this.repo.linkedAgents(workspaceId),
      this.repo.rates(workspaceId, since()),
    ]);
    return rows.map((r) => toSkillDto(r, agents.get(r.id), counters.get(r.id)));
  }

  async get(workspaceId: string, id: string): Promise<Skill> {
    const [row, agents, counters] = await Promise.all([
      this.repo.get(workspaceId, id),
      this.repo.linkedAgents(workspaceId, id),
      this.repo.rates(workspaceId, since(), id),
    ]);
    if (!row) throw notFound();
    return toSkillDto(row, agents.get(id), counters.get(id));
  }

  async create(workspaceId: string, input: CreateSkillInput): Promise<Skill> {
    if (await this.repo.getByName(workspaceId, input.name)) throw conflict(input.name);
    const row = await this.repo.insert(
      {
        workspaceId,
        name: input.name,
        description: input.description,
        type: input.type,
        source: input.source ?? 'manual',
        body: input.body,
        enabled: input.enabled,
        evidenceFiles: input.evidence_files,
      },
      input.message || INITIAL_VERSION_MESSAGE,
    );
    return toSkillDto(row);
  }

  async update(workspaceId: string, id: string, input: UpdateSkillInput): Promise<Skill> {
    const existing = await this.repo.get(workspaceId, id);
    if (!existing) throw notFound();
    if (input.name !== undefined && input.name !== existing.name) {
      if (await this.repo.getByName(workspaceId, input.name)) throw conflict(input.name);
    }
    const { message, ...patch } = input;
    const bodyChanged = patch.body !== undefined && patch.body !== existing.body;
    const row = await this.repo.update(
      workspaceId,
      id,
      patch,
      bodyChanged ? { version: existing.version + 1, message: message || UPDATED_BODY_MESSAGE } : undefined,
    );
    if (!row) throw notFound();
    return this.get(workspaceId, id);
  }

  async delete(workspaceId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(workspaceId, id))) throw notFound();
  }

  async listVersions(workspaceId: string, id: string): Promise<SkillVersion[]> {
    if (!(await this.repo.get(workspaceId, id))) throw notFound();
    return (await this.repo.listVersions(id)).map(toSkillVersionDto);
  }

  /** S4 — copy an old body into a NEW version; history is never rewritten. */
  async restore(workspaceId: string, id: string, version: number): Promise<Skill> {
    const skill = await this.repo.get(workspaceId, id);
    if (!skill) throw notFound();
    if (version === skill.version) {
      throw new AppError('bad_request', `v${version} is already the current version`, 400);
    }
    const old = await this.repo.getVersion(id, version);
    if (!old) throw new NotFoundError('Skill version not found');
    await this.repo.update(
      workspaceId,
      id,
      { body: old.body },
      { version: skill.version + 1, message: `Restored v${version}` },
    );
    return this.get(workspaceId, id);
  }

  async stats(workspaceId: string, id: string): Promise<SkillStats> {
    const from = since();
    const [row, agents, counters, byCategory] = await Promise.all([
      this.repo.get(workspaceId, id),
      this.repo.linkedAgents(workspaceId, id),
      this.repo.rates(workspaceId, from, id),
      this.repo.findingsByCategory(workspaceId, id, from),
    ]);
    if (!row) throw notFound();
    const c = counters.get(id);
    return {
      used_by: agents.get(id) ?? [],
      runs_30d: c?.runs ?? 0,
      pull_rate: pullRate(c),
      findings_30d: c?.findings ?? 0,
      accept_rate: acceptRate(c),
      by_category: byCategory,
    };
  }

  /** S6/S7 — parse an upload in memory; nothing is stored. */
  previewImport(filename: string, contentBase64: string): SkillImportPreview {
    const bytes = Buffer.from(contentBase64, 'base64');
    if (bytes.length === 0) throw new AppError('invalid_import', 'The uploaded file is empty', 400);
    if (bytes.length > MAX_IMPORT_UPLOAD_BYTES) {
      throw new AppError('invalid_import', 'The uploaded file is larger than 1 MB', 400);
    }
    try {
      return previewSkillImport(filename, bytes);
    } catch (err) {
      if (err instanceof SkillImportError) throw new AppError('invalid_import', err.message, 400);
      throw err;
    }
  }
}
