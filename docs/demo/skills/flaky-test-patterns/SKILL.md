---
name: flaky-test-patterns
description: Flag tests that can pass or fail without any code change — timing, clock, network, shared state, order and randomness.
type: rubric
---

For every test added or changed in the diff, flag these flaky patterns:
- `sleep` / `setTimeout` / arbitrary `waitFor` timeouts used to "let things settle"
- the real clock: `Date.now()`, `new Date()`, `performance.now()` without fake timers
- real network calls (HTTP, DNS, external services) instead of a local fake
- shared mutable state between tests (module-level variables, singletons, DB rows
  not reset in `beforeEach`)
- order dependence: a test that only passes after another one ran
- unseeded randomness: `Math.random()`, random ports or ids asserted on

Cite the file:line of the flaky call or shared state and name the deterministic
replacement (fake timers, injected clock, mock server, per-test fixture, fixed seed).
