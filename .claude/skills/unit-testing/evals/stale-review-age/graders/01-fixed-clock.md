---
type: regex
pattern: 'vi\.useFakeTimers\(\)[\s\S]*vi\.setSystemTime\('
target: { source: file, path: server/test/staleness.test.ts }
weight: 1
---

The test file freezes time with vi.useFakeTimers() and vi.setSystemTime(...) set to a fixed date that does not depend on the real current time (02-no-bare-now covers the 'fixed' part)
