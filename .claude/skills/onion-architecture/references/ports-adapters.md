# Ports, adapters and the DI container

## Ports

A port is a TS interface owned by the **inner** ring that describes what the core needs, in
domain terms:

```ts
// vendor/shared/adapters.ts (both copies)
export interface LLMProvider {
  readonly id: 'openai' | 'anthropic' | 'openrouter';
  listModels(): Promise<ModelInfo[]>;
  complete(req: CompletionRequest): Promise<CompletionResult>;
  completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>>;
  embed(texts: string[]): Promise<number[][]>;
}
```

- ✅ Signatures use contract types and primitives only. No `Octokit`, `SimpleGit`, `OpenAI.*`.
- ✅ Name ports after the capability (`CodeIndex`, `Embedder`, `Tokenizer`), not after the vendor.
- ✅ Keep them small: add a method when a use case needs it, not "for completeness".
- Server-only ports (`DepGraph`, `Tokenizer`, `RepoIntel`) may live next to their adapter or
  module `types.ts`, but they must import nothing from outer rings.

## Adapters

`src/adapters/<capability>/<vendor>.ts` implements a port:

- ✅ All SDK calls, retries (`platform/resilience.ts`), vendor error → `ExternalServiceError`, and
  response → contract mapping happen here.
- ✅ Each port has a mock in `src/adapters/mocks.ts` for tests/dev. Add one when you add a port.
- ✅ Credentials come in through the constructor (resolved by the container from
  `SecretsProvider`). Adapters never read `process.env` themselves.
- ❌ Adapters import from `src/modules/**`. If an adapter needs a module constant, move the
  constant inward or pass it through the constructor.
- ❌ Pure parsing/transform logic hiding in an adapter folder and imported by services
  (`git/diff-parser.ts`, `codeindex/extract.ts` are baselined examples). Pure means domain, so move
  it inward.

## The container is the composition root

`platform/container.ts` is the **only** file that imports concrete adapters and
cross-module repositories.

- ✅ New adapter: add a lazy getter (`get github()`) that returns `overrides.x ?? new RealX(...)`,
  and add `x?: Port` to `ContainerOverrides` so tests can inject a fake.
- ✅ Getter return types are the **port** (`GitHubClient`), not the class (`OctokitGitHubClient`).
- ✅ Services take `Container` (type import) in the constructor and read `container.github`,
  `container.llm(id)`, … at call time.
- ❌ `new OctokitGitHubClient()` / `new OpenAIProvider()` anywhere outside the container.
- ❌ Importing `container.ts` as a value from modules (a global singleton). Pass it in.

## Testing per ring

| Ring | Test type | Fakes |
|---|---|---|
| reviewer-core, helpers | unit, pure, no setup | fake `LLMProvider` only |
| service | unit (`*.test.ts`) | `new Container(cfg, db, { github: fake, llm: { openai: fake } })` or a hand-rolled fake repo |
| repository | integration (`*.it.test.ts`) | real Postgres via testcontainers |
| adapter | unit with recorded responses, or `.it` against sandbox | none |
| route | `app.inject()` with a container built from overrides | fakes for all ports |
