# Development Plan: Prior PRs touching these files (блок історії PR)

Дата: 2026-12-13. Редакція 1. Статус: **затверджено 2026-12-13**, рішення H1–H10 прийнято за рекомендаціями.
Джерела: критерій P3 milestone Blast Radius, мокап (`prior-prs/mockup-history.jsx`, скріншот `prior-prs/prior-prs.png`), план агента `planner`.
Пакети: `server`, `client`. MCP не чіпаємо (H6). Референс щодо структури і конвенцій: `docs/plans/blast-radius.md`, `server/src/modules/blast/`.

![prior PRs](prior-prs/prior-prs.png)

> Вимога (P3): «Блок «Prior PRs touching these files»: попередні PR, які міняли ті самі файли. Zod-схема PrHistory для нього вже є в brief.ts, а даних під неї в стартері немає — їх доведеться дістати з GitHub самостійно.»

## Ціль

У правій клітинці вкладки Overview, під вмістом Blast radius і після розділювача, показати акордеон «Prior PRs touching these files» точно як у мокапі:
- **заголовок:** іконка History, назва, бейдж із кількістю, chevron; за замовчуванням згорнутий;
- **рядки:** крапка таймлайна, `#N`, заголовок, аватар + автор · дата злиття, нотатка.

Дані дає новий ендпоінт `GET /pulls/:id/history`. Він повертає наявний контракт `PrHistory`, заповнений змердженими PR з GitHub, які змінювали ті самі файли.

## Не робимо

- MCP-інструмент (H6).
- Композицію `PrBrief` і збереження в `pr_brief`. Це M5.
- `notes`, згенеровані LLM (H5).
- Серверний кеш, таблицю в БД, міграції (H3).
- Посилання на `#N`, показ кількості перетинів, будь-які додаткові контроли (H10; «follow design strictly»).
- e2e.
- Фолбек на `repos.default_branch`, якщо базової гілки PR уже немає (див. ризики).

## Рішення для власника (рекомендація стоїть першою; усі треба підтвердити)

| # | Питання | Варіанти (від найменшого) | Рекомендація |
|---|---|---|---|
| H1 | Як знайти попередні змерджені PR, що зачіпали ті самі файли | **(a) GraphQL, один запит:** `repository.object(expression: <base PR>) { … on Commit { pN: history(path: $pN, first: 10) { nodes { associatedPullRequests(first: 3) { nodes { number title mergedAt author { login } } } } } } }`. На кожен файл свій alias, шляхи передаються лише як GraphQL-змінні. **(b) REST:** `GET /commits?path=` на кожен файл, потім `GET /commits/{sha}/pulls` на кожен коміт; це до F×10 викликів. **(c) REST:** `pulls.list state=closed` (≤100), потім `listFiles` на кожен PR; до 100 викликів, і старі PR губляться. Search API за шляхом фільтрувати не вміє. | **(a).** Один виклик, приблизно 1–2 GraphQL-бали з 5000 на годину. Нових залежностей немає: `octokit` ^4.1.4 уже містить `graphql`. |
| H2 | Ліміти | — | **Файли:** топ **20** з `pr_files` за `additions+deletions` desc, при рівності за шляхом. **Коміти:** **10** на файл. **PR:** **3** асоційовані на коміт. Лишаються тільки PR з `mergedAt != null` і `number != цей PR`. Групування за номером PR, сортування `merged_at` desc, потім номер desc. Максимум **5** PR у відповіді. Значення лежать у `modules/history/constants.ts`. |
| H3 | Кеш чи збереження | (a) запит щоразу + кеш React Query на клієнті; (b) серверний in-memory кеш за `(prId, head_sha)`; (c) таблиця в БД (потрібна міграція) | **(a).** У хуку `staleTime: 5 хв` і `retry: false` (прецедент: `client/src/lib/hooks/trace.ts:18`). |
| H4 | Немає токена / офлайн | (a) сервіс кидає типізований `AppError`, а UI показує текст за `ApiError.code`; контракт не змінюється. (b) Необовʼязкове поле `unavailable` у `PrHistory` в обох копіях. (c) 200 з `[]`, що вводить в оману. | **(a).** Немає токена → `AppError('github_not_configured', …, 503)` за прецедентом `ConfigError` у `reviews/intent.ts:76-80`. Будь-яка помилка GitHub, мережі чи парсингу → `ExternalServiceError` 502. На кожен випадок свій i18n-текст. |
| H5 | Що писати в `notes` | (a) Детермінована англійська нотатка з `files_overlap`, наприклад ``Touched `src/a.ts`, `src/b.ts` and 2 more.`` (не більше 3 шляхів), без додаткових викликів. (b) Уривок опису PR: потрібен другий GraphQL-запит і рендер недовіреного markdown. (c) Текст від LLM: відкинуто, дорого і не потрібно. | **(a).** Пояснює, чому рядок у списку, і показує `files_overlap`, який інакше в дизайні не видно. Прецедент: D6 у blast. UI рендерить через `Markdown` з kit. **Компроміс:** текст збирає сервер, хоча `client/AGENTS.md` каже тримати UI-рядки в `messages/en`. Власник або приймає це, або обирає (b). |
| H6 | Чи показувати через MCP | — | Поза обсягом: не вимагається. Пізніше `get_pr_history` можна зробити копією `get-blast-radius.ts`. |
| H7 | Порожній стан, завантаження, помилка | — | Заголовок рендериться завжди і згорнутий за замовчуванням. Бейдж зʼявляється після завантаження (може бути 0). У розгорнутому вигляді: завантаження → `Skeleton`; `github_not_configured` → `brief.history.noToken`; інші помилки → `brief.history.error`; порожньо → наявний `brief.noHistory`. Помилки запитів не дають toast. |
| H8 | Розміщення і назви | — | **Сервер:** модуль `history`, `GET /pulls/:id/history`, дзеркало модуля `blast`. **Клієнт:** `BlastRadiusCard` отримує необовʼязковий слот `children`, який рендериться в кінці `Card` після розділювача. `OverviewTab` передає туди `<HistoryAccordion prId />`, тож картка нічого не знає про історію. |
| H9 | i18n-ключі | — | Додати `brief.history.{title,error,noToken}`, де title = «Prior PRs touching these files». `brief.block.history` («PR history») і `brief.overlap` лишаються без змін і не використовуються. `brief.noHistory` використовується повторно. **Відхилення:** `block.history` не беремо, бо заголовок у дизайні інший. |
| H10 | Деталі рядка | — | `#N` — звичайний текст, не посилання (як у мокапі). Дата: `merged_at.slice(0,10)` (UTC), сервер віддає повний ISO. Видалений автор (ghost) → `'unknown'`, як у `octokit.ts:54`. |

## Вимоги

| R# | Вимога | Кроки | Тести |
|---|---|---|---|
| R1 | Блок під Blast radius, після розділювача | 6, 7 | `HistoryAccordion.test`: заголовок видно; `BlastRadiusCard.test`: children рендеряться після розділювача навіть коли blast повернув 500 |
| R2 | Попередні PR, які міняли ті самі файли | 3, 4 | helpers: PR 401 зачепив два шляхи → обидва у `files_overlap`; цей PR виключено; незмерджений відкинуто; сортування за `merged_at` desc; максимум 5 |
| R3 | Дані з GitHub через GitHub-порт | 1, 2, 4 | it (a): мок `pullsTouchingPaths` викликано з `({owner,name}, base, топ-20 шляхів за churn, 10)`; unit-тест адаптера: шляхи лише у змінних |
| R4 | Відповідь відповідає `PrHistory` | 4 | it (a): `PrHistory.parse(body)` не кидає помилку; service парсить відповідь перед поверненням |
| R5 | Рядок: крапка і лінія, `#N`, заголовок, аватар + автор · дата, нотатка | 7 | після розкриття видно `#401`, заголовок, `deepak.r`, `2026-03-18` і code-span з нотатки |
| R6 | Акордеон: іконка, назва, бейдж, chevron, згорнутий за замовчуванням | 7 | бейдж `3`; рядки сховані; клік (`aria-expanded` false→true) → видно; ще клік → сховано |
| R7 | Без зайвих контролів | 7 | єдина `button` — це заголовок; у рядках немає `link` |
| R8 | Стани: порожній, завантаження, помилка, немає токена (H4, H7) | 4, 7 | it (b, c, d); картка: порожньо → `noHistory`; `github_not_configured` → noToken; 502 → error |

## Режими відмов

| FM# | Вхід | Збій | Поведінка | Тест |
|---|---|---|---|---|
| FM1 | `:id` | не uuid | 422 `validation_error` | routes-smoke |
| FM2 | `:id` | невідомий PR або PR з чужого workspace | 404 `Pull request not found` | it (e), (f) |
| FM3 | `pr_files` | порожні | 200 `{history:[]}`, GitHub не викликається, токен не потрібен | it (d) |
| FM4 | токен GitHub | відсутній | 503 `github_not_configured` → UI показує `history.noToken` | it (b); картка |
| FM5 | GitHub | 401/403/404 (поганий токен, приватний репо, rate limit), 5xx, `ENOTFOUND` (офлайн), таймаут | спершу спрацьовують `withRetry`/`withTimeout` адаптера; потім `log.warn` і `ExternalServiceError('Could not load prior PRs from GitHub')` → 502; UI показує `history.error` | it (c); картка |
| FM6 | GraphQL-відповідь | зламана або містить `errors` | адаптер парсить `data` через Zod; при невдачі кидає помилку → шлях FM5 | unit адаптера |
| FM7 | base ref | гілку видалено, `object` = null | `{}` → `history: []` | unit адаптера |
| FM8 | шлях | файлу немає в base (новий у цьому PR) | історії немає → шлях нічого не додає | helpers (шлях з `[]`) |
| FM9 | `pr_files` | більше 20 файлів | беруться 20 з найбільшим churn; про обрізання не повідомляється (ризики) | it (a): 21 файл → надіслано 20 |
| FM10 | автор PR | null (ghost) | `'unknown'` | unit адаптера |
| FM11 | заголовок PR, шляхи | текст контролює атакувальник | React екранує заголовок; notes рендеряться тільки через `Markdown` з kit (безпечні URL, зображення інертні); шляхи йдуть тільки як GraphQL-змінні | unit адаптера: у рядку запиту немає тексту шляхів |
| FM12 | клієнт | 4xx/5xx/мережа | текст усередині акордеона, без toast, без повтору (H3) | картка |

## Обмеження, які застосовано

- **Шари модуля:** `routes → service → repository (+ helpers, constants)`, реєстрація одним рядком у `modules/index.ts`. Джерела: skill `onion-architecture`, `server/AGENTS.md`.
- **Service:**
  - створює `new HistoryRepository(container.db)`;
  - GitHub бере тільки через `await container.github()`;
  - нічого не імпортує з `drizzle-orm`, `src/adapters`, `fastify` чи інших модулів;
  - кидає тільки підкласи `AppError`.
- **Логер:** service не імпортує тип логера Fastify. Він приймає структурний `{ warn(obj: object, msg: string): void }`, який передає route з `req.log` (`server/INSIGHTS.md:44`).
- **Новий зовнішній виклик іде за портом:**
  - метод додається до `GitHubClient` в **обох** копіях `vendor/shared/adapters.ts`;
  - реалізація в `adapters/github/octokit.ts`, плюс мок;
  - у тестах використовується наявний слот `overrides.github`.
- **Парсинг на межі:**
  - GraphQL `data` парситься Zod усередині адаптера;
  - відповідь парситься `PrHistory.parse` у service, як у blast.
- **Відсутність токена — не падіння:** визначається через `instanceof ConfigError`.
- **Workspace:** кожне читання з БД обмежене workspace (join `pull_requests` → `repos`, фільтр за `pull_requests.workspace_id`).
- **Шляхи від користувача:** ніколи не потрапляють у текст GraphQL-запиту, лише у змінні `$p0..$pN: String!`. Aliases генеруються за індексом.
- **Клієнт:**
  - API тільки через хук у `src/lib/hooks`, ключі тільки через `queryKeys`;
  - типи через `lib/types.ts`;
  - рядки в `messages/en/brief.json`;
  - спершу примітиви kit: `Badge`, `Avatar`, `Icon.History`/`ChevronDown`, `Markdown`, `Skeleton`;
  - у `styles.ts` типізація `as CSSProperties`.
- **Доступність не скорочуємо:** заголовок — це `<button type="button" aria-expanded>`, а не клікабельний `div`, як у мокапі.
- **Тести:**
  - тести з БД мають назву `*.it.test.ts`;
  - помилки схеми роута дають 422;
  - якщо компонент використовує `brief.*`, тести мають підключати namespace `brief`, а для картки ще й `blast`.

## Файли

| Файл | Новий/Змінений | Шар | Skills |
|---|---|---|---|
| `server/src/vendor/shared/adapters.ts` | Змінений | Domain port | onion-architecture, security, typescript-expert |
| `client/src/vendor/shared/adapters.ts` | Змінений | vendor/shared (копія) | security, typescript-expert |
| `server/src/adapters/github/octokit.ts` | Змінений | Infrastructure adapter | onion-architecture, security, typescript-expert |
| `server/src/adapters/mocks.ts` | Змінений | Infrastructure (мок) | onion-architecture, security, typescript-expert |
| `server/src/modules/history/{constants,helpers}.ts` | Нові | Domain | onion-architecture, security, typescript-expert |
| `server/src/modules/history/repository.ts` | Новий | Infrastructure | onion-architecture, drizzle-orm-patterns, security, typescript-expert |
| `server/src/modules/history/service.ts` | Новий | Application | onion-architecture, security, typescript-expert |
| `server/src/modules/history/routes.ts` | Новий | Presentation | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/src/modules/index.ts` | Змінений | registry | onion-architecture, fastify-best-practices |
| `server/test/history-helpers.test.ts`, `server/test/github-path-history.test.ts` | Нові | unit | typescript-expert |
| `server/test/pr-history.it.test.ts` | Новий | integration | typescript-expert |
| `server/test/routes-smoke.test.ts` | Змінений | unit | typescript-expert |
| `client/src/lib/types.ts`, `client/src/lib/hooks/keys.ts`, `client/src/lib/hooks/core.ts` | Змінені | lib | frontend-ui-architecture, typescript-expert |
| `…/_components/HistoryAccordion/{HistoryAccordion.tsx,index.ts,styles.ts}`, `…/HistoryAccordion/_components/HistoryRow/{HistoryRow.tsx,index.ts,styles.ts}` | Нові | route `_components` | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `…/HistoryAccordion/HistoryAccordion.test.tsx` | Новий | test | react-testing-library, typescript-expert |
| `…/BlastRadiusCard/{BlastRadiusCard.tsx,styles.ts,BlastRadiusCard.test.tsx}`, `…/OverviewTab/OverviewTab.tsx` | Змінені | route `_components` | frontend-ui-architecture, react-best-practices |
| `client/messages/en/brief.json` | Змінений | strings | — |
| `server/specs/pr-history.md`, `client/specs/pr-history.md` (нові); `server/specs/README.md`, `client/specs/README.md`, `server/README.md`, `client/README.md` | docs | — | — |

## Зміни контракту

- `PrHistory` / `PrHistoryItem` (`brief.ts`, однакові в обох копіях) використовуються **без змін**.
- У порт обох копій `vendor/shared/adapters.ts` додається однаковий блок:
  ```ts
  export interface PathPull { number: number; title: string; mergedAt: string | null; author: string }
  // у GitHubClient:
  /** Per path: PRs associated with the latest `commitsPerPath` commits touching it on `ref`. Paths absent → no key / []. */
  pullsTouchingPaths(repo: RepoRef, ref: string, paths: string[], commitsPerPath: number): Promise<Record<string, PathPull[]>>;
  ```
- Клієнтська копія `adapters.ts` уже розходиться з серверною в непов'язаних місцях (`sessionId`, `commitFiles`, `sync`, `diffNameOnly`). Додаємо лише цей блок, наявний дрейф не вирівнюємо.
- `client/src/lib/types.ts`: реекспорт `PrHistory`, `PrHistoryItem`.

## Діаграма

```mermaid
sequenceDiagram
  participant UI as HistoryAccordion (usePrHistory)
  participant R as history/routes.ts
  participant S as HistoryService
  participant Repo as HistoryRepository
  participant GH as container.github() (OctokitGitHubClient)
  UI->>R: GET /pulls/:id/history
  R->>S: get(ws, prId, req.log)
  S->>Repo: findPull(ws, prId) → {id, number, base, owner, name}
  S->>Repo: topChangedPaths(prId, 20)
  alt немає шляхів
    S-->>R: {history: []}
  else
    S->>GH: pullsTouchingPaths(repo, base, paths, 10)  (1 GraphQL-виклик)
    GH-->>S: Record<path, PathPull[]>
    S-->>R: PrHistory.parse(toPrHistory(byPath, number))
  end
  R-->>UI: PrHistory | 404 | 503 github_not_configured | 502
```

## Кроки

Порядок: специфікації → порт → адаптер → helpers → repository/service/route → хук → UI → рядки → документація.

### Крок 0 — Специфікації
- Створити `server/specs/pr-history.md` і `client/specs/pr-history.md` у форматі `*/specs/blast-radius.md`.
- Додати по рядку в обидва `specs/README.md`.
- **Готово, коли:** у специфікаціях є R1–R8, H1–H10 і FM1–FM12.

### Крок 1 — Порт і мок
- Обидва `vendor/shared/adapters.ts`: блок додається після `getFileText`.
- `server/src/adapters/mocks.ts`:
  - `MockGitHubOptions` отримує `pathPulls?: Record<string, PathPull[]> | 'error'`;
  - мок записує виклики в `pathPullCalls: {repo, ref, paths, commitsPerPath}[]`;
  - при `'error'` мок кидає помилку.
- **Готово, коли:** `pnpm typecheck` проходить у server і client.

### Крок 2 — Адаптер Octokit
- Файл `server/src/adapters/github/octokit.ts`, дві експортовані чисті функції:
  - `buildPathHistoryQuery(count)`: запит оголошує `$owner,$name,$ref,$n` і `$p0..$p{count-1}: String!`, aliases `p0..`, `associatedPullRequests(first: 3)`;
  - `parsePathHistory(data, paths)`: локальна Zod-схема; `{}` коли `repository.object` = null; `author?.login ?? 'unknown'`; **кидає помилку**, якщо форма не та.
- Метод `pullsTouchingPaths`:
  - порожні `paths` → `{}` без виклику;
  - інакше `withRetry(() => withTimeout(this.octokit.graphql(query, vars), TIMEOUT))` → `parsePathHistory`.
- **Готово, коли:** рядки шляхів є лише у `variables`, без інтерполяції в текст запиту.
- **Тести (`server/test/github-path-history.test.ts`):**
  - запит для 2 шляхів має `$p0`, `$p1` і не містить тексту шляхів;
  - parse мапить `p0`/`p1` назад на шляхи;
  - `object` = null → `{}`;
  - автор null → `'unknown'`;
  - вузол без `number` → кидає помилку;
  - шлях без вузлів історії → `[]`.

### Крок 3 — Чистий мапінг
- `modules/history/constants.ts`: `HISTORY_MAX_FILES=20`, `HISTORY_COMMITS_PER_FILE=10`, `HISTORY_MAX_PRS=5`, `NOTE_MAX_FILES=3`.
- `modules/history/helpers.ts`: `toPrHistory(byPath, selfNumber): PrHistory` і `overlapNote(files)`.
- Правила (H2, H5):
  - пропускати `mergedAt == null` і `number === selfNumber`;
  - групувати за номером;
  - `files_overlap` унікальні, у порядку шляхів;
  - сортувати `merged_at` desc, потім номер desc;
  - обрізати до `HISTORY_MAX_PRS`;
  - `merged_at` — ISO як є;
  - `notes = overlapNote(files_overlap)`, формат ``Touched `a`, `b`, `c` and N more.``
- **Готово, коли:** функції чисті, без імпортів з інших модулів; типи лише з `@devdigest/shared`.
- **Тести (`server/test/history-helpers.test.ts`):**
  - два шляхи з тим самим PR → один елемент з обома файлами;
  - цей PR виключено;
  - незмерджений відкинуто;
  - порядок за `merged_at`;
  - максимум 5;
  - шлях з `[]` ігнорується;
  - notes для 1, 3 і 5 файлів («and 2 more»);
  - порожній вхід → `{history: []}`.

### Крок 4 — Repository, service, route, реєстр
- **`repository.ts`, клас `HistoryRepository(db)`:**
  - `findPull(ws, prId)` → `{id, number, base, owner, name} | undefined`: inner join `repos` за `pull_requests.repo_id`, фільтр `pull_requests.workspace_id = ws AND id = prId`;
  - `topChangedPaths(prId, limit)` → `string[]`, порядок `additions + deletions` desc, потім `path` asc, з лімітом.
- **`service.ts`, клас `HistoryService(container)`, метод `get(ws, prId, log)`:**
  1. `findPull`; якщо PR немає, `NotFoundError('Pull request not found')`;
  2. `topChangedPaths(pr.id, HISTORY_MAX_FILES)`; порожньо → `{history: []}`;
  3. `container.github()`; на `ConfigError` кинути `new AppError('github_not_configured', 'GitHub token is not configured', 503)`;
  4. `gh.pullsTouchingPaths({owner, name}, pr.base, paths, HISTORY_COMMITS_PER_FILE)`; на будь-яку іншу помилку `log.warn({ err, prId }, 'prior PRs lookup failed')` і `ExternalServiceError('Could not load prior PRs from GitHub')`; сире повідомлення клієнту не віддається;
  5. `return PrHistory.parse(toPrHistory(byPath, pr.number))`.
- **`routes.ts`:** `GET /pulls/:id/history` з `{ schema: { params: IdParams } }`, `getContext`, `service.get(workspaceId, req.params.id, req.log)`. Повертає `Promise<PrHistory>`. Скопіювати структуру з `blast/routes.ts`.
- **`modules/index.ts`:** `import history from './history/routes.js'` і запис `history`.
- **Готово, коли:** `check.sh` не показує нових порушень, а `/pulls/:id/history` не конфліктує з наявними роутами.
- **Тести:**
  - `server/test/pr-history.it.test.ts` (Testcontainers, копія `blast-radius.it.test.ts`, `overrides.github = new MockGitHubClient({ pathPulls })`):
    - (a) PR #10, base `main`, 21 файл у `pr_files` з різним churn. Мок повертає сам PR 10, PR 7 (змерджений, 2 шляхи) і PR 8 (незмерджений). Очікуємо 200. Мок отримав `ref:'main'`, 20 шляхів без найменшого за churn і `commitsPerPath:10`. У тілі тільки PR 7 з обома файлами, `PrHistory.parse(body)` не кидає;
    - (b) без `overrides.github`, `overrides.secrets.get` повертає `undefined` → 503 `github_not_configured`;
    - (c) `pathPulls:'error'` → 502 `external_service_error`;
    - (d) PR без `pr_files` → 200 `{history:[]}`, мок не викликано;
    - (e) випадковий uuid → 404;
    - (f) PR з іншого workspace → 404.
  - `routes-smoke.test.ts`: `GET /pulls/not-a-uuid/history` → 422.

### Крок 5 — Клієнтський хук
- `lib/types.ts`: реекспорт `PrHistory`, `PrHistoryItem`.
- `lib/hooks/keys.ts`: `prHistory: (prId) => ["pr-history", prId]`.
- `lib/hooks/core.ts`: `usePrHistory(prId)` → `api.get<PrHistory>(`/pulls/${prId}/history`)` з `enabled: !!prId`, `retry: false`, `staleTime: 5 * 60_000`.
- **Готово, коли:** жоден компонент не імпортує `api`.

### Крок 6 — Слот у правій клітинці
- `BlastRadiusCard.tsx`:
  - необовʼязковий проп `children?: React.ReactNode`;
  - останнім дочірнім елементом `<Card>`, поза блоком `data &&`, рендериться `{children && <div style={s.divider}>{children}</div>}`. Тому слот видно і під час завантаження blast, і коли blast повернув помилку.
- `BlastRadiusCard/styles.ts`: `divider: { borderTop: "1px solid var(--border)", marginTop: 14, paddingTop: 14 } as CSSProperties`.
- `OverviewTab.tsx`: `<BlastRadiusCard …><HistoryAccordion prId={prId} /></BlastRadiusCard>`.
- **Готово, коли:** історія під Blast radius у тій самій картці; `IntentCard` і `PrDetailView` без змін.
- **Тест:** blast GET повертає 500, передано дочірній `<p>x</p>` → видно і текст помилки, і `x`.

### Крок 7 — UI `HistoryAccordion` / `HistoryRow`
Дизайн: `prior-prs/mockup-history.jsx` + скріншот.

- **`HistoryAccordion.tsx`:**
  - `useTranslations("brief")`, `usePrHistory(prId)`, `useState(false)`.
  - Заголовок — `<button type="button" aria-expanded={open}>` з `Icon.History` (14, muted), `t("history.title")`, бейджем `<Badge color="var(--text-secondary)">{data.history.length}</Badge>` (лише коли є `data`) і `Icon.ChevronDown` (15, при розкритті повертається на 180°). Відступи, фон і рамка як у мокапі.
  - Тіло при `open`:
    - завантаження → `Skeleton`;
    - помилка: `history.noToken`, якщо `(error as ApiError).code === "github_not_configured"`, інакше `history.error`;
    - порожньо → `noHistory`;
    - інакше `HistoryRow` на кожен елемент, з `last`.
- **`HistoryRow.tsx`:**
  - крапка таймлайна (8px), лінія, якщо рядок не останній;
  - mono accent `#{pr_number}` і заголовок (13, 600);
  - `Avatar name={author} size={15}`, далі автор · `merged_at.slice(0,10)`;
  - `<Markdown>{notes}</Markdown>` 12.5px, вторинний колір;
  - стилі з мокапу перенести в `styles.ts`.
- **Готово, коли:** збігається з `prior-prs.png`; інтерактивний лише заголовок; немає `dangerouslySetInnerHTML` і посилань.
- **Тести (`HistoryAccordion.test.tsx`, fetch-стаб як у `BlastRadiusCard.test.tsx`, QueryClient `retry:false`, повідомлення `brief`):**
  - (1) демо-дані `HISTORY`:
    - бейдж `3`, рядки сховані;
    - клік (`aria-expanded` false→true) → видно `#401`, «Introduce public API namespace», `deepak.r`, `2026-03-18` і code-текст `/api/public/*`;
    - `getAllByRole("button")` має довжину 1, `link` немає;
    - ще клік → рядки сховані;
  - (2) `{history:[]}` → бейдж `0`; розкрити → текст `noHistory`;
  - (3) 503 з `{error:{code:"github_not_configured"}}` → розкрити → текст noToken; 502 → текст error.

### Крок 8 — Рядки
- `client/messages/en/brief.json`: додати `"history": { "title": "Prior PRs touching these files", "error": "Could not load prior PRs from GitHub.", "noToken": "Add a GitHub token in Settings to see prior PRs." }`. Наявні ключі не змінювати (H9).

### Крок 9 — Документація та insights
- `server/README.md` (карта API) і `client/README.md` (маршрут → ендпоінт): додати `GET /pulls/:id/history`.
- `client/INSIGHTS.md`: новий датований запис про те, що `BlastRadiusCard` тепер приймає `children`. Запис від 2026-12-13 не редагувати.
- `engineering-insights` для server і client. Кандидат на insight: перше використання GraphQL в адаптері, шляхи передаються лише змінними.

## Перевірка

| Пакет | Команди |
|---|---|
| server | `pnpm typecheck` · `pnpm exec vitest run --exclude '**/*.it.test.ts'` · `pnpm exec vitest run .it.test` · `.claude/skills/onion-architecture/scripts/check.sh` |
| client | `pnpm typecheck` · `pnpm test` |

**Ручна перевірка.** `./scripts/dev.sh` зі справжнім токеном, відкрити PR у репо з історією:
- кількість у бейджі збігається з тим, що GitHub показує для цих файлів;
- кожен PR у списку справді торкався вказаних файлів: звірити `files_overlap` у network tab з `git log -- <path>` на base;
- без токена показується текст noToken;
- офлайн показується текст error, а решта Overview працює.

## Ризики

- **Семантика GitHub (припущення).** Для коміту на base-гілці `associatedPullRequests` зазвичай повертає змерджений PR, і для squash, і для merge-commit. Коміти, запушені напряму в base, не мають PR і мовчки пропускаються. Коміти після rebase-merge, імовірно, теж асоціюються. Перевірити вручну.
- **Обрізання не видно.** Береться 20 файлів з найбільшим churn, 10 комітів на файл, 5 PR. Старі PR на «гарячих» файлах можуть витіснятися, а в контракті немає поля, щоб про це сказати.
- **Видалена base-гілка.** Для змердженого PR з видаленою base `object` = null, і користувач бачить «No prior PRs». Фолбеку на `default_branch` немає.
- **Затримка.** Таймаут адаптера 30 с × `withRetry` (3 повтори на 429/5xx/мережу), тож у найгіршому разі блок довго в завантаженні. Решту Overview це не зачіпає.
- **i18n.** `notes` — англійський текст від сервера, показаний в UI (H5).
- **M5.** Карта PR Brief і таблиця `pr_brief` можуть пізніше поглинути цей модуль. Ендпоінт для цього залишиться придатним.
- **Дрейф клієнтського `adapters.ts`.** Копії вже розходяться. Self-review вимагає лише, щоб змінилися обидва файли, і тут обидва змінюються.

## Для рев'юерів

- **Архітектура:**
  - service отримує GitHub тільки через `container.github()` і приймає структурний логер, без `fastify`;
  - порт однаковий в обох `adapters.ts`;
  - helpers без міжмодульних імпортів;
  - слот `children` не привʼязує картку до історії;
  - `check.sh` чистий.
- **Безпека:**
  - шляхи передаються лише GraphQL-змінними (тест адаптера);
  - `findPull` обмежений workspace (it f);
  - 502 не віддає сирі повідомлення Octokit і токен;
  - заголовок і автор рендеряться як React-текст, notes тільки через kit `Markdown`;
  - запити не містять URL чи ref від користувача, крім `base` PR з БД.

Не перевірено: жоден GraphQL-запит до GitHub не запускався, тож поведінка `associatedPullRequests` і вартість у балах — припущення.

---

## Редакція 2 — зміни після ручної перевірки на живому GitHub (2026-12-13)

- **Лише PR цього репозиторію.** `OlegYelis/dev-digest` — форк, і `associatedPullRequests` повертав також PR з upstream (`#257`, `#234`, «`#11` від 2026-06-14»). Їхні номери збігаються з номерами цього репозиторію. Тому адаптер тепер запитує `baseRepository { nameWithOwner }` і лишає тільки PR, де він дорівнює `owner/name` (`parsePathHistory(data, paths, repoFullName)`). Тест: `github-path-history.test.ts` › «drops PRs from other repos in the fork network».
- **«Prior» = змерджені до відкриття цього PR.** `toPrHistory(byPath, number, openedAt)` відкидає PR з `mergedAt >= pull_requests.opened_at`. Порівнюємо як `Date`, бо GitHub віддає `…Z`, а ISO — `…000Z`. Тест: `history-helpers.test.ts` › «prior only».
  - `shortcut:` історія береться з поточного base. Для старого PR нові коміти можуть витіснити його попередні PR з вікна в 10 комітів на файл. Якщо це заважатиме, треба брати історію на merge-base PR.
