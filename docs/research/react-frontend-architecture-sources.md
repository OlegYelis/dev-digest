# React / Frontend architecture — джерела для майбутнього skill

Research: 2026-11-28. Мета: зібрати авторитетні джерела, з яких потім буде складено skill
(і README з посиланнями) про структуру фронтенд-коду.

Позначки:
- **[P]** — першоджерело (офіційні доки / автор підходу).
- **[S]** — вторинне (переказ, інтерпретація) — тільки як підкріплення.
- ✅ — URL прийшов у результатах пошуку; 🔎 — канонічний URL, текст ще не відкривали, перевірити перед цитуванням.

> Ніяке з джерел, крім текстів сторінок, ще не читалось повністю — тези нижче з пошукових сніпетів.
> Перед написанням skill кожне [P] треба відкрити й звірити формулювання.

---

## 1. Де мають лежати компоненти (структура папок)

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 1.1 | [Bulletproof React — Project Structure](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md) 🔎 (дзеркало ✅: [doorahmie/bulletproof-react](https://github.com/doorahmie/bulletproof-react/blob/master/docs/project-structure.md)) | P | `src/app` (routes, providers), `src/features/<name>` (api, components, hooks, stores, types, utils), спільне — `components/`, `hooks/`, `lib/`, `utils/`. Фічі не імпортують одна одну; компонує їх app-шар. |
| 1.2 | [Feature-Sliced Design — документація](https://feature-sliced.design/) 🔎 (репо ✅: [feature-sliced/documentation](https://docsearch.algolia.com/mcp/docs/repo/feature-sliced/documentation)) | P | Layers (app → pages → widgets → features → entities → shared) × slices (домен) × segments (`ui`, `api`, `model`, `lib`, `config`). Імпорт лише з нижчих шарів; публічний API слайсу. |
| 1.3 | [Steiger — лінтер для FSD](https://docsearch.algolia.com/mcp/docs/repo/feature-sliced/steiger) ✅ | P | Правила: сегменти тільки всередині слайсу; slice groups — лише коли плоска структура стала незручною. |
| 1.4 | [Robin Wieruch — React Folder Structure Best Practices](https://robinwieruch.de/react-folder-structure) ✅ | P | Еволюція від одного файлу до feature-папок; поруч із компонентом — `utils.ts`, `constants.ts`, тести. |
| 1.5 | [Josh Comeau — Delightful React File/Directory Structure](https://www.joshwcomeau.com/react/file-structure/) ✅ | P | Альтернативна позиція: групувати за функцією (`components/`, `hooks/`, `helpers/`), папка на компонент + `index` re-export. Корисно як контраргумент. |
| 1.6 | [Next.js — Project Structure and Organization](https://nextjs.org/docs/app/getting-started/project-structure) ✅ | P | `_private` папки, `(route groups)`, колокація в `app/`; стратегії: все поза `app`, або split by feature/route. Головне — консистентність. Прямо стосується `client/` у цьому репо. |
| 1.7 | [Legacy React docs — File Structure FAQ](https://legacy.reactjs.org/docs/faq-structure.html) ✅ | P | Офіційно React не має позиції; групувати за фічею або типом; не більше 3–4 рівнів вкладеності. |
| 1.8 | [Kent C. Dodds — Colocation](https://kentcdodds.com/blog/colocation) ✅ | P | «Place code as close to where it's relevant as possible». Тести, стилі, стан — поруч із компонентом. |
| 1.9 | [Screaming Architecture — evolution of a React folder structure (Profy.dev)](https://dev.to/profydev/screaming-architecture-evolution-of-a-react-folder-structure-4g25) ✅ | S | Покроковий рефакторинг від type-based до feature-based. |
| 1.10 | [Learning JavaScript Design Patterns, ch.14 — Application Structure for React](https://www.oreilly.com/library/view/learning-javascript-design/9781098139865/ch14.html) ✅ | P (книга, Addy Osmani) | Огляд підходів group-by-feature vs group-by-type. |

## 2. Як розбивати компоненти

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 2.1 | [react.dev — Thinking in React](https://react.dev/learn/thinking-in-react) 🔎 | P | Розбити UI на ієрархію за single responsibility; мінімальний стан; де живе стан. |
| 2.2 | [react.dev — Keeping Components Pure](https://react.dev/learn/keeping-components-pure) 🔎 | P | Рендер — чиста функція; побічні ефекти — в обробниках/ефектах. |
| 2.3 | [Dan Abramov — Presentational and Container Components (з оновленням 2019)](https://medium.com/@dan_abramov/7ca2f9a7c7d0) ✅ | P | Сам автор більше не радить жорстко ділити: hooks дають те саме розділення без зайвих компонентів. |
| 2.4 | [patterns.dev — Container/Presentational](https://www.patterns.dev/react/presentational-container-pattern) ✅, [Hooks pattern](https://www.patterns.dev/react/hooks-pattern) 🔎, [Compound pattern](https://www.patterns.dev/react/compound-pattern) 🔎 | P | Каталог патернів композиції; hooks замість container-компонентів. |
| 2.5 | [Airbnb React/JSX Style Guide](https://github.com/airbnb/javascript/tree/master/react) ✅ | P | Один компонент на файл, PascalCase для імен файлів і компонентів. |
| 2.6 | [Vercel — composition-patterns / react-best-practices skills](https://github.com/vercel-labs/agent-skills) ✅ | P | Готові agent skills (продуктивність + композиція) — орієнтир формату й правил. |

## 3. Константи, utils / helpers / lib

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 3.1 | Bulletproof React (1.1) | P | `utils/` — чисті спільні функції; `lib/` — преконфігуровані обгортки бібліотек (api-client, query-client); `config/` — env/глобальні константи. |
| 3.2 | FSD (1.2) — сегменти `lib` та `config` | P | Хелпери й константи належать слайсу, у `shared/` — тільки справді доменно-нейтральне. |
| 3.3 | Robin Wieruch (1.4) | P | `constants.ts` / `utils.ts` поруч із компонентом; виносити вгору тільки коли з'являється другий споживач. |
| 3.4 | [Kent C. Dodds — AHA Programming](https://kentcdodds.com/blog/aha-programming) ✅ | P | Avoid Hasty Abstractions: не виносити в спільні utils до появи реального патерну; «prefer duplication over the wrong abstraction» (Sandi Metz). |
| 3.5 | [TkDodo — Please Stop Using Barrel Files](https://tkdodo.eu/blog/please-stop-using-barrel-files) ✅ | P | `index.ts`-реекспорти в коді застосунку шкодять (tree-shaking, циклічні імпорти, швидкість тулінгу). Контраргумент до 1.5. |
| 3.6 | [Biome — noBarrelFile](https://biomejs.dev/linter/rules/noBarrelFile) ✅ | P | Лінт-правило для 3.5. |
| 3.7 | [Tao of React — Alex Kondov](https://alexkondov.com/tao-of-react/) 🔎 | P | Окреме місце під спільні компоненти, хуки, константи, утиліти з самого початку; модульна організація. |

## 4. Де бізнес-логіка

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 4.1 | [Martin Fowler / Juntao Qiu — Modularizing React Applications with Established UI Patterns](https://martinfowler.com/articles/modularizing-react-apps.html) ✅ | P | Шари view → hooks (стан/поведінка) → domain models (чиста логіка) → data/API. Логіка поза JSX, тестується без React. |
| 4.2 | [react.dev — Reusing Logic with Custom Hooks](https://react.dev/learn/reusing-logic-with-custom-hooks) ✅ | P | Хуки ховають деталі, компонент виражає намір; хуки ділять логіку, не стан. |
| 4.3 | [react.dev — You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect) ✅ | P | Похідні значення рахувати під час рендеру; ефекти — тільки для зовнішніх систем. |
| 4.4 | [Next.js — Data Security / Data Access Layer](https://nextjs.org/docs/app/guides/data-security) ✅ | P | DAL + `server-only`: доступ до даних, авторизація й DTO — в окремому серверному шарі, не в компонентах. |
| 4.5 | [Next.js blog — Security of Server Components & Actions](https://nextjs.org/blog/security-nextjs-server-components-actions) ✅ | P | Те саме, з обґрунтуванням. |

## 5. Стан і дані (server state vs client state)

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 5.1 | [react.dev — Choosing the State Structure](https://react.dev/learn/choosing-the-state-structure) 🔎 | P | Групувати пов'язаний стан, не дублювати, не зберігати похідне, тримати плоским. |
| 5.2 | [Kent C. Dodds — State Colocation will make your React app faster](https://kentcdodds.com/blog/state-colocation-will-make-your-react-app-faster) ✅ | P | Стан і провайдери — якомога ближче до місця використання. |
| 5.3 | [Kent C. Dodds — Application State Management with React](https://kentcdodds.com/blog/application-state-management-with-react) 🔎 | P | Не все в глобальний стор; server cache окремо від UI-стану. |
| 5.4 | [Kent C. Dodds × Tanner Linsley — UI state vs server state](https://kentcdodds.com/chats/03/12/tanner-linsley-separates-ui-state-and-server-state) ✅ | P | Server state — кеш, керувати бібліотекою (TanStack Query/SWR). |
| 5.5 | [TkDodo — Effective React Query Keys](https://tkdodo.eu/blog/effective-react-query-keys) ✅ | P | `queries.ts` у фічі, query-key factory, експортувати тільки кастомні хуки. |
| 5.6 | [TkDodo — The Query Options API](https://tkdodo.eu/blog/the-query-options-api) ✅ | P | `queryOptions` як одиниця перевикористання замість лише хуків. |

## 6. Примусове дотримання меж (tooling)

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 6.1 | [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries) ✅ | P | Описати типи елементів (app/features/shared) і дозволені напрями імпорту. |
| 6.2 | Bulletproof React — `import/no-restricted-paths` (див. 1.1) 🔎 | P | Заборона cross-feature імпортів та shared → features. |
| 6.3 | Steiger (1.3) | P | Лінтер для FSD. |

## 7. Next.js (App Router) — архітектура, не продуктивність

Контекст `client/`: усі запити йдуть у зовнішній Fastify API (`lib/api.ts`) через React Query
хуки (`lib/hooks/*`). У `client/` немає `"use server"` / `server-only`, а `"use client"` стоїть
у ~35 файлах. Тому DAL і Server Actions (4.4, 7.6) зараз описують **майбутній** стан, а не поточний.

| # | Джерело | Тип | Ключова теза |
|---|---|---|---|
| 7.1 | [Next.js — Project Structure](https://nextjs.org/docs/app/getting-started/project-structure) ✅ (= 1.6), [Layouts and Pages](https://nextjs.org/docs/app/getting-started/layouts-and-pages) 🔎 | P | `app/` — це тільки маршрутизація; `_private` папки та `(groups)`; три стратегії розміщення (поза `app`, у `app` верхнього рівня, split by feature/route). |
| 7.2 | [Next.js — Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) ✅ | P | За замовчуванням — Server Component; `"use client"` лише на інтерактивних «листках». |
| 7.3 | [Next.js — The Server and Client Boundary](https://nextjs.org/docs/app/guides/server-and-client-boundary) ✅ | P | `"use client"` — межа в графі модулів: код переходить через імпорти, дані — через серіалізовані props. |
| 7.4 | [Next.js — Composition Patterns](https://nextjs.org/docs/app/building-your-application/rendering/composition-patterns) ✅ | P | Server-компоненти передаються в client-компоненти як `children`; сторонні client-only бібліотеки обгортаються у власний client-компонент; провайдери якомога глибше. |
| 7.5 | [Next.js — Fetching Data](https://nextjs.org/docs/app/getting-started/fetching-data) ✅, [Data Fetching Patterns (v14)](https://nextjs.org/docs/14/app/building-your-application/data-fetching/patterns) ✅ | P | Дані — на сервері, де можливо; на клієнті — SWR/React Query; передача promise у client-компонент через `use`; паралельні запити замість водоспадів. |
| 7.6 | [Next.js — Server Actions / Updating Data](https://nextjs.org/docs/app/api-reference/functions/server-actions) ✅ | P | `actions.ts` з `"use server"`, поруч із маршрутом або фічею; кожна action — публічний endpoint, тому авторизація всередині. |
| 7.7 | [Next.js — Backend for Frontend guide](https://nextjs.org/docs/app/guides/backend-for-frontend) ✅ | P | Next.js як BFF перед зовнішнім API: Route Handlers для валідації/авторизації/трансформації, rewrites — для простого проксі. **Прямо стосується `client/` ↔ Fastify.** |
| 7.8 | [Next.js blog — Building APIs with Next.js](https://nextjs.org/blog/building-apis-with-nextjs) ✅ | P | Те саме від команди Next.js: BFF-патерн, коли потрібні Route Handlers. |
| 7.9 | [Next.js — Data Security / DAL](https://nextjs.org/docs/app/guides/data-security) ✅ (= 4.4) | P | Серверний доступ до даних і авторизація — в окремому DAL з `server-only`. |
| 7.10 | [TanStack Query — Advanced Server Rendering](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) ✅ | P | Prefetch у Server Component → `HydrationBoundary` → client-компонент з `useQuery`. Не використовувати Server Actions як `queryFn`. Найближче до поточного стеку `client/`. |
| 7.11 | [Next.js — TanStack Query guide](https://nextjs.org/docs/app/guides/client-side-data-fetching/tanstack-query) ✅ | P | Офіційна інтеграція: новий QueryClient на кожен серверний рендер, один — у браузері. |
| 7.12 | [Dan Abramov — The Two Reacts](https://overreacted.io/the-two-reacts/) ✅, [What Does "use client" Do?](https://overreacted.io/what-does-use-client-do/) ✅, [How Imports Work in RSC](https://overreacted.io/how-imports-work-in-rsc/) ✅ | P | Ментальна модель RSC: два середовища, директиви як двері між ними. Обґрунтування для правил 7.2–7.4. |
| 7.13 | [Josh Comeau — Making Sense of React Server Components](https://www.joshwcomeau.com/react/server-components/) ✅ | P | Зрозуміле пояснення меж server/client. |
| 7.14 | [Robin Wieruch — Feature-based React Architecture](https://www.robinwieruch.de/react-feature-architecture/) ✅ | P | `src/features/<domain>/{components,queries,actions}` поруч із тонким `app/`. Приклад: `features/comment/queries/get-comments.ts`. |
| 7.15 | [Vercel Academy — Client/Server Boundaries](https://vercel.com/academy/nextjs-foundations/client-server-boundaries) ✅ | P | Практичні демо: мінімальна client-межа, патерн «server children». |
| 7.16 | [MakerKit — Server Actions vs Route Handlers](https://makerkit.dev/blog/tutorials/server-actions-vs-route-handlers) ✅ | S | Actions — для мутацій з власного UI, Route Handlers — для вебхуків, зовнішніх клієнтів і HTTP-кешування. |

Перетин із наявним skill `next-best-practices`: він уже має `file-conventions.md`, `rsc-boundaries.md`,
`data-patterns.md`, `route-handlers.md`. Новий skill має **посилатися** на них, а не копіювати, і
відповідати на питання «де лежить код» (`app/` vs `features/` vs `lib/`, де живуть query-хуки,
де межа `"use client"`).

---

## Вже є в репо (врахувати, щоб не дублювати)

- `.claude/skills/react-best-practices/` — вже покриває частину правил (розмір компонента, логіка в хуках, container/presentational). Новий skill має фокусуватись на **розміщенні коду**, а не дублювати це.
- `.claude/skills/next-best-practices/` — file conventions Next.js.
- `.claude/skills/frontend-ui-architecture/` — лише порожній каркас (`evals/*/graders`, `references/`), без `SKILL.md`. Схоже на заготовку саме під цей skill.
- Поточна конвенція `client/`: `app/<route>/_components/<Component>/` з вкладеними `_components/` — це Next.js private folders + колокація (1.6, 1.8).
- Обмеження з `CLAUDE.md`: `.claude/skills/**` синхронізується з `skills-lock.json` — локальний skill треба буде або виключити з синку, або тримати як `engineering-insights/`.

## Відкриті питання для skill

1. Базова модель: Bulletproof-style (`features/`) чи FSD (шари)? Для поточного розміру `client/` Bulletproof + Next.js колокація простіші.
2. Barrel files (`index.ts`) — так чи ні? (1.5 vs 3.5)
3. Поріг «виносити в shared»: другий споживач (3.3/3.4) — пропоную як правило.
4. Next.js: чи лишати `app/` як місце для фіч (`_components/`, як зараз), чи переходити до `features/` + тонкого `app/` (7.1, 7.14)?
5. Чи робити Next.js BFF перед Fastify (7.7), чи лишити прямі запити з клієнта, а skill описати під поточну модель «React Query на клієнті» (7.10)?
