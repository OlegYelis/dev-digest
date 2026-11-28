# Zod: contracts in the core, parsing at the edges

Zod plays two roles here. Keep them apart.

1. **Domain contracts** (inner ring): `vendor/shared/contracts/*.ts` define the shapes the whole
   system agrees on (`Agent`, `Finding`, `Provider`, `ReviewStrategy`, …). `z.infer` gives the TS
   type. Contracts import nothing but `zod`.
2. **Boundary parsing** (outer ring): every byte that enters the process gets *parsed* into a
   contract type exactly once, at the adapter or route where it arrives.

## Where parsing happens (and only there)

| Entry point | Who parses | How |
|---|---|---|
| HTTP body/params/query | `routes.ts` | Zod schema in the route `schema` (type provider) |
| LLM output | reviewer-core `structured` / `output` | contract schema + `safeParse`, retry/repair on failure |
| GitHub / Octokit responses | `adapters/github` | map to `PrMeta`/`PrDetail` before returning |
| git / ripgrep / ast-grep output | the adapter | map to the port's return type |
| env, `~/.devdigest/secrets.json` | `platform/config.ts`, `adapters/secrets` | parse once at boot or load |
| JSON files, prompt files | the loader | parse on load |
| DB rows | none needed: Drizzle types are trusted | map to DTO in the repository |

## Rules

- ✅ "Parse, don't validate": the parser returns a narrower type, and the core receives that type.
  It never receives `unknown` or `any`.
- ✅ Use `safeParse` where failure is expected and recoverable (LLM output, third-party APIs) and
  turn the failure into `ValidationError` / `ExternalServiceError`. Plain `.parse` is fine where
  the framework catches it (route schemas).
- ✅ Reuse contract schemas in route schemas (`Provider`, `CiFailOn`). Route-only shapes such as
  `CreateAgentBody` may live in `routes.ts`.
- ✅ A contract change is made in **both** `server/src/vendor/shared` and
  `client/src/vendor/shared` in the same change. reviewer-core reads the server copy.
- ❌ Re-parsing the same data inside services or helpers. If the core doesn't trust a value, the
  boundary is in the wrong place.
- ❌ Vendor SDK types (`Octokit` response types, `OpenAI.ChatCompletion`) in a contract or a port
  signature. The port speaks contract types only.
- ❌ `instanceof ZodError`: zod can be loaded twice (shared vs api). Match by shape.

See also: `zod` skill for schema-authoring details.
