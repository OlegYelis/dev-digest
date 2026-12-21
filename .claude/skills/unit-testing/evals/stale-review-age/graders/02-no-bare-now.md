---
type: regex
pattern: 'Date\.now\(\)|new Date\(\s*\)|Math\.random\(\)'
match: not_contains
target: { source: file, path: server/test/staleness.test.ts }
weight: 1
---

The test file contains no bare Date.now(), argument-less new Date() or Math.random() call
