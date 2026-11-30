# План покращень фронтенду (`client/`)

Дата: 2026-11-28. Перевірено за скілами `frontend-ui-architecture`, `react-best-practices`,
`next-best-practices` (+ `react-testing-library` для покриття тестами).
Обсяг: `client/src` — 178 файлів, ~7.8k рядків. Шляхи нижче — відносно `client/src/`.

**Загальний висновок:** база здорова. Порушень меж шарів немає: жодного `fetch`/`api` у компонентах,
жодних імпортів `components → app` чи `lib → components`, жодних імпортів між маршрутами,
runtime-імпортів із `@devdigest/shared` теж немає. Проблеми локальні: кілька «товстих» сторінок,
один антипатерн синхронізації стану через ефект, ключі запитів, розкидані по коду, мертвий код,
відсутні `error`/`not-found` межі та частина рядків поза i18n.
Критичних багів не знайдено; P1 — один пункт.

## Статус виконання (2026-11-28)

| # | Пункт | Статус |
|---|---|---|
| 1 | Ключі запитів | ✅ `lib/hooks/keys.ts` + `useInvalidatePrRuns`; у компонентах немає `queryKey` |
| 2 | Товсті сторінки | ✅ усі 7 маршрутів — тонкий серверний `page.tsx` → `*View` (`PrDetailView`, `PullsView`, `AgentEditorView` + `AgentsSidebar`, `HomeView`); `usePrIdByNumber` у `lib/hooks` |
| 3 | RunHistory | ✅ `index.ts`, `helpers.ts` (+тест), `styles.ts`, `_components/RunRow`, `_components/CommitRow` |
| 4 | Дубль `PROVIDER_OPTIONS` | ✅ → `app/agents/constants.ts` (спільний для дерева `/agents`) |
| 5 | Мертвий код | ⏸ чекає рішення: `mermaid-diagram`, `showcase` |
| 6 | error / not-found | ✅ `app/error.tsx`, `app/not-found.tsx`, `app/global-error.tsx` |
| 7 | Метадані | ✅ title на кожному маршруті, `PR #N · DevDigest` через `generateMetadata` |
| 8 | i18n | ✅ agent editor, AddRepoView (`addRepo.json`), OverviewTab, Home (`home.json`), PR detail |
| 9 | Inline-стилі | ◐ зроблено у файлах, яких торкались; лишились `ReviewRunAccordion` (11), `PromptModalBody` (7), `FindingsSection` (7), `PrDetailHeader` (4), `FindingsTab` (4) |
| 10 | Глибокі імпорти | ✅ 21 файл → `@/…` (тести не чіпали) |
| 11 | `key={index}` | ✅ `DiffViewer` → `key={f.path}`; решта — статичні списки |
| 12 | Ефекти | ✅ `ConfigTab` → `key={agent.id}`; ✅ **баг** `RunStatus.onDone` викликався на кожен ре-рендер — виправлено + тест; `ReviewRunAccordion` лишили (ефект з `targetNonce` — легітимна реакція на навігацію) |
| 13 | Тести | ◐ +11 тестів (helpers списку PR, RunHistory, RunStatus, ConfigTab); компоненти без тестів — як і були |

Перевірка: `pnpm typecheck` ✅, `pnpm test` 16 файлів / 62 тести ✅ (було 14 / 51),
e2e 7/7 ✅ (до і після), `next build` ✅, заголовки сторінок і 404 перевірені на зібраному застосунку.

Пріоритети: **P1** — ризик багу або неузгоджених даних; **P2** — архітектура/підтримуваність;
**P3** — гігієна. Зусилля: S (< 1 год), M (пів дня), L (день+).

---

## P1 — виправити насамперед

### 1. Ключі запитів поза `lib/hooks` + без фабрики ключів — M
- `app/repos/[repoId]/pulls/[number]/page.tsx:52,57` руками інвалідує `["pr-active-runs", prId]` і
  `["pr-runs", prId]`. Перейменування ключа в `lib/hooks/reviews.ts` мовчки зламає оновлення.
- Усередині `lib/hooks/*` ті самі ключі повторюються рядковими літералами (`["reviews"` ×5,
  `["repos"` ×4, `["agents"` ×4 …).
- Скіл: frontend-ui-architecture, принцип 4 («query keys stay next to their query»);
  TkDodo «Effective React Query Keys».
- Що зробити: в кожному `lib/hooks/<domain>.ts` — об'єкт-фабрика ключів (`reviewKeys.runs(prId)`),
  і хук `useInvalidatePrRuns(prId)` (або повертати `invalidate` з наявного хука); у `page.tsx` —
  жодних `queryKey`.

## P2 — архітектура і структура

### 2. Товсті `page.tsx` — M/L
| Сторінка | Рядків | Що винести |
|---|---|---|
| `app/repos/[repoId]/pulls/[number]/page.tsx` | 185 | оркестрацію run-ів (active runs, history, cancel, delete, invalidate) → хук `usePrRunsController(prId)` у `lib/hooks/reviews.ts` або `_components/.../hooks`; резолв `number → prId` → хук `usePrIdByNumber` |
| `app/repos/[repoId]/pulls/page.tsx` | 135 | фільтр/пошук/сортування (рядки 49–60) → чисті функції в уже наявний `pulls/helpers.ts` + тест; `OPEN_STATUSES` (рядок 25) → `pulls/constants.ts` |
| `app/agents/[id]/page.tsx` | 124 | ліва колонка зі списком агентів і заголовком → `_components/AgentsSidebar/`; 13 inline-стилів → `styles.ts` |
- Скіл: frontend-ui-architecture → «Thin page.tsx»; react-best-practices → «Business logic in
  hooks/helpers, NOT in component bodies».
- Зразок уже є в репо: `app/agents/page.tsx` і `app/settings/[section]/page.tsx` (7 рядків, лише
  рендерять `*View`). Варто привести три сторінки вище до того самого шаблону:
  `page.tsx` → `_components/<Route>View/`.

### 3. `RunHistory` — S/M
`app/repos/[repoId]/pulls/[number]/_components/RunHistory/RunHistory.tsx` (238 рядків):
- немає `index.ts` — єдина папка компонента без публічної поверхні;
- чисті функції `outcomeOf`, `tsOf` (рядки 24, 83) живуть у файлі компонента → `helpers.ts` + тест;
- 14 inline `style={{…}}` → `styles.ts`;
- рендер елемента списку (рядок 122+) → `_components/RunHistoryItem/`.

### 4. Дубльовані константи між маршрутами — S
`PROVIDER_OPTIONS` визначено двічі: `app/agents/[id]/.../ConfigTab/constants.ts:4` і
`app/agents/_components/AgentsListView/_components/CreateAgentModal/constants.ts:8`.
Два маршрути = другий споживач → підняти в `lib/` (поруч з `model-label.ts`, напр. `lib/providers.ts`)
або вивести з типу `Provider` у `@devdigest/shared`.
- Скіл: frontend-ui-architecture → promotion ladder.

### 5. Мертвий / неприв'язаний код у `src/components` — S
- `components/mermaid-diagram/` — **0 імпортів** у застосунку.
- `components/showcase/` — коментар каже «Used by the /showcase route», але маршруту `/showcase`
  немає; використовується лише в `test/smoke.test.tsx`.
- Рішення (за тобою): видалити `mermaid-diagram`, або лишити з позначкою «для майбутньої фічі»;
  `showcase` — або відновити `app/showcase/page.tsx` (dev-only), або перенести в `src/test/`.
- `components/diff-viewer/` використовується тільки одним маршрутом — формально це порушення
  принципу 2, але компонент доменно-нейтральний і великий; **лишити як є**, лише зафіксувати.

### 6. Межі помилок і 404 в App Router — M
Є тільки `app/layout.tsx`; немає `error.tsx`, `global-error.tsx`, `not-found.tsx`, `loading.tsx`.
Зараз непередбачена помилка рендеру кладе весь екран без можливості відновитися.
- Скіл: next-best-practices → error-handling.md; react-best-practices → Error Boundaries.
- Що зробити: `app/error.tsx` (client, з `ErrorState` з `@devdigest/ui` і кнопкою `reset`),
  `app/global-error.tsx`, `app/not-found.tsx` (можна перевикористати `components/repo-not-found`
  як зразок). `loading.tsx` не потрібен, поки сторінки клієнтські й мають власні скелетони.

### 7. Метадані сторінок — S
Усі `page.tsx` з логікою — client components, тож `metadata`/`generateMetadata` в них неможливі;
title один на весь застосунок (`layout.tsx:9`). Перехід на шаблон «серверний `page.tsx` →
клієнтський `*View`» (пункт 2) дозволяє додати `export const metadata` на кожен маршрут
(`"Pull requests · DevDigest"` тощо).
- Скіл: next-best-practices → metadata.md, rsc-boundaries.md.

## P3 — гігієна

### 8. Рядки поза i18n — S/M
Хардкод у `app/agents/[id]/page.tsx` (`"Skills Lab"`, `"Agents"`, `"Create from scratch"`),
`app/onboarding/_components/AddRepoView/AddRepoView.tsx` (`"Add a repository"`, `label="Close"`),
`app/repos/[repoId]/pulls/[number]/_components/OverviewTab/OverviewTab.tsx` (`"Description"`).
→ `messages/en/agents.json`, `onboarding.json`, `prReview.json`. `Showcase` — свідомо без i18n, ок.

### 9. Inline-стилі → `styles.ts` — M
Найбільше: `AddRepoView` (16), `RunHistory` (14), `agents/[id]/page.tsx` (13),
`ReviewRunAccordion` (11), `PromptModalBody` (7), `FindingsSection` (7).
Будинкова конвенція — `styles.ts` з `s`; робити разом із пунктами 2–3, не окремим PR.

### 10. Глибокі відносні імпорти — S (механічно)
25 файлів з `../../../../`+ (напр. `ConfigTab.tsx:7` — 7 рівнів). Codemod на `@/lib/...`,
`@/components/...`. Окремим PR без змін логіки.

### 11. `key={index}` у змінюваних списках — S
- `components/diff-viewer/DiffViewer/DiffViewer.tsx:28` — `FileCard key={i}` → ключ за шляхом файлу.
- `TraceBody.tsx:102` (`ToolCallRow key={i}`) — у контракті `ToolCall` немає id, а трейс не
  змінюється після запису, тож індекс тут прийнятний.
- Скелетони (`pulls/page.tsx:110`) і рядки тексту в `PromptModalBody` — статичні, ок.

### 12. Ефекти, що варто переглянути — S
- `ConfigTab.tsx:29` — 9 `useState` + ефект на `[agent.id]` (з `eslint-disable`), що скидає форму
  при переході на іншого агента. Працює, але один кадр показує значення попереднього агента.
  Ідіоматично: `<ConfigTab key={agent.id} agent={agent} />` в `AgentEditor.tsx:23`, стан
  ініціалізувати з props, ефект прибрати; 9 `useState` → один `useState<FormDraft>`/`useReducer`.
- `ReviewRunAccordion.tsx:47` — ефект з `eslint-disable exhaustive-deps`; `setOpen(true)` за
  `targetRunId` — похідний стан. Відкритість можна обчислити (`open || run_id === targetRunId`),
  в ефекті лишити тільки `scrollIntoView` (це справді зовнішня система).
- `RunStatus.tsx:23` — «колбек при переході running → done» через ефект + ref. Краще віддати це
  хуку в `lib/hooks/reviews.ts` (подія кінця run-у там уже відома).
- Ок як є: обробники клавіатури (`FindingsPanel`, `AddRepoView`, `useGlobalShortcuts`),
  `localStorage` у `repo-context`, редірект у `app/page.tsx`.

### 13. Покриття тестами — M
Без тестів: `PRRow`, `FilterBar`, `PrDetailHeader`, `FindingsTab`, `OverviewTab`, `DiffTab`,
`ReviewRunAccordion`, `ConfigTab`, `CreateAgentModal`, `AddRepoView`, `SettingsModels`,
`app-shell`, `diff-viewer`; **жодного** `helpers.test.ts`. Пріоритет — чисті helpers, які
з'являться після пунктів 2–3 (фільтр PR-ів, `outcomeOf`), і `ConfigTab` (пункт 12).

---

## Розбіжності між скілами (варто виправити в самих скілах)

`react-best-practices` містить загальні правила, що **не відповідають цьому репо**:
Tailwind-утиліти замість `style` (тут конвенція — `styles.ts`), `useApiQuery`/`useApiMutation`
(тут — `lib/hooks` на TanStack Query), Axios, Vite `manualChunks`, «shared utilities go in `utils/`»
(тут — `src/lib/<name>.ts`). Під час аналізу ці пункти пропущено. Пропоную або додати в
`react-best-practices` примітку «у DevDigest перевага за `frontend-ui-architecture`», або
прибрати ці пункти з локальної копії.

## Порядок виконання (окремі PR)

1. P1-1 фабрики ключів + хуки інвалідації.
2. P2-6 `error.tsx` / `global-error.tsx` / `not-found.tsx`.
3. P2-2 + P2-3 + P3-8 + P3-9 — посторінково (PR detail → pulls list → agent editor), кожна
   сторінка окремим PR, разом із тестами helpers (P3-13).
4. P2-4, P2-5, P3-11, P3-12 — дрібні.
5. P3-10 codemod імпортів — останнім, щоб не конфліктувати з рештою.
6. P2-7 метадані — після переходу сторінок на шаблон `page → *View`.
