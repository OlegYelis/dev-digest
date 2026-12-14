# mcp — DevDigest MCP server (stdio): thin client over the local HTTP API

## Stack
TypeScript 5 · `@modelcontextprotocol/server` v2 · zod 4 · vitest · **npm** (own `package-lock.json`)

## Commands
- `npm run typecheck` · `npm test` (hermetic: fake `fetch` + `InMemoryTransport`)
- `npm run build` → `dist/index.js` (what `.mcp.json` runs; `node`, never `npx`/`tsx`)

## Map
- `src/index.ts` stdio entry · `src/server.ts` McpServer + `instructions` · `src/tools/*` one file per tool
- `src/api.ts` the ONLY HTTP code: closed method list, 15 s timeout, typed `ApiError`
- `src/wait.ts` run polling (3 s, 110 s cap) · `src/format.ts` output shaping, redaction

## Conventions
- **stdout is the protocol.** No `console.log` (a test enforces it); log to stderr.
- Not part of the server onion; no DB, no reviewer-core. `@devdigest/shared` is `import type` only
  (tsconfig `paths` → `../server/src/vendor/shared`); `zod` is NOT aliased (would break the SDK).
- Only non-GET call is `POST /pulls/:id/review`; a round-trip test pins the call log.
- Never send an `Origin` header (the API rejects it as a browser).
- Waiting never cancels a run (paid LLM call); on timeout return `running` + `run_id`.
- Tool text from repos/LLMs is untrusted: keep `NOTE`, `redact`, and the length caps.

## Gotchas
- `build` uses `tsconfig.build.json` with a stub for `@devdigest/shared` so `rootDir: src` holds;
  real contract checking is `typecheck`. Update `shims/shared-stub.d.ts` when importing a new type.
- Changing `PullLookup` or other shared contracts: both vendor copies, then re-run typecheck here.

## Docs — read when relevant
- Tool contracts → `mcp/specs/devdigest-mcp.md` · usage → `mcp/README.md`
