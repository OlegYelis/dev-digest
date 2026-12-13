import { PrHistory } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, ConfigError, ExternalServiceError, NotFoundError } from '../../platform/errors.js';
import { HistoryRepository } from './repository.js';
import { toPrHistory } from './helpers.js';
import { HISTORY_COMMITS_PER_FILE, HISTORY_MAX_FILES } from './constants.js';

type Log = { warn(obj: object, msg: string): void };

export class HistoryService {
  private repo: HistoryRepository;
  constructor(private container: Container) {
    this.repo = new HistoryRepository(container.db);
  }

  async get(workspaceId: string, prId: string, log: Log): Promise<PrHistory> {
    const pr = await this.repo.findPull(workspaceId, prId);
    if (!pr) throw new NotFoundError('Pull request not found');
    const paths = await this.repo.topChangedPaths(pr.id, HISTORY_MAX_FILES);
    if (paths.length === 0) return { history: [] };

    let gh: Awaited<ReturnType<Container['github']>>;
    try {
      gh = await this.container.github();
    } catch (err) {
      if (!(err instanceof ConfigError)) throw err;
      throw new AppError('github_not_configured', 'GitHub token is not configured', 503);
    }
    try {
      const byPath = await gh.pullsTouchingPaths({ owner: pr.owner, name: pr.name }, pr.base, paths, HISTORY_COMMITS_PER_FILE);
      return PrHistory.parse(toPrHistory(byPath, pr.number, pr.openedAt));
    } catch (err) {
      // Raw GitHub/Octokit messages are not forwarded to the client.
      log.warn({ err, prId }, 'prior PRs lookup failed');
      throw new ExternalServiceError('Could not load prior PRs from GitHub');
    }
  }
}
