import type { Container } from '../../platform/container.js';
import type { PullLookup } from '@devdigest/shared';
import { AppError } from '../../platform/errors.js';
import { PullsRepository } from './repository.js';

/**
 * Read-only PR lookup by `owner/name` + number. Never touches GitHub and never
 * imports anything: a missing repo/PR is a 404 that points at the DevDigest UI.
 */
export class PullsService {
  private repo: PullsRepository;

  constructor(container: Container) {
    this.repo = new PullsRepository(container.db);
  }

  async lookup(workspaceId: string, fullName: string, number: number): Promise<PullLookup> {
    const repo = await this.repo.findRepoByFullName(workspaceId, fullName);
    if (!repo) {
      throw new AppError(
        'repo_not_found',
        `Repo ${fullName} is not imported in DevDigest. Add it in the DevDigest UI first.`,
        404,
      );
    }
    const pr = await this.repo.findPullByNumber(workspaceId, repo.id, number);
    if (!pr) {
      throw new AppError(
        'pull_not_found',
        `PR #${number} is not synced for ${fullName}. Open the repo in the DevDigest UI to sync PRs.`,
        404,
      );
    }
    return { repo_id: repo.id, pr_id: pr.id, number, title: pr.title, head_sha: pr.headSha };
  }
}
