# Onboarding Tour (client)

UI for the generated onboarding tour. Server behaviour (pipeline, caps, security filters):
[../../server/docs/onboarding.md](../../server/docs/onboarding.md). Route/endpoint map:
[../README.md](../README.md).

| Surface | Code | Role |
|---|---|---|
| Tour page `/repos/:repoId/onboarding` | `src/app/repos/[repoId]/onboarding/_components/OnboardingView/` | loading, error, empty (Generate), no-checkout and tour states |
| Header | `.../TourHeader/` | heading, meta line, status lines, out-of-date note, Regenerate, Share link |
| Table of contents | `.../TourToc/` | scrolls to the section cards |
| Section card | `.../SectionCard/` (`CommandList`, `FileList`, `ReadingPath`) | collapsible card per section kind |
| "Start here" call-out | `src/app/repos/[repoId]/pulls/_components/StartHereCallout/` | pointer on the PR list |
| Nav entry | `src/vendor/ui/nav.ts` ("Onboarding Tour", between PRs and Context) | sidebar link |

- Data: `useOnboarding(repoId)` (GET; a `404` becomes `null`, not an error, no retry) and
  `useGenerateOnboarding(repoId)` (POST, result written to the query cache) in `src/lib/hooks/onboarding.ts`.
- **States.** No tour yet: empty state with a Generate button. Repo without a checkout (`clone_path` null, or a
  POST answered 409 `no_checkout` because the clone directory is gone): "no checkout" empty
  state, Generate and Regenerate disabled (a stored tour still shows, with a note).
- **Status lines** (`OnboardingView/helpers.ts` `statusLine`): a partial index shows indexed/skipped counts; a
  skeleton tour shows the reason text for `index_unavailable`, `no_api_key` or `llm_failed`. An
  out-of-date note appears when the tour's `index_sha` differs from the repo's current index sha.
- **Section cards.** A section with `unavailable` shows the "index unavailable" text instead of content. The
  reading path adds a "hotness unavailable" note when `hotness_available` is false. The architecture diagram
  renders through `MermaidDiagram`.
- **Links.** Bodies render through the kit `Markdown`. Relative link targets are rewritten to GitHub blob URLs
  at the tour's `index_sha` (`HEAD` when null), and only URLs of that repo's blob path are rendered as anchors
  (`SectionCard/helpers.ts` `linkifyBody`, `isRepoBlobLink`).
- **"Start here" call-out.** `StartHereCallout` (rendered by `PullsView`) shows one line linking to the tour
  only while the active repo has a `clone_path` and `useOnboarding` returned `null` (no tour yet).
- Strings: `messages/en/onboarding.json`, `messages/en/prReview.json` (`startHere`).
