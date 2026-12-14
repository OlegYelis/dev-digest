# Insights — mcp

Non-obvious findings and gotchas. Add an entry whenever something surprised you,
so the next agent/session doesn't relearn it. One line: `- YYYY-MM-DD — what — why/fix`.
If Claude keeps getting it wrong anyway, promote it to `mcp/AGENTS.md`.

## What Works

## What Doesn't Work

## Codebase Patterns

## Tool & Library Notes
- 2026-12-13 — SDK v2 `registerTool` raw-shape `inputSchema` is deprecated: pass `z.object({...})` (zod 4 is a Standard Schema); handler gets `(args, ctx)` with `ctx.mcpReq.signal`; `InMemoryTransport` is exported from `@modelcontextprotocol/client`, `StdioServerTransport` from `@modelcontextprotocol/server/stdio` (src/tools/*.ts).

## Recurring Errors & Fixes
- 2026-12-13 — A vitest test with a no-op `sleep` and the real `Date.now` busy-loops the 110 s poll deadline and OOMs the worker (4 GB) — inject a fake clock whose `sleep` advances `now` (test/roundtrip.test.ts › fakeClock, test/wait.test.ts).
- 2026-12-13 — `tsc -p` emit with a `paths` alias into `server/src/vendor/shared` fails with TS6059 (rootDir) AND still emits `.js`/`.js.map` next to the server sources — build uses `tsconfig.build.json` mapping `@devdigest/shared` to `shims/shared-stub.d.ts` (non-strict, emit only); `typecheck` keeps the real alias (mcp/tsconfig.build.json). Don't name the stub dir `build/` (root .gitignore).

## Session Notes

## Open Questions
