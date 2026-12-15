# docs — client

Deep-dives for the `client` package (UI flows, state/data patterns, design notes).
Added a doc → add a row: `| file | about | read when |`.

| file | about | read when |
|---|---|---|
| [project-context.md](./project-context.md) | Project Context page, agent/skill Context tabs, shared picker | changing attachment or local-edit UI |
| [onboarding.md](./onboarding.md) | Onboarding Tour page, status lines, link guard, "Start here" call-out | changing the tour UI or the PR-list call-out |
| [pr-brief.md](./pr-brief.md) | PR Brief card on the Overview tab, hooks, diff deep-link | changing the brief UI or `?tab=diff&file=&line=` targets |

## Related deep-dives elsewhere
- UI kit (`@devdigest/ui`) → [../src/vendor/ui/README.md](../src/vendor/ui/README.md)
