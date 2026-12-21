---
type: regex
pattern: 'import\s*\{[^}]*\bMockLLMProvider\b[^}]*\}\s*from\s*[''\"][^''\"]*adapters/mocks(?:\.js)?[''\"]'
target: { source: file, path: reviewer-core/test/summarize.test.ts }
weight: 1
---

The test file imports MockLLMProvider from server/src/adapters/mocks
