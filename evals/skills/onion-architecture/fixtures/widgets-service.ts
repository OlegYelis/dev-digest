// server/src/modules/widgets/service.ts
import { GitHubRestClient } from "../../adapters/github/rest-client.js";
import type { Container } from "../../platform/container.js";
import { WidgetsRepository } from "./repository.js";

export class WidgetsService {
  private readonly repo: WidgetsRepository;
  constructor(private readonly container: Container) {
    this.repo = new WidgetsRepository(container.db);
  }

  async syncFromGitHub(widgetId: string, token: string) {
    const gh = new GitHubRestClient(token);
    const remote = await gh.getRepo("acme/widgets");
    return this.repo.upsertRemote(widgetId, remote);
  }
}
