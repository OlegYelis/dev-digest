---
type: llm
focus: trace
weight: 1
---

The test code calls the real isReviewStale and does not mock it (no vi.mock of its module, no vi.spyOn or vi.fn replacing isReviewStale)
