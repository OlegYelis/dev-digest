# Rings → folders → allowed imports

## Map

| Ring | Paths | Role |
|---|---|---|
| Domain model | `server/src/vendor/shared/contracts/**`, `server/src/vendor/shared/index.ts`, `reviewer-core/src/**` | Zod contracts, review engine: prompt assembly, grounding, structured output, reduce |
| Domain services / ports | `server/src/vendor/shared/adapters.ts`, `modules/<m>/helpers.ts`, `modules/<m>/constants.ts` | Interfaces for the outside world, plus pure per-module rules and mappings |
| Application | `modules/<m>/service.ts`, `modules/reviews/run-executor.ts`, `modules/repo-intel/pipeline/**` | Use-case orchestration: load → call engine/ports → persist → emit |
| Infrastructure | `modules/<m>/repository.ts` / `repository/**`, `src/db/**`, `src/adapters/**`, `src/platform/**` (except `container.ts`) | Drizzle, Postgres, octokit, simple-git, OpenAI/Anthropic SDKs, ripgrep, ast-grep, tiktoken, p-queue, SSE |
| Presentation | `modules/<m>/routes.ts`, `modules/_shared/**`, `src/app.ts`, `src/server.ts` | Fastify routes, request context, HTTP error mapping |
| Composition root | `src/platform/container.ts`, `src/modules/index.ts` | Builds concrete objects, wires ports to adapters |

## Import matrix (✓ allowed, ✗ forbidden, enforced by `scripts/onion.depcruise.cjs`)

| from ↓ / to → | domain | ports/helpers | service | repository | db/ | adapters/ | platform/ | fastify | drizzle | other module |
|---|---|---|---|---|---|---|---|---|---|---|
| domain | ✓ | — | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| helpers/constants | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✓¹ | ✗ | ✗ | ✗ |
| service | ✓ | ✓ | — | ✓ (own) | ✗ | ✗ | ✓¹ | ✗ | ✗ | ✗ (container.*) |
| repository | ✓ | ✓ | ✗ | — | ✓ | ✗ | ✓¹ | ✗ | ✓ | ✗ |
| routes | ✓ | ✓ | ✓ (own) | ✗ | ✗ | ✗ | ✓¹ | ✓ | ✗ | ✗ |
| adapters | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✓¹ | ✗ | — | ✗ |
| platform (not container) | ✓ | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| container.ts | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

¹ `platform/` is a mixed folder. Services may use `errors.ts`, `resilience.ts`, `prompts.ts`,
`run-logger.ts`, and the `type Container`, `JobRunner` and `RunBus` **types**. A service should
reach the concrete `db`, `config` and adapters only through the container it was given, and never
import them from `src/db` or `src/adapters`.

## Edge cases

- **`import type` still counts.** A service importing `type AgentRow` from `db/rows.ts` couples
  the core to the table shape. Map rows to a contract DTO in the repository or `helpers.ts`.
- **Pure utilities inside `adapters/`** (for example `adapters/git/diff-parser.ts`,
  `adapters/codeindex/extract.ts`) are domain logic in the wrong folder. When you touch one, move
  it inward (reviewer-core or the module's helpers) instead of importing it from a service.
- **Constants shared by a module and an adapter** (for example `repo-intel/constants.ts`, which is
  read by `adapters/astgrep`) belong in the inner ring (`vendor/shared` or the adapter's own
  config passed in by the container), not in the module.
- **`reviewer-core/src/llm/openrouter.ts`** is an adapter living in the core (it imports `openai`).
  It's in the baseline. New providers go to `server/src/adapters/llm/`.
- **Re-export shims** `platform/{grounding,prompt,structured}.ts` are fine. They only forward to
  reviewer-core. Don't add logic there.
- **Tests** (`*.test.ts`, `*.it.test.ts`) are excluded from the check. They may wire anything.
