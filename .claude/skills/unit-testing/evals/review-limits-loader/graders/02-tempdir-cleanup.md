---
type: regex
pattern: 'vi\.mock\(\s*[''\"]node:fs(?:/promises)?[''\"]|after(?:Each|All)\([\s\S]{0,300}?\brm(?:Sync)?\('
target: { source: file, path: server/test/review-limits.test.ts }
weight: 1
---

The test file either mocks the filesystem boundary (vi.mock of node:fs or node:fs/promises) or removes any mkdtemp directory (rm/rmSync) in afterEach or afterAll
