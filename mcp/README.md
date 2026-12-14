# @devdigest/mcp

Local MCP server (stdio) that lets Claude Code review a PR with a DevDigest agent, read the
findings, and fetch repo conventions. It is a thin client over the DevDigest API
(`http://127.0.0.1:3001`); it never touches the DB or runs a review in-process.

## Tools
| Tool | What |
|---|---|
| `list_agents` | agents (id, name, model, enabled) |
| `run_agent_on_pr` | paid run; waits up to 110 s, else `{status:"running", run_id}` |
| `get_findings` | latest review per agent, or one agent / `run_id`; `all_runs` for run history |
| `get_conventions` | accepted repo conventions (`include_unaccepted` for all) |
| `get_blast_radius` | impact map of a PR: changed symbols, callers, endpoints, crons |

PRs/repos must already be imported in the DevDigest UI. Contracts: [specs/devdigest-mcp.md](specs/devdigest-mcp.md).

## Use
```sh
./scripts/dev.sh                          # API on :3001 (does NOT start the MCP server)
cd mcp && npm ci && npm run build         # builds dist/index.js
npm start                                 # optional sanity run: stderr "devdigest-mcp ready", Ctrl+C
```
The MCP server is never started by `dev.sh`. A client spawns it on demand over stdio: the root
`.mcp.json` registers it for Claude Code (`/mcp` to check or disable). Override the API with
`DEVDIGEST_API_URL`. Inspector: `npx @modelcontextprotocol/inspector node mcp/dist/index.js`.

## Develop
`npm run typecheck` · `npm test` · `npm run build`. See [AGENTS.md](AGENTS.md).
