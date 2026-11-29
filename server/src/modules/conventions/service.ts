import type { ConventionCandidate, ConventionScan, ConventionScanStage } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { readContainedFile } from '../../platform/contained-read.js';
import { ConventionsRepository } from './repository.js';
import { filesPrompt, groundCandidates, toConventionDto, toConventionScan } from './helpers.js';
import {
  ConventionExtraction,
  ConventionFileSelection,
  EXTRACTION_SYSTEM_PROMPT,
  EXTRACT_JOB_KIND,
  LLM_TIMEOUT_MS,
  MAX_FILE_CHARS,
  MAX_PICKED_FILES,
  SAMPLE_POOL,
  SCAN_STAGES,
  SELECTION_SYSTEM_PROMPT,
} from './constants.js';

const notFound = () => new NotFoundError('Convention not found');

interface ExtractPayload {
  workspaceId: string;
  repoId: string;
}
/** Live state of a repo's scan. In-memory like RunBus: a restart forgets running/failed. */
type ScanState =
  | { status: 'running'; stage: ConventionScanStage }
  | { status: 'failed'; error: string };

/**
 * Conventions extractor: sample files → model picks → model extracts → grounded
 * candidates. The scan runs as a background job so the user can leave the page;
 * GET reports its stage until it finishes.
 */
export class ConventionsService {
  private repo: ConventionsRepository;
  private scans = new Map<string, ScanState>();

  constructor(private container: Container) {
    this.repo = new ConventionsRepository(container.db);
    container.jobs.register(EXTRACT_JOB_KIND, (payload) => this.runJob(payload as ExtractPayload));
  }

  async list(workspaceId: string, repoId: string): Promise<ConventionScan> {
    const scan = toConventionScan(await this.repo.listByRepo(workspaceId, repoId));
    const state = this.scans.get(repoId);
    return {
      ...scan,
      status: state?.status ?? 'idle',
      progress:
        state?.status === 'running'
          ? { stage: state.stage, step: SCAN_STAGES.indexOf(state.stage) + 1, total: SCAN_STAGES.length }
          : null,
      error: state?.status === 'failed' ? state.error : null,
    };
  }

  /** Validate synchronously (so 404/409 reach the caller), then scan in the background. */
  async startExtract(workspaceId: string, repoId: string): Promise<ConventionScan> {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    if (!repo.clonePath) throw new AppError('not_cloned', 'Repo is not cloned yet', 409);
    if (this.scans.get(repoId)?.status !== 'running') {
      this.scans.set(repoId, { status: 'running', stage: 'selecting' });
      try {
        await this.container.jobs.enqueue(workspaceId, EXTRACT_JOB_KIND, { workspaceId, repoId });
      } catch (err) {
        this.scans.delete(repoId);
        throw err;
      }
    }
    return this.list(workspaceId, repoId);
  }

  private async runJob({ workspaceId, repoId }: ExtractPayload): Promise<void> {
    try {
      await this.extract(workspaceId, repoId);
      this.scans.delete(repoId);
    } catch (err) {
      // Recorded for the UI instead of rethrown: a rethrow makes JobRunner retry,
      // i.e. pay for the same model calls again on a deterministic failure.
      this.scans.set(repoId, { status: 'failed', error: (err as Error).message });
    }
  }

  private stage(repoId: string, stage: ConventionScanStage) {
    this.scans.set(repoId, { status: 'running', stage });
  }

  async extract(workspaceId: string, repoId: string): Promise<void> {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo?.clonePath) throw new NotFoundError('Repo not found or not cloned');

    const pool = await this.container.repoIntel.getConventionSamples(repoId, SAMPLE_POOL);
    if (pool.length === 0) {
      throw new AppError('not_indexed', 'Repo has no indexed files to sample yet', 409);
    }

    const { provider, model } = await this.container.featureModel(workspaceId, 'conventions');
    const llm = await this.container.llm(provider);

    this.stage(repoId, 'selecting');
    const selection = await llm.completeStructured({
      model,
      schema: ConventionFileSelection,
      schemaName: 'ConventionFileSelection',
      timeoutMs: LLM_TIMEOUT_MS,
      messages: [
        { role: 'system', content: SELECTION_SYSTEM_PROMPT },
        { role: 'user', content: pool.join('\n') },
      ],
    });
    const inPool = new Set(pool);
    const picked = [...new Set(selection.data.paths)].filter((p) => inPool.has(p)).slice(0, MAX_PICKED_FILES);
    // A model that picks nothing usable shouldn't sink the scan — fall back to the top-ranked files.
    const paths = picked.length > 0 ? picked : pool.slice(0, MAX_PICKED_FILES);

    this.stage(repoId, 'reading');
    const files = new Map<string, string>();
    for (const p of paths) {
      const content = await readContainedFile(repo.clonePath, p);
      if (content) files.set(p, content.slice(0, MAX_FILE_CHARS));
    }
    if (files.size === 0) throw new AppError('no_files', 'Could not read any sampled files', 409);

    this.stage(repoId, 'extracting');
    const extraction = await llm.completeStructured({
      model,
      schema: ConventionExtraction,
      schemaName: 'ConventionExtraction',
      timeoutMs: LLM_TIMEOUT_MS,
      messages: [
        { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
        { role: 'user', content: filesPrompt(files) },
      ],
    });

    this.stage(repoId, 'saving');
    const grounded = groundCandidates(extraction.data.conventions, files);
    await this.repo.replaceForRepo(
      workspaceId,
      repoId,
      grounded.map((c) => ({
        rule: c.rule.trim(),
        evidencePath: c.evidence_path,
        evidenceSnippet: c.evidence_snippet,
        confidence: c.confidence,
        sampleFiles: files.size,
      })),
    );
  }

  async update(
    workspaceId: string,
    id: string,
    patch: { rule?: string; accepted?: boolean },
  ): Promise<ConventionCandidate> {
    const row = await this.repo.update(workspaceId, id, patch);
    if (!row) throw notFound();
    return toConventionDto(row);
  }

  async remove(workspaceId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(workspaceId, id))) throw notFound();
  }
}
