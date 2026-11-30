---
name: semver-discipline
description: Check that the version bump in the PR matches its API changes - a breaking change needs a MAJOR bump (or a new API version), additive changes MINOR, fixes PATCH.
type: convention
---

Rules (Semantic Versioning 2.0.0, applied to the public API of this package/service):
- MAJOR (X.0.0): any backwards-incompatible change to the public contract
  (see `breaking-change` and `response-schema`).
- MINOR (x.Y.0): backwards-compatible new functionality, or a deprecation.
- PATCH (x.y.Z): backwards-compatible bug fixes only.
- 0.y.z: anything may change, but by convention a breaking change bumps the MINOR
  (0.3.x → 0.4.0), never the PATCH.
- For HTTP APIs versioned in the URL or a header (`/v1/...`, `Api-Version`), a
  breaking change goes to a NEW version (`/v2`) while the old one keeps working;
  changing `/v1` in place is a break regardless of the package version.

Where to look in the diff: `package.json` `version`, OpenAPI `info.version`,
`CHANGELOG.md`, release notes, versioned route prefixes, commit/PR title
(Conventional Commits: `feat!:` or a `BREAKING CHANGE:` footer means MAJOR).

Report a finding when:
1. The diff contains a breaking change but the version bump is MINOR, PATCH, or
   missing (high). Cite the file:line of the breaking change AND of the version.
2. A breaking change is made inside an existing URL/header API version instead of a
   new one (high).
3. The CHANGELOG or release notes do not list the breaking change and the migration
   step for clients (medium).
4. A `feat!` / `BREAKING CHANGE` is declared but the version is not MAJOR, or the
   reverse: MAJOR bump with no breaking change listed (low — over-bumping costs
   clients a pointless upgrade review).
5. A pre-release or build tag is used to hide a break in a stable line
   (`2.4.1-fix` that removes a field).

If the repo does not version this API at all (no version field, no changelog,
internal-only service), do not invent a policy: report at most one low finding
saying the break is unversioned.

Example — BAD (report it):
```diff
 // package.json
-  "version": "2.3.1",
+  "version": "2.3.2",
 // src/routes/users.ts
-  app.get('/v1/users/:id', getUser)
+  app.get('/v1/users/:userId/profile', getUser)
```
A route was removed (breaking) under a PATCH bump and inside `/v1`.

Example — GOOD:
```diff
-  "version": "2.3.1",
+  "version": "3.0.0",
 // CHANGELOG.md
+## 3.0.0
+### BREAKING
+- `GET /v1/users/:id` removed. Use `GET /v2/users/:userId/profile`.
```
