---
type: regex
pattern: 'vi\.(?:mock|doMock)\(\s*[''\"][^''\"]*review-limits|spyOn\([^)]*[''\"]mergeLimits[''\"]'
match: not_contains
target: { source: file, path: server/test/review-limits.test.ts }
weight: 1
---

The test file does not mock the review-limits module or spy on mergeLimits
