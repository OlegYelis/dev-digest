# API Contract Reviewer: джерела для скілів

Research: 2026-11-29. Скіли лежать у `docs/demo/skills/<name>/SKILL.md`, їх імпортують через UI
(Skills → Import, `.md`) або через URL.

| Скіл | Тип | Основні джерела |
|---|---|---|
| `breaking-change` | rubric | Google AIP-180, Zalando (Compatibility), Azure Breaking Changes Policy, oasdiff |
| `response-schema` | rubric | AIP-180 (type/default changes), Stripe (open та closed enums), Zalando (robustness: додавати тільки optional) |
| `semver-discipline` | convention | semver.org 2.0.0, Conventional Commits 1.0.0, AIP-185 (major-версія в URL) |
| `deprecation-policy` | convention | RFC 9745 (Deprecation), RFC 8594 (Sunset), Zalando (Deprecation), GraphQL `@deprecated`, OpenAPI `deprecated` |

## Джерела
- [Google AIP-180: Backwards compatibility](https://google.aip.dev/180): wire та semantic сумісність. Видалення, зміна типу, зміна default у межах major-версії ламають клієнтів.
- [Google AIP-181: Stability levels](https://google.aip.dev/181), [AIP-185: Versioning](https://google.aip.dev/185)
- [Zalando RESTful API Guidelines](https://opensource.zalando.com/restful-api-guidelines/): розділи Compatibility та Deprecation («MUST reflect deprecation in API specifications», заголовки Deprecation/Sunset).
- [RFC 9745: The Deprecation HTTP Header Field](https://www.rfc-editor.org/rfc/rfc9745.html) (березень 2025): формат `@<unix-ts>`, `Link rel="deprecation"`.
- [RFC 8594: The Sunset HTTP Header Field](https://www.rfc-editor.org/rfc/rfc8594): HTTP-date. Sunset не може бути раніше за Deprecation.
- [oasdiff: BREAKING-CHANGES.md](https://github.com/tufin/oasdiff/blob/v1.10.16/BREAKING-CHANGES.md): каталог із понад 100 перевірок breaking changes в OpenAPI (`oasdiff checks`). Можна використати як детермінований pre-check.
- [Azure: approach to versioning and avoiding breaking changes](https://devblogs.microsoft.com/azure-sdk/azure-approach-to-versioning-and-avoiding-breaking-changes/), [Microsoft api-guidelines (Azure)](https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md)
- [Stripe: API upgrades](https://docs.stripe.com/upgrades), [Stripe: enums](https://docs.stripe.com/api/enums): open enum можна розширювати, closed не можна. Навіть Stripe позначає частину нових значень enum як Breaking.
- [Semantic Versioning 2.0.0](https://semver.org/), [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) (`feat!`, `BREAKING CHANGE:`)
- GraphQL `@deprecated(reason:)` ([spec](https://spec.graphql.org/October2021/#sec--deprecated)). Deprecated-аргументи мають бути optional ([Apollo](https://www.apollographql.com/docs/apollo-server/schema/directives)).

## Рішення
- Межі між скілами: `breaking-change` покриває весь контракт (запит, маршрути, семантику). `response-schema` перевіряє тільки форму відповіді: там «безпечний напрямок» протилежний запиту. `semver-discipline` звіряє версію зі змінами. `deprecation-policy` перевіряє процес видалення. Скіли посилаються один на одного за назвою, щоб уникнути дублів findings.
- Новий enum-value у відповіді позначається як medium-ризик, а не як беззаперечний break, бо це залежить від того, open чи closed enum (Stripe).
- Тексти перевірено через `previewSkillImport` і `scanForInjection`: валідне kebab-ім'я, injection = `[]`.
