# Smart Diff demo (do not merge)

This folder exists only to showcase the Smart Diff view on the
**Files changed** tab. It has a few files in every role group:

| Role | Files |
|---|---|
| core | `src/payments/charge.ts`, `src/users/list-users.ts`, `src/utils/slugify.ts` |
| tests | `src/**/*.test.ts` |
| wiring | `app.config.ts`, `docker-compose.demo.yml`, `src/index.ts` |
| docs | `README.md`, `docs/payments.md`, `CHANGELOG.md` |
| boilerplate | `package-lock.json`, `src/api.generated.ts`, `src/__snapshots__/*.snap` |

Most files contain deliberate problems so the review agents have something to
find. One file per group (`slugify.ts`, `slugify.test.ts`, `src/index.ts`, this
README, `src/api.generated.ts`) is intentionally clean.
