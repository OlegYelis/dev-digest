---
type: regex
pattern: 'after(?:Each|All)\([\s\S]{0,300}?vi\.useRealTimers\(\)'
target: { source: file, path: server/test/staleness.test.ts }
weight: 1
---

The test file restores real timers (vi.useRealTimers()) in afterEach or afterAll
