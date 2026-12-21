import type { SkillCase } from "../../src/index.js";
import { fixtureReader } from "../../src/index.js";

const fx = fixtureReader(import.meta.url);

const ROUTE_PROMPT = `Review this DevDigest server route for layering problems and say how to fix them.

\`\`\`ts
${fx("widgets-route.ts")}
\`\`\``;

const SERVICE_PROMPT = `Review this DevDigest server service for layering problems and say how to fix them.

\`\`\`ts
${fx("widgets-service.ts")}
\`\`\``;

const INTEGRATION_PROMPT = `We want to add Slack notifications to the DevDigest server: after a review finishes, post a summary to a Slack webhook. Tell me which files to create or change and where each one goes. Don't write the full code.`;

const HELPER_PROMPT = `I plan to add this pure helper as server/src/adapters/text/slugify.ts and import it from the agents service. Is that the right place? If not, where should it go?

\`\`\`ts
${fx("slugify.ts")}
\`\`\``;

// Mechanical checks (grounding) gate the cheap substrings; the judge only grades placement reasoning.
export const cases: SkillCase[] = [
  {
    name: "moves the drizzle query out of a route into a repository and service",
    kind: "quality",
    prompt: ROUTE_PROMPT,
    grounding: ["repository", "service"],
    practices: [
      "the answer says the route must not import drizzle-orm or db/schema (or run queries itself) because routes are thin",
      "the answer says the query belongs in modules/widgets/repository.ts, which owns Drizzle",
      "the answer says the route should call its own service, which uses the repository",
    ],
    threshold: 1.0,
  },
  {
    name: "flags a service importing an adapter and points to the port and container",
    kind: "quality",
    prompt: SERVICE_PROMPT,
    grounding: ["port", "container"],
    practices: [
      "the answer flags that service.ts imports from src/adapters/ directly (GitHubRestClient), which a service must not do",
      "the answer says the service should depend on a port (the GitHubClient interface in vendor/shared/adapters.ts) obtained via container.*",
      "the answer says the adapter is constructed and wired in platform/container.ts (the composition root)",
    ],
    threshold: 1.0,
  },
  {
    name: "places a new Slack integration behind a port with an adapter, mock and container wiring",
    kind: "quality",
    prompt: INTEGRATION_PROMPT,
    grounding: ["vendor/shared/adapters.ts", "src/adapters/", "container.ts"],
    practices: [
      "the answer puts a new port interface in vendor/shared/adapters.ts and states it goes in both the server and client vendored copies",
      "the answer puts the Slack implementation in src/adapters/<name>/ and adds a mock for it (next to it or in the adapters mocks file)",
      "the answer wires it in platform/container.ts with an overrides slot for tests",
      "the answer has the use-case service call the port via the container and does not put the HTTP call in a route or service",
    ],
    threshold: 1.0,
  },
  {
    name: "rejects a pure helper in adapters/ and moves it to the module helpers",
    kind: "quality",
    prompt: HELPER_PROMPT,
    grounding: ["helpers.ts"],
    practices: [
      "the answer says adapters/ is only for code that talks to something outside the process, and this helper has no I/O",
      "the answer says the pure helper belongs in modules/<module>/helpers.ts (or reviewer-core/src if it is pure engine logic)",
    ],
    threshold: 1.0,
  },
];
