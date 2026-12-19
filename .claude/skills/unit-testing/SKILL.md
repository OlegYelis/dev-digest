---
name: unit-testing
version: "1.3.0"
description: "Rules for plain vitest unit tests (*.test.ts) in DevDigest server/, reviewer-core/ and client/: a fixed clock, cleanup after every test, mocking only I/O boundaries, the LLM through the fake provider, no snapshots of dynamic output, and a comment stating the expected behaviour before every assertion. Use whenever you write, extend or review a *.test.ts file — even if the user only says 'add a test for X'. Not for *.it.test.ts (DB), component *.test.tsx or e2e flows."
---

# Unit testing (`*.test.ts`)

Applies to plain vitest unit tests only. Integration tests (`*.it.test.ts`), component tests (`*.test.tsx`, see `react-testing-library`) and e2e flows have their own rules.

## 1. Fixed clock

No bare `Date.now()`, `new Date()` or `Math.random()` in a test body. Freeze time and use fixed fixture ids.

```ts
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});
```

## 2. Cleanup after every test

Every resource a test opens has its cleanup in `afterEach` / `afterAll`: fake timers, spies and mocks, env changes, containers, temp dirs.

```ts
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'dd-'));
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});
```

A temp dir comes from `mkdtemp` (`node:fs/promises`) and is removed with `rm` in `afterEach`; don't invent a temp-dir helper, the repo has none.

## 3. Mock only I/O boundaries

Replace only what crosses the process boundary: LLM, GitHub, git, filesystem, network, DB. Use the ready mocks in `server/src/adapters/mocks.ts` (`MockGitHubClient`, `MockGitClient`, `MockCodeIndex`, …) or Container overrides for services. Never mock the module under test or its pure helpers. Never copy production logic into expected values.

## 4. LLM through the fake provider

Stub the model with `MockLLMProvider` from `server/src/adapters/mocks.ts` (reviewer-core imports it via `../../server/src/adapters/mocks.js`). Never call a real provider.

```ts
const llm = new MockLLMProvider('openai', { structured: fixture });
// multi-call flows: { structuredBySchema: { Intent: data } }
```

Assert the parsed structure (fields, counts, grounding), never raw model text.

## 5. No snapshots of dynamic output

No `toMatchSnapshot` / `toMatchInlineSnapshot` on LLM text, timestamps or ids. Use `toMatchObject` with `expect.any(...)`.

```ts
expect(finding).toMatchObject({ id: expect.any(String), severity: 'high' });
```

## 6. Expected-behaviour comment before each assertion

Before every `expect`, a one-line comment states the behavioural contract it checks. Writing the contract down first is what keeps an assertion from just restating today's output, and it tells the reader what broke when the test fails. If you cannot state the contract, don't assert today's behaviour — report it as a gap.

```ts
// an empty diff produces no findings
expect(result.findings).toHaveLength(0);
```

Consecutive assertions each get their own comment — one comment never covers a group:

```ts
// medium/low risks are left out of highRiskFiles
expect(summary.highRiskFiles).not.toContain('src/db.ts');
// a file reported twice is listed once
expect(summary.highRiskFiles).toEqual(['src/auth.ts']);
```

Comments are the rule most often dropped in a long file. Before you hand the tests over, go through every `expect` once and check that the line right above it is its own comment.
