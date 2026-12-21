---
tags: [skill-creator]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

add tests for server/src/config/review-limits.ts (attached) — loadReviewLimits reads .devdigest.json from the repo dir and DEVDIGEST_MAX_FILES from env. put them in server/test/review-limits.test.ts

Input files: review-limits.ts
