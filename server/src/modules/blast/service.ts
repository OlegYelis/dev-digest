import { BlastRadius } from '@devdigest/shared';
import type { BlastReader, BlastRepoIntel } from './types.js';
import { NotFoundError } from '../../platform/errors.js';
import { BlastRepository } from './repository.js';
import { toBlastRadius } from './helpers.js';

export class BlastService implements BlastReader {
  private repo: BlastRepository;
  constructor(private container: { db: ConstructorParameters<typeof BlastRepository>[0]; repoIntel: BlastRepoIntel }) {
    this.repo = new BlastRepository(container.db);
  }

  /** `repoId`/`files` are returned only so the route can log them. */
  async get(workspaceId: string, prId: string) {
    const pr = await this.repo.findPull(workspaceId, prId);
    if (!pr) throw new NotFoundError('Pull request not found');
    const paths = await this.repo.changedPaths(pr.id);
    const [result, state] = await Promise.all([
      this.container.repoIntel.getBlastRadius(pr.repoId, paths),
      this.container.repoIntel.getIndexState(pr.repoId),
    ]);
    // A parse failure here is a mapping bug → 500 by design.
    const blast = BlastRadius.parse(toBlastRadius(result, state.lastIndexedSha));
    return { blast, repoId: pr.repoId, files: paths.length };
  }
}
