---
type: regex
pattern: '^(?![ \t]*//).*\n[ \t]*(?:await[ \t]+)?expect\('
flags: m
match: not_contains
target: { source: file, path: reviewer-core/test/summarize.test.ts }
weight: 1
---

Every expect(...) line is immediately preceded by a one-line comment stating the expected behaviour
