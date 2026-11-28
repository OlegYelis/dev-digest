# onion-architecture

**Version:** 1.0.0 · **Status:** local skill (not synced from `skills-lock.json`) · **Scope:** `server/` + `reviewer-core/`

Onion Architecture for the DevDigest backend (Fastify 5, Zod 3, Drizzle 0.45 + Postgres, pure
`reviewer-core` engine). The skill answers **"which ring does this code belong to, and which way
may it import?"**, and a dependency-cruiser check enforces the answer.

## Focus

Placement, boundaries and dependency direction:

- the onion rings mapped onto existing folders: contracts and reviewer-core (domain) → ports and
  helpers → services (application) → repositories, `db/`, `adapters/`, `platform/` (infrastructure)
  → routes (presentation), with `platform/container.ts` as the composition root;
- the import matrix, meaning who may import whom (`references/rings.md`);
- the job of each tool in its ring: thin Fastify routes, Drizzle confined to repositories, Zod
  contracts in the core and parsing only at the edges, every external system behind a port;
- how to add a module, an endpoint, a table access or an external integration, inside-out
  (`references/playbooks.md`);
- automated enforcement via `scripts/check.sh`, with a baseline for existing violations.

**Out of scope, on purpose:** how to write good Fastify, Drizzle, SQL or Zod code (hooks,
serialization, query tuning, schema design, index choice), security review, test technique.
Other skills own those; see below.

## Use cases

The skill is meant to trigger when the agent:

- adds or changes a route, service, repository, adapter, helper or contract in `server/` or
  `reviewer-core/`;
- integrates a new external service (LLM vendor, GitHub, git, search, Slack, …) or wires
  something into the DI container;
- has to decide "where should this live?" for backend code;
- reviews a backend PR for structure (a route querying the DB, a service importing Drizzle, vendor
  types leaking into contracts, cross-module imports);
- fixes an existing violation from the baseline.

## Related skills: what's different

| Skill | Answers | Relationship |
|---|---|---|
| **onion-architecture** (this) | *Which ring* code lives in, allowed import direction, routes/services/repos/adapters/ports split | DevDigest-specific, names real paths, enforced by `check.sh` |
| `fastify-best-practices` | *How* to write Fastify: plugins, hooks, schemas, serialization, logging, deployment | Generic Fastify. This skill only states "routes are thin, Fastify stays in the outer ring" |
| `drizzle-orm-patterns` | Drizzle schema, queries, relations, transactions, migrations | Generic Drizzle. This skill only states "Drizzle lives in repositories; rows don't cross into the core" |
| `postgresql-table-design` | Postgres types, indexes, constraints | Independent: table design is beneath the repository boundary |
| `zod` | Writing schemas, `safeParse`, `z.infer` | This skill only says *where* parsing happens (edges) and where contracts live (`vendor/shared`, both copies) |
| `typescript-expert` | Typing, tooling | Independent |
| `security` | Trust boundaries, injection, secrets | Overlaps on "validate at the boundary"; security owns *what* to check |
| `frontend-ui-architecture` | The same question for `client/` | Sibling skill; shares the "contracts come from `@devdigest/shared`" rule |

## Files (progressive disclosure)

```
onion-architecture/
├── SKILL.md                 core, always loaded on trigger: ring diagram, 7 rules, 8-step "where does it go",
│                            workflow with the check, YAGNI list, related skills
├── references/
│   ├── rings.md             ring → folder map, full import matrix, edge cases (type imports, pure code in
│   │                        adapters/, mixed platform/, shims, tests)
│   ├── fastify.md           presentation ring: the 4-step route, errors via AppError, encapsulation, SSE
│   ├── drizzle.md           persistence adapter: repository rules, workspace scoping, row → DTO mapping,
│   │                        transactions, cross-module data, migrations, testing
│   ├── zod-boundaries.md    contracts vs boundary parsing, entry-point table, parse-don't-validate rules
│   ├── ports-adapters.md    ports, adapters, container as composition root, testing per ring
│   ├── playbooks.md         new module / endpoint / integration, fixing a baseline violation, PR checklist
│   └── sources.md           links (same as the Sources section below, without annotations)
├── scripts/
│   ├── onion.depcruise.cjs  dependency-cruiser rules (8 forbidden + circular warning)
│   └── check.sh             runs the rules from server/; --all shows baseline; --baseline rewrites it
└── README.md                this file, for humans; not loaded by the agent
```

The agent reads `SKILL.md` first and opens a reference file only when the task needs it.
The baseline of existing violations lives outside the skill, in `server/.onion-known-violations.json`.

## Enforcement

```bash
.claude/skills/onion-architecture/scripts/check.sh            # fails on NEW violations only
.claude/skills/onion-architecture/scripts/check.sh --all      # everything, incl. baseline
.claude/skills/onion-architecture/scripts/check.sh --baseline # only after a cleanup that REMOVES violations
```

Rules: `domain-is-pure`, `domain-no-node-io`, `application-no-infra`, `routes-go-through-service`,
`repository-no-presentation`, `no-cross-module-internals`, `adapters-no-modules`,
`platform-no-modules`, plus a `no-circular` warning.

Baseline at creation (2026-11-28): 33 known violations (28 errors, 5 warnings):
- routes using Drizzle or `db/` directly: `pulls`, `polling`, `settings`, `workspace`;
- services and helpers importing `db/` or concrete adapters: `reviews/{service,run-executor,diff-loader}`,
  `repo-intel/{service,pipeline/*}`, `settings/feature-models`, `repos/helpers`;
- `reviewer-core` importing `openai` (`llm/openrouter.ts`, `llm/structured.ts`);
- adapters importing `repo-intel/constants`, and `repos/service` → `repo-intel/constants`;
- circular dependencies in `repo-intel` and `agents/helpers`.

## Design decisions

- **Map rings onto the existing layout.** `modules/<m>/{routes,service,repository}` + `adapters/` +
  `vendor/shared` already form an onion. Renaming folders to `domain/ application/ infrastructure/`
  would churn every import without adding protection.
- **Enforce, but only new code.** A dependency-cruiser baseline (`--ignore-known`) makes new
  violations fail while old ones are listed and fixed deliberately, not as a side effect of an
  unrelated task. dependency-cruiser was already a server dependency (used by `adapters/depgraph`),
  so the check adds no new package.
- **The check lives in the skill, the baseline lives in `server/`.** The rules are part of the skill's
  contract; the baseline is project state and changes with the code.
- **No DI framework.** `platform/container.ts` (lazy getters + `overrides` for tests) already is the
  composition root; `@fastify/awilix` was considered and rejected.
- **No generic BaseRepository, Unit of Work or entity classes.** Zod contracts are the domain model.
  Transactions stay inside a single repository method.
- **Services build their own repository** from `container.db` (existing convention) and reach
  everything else through `container.*`. A repository interface is added only when a second
  implementation or a fake actually needs it.
- **`platform/` is treated as mixed.** Services may use its pure parts (errors, resilience, prompts,
  types) but not concrete infra imported directly.
- **No evals**, like the other local skills; verified by running the check against the codebase and
  probing that a new violation fails. Add `evals/` later if the skill starts misfiring.

## Sources

Collected during research on 2026-11-28.
`P` = primary (official docs / the author of the approach), `S` = secondary.
Links marked † were added from prior knowledge rather than from the research searches; they point to
well-known canonical pages, but re-check them if one moves.

### Onion and related architectures
- P — [Jeffrey Palermo: The Onion Architecture, part 1](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/) (the original, 2008: interfaces as behaviour contracts, infrastructure pushed outward)
- P — [Jeffrey Palermo: The Onion Architecture, part 2](https://jeffreypalermo.com/2008/07/the-onion-architecture-part-2/)
- P — [Jeffrey Palermo: Onion Architecture, part 4: After Four Years](https://jeffreypalermo.com/tag/onion-architecture)
- P — [Robert C. Martin: The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) †
- P — [Alistair Cockburn: Hexagonal Architecture (Ports & Adapters)](https://alistair.cockburn.us/hexagonal-architecture/) †
- P — [Herberto Graça: Explicit Architecture (DDD + Hexagonal + Onion + Clean + CQRS)](https://herbertograca.com/2017/11/16/explicit-architecture-01-ddd-hexagonal-onion-clean-cqrs-how-i-put-it-all-together/) †
- S — [Herberto Graça: Onion Architecture](https://herbertograca.com/2017/09/21/onion-architecture/)
- S — [Allegro Tech: Onion Architecture](https://blog.allegro.tech/2023/02/onion-architecture.html)
- S — [NDepend: Onion Architecture layers](https://blog.ndepend.com/onion-architecture-layers/)
- S — [Sairyss: Domain-Driven Hexagon (TypeScript reference)](https://github.com/Sairyss/domain-driven-hexagon) †

### Fastify
- P — [Fastify: Encapsulation](https://fastify.dev/docs/latest/Reference/Encapsulation/) †
- P — [Fastify: Type Providers](https://fastify.dev/docs/latest/Reference/Type-Providers/) †
- P — [Fastify 5 TypeScript reference](https://unpkg.com/fastify@5.12.8/docs/Reference/TypeScript.md)
- P — [mcollina: fastify-best-practices, plugins](https://tessl.io/registry/mcollina/fastify-best-practices/files/rules/plugins.md)
- P — [`@fastify/awilix`](https://www.npmjs.com/package/@fastify/awilix) (considered, not used)
- S — [Snyk: Fastify plugins (plugin system as lightweight DI)](https://snyk.io/blog/fastify-plugins-for-backend-node-js-api/)
- S — [fastify-clean-architecture (example repo)](https://github.com/revell29/fastify-clean-architecture)

### Drizzle and the Repository pattern
- P — [Martin Fowler: Repository (PoEAA)](https://martinfowler.com/eaaCatalog/repository.html) †
- P — [Drizzle: Transactions](https://orm.drizzle.team/docs/transactions) †
- P — [Cosmic Python, ch. 2: Repository pattern](https://github.com/cosmicpython/book/blob/667b2fd80e09251871dc4e20e645eae3ecb42442/chapter_02_repository.asciidoc)
- S — [Three Dots Labs: Repository Pattern](https://academy.threedots.tech/knowledge/repository-pattern/)
- S — [Repository pattern in NestJS with Drizzle ORM](https://medium.com/@vimulatus/repository-pattern-in-nest-js-with-drizzle-orm-e848aa75ecae)

### Zod and boundaries
- P — [Alexis King: Parse, don't validate](https://lexi-lambda.github.io/blog/2019/11/05/parse-don-t-validate/) †
- S — [Validation at the Boundary (TypeScript patterns)](https://jagreehal.github.io/jagreehal-typescript-patterns/patterns/validation)
- S — [You may need an anti-corruption layer](https://dev.to/jesterxl/you-may-need-an-anti-corruption-layer-52pm)

### Enforcing boundaries
- P — [dependency-cruiser: rules reference](https://raw.githubusercontent.com/sverweij/dependency-cruiser/HEAD/doc/rules-reference.md)
- S — [Validate dependencies according to Clean Architecture](https://medium.com/better-programming/validate-dependencies-according-to-clean-architecture-743077ea084c)
- S — [Avoid cross-module dependencies with dependency-cruiser](https://dev.to/jacobandrewsky/avoid-cross-module-dependencies-with-dependency-cruiser-3b0b)
- S — [fresh-onion: enforce Clean Architecture in TS projects](https://dev.to/remojansen/enforce-clean-architecture-in-your-typescript-projects-with-fresh-onion-45pi)
- S — [ArchUnitTS](https://github.com/LukasNiessen/ArchUnitTS)

### Grounded in this repo
- `server/AGENTS.md` (map, conventions, gotchas), `server/INSIGHTS.md`, `server/src/platform/container.ts`
  (composition root), `server/src/vendor/shared/adapters.ts` (ports), `server/src/modules/agents/*`
  (reference module for routes → service → repository).

## Changelog

- **1.0.0** (2026-11-28): first version. SKILL.md core, six reference files, dependency-cruiser
  rules + `check.sh` with a 33-violation baseline in `server/.onion-known-violations.json`, and this
  README with scope, related skills, enforcement and all research sources.
