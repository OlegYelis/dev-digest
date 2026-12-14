# Development Plan: Blast Radius

Дата: 2026-12-13. Редакція 3. Редакції 1–2 затверджено й реалізовано; редакцію 3 (граф у модалці + `index_sha`, останній розділ) затверджено 2026-12-13.
Джерела рішень: user stories фічі, мокап (`blast-radius/mockup-blast.jsx`, скріншоти
`blast-radius/tree.png`, `blast-radius/graph.png`), бриф варіантів агента `brainstorm`,
відповіді власника на відкриті питання (A–D), план агента `planner`.

Обсяг: PR Overview card, ендпоінт `GET /pulls/:id/blast` і MCP-інструмент `get_blast_radius`.
Пакети: `server`, `client`, `mcp` і обидві копії `vendor/shared`.

| Дерево (за замовчуванням) | Граф |
|---|---|
| ![tree](blast-radius/tree.png) | ![graph](blast-radius/graph.png) |

## Ціль

У правій клітинці вкладки Overview PR зʼявляється картка «Blast radius». У ній:
- рядок статистики;
- перемикач Tree (за замовчуванням) / Graph;
- посилання `file:line` на GitHub за `head_sha`;
- окремі стани для «викликачів немає», «індекс неповний», завантаження та помилки.

MCP-інструмент `get_blast_radius` віддає той самий JSON із того самого ендпоінта.

## User stories → вимоги

| R# | Вимога | Кроки | Тести |
|---|---|---|---|
| R1 | Вкладка Overview показує блок «Blast radius» | 6, 7 | `BlastRadiusCard.test`: картка з заголовком рендериться з даними |
| R2 | Підсумок: символи, викликачі, ендпоінти, крони | 1, 3, 7 | `blast-helpers`: якщо індекс повний, stats = обʼєднання по залишених викликачах; у degraded-режимі береться пласкі список ендпоінтів. Тест картки: рядок показує серверні `stats` |
| R3 | Під кожним символом: викликачі `file:line`, під ними ендпоінти й крони | 3, 7 | `blast-helpers`: групування за `viaSymbol`; ендпоінти й крони беруться тільки з файлів залишених викликачів. Картка: перший символ розгорнуто, другий розгортається кліком |
| R4 | Клік на `file:line` веде на рядок у GitHub | 7 | href = `https://github.com/o/r/blob/<head_sha>/src/a.ts#L23` і відкривається в новій вкладці. Якщо `repoFullName` немає, показується текст без посилання |
| R5 | Зрозумілий стан, коли викликачів немає або індекс неповний | 3, 7, 8 | Картка: `noDownstream`. Для degraded: примітка з причиною і без бейджів. it-тест: порожні `pr_files` дають `no_data` |
| R6 | MCP повертає те саме, що й браузер | 4, 9 | roundtrip: тіло API + `repo`, `pr`, `note`; викликаються тільки `/pulls/lookup` і `/pulls/p1/blast` |
| R7 | Дизайн: Tree за замовчуванням, перемикач на Graph, рядок підсумку, без зайвих контролів | 7 | Картка: Tree натиснуто → Graph (`svg role="img"` + легенда) → назад. Тест розкладки графа |
| R8 | (P2) Відповідь роута проходить валідацію контрактом `BlastRadius` | 4 | it: `BlastRadius.parse(body)` не кидає |
| R9 | (P2) У логах видно читання готового індексу, без повторного парсингу | 4 | ручна перевірка логу API (див. «Перевірка») |
| R10 | (P3) Символи відсортовані за rank, найважливіше зверху | 3 | `blast-helpers`: порядок `downstream` = порядок першої появи в rank-відсортованих callers |
| R11 | (P3) Поруч із позначкою про неповний індекс є кнопка, що викликає `POST /repos/:id/resync` | 6, 7, 8 | Картка: degraded → кнопка Resync → `POST /repos/r1/resync`; не degraded → кнопки немає |
| R12 | (P1) На тестовому PR зі зміною спільного хелпера: ≥2 справжні викликачі і ≥1 HTTP-ендпоінт | — | ручна перевірка на реальному репо (див. «Перевірка») |

## Рішення власника (обовʼязкові)

| # | Рішення |
|---|---|
| A | Фасад `repo-intel` **не змінюємо**. Відомий нюанс: `service.ts:386` обрізає **весь** список викликачів до 20 (`MAX_CALLERS_PER_SYMBOL`), а не по 20 на символ. `factsByFile` і `impactedEndpoints` рахуються з усіх викликачів ще до обрізання. |
| B | Degraded-шлях (немає `factsByFile`): у символів порожні ендпоінти й крони, пласка кількість ендпоінтів іде тільки в підсумок, плюс показується примітка про degraded. |
| C | Посилання `file:line` ведуть на `head_sha` PR, як у `FindingCard`. |
| D | Degraded UI: текст із причиною (нові i18n-ключі) **і кнопка Resync** поруч (P3), яка викликає наявний `useResyncRepoIntel` → `POST /repos/:id/resync`. (Редакція 2: змінено з «лише текст».) |

## Рішення planner (власник може відхилити)

| # | Рішення | Чому |
|---|---|---|
| D1 | Якщо індекс повний, `endpoints_affected` і `crons_affected` символу беруться **тільки** з `factsByFile` файлів залишених викликачів. Підсумок = обʼєднання по `downstream`. `impactedEndpoints` ігнорується. Символ, у якого після обрізання не лишилося викликачів, рахується в `changed_symbols` і `stats.symbols`, але рядка в `downstream` не має. | Кожне число в підсумку відповідає бейджу, який видно в дереві. Фасад заморожено (A). |
| D2 | У контракт додається обовʼязкове поле `stats: {symbols, callers, endpoints, crons}`. У degraded-режимі `stats.endpoints = impactedEndpoints.length`, `crons = 0`. | Рішення B потребує пласкої кількості ендпоінтів, а `downstream` не може її нести, не приписавши ендпоінти символам. Сервер рахує один раз, тож браузер і MCP збігаються. Фікстуру `server/test/contracts.test.ts` треба оновити. |
| D3 | Додаються необовʼязкові `degraded: boolean` і `reason: BlastDegradedReason` (enum, ті самі значення, що й `DegradedReason`). | Той самий підхід до degraded, що й у фасаді. Enum дає змогу мапити на i18n-ключі. |
| D4 | Необовʼязкове `endpoints: string[]` у `BlastCaller`. Заповнюється тільки коли індекс повний. | Граф малює ребра «викликач → ендпоінт», а без цього поля клієнту довелося б їх вгадувати. |
| D5 | Граф: у стовпчику 1 **усі** символи з `downstream`, у стовпчику 2 викликачі (підпис = імʼя функції-викликача), у стовпчику 3 ендпоінти. Кронів на графі немає. | Мокап показує лише `downstream[0]`, бо це демо-дані. У легенді мокапу 3 пункти. |
| D6 | Рядок `summary` сервер збирає детерміновано англійською: `"2 changed symbols, 14 callers, 3 endpoints, 1 cron"`, а для degraded додає `" (index degraded: no_data)"`. UI його не показує і бере цифри зі `stats` через i18n. | Поле в контракті обовʼязкове. Рядок корисний для MCP. UI-рядки мають жити в `messages/en`. |

## Не робимо

- Акордеон «Prior PRs touching these files» (P3, потребує запитів до GitHub, окрема фіча).
- Фільтр «файл оголошення ≠ файл викликача» в мапінгу: фасад це вже робить (persistent-шлях: `decl_file` резолвиться лише через ребра імпорту, `repo-intel/repository.ts:406-424`; degraded-шлях: `if (r.fromPath === sym.file) continue`, `repo-intel/service.ts:272`).
- Будь-які зміни у фасаді `repo-intel` (A).
- Кеш, міграції, індекс на `pr_files.pr_id`.
- e2e.
- Композицію `PrBrief` (M5).

## Архітектура

```mermaid
sequenceDiagram
  participant UI as BlastRadiusCard / MCP get_blast_radius
  participant R as blast/routes.ts
  participant S as BlastService
  participant Repo as BlastRepository
  participant RI as container.repoIntel
  UI->>R: GET /pulls/:id/blast
  R->>S: get(workspaceId, prId)
  S->>Repo: findPull(ws, prId) + changedPaths(prId)
  S->>RI: getBlastRadius(repoId, paths) (never throws)
  RI-->>S: BlastResult
  S-->>R: toBlastRadius(result) (helpers.ts)
  R-->>UI: BlastRadius JSON (MCP додає repo, pr, note)
```

### Зміни контракту

Обидві копії `server/src/vendor/shared/contracts/brief.ts` і `client/src/vendor/shared/contracts/brief.ts` мають бути байт-в-байт однакові.

```ts
export const BlastDegradedReason = z.enum(['flag_off','index_failed','index_partial','repo_too_large','no_data']);
BlastCaller  += endpoints: z.array(z.string()).optional()          // D4
BlastStats    = z.object({ symbols, callers, endpoints, crons: z.number().int().nonnegative() })
BlastRadius  += stats: BlastStats, degraded: z.boolean().optional(), reason: BlastDegradedReason.optional()
```

Експортувати і схеми, і типи `z.infer`. У `mcp/shims/shared-stub.d.ts` додати `export type BlastRadius = Any;`.

## Обмеження, які застосовано

- Новий модуль має шари `routes → service → repository (+ helpers)` і реєструється одним рядком у `server/src/modules/index.ts`. Джерела: skill `onion-architecture`, `server/AGENTS.md`.
- Service сам створює свій repository з `container.db`, а до repo-intel звертається тільки через `container.repoIntel`.
- Нічого не імпортувати з `modules/repo-intel/**`, навіть `import type`. Тип результату фасаду: `Awaited<ReturnType<Container['repoIntel']['getBlastRadius']>>`. Джерела: правило `no-cross-module-internals`, `server/INSIGHTS.md`.
- Routes тонкі: `IdParams` + `getContext` + виклик service. Помилки йдуть через `AppError`/`NotFoundError`.
- Кожен запит до БД обмежено workspace.
- Клієнт:
  - API тільки через `src/lib/hooks`;
  - ключі тільки через `queryKeys`;
  - типи через `lib/types.ts`;
  - рядки в `messages/en`;
  - спершу компоненти kit.
- Компонент лежить у `_components/<Name>/` поруч з `IntentCard` і поділений на файли: компонент, styles, helpers. `styles.ts` типізується через `as CSSProperties` (`client/INSIGHTS.md`).
- Посилання будуються тільки через `githubBlobUrl` + `MonoLink` (`target=_blank rel="noopener noreferrer"`). Без `dangerouslySetInnerHTML`.
- MCP:
  - увесь HTTP іде через закритий список у `src/api.ts`;
  - тільки GET;
  - без `Origin`;
  - у відповіді `note: NOTE`;
  - description коротший за 300 символів.
  - Джерела: `mcp/AGENTS.md`, `mcp/INSIGHTS.md`.
- Інтеграційні тести називаються `*.it.test.ts` і використовують override `repoIntel`. Помилки Zod дають 422.

## Файли

| Файл | Новий/Змінений | Шар | Skills |
|---|---|---|---|
| `server/src/vendor/shared/contracts/brief.ts` | Змінений | Domain model | onion-architecture, security, typescript-expert, zod |
| `client/src/vendor/shared/contracts/brief.ts` | Змінений | vendor/shared | security, typescript-expert, zod |
| `server/src/modules/blast/helpers.ts` | Новий | Domain (чистий мапінг) | onion-architecture, security, typescript-expert |
| `server/src/modules/blast/repository.ts` | Новий | Infrastructure | onion-architecture, drizzle-orm-patterns, security, typescript-expert |
| `server/src/modules/blast/service.ts` | Новий | Application | onion-architecture, security, typescript-expert |
| `server/src/modules/blast/routes.ts` | Новий | Presentation | onion-architecture, fastify-best-practices, security, typescript-expert |
| `server/src/modules/index.ts` | Змінений | Composition root | onion-architecture, fastify-best-practices |
| `server/test/blast-helpers.test.ts` | Новий | unit | typescript-expert |
| `server/test/blast-radius.it.test.ts` | Новий | integration | typescript-expert |
| `server/test/routes-smoke.test.ts`, `server/test/contracts.test.ts` | Змінені | unit | typescript-expert |
| `client/src/lib/types.ts`, `client/src/lib/hooks/keys.ts`, `client/src/lib/hooks/repo-intel.ts` | Змінені | lib | frontend-ui-architecture, typescript-expert |
| `client/src/app/repos/[repoId]/pulls/[number]/_components/BlastRadiusCard/**` (`BlastRadiusCard.tsx`, `index.ts`, `styles.ts`, `_components/BlastTree/*`, `_components/BlastGraph/{BlastGraph.tsx,helpers.ts,constants.ts,styles.ts,index.ts}`) | Нові | route `_components` | frontend-ui-architecture, react-best-practices, security, typescript-expert |
| `…/BlastRadiusCard/BlastRadiusCard.test.tsx`, `…/BlastGraph/helpers.test.ts` | Нові | test | react-testing-library, typescript-expert |
| `…/_components/OverviewTab/OverviewTab.tsx`, `…/_components/PrDetailView/PrDetailView.tsx` | Змінені | route `_components` | frontend-ui-architecture, react-best-practices |
| `client/messages/en/blast.json` | Змінений | strings | — |
| `mcp/src/api.ts`, `mcp/src/tools/get-blast-radius.ts`, `mcp/src/server.ts`, `mcp/shims/shared-stub.d.ts` | Змінені | mcp | див. `mcp/AGENTS.md` |
| `mcp/test/roundtrip.test.ts`, `mcp/test/api.test.ts` | Змінені | mcp tests | — |
| `server/specs/blast-radius.md`, `client/specs/blast-radius.md` (нові); `server/specs/README.md`, `client/specs/README.md`, `mcp/specs/devdigest-mcp.md`, `mcp/README.md`, `client/README.md` (змінені) | docs | — | — |

## Кроки

### Крок 0 — Специфікації
- Створити `server/specs/blast-radius.md`. Зміст: ендпоінт, шари, правила мапінгу D1/D2/D3/D6, тести.
- Створити `client/specs/blast-radius.md`. Зміст: розкладка за мокапом, стани, рядки, тести.
- Оновити обидва `specs/README.md`.
- Оновити рядок `mcp/specs/devdigest-mcp.md:27` (див. крок 9).
- Формат як у `server/specs/pull-lookup.md` і `client/specs/intent.md`.
- **Готово, коли:** обидві специфікації містять R1–R7 і D1–D6.

### Крок 1 — Контракт
- Файли: обидві копії `brief.ts`, `mcp/shims/shared-stub.d.ts`, `server/test/contracts.test.ts`.
- **Готово, коли:** копії ідентичні, а typecheck проходить у server, client і mcp.
- **Тести:**
  - у фікстурі зʼявляється `stats`;
  - `{…, degraded:true, reason:'no_data'}` парситься;
  - `reason:'bogus'` кидає помилку.

### Крок 2 — Repository
- Файл: `server/src/modules/blast/repository.ts`, клас `BlastRepository(db)`.
- Методи:
  - `findPull(workspaceId, prId)` → `{ id, repoId } | undefined`, з фільтром за workspace;
  - `changedPaths(prId)` → `string[]` з `pr_files.path`.
- **Готово, коли:** методи повертають прості значення, а не `PgTable`.
- **Тести:** покриває it-тест із кроку 4.

### Крок 3 — Чистий мапінг
- Файл: `server/src/modules/blast/helpers.ts`, функція `toBlastRadius(r: BlastResult): BlastRadius`.
- Правила:
  - `changed_symbols` = `r.changedSymbols` → `{name, file, kind}`.
  - `downstream`: для кожного унікального імені **в порядку першої появи серед `r.callers`** (фасад їх уже відсортував за rank DESC, тож це сортування символів за rank, P3) беруться викликачі з `viaSymbol === name` у порядку фасаду і мапляться в `{name: c.symbol, file, line, endpoints?}`. Лишаються тільки символи, у яких є хоча б 1 викликач.
  - Якщо індекс повний:
    - `endpoints` викликача = `r.factsByFile?.[file]?.endpoints ?? []`;
    - `endpoints_affected` і `crons_affected` символу = відсортоване унікальне обʼєднання по файлах його викликачів (D1).
  - Якщо degraded: масиви символів порожні, поле `endpoints` не додається.
  - `stats` за D2. `degraded`/`reason` копіюються, коли `r.degraded`. `summary` за D6.
- **Готово, коли:** функція чиста, без I/O і без імпортів з `modules/repo-intel`.
- **Тести (`server/test/blast-helpers.test.ts`):**
  - два символи групуються окремо;
  - символ, у якого не лишилося викликачів, є в `changed_symbols`/`stats.symbols`, але відсутній у `downstream`;
  - файл з `factsByFile`, якого немає серед залишених викликачів, ігнорується, і `impactedEndpoints` теж ігнорується;
  - ендпоінт, спільний для двох викликачів, дедуплікується;
  - крони приписуються символу;
  - файлу немає у `factsByFile` → `[]`;
  - degraded: порожні масиви, `stats.endpoints = impactedEndpoints.length`, crons 0, `degraded`/`reason` виставлені;
  - повністю порожній результат: stats усі 0, `downstream []`;
  - порядок символів: символ, чий викликач має вищий rank, іде першим, навіть якщо в `changedSymbols` він другий.

### Крок 4 — Service, route, реєстр
- `blast/service.ts`, клас `BlastService(container)`. Метод `get(ws, prId)`:
  1. `findPull`; якщо PR немає, кидає `NotFoundError('Pull request not found')`;
  2. `changedPaths`;
  3. `container.repoIntel.getBlastRadius(pr.repoId, paths)`;
  4. `toBlastRadius`;
  5. `BlastRadius.parse(...)` перед `return` (P2: відповідь валідується контрактом; помилка тут = баг мапінгу, 500).
- `blast/routes.ts`: `GET /pulls/:id/blast` з `{ schema: { params: IdParams } }` і `getContext`, повертає `Promise<BlastRadius>`. Після виклику service пише один рядок логу (P2):
  `req.log.info({ prId, repoId, files, symbols, callers, degraded, reason }, 'blast radius read from repo-intel index')`.
  На degraded-шляху фасад сканує клон через ripgrep, і `degraded`/`reason` у лозі це чесно показують. Щоб мати `repoId`/`files` у лозі, service повертає їх разом з результатом або логує сам через переданий logger — на розсуд implementer, без нового рівня абстракції.
- `modules/index.ts`: імпорт і запис модуля `blast`.
- **Готово, коли:** `check.sh` не показує нових порушень.
- **Тести:**
  - `server/test/blast-radius.it.test.ts`:
    - (a) засіяний PR з 2 `pr_files` і фейковий `repoIntel` → 200, фейк отримав `(repoId, обидва шляхи)`, тіло збігається з очікуваним мапінгом і `BlastRadius.parse(body)` не кидає;
    - (b) degraded-фікстура → `degraded:true` + `reason`;
    - (c) PR без `pr_files` → фейк отримує `[]`;
    - (d) випадковий uuid → 404;
    - (e) PR з іншого workspace → 404.
  - `routes-smoke.test.ts`: `GET /pulls/not-a-uuid/blast` → 422.

### Крок 5 — Клієнтський хук
- `lib/types.ts`: додати `BlastRadius` у реекспорт.
- `lib/hooks/keys.ts`: `blastRadius: (prId) => ["blast-radius", prId]`.
- `lib/hooks/repo-intel.ts`: `useBlastRadius(prId)` → `api.get<BlastRadius>(`/pulls/${prId}/blast`)`, `enabled: !!prId`.
- `useResyncRepoIntel`: в `onSuccess` додатково інвалідувати префікс `["blast-radius"]`, щоб після resync картка перечитала карту. shortcut: resync асинхронний, тож одразу після нього карта ще може бути degraded; якщо це заважає — поллити `useRepoIntelStatus(repoId, true)` до `full` і тоді інвалідувати.
- **Готово, коли:** жоден компонент не імпортує `api` напряму.

### Крок 6 — Підключення в Overview
- `OverviewTab.tsx`:
  - нові пропси `repoId: string`, `repoFullName: string | null`, `headSha: string`;
  - зарезервований `<div />` замінити на `<BlastRadiusCard prId repoId repoFullName headSha />`.
- `PrDetailView.tsx`: передати `repoFullName`, `pr.head_sha` і `repoId` (з `useParams`, потрібен для Resync).
- **Готово, коли:** у правій клітинці картка, `IntentCard` зліва без змін.

### Крок 7 — UI `BlastRadiusCard`
Дизайн: `blast-radius/mockup-blast.jsx` + скріншоти.

- **Картка (`<Card>`):**
  - Заголовок `SectionLabel` з `brief.block.blast` та іконкою `Workflow`. Іконка — припущення planner.
  - Рядок статистики: іконки `Code` / `CornerDownRight` / `Globe` / `Clock`, число зі `stats`, підпис з `blast.stat.*`.
  - Праворуч перемикач із двох кнопок (`aria-pressed`, підписи `blast.view.*`). Робиться inline, бо `DiffTab/_components/OrderToggle` належить іншому компоненту.
  - Якщо `degraded`, під статистикою приглушена примітка `blast.degraded.<reason ?? 'no_data'>` і поруч маленька кнопка kit `Button` (ghost, sm, іконка `RefreshCw` або найближча з kit) з підписом `blast.resync.button`:
    - викликає `useResyncRepoIntel(repoId).mutate()`;
    - поки `isPending` — кнопка disabled, підпис `blast.resync.pending`;
    - помилка мутації — toast, як у решти мутацій (`client/INSIGHTS.md`);
    - успіх — інвалідувати `queryKeys.blastRadius(prId)` (див. крок 5), щоб карта перечиталась.
- **Стани:**
  - loading → `Skeleton`;
  - error → `blast.error`;
  - порожній `downstream` → `blast.noDownstream` з `count = stats.symbols`.
- **BlastTree:**
  - Рядки-кнопки: chevron, `Code`, `symbol()`, `callerCount`. Перший символ розгорнутий.
  - Викликачі: `CornerDownRight` + `MonoLink href={githubBlobUrl(repoFullName, headSha, file, line)}`. Якщо `repoFullName` немає, показується моно-текст без посилання.
  - Бейджі: ендпоінти — `Badge mono icon="Globe"` (accent), крони — `icon="Clock"` (warn).
- **BlastGraph:**
  - `helpers.ts`: чиста функція `layoutGraph(downstream)` повертає вузли, ребра і висоту.
  - Константи з мокапу: W 560, стовпчики 70/290/500, ширини вузлів 100/130/150, підписи обрізаються після 16 символів.
  - Ребра: символ → викликач, викликач → ендпоінт через `caller.endpoints`.
  - `<svg role="img" aria-label={t('graph.ariaLabel')}>` у контейнері з `overflow-x:auto`.
  - Легенда з 3 пунктів. Якщо нема чого малювати, показується `graph.empty`.
- **Готово, коли:** картка збігається зі скріншотами, а з контролів є тільки перемикач і розгортання рядків.
- **Тести:**
  - `BlastRadiusCard.test.tsx` (fetch мокається як у `IntentCard.test.tsx`):
    - (1) повний сценарій: stats; перший символ розгорнуто; href містить `head_sha` і `#L23`; бейджі; розгортання другого символу; Graph → svg + легенда; назад на Tree;
    - (2) викликачів немає → `noDownstream`;
    - (3) degraded → примітка, бейджів немає, ендпоінти в stats показані;
    - (4) `repoFullName` null → посилань немає;
    - (5) 500 → текст помилки;
    - (6) degraded → кнопка Resync → `POST /repos/r1/resync`, під час запиту disabled; не degraded → кнопки немає.
  - `BlastGraph/helpers.test.ts`:
    - розкладка для кількох символів (кількість вузлів і ребер; ребра до ендпоінтів беруться тільки з `caller.endpoints`);
    - обрізання підписів;
    - порожній вхід.

### Крок 8 — Рядки
- `client/messages/en/blast.json`: усі наявні ключі лишаються. Додаються:
  - `degraded.{flag_off,index_failed,index_partial,repo_too_large,no_data}`. Приклад для no_data: «Repo index incomplete — showing best-effort callers; endpoints and crons per symbol are unavailable.»;
  - `error`;
  - `resync.{button,pending}` (наприклад «Resync index» / «Resyncing…»);
  - `legend.{changedSymbol,callers,endpoints}`.
- **Готово, коли:** у картці немає захардкоджених рядків.

### Крок 9 — MCP-інструмент
- `mcp/src/api.ts`: `blastRadius(prId, signal): Promise<BlastRadius>` → `GET /pulls/${seg(prId)}/blast`.
- `tools/get-blast-radius.ts`:
  - `registerGetBlastRadius(server, deps)`: `guard` → `resolvePull` → `api.blastRadius` → `ok({ repo, pr, ...blast, note: NOTE })`;
  - заголовок «Get PR blast radius»; description до 300 символів згадує impact map, callers, endpoints і crons.
- `server.ts`: передати `deps`. Можна розширити `INSTRUCTIONS`, якщо лишиться не більше 2 речень і менше 500 символів.
- Документація:
  - рядок у `mcp/specs/devdigest-mcp.md` → `get_blast_radius | repo, pr | {repo,pr,changed_symbols,downstream,stats,summary,degraded?,reason?,note}` (тіло те саме, що в `GET /pulls/:id/blast`);
  - рядок у `mcp/README.md`.
- **Готово, коли:** `npm run typecheck`, `npm test` і `npm run build` проходять.
- **Тести:**
  - `roundtrip.test.ts`:
    - тест заглушки замінюється на «повертає тіло API без змін + repo/pr/note; виклики = [GET /pulls/lookup…, GET /pulls/p1/blast]»;
    - новий тест «невідомий PR → підказка not synced, blast не викликається»;
    - тест закритої поверхні API (closed-surface) і далі проходить.
  - `api.test.ts`: шлях `blastRadius('p/1')` енкодиться.

### Крок 10 — Документація та insights
- `client/README.md`: додати `/pulls/:id/blast`.
- `client/INSIGHTS.md`: нова датована нотатка, що права клітинка тепер `BlastRadiusCard`. Старий запис не редагувати, діє патерн SUPERSEDES.
- Запустити skill `engineering-insights` для server, client і mcp.

## Режими відмов

| FM# | Вхід | Збій | Поведінка | Тест |
|---|---|---|---|---|
| FM1 | `pr_files` | порожні | фасад → `degraded:true, reason:'no_data'` → 200 з порожніми масивами, stats 0, показується примітка | it (c) |
| FM2 | `:id` | не uuid | 422 `validation_error` | routes-smoke |
| FM3 | `:id` | невідомий PR або PR з чужого workspace | 404 | it (d), (e) |
| FM4 | індекс | flag off, індексу немає або він впав | ripgrep-фолбек → degraded + reason, порожні масиви в символів, примітка | helpers, card |
| FM5 | `factsByFile` | немає запису для файлу викликача | `endpoints: []` | helpers |
| FM6 | клієнт | `repoFullName` null | моно-текст без посилання | card |
| FM7 | клієнт | 4xx/5xx/мережа | текст `blast.error`, без toast | card |
| FM8 | MCP | репо або PR не імпортовано | наявні підказки `resolvePull` | roundtrip |
| FM9 | MCP | API довше 15 с або недоступний | наявний `toError` → «not reachable…» | наявний тест |
| FM10 | викликачі | дуже багато в degraded-режимі (там немає обрізання) | повертаються без обрізання, щоб браузер і MCP збігались | — (прийнято) |

## Перевірка

| Пакет | Команди |
|---|---|
| server | `pnpm typecheck` · `pnpm exec vitest run --exclude '**/*.it.test.ts'` · `pnpm exec vitest run .it.test` · `.claude/skills/onion-architecture/scripts/check.sh` |
| client | `pnpm typecheck` · `pnpm test` |
| mcp | `npm run typecheck` · `npm test` · `npm run build` |

### Ручна перевірка (P1, P2)

1. `./scripts/dev.sh`, repo-intel увімкнено (`repoIntelEnabled`), репо проіндексовано повністю (`GET /repos/:id/index-state` → `status: full`). У degraded-режимі ендпоінти під символом порожні (рішення B), і P1 не пройде.
2. Відкрити PR, що змінює спільний хелпер. Очікування (P1): у символа ≥2 викликачі `file:line` і ≥1 бейдж HTTP-ендпоінта; клік по `file:line` відкриває саме цей рядок у GitHub.
3. У лозі API (P2) є рядок `blast radius read from repo-intel index` з `degraded:false`, і під час запиту немає логів індексатора (AST/графу).
4. MCP: `get_blast_radius` для того самого PR повертає те саме тіло, що й `GET /pulls/:id/blast` (плюс `repo`, `pr`, `note`).

## Ризики

- **Ліміт «20 на символ» з опису задачі в коді глобальний.** P2 «ліміти з `constants.ts`» виконано (компонент лімітів не знає), але фасад обрізає весь список (`service.ts:386`). `BFS_DEPTH` blast не використовує взагалі (лише `getCriticalPaths`). Фасад не змінюємо (A).
- **Тихе обрізання.** Фасад обрізає весь список до 20 рядків, тож символ із низьким rank може зникнути з `downstream`, і ніщо не позначить, що його обрізано. Прийнято за рішенням A і задокументовано в серверній специфікації.
- **Однакові імена.** `viaSymbol` — це просто імʼя, тому два змінені символи з однаковою назвою в різних файлах зливаються в один рядок `downstream`.
- **Degraded на кожен запит.** Ripgrep щоразу перечитує клон, без кешу. Це може бути повільно, а список викликачів не обмежений (FM9, FM10).
- **Причина degraded.** На практиці фасад у degraded-режимі повертає лише `reason: 'no_data'`. Решта ключів причин перевіряються тільки тестами.
- **Немає індексу на `pr_files.pr_id`.** На поточному масштабі це прийнятно, а міграція поза обсягом.

## Для рев'юерів

- **Архітектура:**
  - тип `BlastResult`, виведений з `Container`, не має ламати `check.sh` і не має створювати `no-circular`;
  - routes тонкі, `NotFoundError` кидає service;
  - D2–D4 однакові в обох копіях контракту.
- **Безпека:**
  - `findPull` обмежений workspace (it e);
  - `href` будується тільки з `githubBlobUrl` із серверними `full_name`/`head_sha`, з `rel="noopener noreferrer"`;
  - SVG і дерево виводять рядки з репо тільки через React;
  - MCP лишається тільки GET, з `note` і без `Origin`.

---

## Редакція 3 — граф у модалці з підсвічуванням шляху

Запит власника після ручної перевірки на PR #12. Там у графі було 40 ендпоінтів: він виходив заввишки близько 1300px і не влазив у половину Overview. Дизайн-референс — скріншоти власника:

| Огляд | Hover на символі | Hover на ендпоінті | Hover на викликачі + підказка | Hover на кроні |
|---|---|---|---|---|
| ![](blast-radius/graph-modal/1.png) | ![](blast-radius/graph-modal/2.png) | ![](blast-radius/graph-modal/3.png) | ![](blast-radius/graph-modal/4.png) | ![](blast-radius/graph-modal/5.png) |

### Рішення (власник)

| # | Рішення |
|---|---|
| G1 | Кнопка **Graph** відкриває модалку (`Modal` з kit, широка, з вертикальним скролом). На картці лишається тільки Tree. Ключі `view.tree`/`view.graph` (P3) використовуються далі: Tree — вбудований вигляд, Graph — кнопка, що відкриває модалку. |
| G2 | **Чотири колонки** з лічильниками в заголовках: `N SYMBOLS · N CALLERS · N ENDPOINTS · N CRONS`. Кольори лише з наявних CSS-змінних: символ — `--accent`, викликач — `--border-strong`, ендпоінт — `--ok`, крон — `--warn`; тексти заголовків колонок тими самими змінними, викликачі — `--text-muted`. Легенда з 4 пунктів унизу ліворуч. |
| G3 | **Крон з'єднується з викликачем**, у файлі якого він оголошений, бо індекс знає крони по файлу. Ребро викликач → крон проходить під колонкою ендпоінтів (скріншот 5). Ребра ендпоінт → крон немає. |
| G4 | **Вузол викликача** має два рядки: ім'я функції та `file:line` (basename файлу). Повний шлях `name — path:line` показується в нативній підказці SVG `<title>`. |
| G5 | **Hover або focus на вузлі** підсвічує всіх його предків і всіх нащадків, без зигзагів: від ендпоінта вгору до викликачів і їхніх символів, але не до інших ендпоінтів цих викликачів. Підсвічені ребра — accent, решта вузлів і ребер тьмяніє (opacity ~0.25). Скріншоти 2–5. |
| G6 | **Вузли без дублів:** ендпоінт і крон — один вузол на значення. Викликач — один вузол на `file + name`; якщо він викликає кілька змінених символів, у нього кілька вхідних ребер. Колонки вирівняні по верху з фіксованим кроком рядків, а не розтягнуті на всю висоту. |

### Не робимо (поки власник не попросить)

- Клік по вузлу, що відкриває GitHub.
- Zoom і pan.
- Згортання довгих колонок («+N more»): у модалці є вертикальний скрол.
- Ребро ендпоінт → крон.

### Зміни контракту

В обох копіях `brief.ts`, байт-в-байт:

```ts
BlastCaller += crons: z.array(z.string()).optional()   // як endpoints: тільки коли індекс повний
```

### Кроки

**3.1 Контракт і сервер.**
- Обидва `brief.ts`: додати `BlastCaller.crons?`.
- `server/src/modules/blast/helpers.ts`: коли індекс повний, `crons = r.factsByFile?.[file]?.crons ?? []` (поруч з `endpoints`); у degraded-режимі поле не додається.
- `server/test/blast-helpers.test.ts`: кейси «викликач отримує crons свого файлу» і «у degraded немає `crons`».
- `server/test/contracts.test.ts`: фікстура з `crons`.

**3.2 Розкладка графа (чисті функції), `BlastGraph/helpers.ts` + `constants.ts`.**
- `layoutGraph(downstream)` → `{ nodes, edges, columns: { symbols, callers, endpoints, crons } (лічильники), width, height }`:
  - 4 колонки; `kind` = `symbol | caller | endpoint | cron`;
  - для викликача окремо `label` (ім'я), `sub` (`basename:line`) і `title` (повний шлях);
  - дедуп за G6;
  - ребра: символ → викликач, викликач → ендпоінт, викликач → крон;
  - колонки вирівняні по верху, `ROW_H` фіксований (викликач вищий, бо має два рядки).
- `connected(layout, nodeId)` → `{ nodes: Set, edges: Set }`: предки (BFS по вхідних ребрах) ∪ нащадки (BFS по вихідних) ∪ сам вузол. Зигзагів немає.
- **Тести (`helpers.test.ts`):**
  - 4 колонки і правильні лічильники;
  - дедуп ендпоінта, спільного для двох викликачів;
  - дедуп викликача, що викликає 2 символи (1 вузол, 2 вхідні ребра);
  - ребро викликач → крон;
  - `connected` для символу, ендпоінта (без «сусідніх» ендпоінтів того самого викликача), викликача і крону;
  - порожній вхід.

**3.3 Модалка, `BlastGraph/BlastGraphModal.tsx` (або `BlastGraph.tsx` всередині `Modal`).**
- `Modal` з kit; ширина ~1100, `maxWidth: 100%`; заголовок `graph.title` (наприклад, «Blast radius graph»).
- Тіло: заголовки колонок з лічильниками, потім SVG `role="img" aria-label={graph.ariaLabel}` з `overflow:auto`, потім легенда.
- **Закриття:** тільки те, що вже дає kit-овий `Modal` (хрестик і клік по фону). Обробник Esc **не додаємо** (рішення власника).
- **Hover-стан:** `useState<string | null>`; `onMouseEnter`/`onMouseLeave` на `<g>` вузла, плюс `tabIndex={0}` з `onFocus`/`onBlur` (доступність з клавіатури); `connected()` рахується через `useMemo`.
- **Рендер:** спершу ребра, потім вузли, щоб ребро викликач → крон ішло під вузлами ендпоінтів. Підписи — React-текст, `<title>` для підказки.
- `graph.empty`, коли малювати нічого.

**3.4 Картка.**
- `BlastRadiusCard.tsx`: перемикач лишається з двома кнопками, але Tree завжди вбудований і `aria-pressed`, а Graph відкриває модалку (`useState(open)`). Вбудований `BlastGraph` з картки прибирається.
- Модалка рендериться тільки коли `open`.

**3.5 Рядки, `client/messages/en/blast.json`.**
- Додати `graph.title`, `graph.columns.{symbols,callers,endpoints,crons}` (з `{count}`), `legend.crons`.
- Наявні ключі не змінювати.

**3.6 Тести картки, `BlastRadiusCard.test.tsx`.**
- Тест (1) оновити: клік Graph → `role="dialog"` з `svg role="img"`, заголовками колонок і легендою; закриття (кнопка kit `Modal`) → діалог зникає; Tree лишається на картці.
- Новий тест у `BlastGraph`: hover (або focus) на вузлі ендпоінта → пов'язаний викликач і символ мають `data-active="true"`, а непов'язаний вузол — `data-dim="true"`. Атрибути додаються саме для тестів і стилів.

**3.7 Специфікації й документація.**
- `client/specs/blast-radius.md`: розділ «Graph (modal)» з G1–G6.
- `server/specs/blast-radius.md`: `BlastCaller.crons`.
- `client/INSIGHTS.md`: запис, якщо трапиться щось неочевидне.

### Вимоги редакції 3

| R# | Вимога | Кроки | Тести |
|---|---|---|---|
| R13 | Graph відкривається в модалці; на картці тільки Tree | 3.3, 3.4 | card (1) |
| R14 | 4 колонки з лічильниками, кольорами й легендою | 3.2, 3.3, 3.5 | helpers, card (1) |
| R15 | Крон пов'язаний з викликачем свого файлу | 3.1, 3.2 | blast-helpers, graph helpers |
| R16 | Hover/focus підсвічує предків і нащадків, решта тьмяніє | 3.2, 3.3 | `connected` tests, hover test |
| R17 | Викликач показує ім'я + `file:line`, повний шлях у підказці | 3.2, 3.3 | helpers (sub/title) |
| R18 | Модалка закривається засобами kit `Modal` (хрестик, фон) | 3.3 | card (1) |
| R19 | Посилання `file:line` ведуть на коміт індексу (`index_sha`), якщо він відомий | 3.8 | it, blast-helpers/service, card |

### Перевірка

- `server`: `pnpm typecheck`, unit-тести, `check.sh`.
- `client`: `pnpm typecheck`, `pnpm test`.
- `mcp`: `npm run typecheck`, `npm test`. Контракт змінився, хоча shim лишається `Any`.
- **Вручну на PR #12:**
  - Graph відкриває модалку на 4 колонки (`0 CRONS`);
  - hover на `getContext()` підсвічує всі 10 викликачів і їхні ендпоінти;
  - hover на ендпоінті підсвічує лише його викликачів і символ;
  - хрестик закриває модалку;
  - посилання `file:line` містять `index_sha` (`dec1b5e…`), а не `head_sha`.

### 3.8 `index_sha` для посилань (затверджено, змінює рішення C)

На PR #12 індекс відставав на 30 комітів і мав статус `full`. Номери рядків бралися зі старого коду, а посилання вели на `head_sha`, тобто на інші рядки.

- **Контракт** (обидва `brief.ts`): `BlastRadius += index_sha: z.string().optional()`.
- **Сервер** (`blast/service.ts`):
  - поруч із `getBlastRadius` викликати `container.repoIntel.getIndexState(pr.repoId)` (фасад не змінюється, він не кидає помилок);
  - `index_sha = lastIndexedSha` тільки коли результат не degraded і `lastIndexedSha` непорожній;
  - у degraded-режимі (ripgrep по поточному клону) поле не додається;
  - мапінг лишається чистим: `toBlastRadius(r, indexSha?)`.
- **Клієнт** (`BlastTree`, підказка графа): `githubBlobUrl(repoFullName, data.index_sha ?? headSha, file, line)`.
- **MCP:** нічого не змінюється, поле проходить у тілі як є. Рядок у `mcp/specs/devdigest-mcp.md` доповнюється `index_sha?`.
- **Тести:**
  - blast-helpers: `index_sha` присутній і відсутній;
  - it: фейковий `repoIntel.getIndexState` → `index_sha` у тілі; degraded → немає поля;
  - картка: href містить `index_sha`, коли він є, інакше `head_sha`.
- `server/specs/blast-radius.md` і `client/specs/blast-radius.md`: рішення C оновлено.

### Після рев'ю редакції 3 (security SUGGESTION, прийнято власником)

- `index_sha` у контракті (обидві копії): `z.string().regex(/^[0-9a-f]{7,64}$/).optional()`, тобто тільки hex. Тест: `contracts.test.ts`.
- MCP `get_blast_radius`: рядки з репозиторію (`name`, `file`, `kind`, `symbol`, `endpoints`, `crons`, `summary`) проходять через `clip(…, 300)` з `redact`, як у сусідніх інструментах. Числа і структура не змінюються. Тест: `mcp/test/blast-clip.test.ts`.
  - Відповідь MCP і браузера збігається для рядків до 300 символів. Довші MCP обрізає, а браузер показує повністю.
