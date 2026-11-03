# Зона qa-gates — фаза 1, этап 1: SEO- и фид-гейты

> Гейты SPEC §6.3–6.4 по `dist`: `seo-assert`, `link-graph`, `uniqueness`, `feeds-assert`, `seo-lock` (+ `[url-lock]`), образец `seo/fixtures/yml-sample.xml`, `e2e/seo/**`. Ядро — SPEC §6.3, §6.4, §7.2; модуль — `docs/spec/50-seo.md` §50.3–§50.14 (D33, D60, D62, D79, D89, D90, D92–D94, D101, D106). Пути — от `site/`. Порт зоны — 4412, `astro dev` — 4312.

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 208 файлов, 0 ошибок, 0 предупреждений |
| vitest | ✅ 601 тест (свои — 81: seo-assert 42, feeds-assert 14, link-graph 11, uniqueness 7, seo-lock 7); `spike-lib` qa таймаутит под нагрузкой (LA ≈ 25), отдельно — зелёный (просьба qa) |
| Гейты на нарочно сломанном | ✅ каждый код правила — свой тест: образцовый мини-сайт (`seo/fixtures/mini-site.mjs`) чист, одна поломка — ровно её код; фиды — на настоящем каталоге (627 лотов) через `seo/fixtures/feeds-sample.mjs` |
| e2e `e2e/seo/**` | ✅ 6 из 6 на сборке зоны (chromium-360/1440); на нарочно сломанном (сервер open, ожидание closed) — `[asset-noindex]` красный |
| prettier, zone-guard qa-gates | ✅ / ✅ |
| Сборка зоны (`zone.sh build`, через `slot.sh`) | ✅ 2 страницы (каркас фазы 0) за 8 с |
| Гейты на сборке зоны (open) | seo-assert: ❌ 2 (дефекты core на 404: `[nbsp]`, `[og]`), △ 47; link-graph: ❌ 1 (`[menu-footer]` 404, core), △ 95; uniqueness ✅ △ 37; feeds-assert ✅ △ 2 (фидов ещё нет); seo-lock — «эпоха не прибита» |
| feeds-assert на сборке data (`.builds/data`, только чтение) | YRL: 627 офферов — 0 ошибок; YML: 26 строк — 88 ошибок значений `param` (передано data) |
| Lighthouse mobile (сборка зоны, LA ≈ 21) | T01 100 · 100 · 100 · 100 (LCP 951 мс, CLS 0; `[lcp-element]` — временная главная, pending); T29e 100 · 100 · 100 (без SEO по §6.1), LCP 937 мс |
| Витрина `/dev/qa-gates/` (360, 1440) | ✅ снята, overflow 320/360/390/1440 — 0; маршрут — просьба core (ZONES) |

Собственных шаблонов и эталонов у зоны нет (`zones.json`: `templates: []`): LH — на существующих страницах сборки зоны.

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/seo-assert.mjs --dist dist-audit [--mode open|closed|prod] [--site https://…] [--zone <z>] [--only h1,og] [--json f.json] [--quiet]
node scripts/link-graph.mjs   --dist dist-audit [--zone <z>]
node scripts/uniqueness.mjs   --dist dist-audit [--zone <z>]
node scripts/feeds-assert.mjs --dist dist-audit --profile realty   # realty = YRL + YML; yml · yrl — по одному; direct — P1
node scripts/seo-lock.mjs --check [--dist dist-audit]              # [url-lock]; без seo/epoch.lock — «–», код 0
LEGEND_EPOCH=2026-11-01 node scripts/seo-lock.mjs --write --epoch 2026-11-01 [--dry-run]   # фаза 2, интегратор
npx vitest run scripts/{seo-assert,link-graph,uniqueness,feeds-assert,seo-lock}.test.ts
BASE_URL=https://localhost:4412 OUT_DIR=../.builds/qa-gates npx playwright test e2e/seo --project chromium-1440 --project chromium-360
```

- Вывод: `✗ [код] /путь: суть` — ошибка (verify берёт строки `✗`), `△ [код] …` — предупреждение; итог без `✗`; exit 1 — есть ошибки. `--json` — полный список.
- **pending** (D112): нарушение на странице шаблона, у которого в `templates.json` нет сданной записи, — предупреждение «шаблон T03 не сдан»; `--zone z` — свои эталоны зоны сданы. Файлы чужих зон, у которых нет источника (`src/pages/{robots.txt,sitemap.xml,llms.txt}.ts` — core, `src/pages/feeds/*.xml.ts` — data, `public/og/*.jpg`, `public/favicon*` — media, `src/content/` — content), — предупреждение «… ещё не сдала …». `[orphan]` и `[depth]` — ошибки только после интеграции (все шаблоны сданы).
- Сайт — `--site`, `PUBLIC_SITE_URL` или `https://localhost` (профиль audit); режим — `--mode` или `INDEXING_MODE` (open).

## Что сделано

- **`scripts/seo-assert.mjs`** — гейт и общая библиотека разбора `dist` без зависимостей: дерево HTML с текстом (`parseHtml`, `textOf`), строгий XML (`parseXml`), страница (`parsePage`: мета, H1 `.main`/`.rest`, JSON-LD `@graph`, ссылки с областью header·nav·footer·menu·main и признаком `<template>`), контекст (`loadContext`: `published()`, `lifecycle.json`, `landings.json`, `templates.json`, данные data — `loadData`: сводки выдачи, состояние ЖК, `roomsLegal`). Правила страницы: `[h1]` `[morph]` `[len]` `[desc-all]` `[mode]` («· демо» только в open, bot-meta по ix и режиму, общий robots без noindex, verification, `taxID`/`geo`/`sameAs`/`contactPoint`, ИНН вне `#rekvizity`) `[intent-kw]` (своя таблица 50 §50.8 п. 2) `[h1-title]` (i и c) `[nbsp]` `[repeat]` `[canonical]` `[404]` `[og]` (D62, og:url, og:title, размеры) `[ad-meta]` `[jsonld]` `[schema-ban]` `[schema-req]` (таблица 50 §50.9) `[jsonld-visible]` `[price-sync]` `[count-sync]`. Правила сайта: `[route-contract]` (dist ⊆ ROUTES/FILES/published(), published() ⊆ dist, меню и футер ⊆ published()) `[redirect-chain]` `[canonical-target]` `[og]` (файлы ≤ 120 КБ, 1200 × 630) `[favicon]` (30 §30.16.2) `[asset-noindex]` (заголовки `hosting()` по FILES и режиму) `[robots]` `[clean-param-sync]` `[llms]` `[sitemap]` `[lastmod]` `[imgloc]` `[jsonld-id]` `[dup]` (i + c) `[question]` `[facet-min]` (пороги D94 заново по данным).
- **`scripts/link-graph.mjs`** — `[href]` (404, слэш, 301, nofollow, `#`) `[param-href]` `[link-text]` `[menu-footer]` `[orphan]` `[depth]` (T03 ≤ 1, T05/T09 ≤ 2, лот ≤ 4, прочие ≤ 3; без `<template>`) `[money-links]` `[must-link]` (каркас и шаблоны по 50 §50.12) `[karta]`.
- **`scripts/uniqueness.mjs`** — `[text]` (шинглы 5 слов: ЖК ≥ 0,8, ЖК × тип с T04 ≥ 0,6, T16 с T15 ≥ 0,6, T07 ≥ 0,4, T23a ≥ 0,8; фильтр шаблона — > ½ сайта и ≥ 75 % группы от 4 страниц) `[words]` (50 §50.13; D94 п. 5 — предупреждения) `[kw-stuff]` `[facet-text]` (frontmatter `landings.{tip}` и `pages/kvartiry/{facet}.md`).
- **`scripts/feeds-assert.mjs`** — YRL `realty` и YML «Квартиры в ЖК»: `[xml]` `[yrl]` `[yml]` (категории, сеты, оффер ЖК, группы, планировки; имена и значения `param` по образцу) `[feed-url]` `[feed-desc]` (концовка `feedDescription()` в виде tpMeta, ≤ 1 000) `[feed-geo]` `[price-sync]` `[count-sync]`; ожидания — `feedExpect()` по данным (627 офферов; YML — 4 ЖК, 10 групп ТЗ и ОЯ, 12 планировок СГ и СЛ).
- **`scripts/seo-lock.mjs`** — `parseLock`/`formatLock`/`mergeLock`/`checkLock`/`pinnedEpoch`; `--check` (`[url-lock]`: исчезнувший без 301, 301 в пустоту, дата > эпохи, путь вне ROUTES, нет в dist; новый URL — предупреждение), `--write` только на прибитой эпохе и при `asOf` = эпохе; из lock не удаляет, даты не меняет.
- **`seo/fixtures/yml-sample.xml`** — образец по справке Вебмастера (сверено 03.11.2026): имена всех `param` справки + своё «Этажи», значения и структура (сеты, оффер ЖК, группа, планировка). **`mini-site.mjs`** — образцовый сайт для тестов; **`feeds-sample.mjs`** — образцовые YRL и YML из данных (эталон разметки для data).
- **`e2e/seo/pages-structure.spec.ts`** — один видимый H1 ненулевого размера = `meta().h1` (контекст — `published()` + проекции, `e2e/seo/meta-ctx.ts`); pending — аннотация. **`e2e/seo/http.spec.ts`** — 404 со статусом, слэш одним 301 → 200, регистр — 404, 301 из lifecycle одним шагом, X-Robots-Tag и Content-Type по FILES и `INDEXING_MODE`.
- **`src/dev/qa-gates.astro`** — витрина: сводка гейтов по сборке зоны, сниппеты страниц с длинами (`<meter>`), нарушения: ошибки списком, предупреждения свёрнуты по правилу.

## Решения и отклонения

1. **Независимость гейтов.** Нормативные таблицы (INTENT, FACET.kw, привязка OG D62, схемы 50 §50.9, AI_BOTS) — своими копиями в гейтах, не импорт `lib/seo.ts`: гейт не проверяет код им же. `published()`, `ROUTES`/`FILES`, `cleanParam()`, `hosting()`, проекции data — импорт (это контракты §7.3, а не проверяемая реализация).
2. **«От X» на странице** — текст первого `[data-price]` в `<main>` («от 11,8 млн ₽» сверяется с `ceil(min/1e5)/10`, рубли — точно); «N в продаже» — первый `[data-count]`.
3. **Заглушка JSON-LD** — узел только из `@id`, `@type`, `url`, `name`, чей `url` ведёт на другую страницу; полный узел должен быть на ней.
4. **`[morph]`** — латиница в title/description/H1 запрещена, кроме римских кварталов («IV кв.») и «cookie» (по ответу core).
5. **`[llms]` ≤ 4 КБ — байты UTF-8** (50 §50.11). Core считает 4 096 знаков — вопрос передан core (нужно D, если знаки).
6. **Значения `param` YML** проверяются по справке (не только имена): `Тип предложения` — только «Продажа» (у «Окоёма» нет аренды).
7. **ТХ в YRL** — без `<floor>` (обязателен у квартир), `lot-area` в «сотка».
8. **`[words]` T03** — без текста `<details>` (50 §50.13); H1 входит в объём `<main>`.
9. **Фильтр шаблона в `[text]`** — только в группах от 4 страниц: в паре «≥ 75 % группы» = «любой общий шингл», копия была бы невидима.

## Заглушки

Нет: меток «TODO» в файлах зоны — 0.

## Просьбы другим зонам (`.builds/inbox/<зона>.md`, 03.11.2026)

| Зона | Что |
|---|---|
| core | `Head.astro`: og:title снимает бренд до « · демо» (404 красный `[og]`); `tpMeta()` и U+00A0 (`[nbsp]`, вслед за data); футер без `/zhk/` (`[menu-footer]`); `'qa-gates'` в `ZONES` `astro.config.mjs`; ответы по SEO-слою (llms.txt в байтах, формат lock, `published()` и lock) |
| qa | verify: строки `△` → предупреждения, `--zone` гейтам, команда `seo-mode`, `seo-lock --check --dist`; known.json на 3 дефекта core; `lint-styles` падает на симлинке `src/assets/media`; `zone.sh dev --ignore-lock` (общий lock astro dev через `node_modules`); таймаут `spike-lib.test.ts` |
| data | значения `param` YML (88 ошибок), структура сетов и строк, образец и эталон разметки; YRL — чисто |

## Входящие

- **data — «образец YML и проверщик фидов»:** образец `seo/fixtures/yml-sample.xml` готов — имена и значения по справке; ваши «Звонок», «Новостройка», «Квартира» в «Тип предложения», «студия»/«4 и больше», «7–9», «Предчистовая» — не по справке (подробно — inbox/data.md). `xml.ts` data не беру: у гейта свой строгий разбор (`parseXml` в seo-assert, тест на 7 видах поломок) — гейт не должен зависеть от проверяемого генератора; структурный проверщик `spec.ts` дополняет, не заменяет.
- **core — «SEO-слой для seo-assert»:** `[h1-title]` — только i и c ✅; латиница — исключения «IV кв.» и «cookie» ✅; llms.txt — гейт считает байты (вопрос к ядру — в inbox/core.md); `e2e/seo/meta-ctx.ts` передаёт в `meta()` и `path` (ваш `meta(t, {path})`), и поля проекций (заглушка D120).

## Этап 2 (не сделано)

`scripts/{lint-ads,lint-content}.mjs`, `scripts/qa/{iptc,pdf,storage}-check.mjs`, `e2e/legal/**` (70 §70.8–§70.15, SPEC §6.5).
