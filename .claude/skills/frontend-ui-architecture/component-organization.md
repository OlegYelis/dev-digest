# Component organization

The organizational angle: how a component is cut into files and which layer owns which logic.
For how to write the hooks and components themselves, see `react-best-practices`.

## Contents
- [Single responsibility as the splitting rule](#single-responsibility)
- [What goes where inside a component](#what-goes-where)
- [Composition over configuration](#composition)
- [Extracting hooks](#extracting-hooks)
- [Business-logic layers](#business-logic-layers)
- [Splitting a fat component — walkthrough](#walkthrough)
- [Worked placement decisions](#worked-placement-decisions)
- [Known deviations](#known-deviations)

## Single responsibility

Split when a file has more than one reason to change, not when it crosses a line count. Signals:

- Functions in the component body that don't use props or state → `helpers.ts`.
- Literals with meaning (`0.65`, `"CRITICAL"`, column widths, poll intervals) → `constants.ts`.
- Big or repeated `style={{…}}` blocks → `styles.ts`.
- A block of state + effects serving one sub-feature (polling, shortcuts, filters) → a hook, or a
  child component that owns that state.
- A visually distinct region with its own inputs (header, toolbar, row, drawer section) → a child
  in `_components/`.
- A `switch`/ternary over tabs or modes rendering large branches → one child per branch; the
  parent only picks.

## What goes where

| The code is… | File |
|---|---|
| JSX + event wiring | `<Name>.tsx` |
| Named value, threshold, map, option list | `constants.ts` |
| Pure function: filter, sort, derive, format, map domain → view data | `helpers.ts` |
| Style objects | `styles.ts` (`s`) |
| Non-trivial `useState`/`useEffect`/`useMemo` logic, or shared by 2+ children | `hooks/use<Thing>.ts` |
| Child rendered only by this component | `_components/<Child>/` |
| Fetching, mutations, query keys, polling | `src/lib/hooks/<domain>.ts` — never in the folder |
| User-visible text | `messages/en/<area>.json` |

## Composition

- Prefer children and small focused props over boolean flags that switch layouts
  (`<Panel toolbar={<FindingsToolbar …/>}>` over `<Panel showToolbar showFilters compact>`).
- A parent that only chooses between children is a good parent: it holds the state that decides,
  the children render.
- Children receive data and callbacks; they don't reach into the parent's internals or import
  the parent's hooks. Shared values flow down as props or come from the parent's `constants.ts`
  / `styles.ts` (`import { s } from "../../styles"` is fine for private children).
- Don't introduce container/presentational pairs just for the pattern — a custom hook gives the
  same separation without an extra component.

## Extracting hooks

Extract a hook when stateful logic has a name of its own ("selected finding with keyboard
navigation", "filters synced to the URL") or is shared by siblings.

| Hook is about… | Lives in |
|---|---|
| server data (fetch, mutate, poll, invalidate) | `src/lib/hooks/<domain>.ts` |
| UI behaviour of one component | `<Component>/hooks/use<Thing>.ts` |
| UI behaviour shared by 2+ routes | the shared component's `hooks/` or `src/lib/` |
| app-wide context (theme, toast, active repo) | `src/lib/<name>.tsx` provider + hook |

A hook returns what the component needs to render and handlers to call — not raw setters plus
instructions. Data derivations a hook does are still pure helpers it calls, so they stay testable.

## Business-logic layers

From most to least authoritative:

1. **Server (Fastify, `server/`)** — source of truth for business rules: what counts as a finding,
   costs, permissions, review outcomes. If a rule decides *data*, it belongs there.
2. **`src/lib/hooks`** — server state on the client: fetching, caching, invalidation, polling.
   No UI decisions.
3. **Helpers** (component, route or `src/lib`) — pure client-side domain logic: derive view data
   from contract types. Deterministic, unit-tested.
4. **Components** — compose hooks and helpers, own UI-only state (open, selected, hovered),
   render. The body should read like a description of the screen.

When the client must mirror a server rule (e.g. "latest review per agent" so counts match the
server's `findings_by_severity`), keep it in **one** helper, name it after the rule, and comment
which server code it mirrors. Two client copies of a rule is how numbers start to disagree.

UI state that should survive reload or be shareable (tab, filters) lives in URL search params,
read in `page.tsx` and passed down (`?tab=` on the PR detail page).

## Walkthrough

Before: a 400-line `RunsPanel.tsx` with an inline `fetch`, a sort comparator, a severity color
map, a 30-line style block, a polling `useEffect`, and three tab branches in one return.

After:

```
_components/RunsPanel/
├── RunsPanel.tsx          ~80 lines: hooks + choose tab + compose children
├── index.ts
├── constants.ts           SEV_COLOR, TABS
├── helpers.ts             sortRuns(), groupBySeverity()     ← pure, tested
├── styles.ts              s = { … }
├── RunsPanel.test.tsx
└── _components/
    ├── RunsToolbar/
    ├── RunsTimeline/
    └── RunsTable/
```

plus `lib/hooks/reviews.ts › usePrRuns(prId)` with `refetchInterval` replacing the inline fetch and
polling effect — React Query owns polling.

Order — each step a behaviour-preserving diff with green tests:
1. helpers + constants (add tests for helpers);
2. styles;
3. one child per tab/region;
4. move fetching and polling into the `lib/hooks` hook.

## Worked placement decisions

- **"Copy link to finding" button on FindingCard.** URL building → a function in
  `lib/github-urls.ts` (the one place that builds github.com links). Button + handler stay in
  `FindingCard.tsx`; label in `messages/en/prReview.json`; "Copied" via `lib/toast`.
- **FindingsPanel and the PR list both need "findings of the latest review per agent".** One
  helper used by both routes: `components/findings-summary/helpers.ts › latestAgentFindings`,
  exported through its `index.ts`.
- **Delete a run.** `lib/hooks/reviews.ts › useDeleteRun(prId)`: `useMutation` calling `api.del`,
  invalidating `["pr-runs", prId]` and `["reviews", prId]` in `onSuccess`. The component calls
  `deleteRun.mutate(id)`.
- **A threshold FindingsPanel uses.** `FindingsPanel/constants.ts › LOW_CONFIDENCE_THRESHOLD`. If
  the PR list later needs it, promote it.
- **A helper only ConfigTab uses.** `app/agents/[id]/_components/AgentEditor/_components/ConfigTab/helpers.ts`
  — not `lib/`, not `AgentEditor/helpers.ts`.

## Known deviations

Exist today; don't copy into new code, don't refactor as a side effect of unrelated work —
mention them if they get in the way:

- fat `page.tsx` files orchestrating many hooks and repeating query-key literals for invalidation
  (`app/repos/[repoId]/pulls/[number]/page.tsx`);
- deep relative imports instead of `@/lib/...`.
