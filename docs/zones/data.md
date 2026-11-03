# Зона data — фаза 0

> Легенда, каталог, генератор, zod-контракт данных, загрузчик, индексы и проекции, цены, клиентский JSON, посадочные.
> Ядро — `docs/spec/SPEC.md` §2, §3 п. 3–4, §6.6, §7.2–7.3 А; модуль — `docs/spec/10-data.md`. Пути — от `site/`. Порт зоны — 4402.

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| Повтор генерации | ✅ два прогона — одни sha256 (`generate.test.ts`, `node scripts/catalog/check.mjs`) |
| Счёт SPEC §2 (`legendSync()` = `[]`) | ✅ 1 900 квартир + 58 ТХ (+ 26 помещений, 19 в продаже); свободно 627, бронь 43, страниц лотов 670 (ТХ 3); ВЛ на сайте 90 + 12 |
| Статусы очередей — снимок 02 §8 | ✅ sg-1 3/1/0/212 · sg-2 8/2/0/202 + ТХ 2/1/0/33 · sl-1 6/2/0/64 · tz-1 82/9/15/192 · tz-2 154/9/31/120 · oy-1 140/9/10/141 · oy-2 232/10/48/50 |
| Инварианты §6.6 и 10 §10.10 (`invariants()` в load.ts — иначе сборка падает) | ✅ ppm в коридоре, бюджеты ± 5 %, стояк не убывает, id и номера уникальны, `statusDate`/`updatedAt` ≤ asOf, `priceOld > price`, гейты очередей, стройка |
| `assertCapacity` | ✅ размещение, `placement()`, квартир в корпусе = §10.5, доли ± 2 п. п., 50 FloorPlan (ОЯ 11 · ТЗ 13 · СГ 9 · СЛ 6 · ВЛ 11) |
| Цена — 10 фикстур §10.9 | ✅ точное равенство; «от»: СГ 15,8 · СЛ 60,2 · ТЗ 11,8 · ОЯ 9,8 млн ₽; акция `tz-terrasy-5` — 34 лота, min ppm 316 900 |
| Факты D100 (`companyFacts()`) | ✅ 102 894 → «более 100 000 м²», 9 из 9, передано 1 121, строится 98 313 → «≈ 95 000 м²», 1 354 |
| Посадочные D94 → `seo/landings.json` | ✅ T05 — 17, T16 — 10 (= 10 §10.8 поштучно), у порога — 10 |
| Клиентский JSON (D18) | ✅ 670 строк, 627 свободных, 39,8 КБ → **6,4 КБ br** (≤ 16); `lotSlots` строки = SSR на всех 670 |
| `seo.test.ts` (D90) | ✅ title, H1, description 670 лотов уникальны в `closed` и `open`, title ≤ 60 (в `open` база ≤ 53 + « · демо»), title ≠ H1 |
| Эпоха `LEGEND_EPOCH=2027-02-01` | ✅ каталог грузится, инварианты и `[legend-sync]` зелёные, даты + 92 дня, кварталы + 1 |
| Сверка с прототипом 10-data-proto | ✅ строка-пример §10.14 `oy-k1-26` (13 657 290 ₽, 1,5 км, 120°, 9,4 ч) совпадает побайтно |
| Шахматка (по данным) | 12 страниц (2 i + 10 n: у всех корпусов n ≥ 2 есть свободные), 1 252 ячейки |
| `vitest run` · `astro check` · `tsc` · `npm run build` | ✅ 257 тестов (из них data — 86) · 0 ошибок · 0 · сборка `dev` и `audit/open` с `LEGEND_EPOCH=2027-02-01` |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/catalog/generate.mjs           # src/data/catalog/{sg,sl,tz,oy,vl}.json + manifest.json (в git)
node scripts/catalog/check.mjs              # prebuild 3: повтор генерации = файлам в git, иначе exit 1
node scripts/catalog/client.mjs             # prebuild 4: src/.generated/catalog.json на эпохе сборки (LEGEND_EPOCH)
node scripts/catalog/landings.mjs [--check] # seo/landings.json на 2026-11-01
npx vitest run src/lib/catalog src/lib/pricing.test.ts scripts/catalog
```

После правки `projects.yaml`, `offers.yaml`, `catalog.config.ts` или `plans/derived.json` — `generate.mjs`, затем `landings.mjs`.

## Что сделано

- **Данные** (`src/data/`): `projects.yaml` — легенда §2 (5 ЖК, 9 очередей, `early.queues[]` — 6 ранних очередей с РВЭ и ключами, D100; СЗ и ГК, 3 декларации, `classSpec` 01 §5.4, `pricing` §10.9, `views` и `near`, `seo {place, okrug}`, `feed`, паркинг и кладовые, POI по 6, стройка ТЗ и ОЯ × 4 месяца — **единственный источник процентов и стадий**, D47, D95); `catalog.config.ts` — 43 планировки, 21 шаблон этажей, 44 корпуса и блока ТХ, коммерция, цели квартирографии; `company.ts` (D96); `market.json` (10 §10.16); `documents.json` (29 образцов, 10 §10.20); `offers.yaml` (3 акции, тексты 70 §70.6.2).
- **Контракт** `src/types/catalog.ts`: zod `.strict()` §7.3 А1 (Project, Phase, Building, Section, Lot — квартира, ТХ, коммерция, Layout, FloorPlan, PlanGeometry, Promo, DocumentItem, ConstructionUpdate, NewsItem, GuideItem, Poi, GenplanFile, LocationFile, Market, MortgagePrograms, Company), даты легенды брендированы и сдвигаются при разборе (`withLegend`), типы проекций §7.3 А2 (LotView, ZhkView, PlanView, QueueLegal, ZhkFacts, CompanyFacts, LotStats) и клиентского JSON v3.
- **Генератор** `scripts/catalog/`: `rng.mjs` (FNV-1a → mulberry32, `SEED=20261101`), `generator.ts` (чистая функция: обход, площади, паспорт вида, цена, статусы по квотам, `statusDate`, акции, коммерция, сериализация «лот на строку»), `inputs.ts`, `generate.mjs`, `check.mjs`, `client-json.ts` + `client.mjs`, `landings.mjs`.
- **lib**: `pricing.ts` (§10.9), `catalog/status.ts` (чистые, безопасны для клиента: статусы, `placement`, паспорт вида, `viewLine`, названия D21, слаги D20, `lotSlots`), `catalog/load.ts` (`getCatalog()`, сдвиг, производные лота, FloorPlan, экспликация), `catalog/schema.ts` (`invariants()`, эталон `LEGEND` §2), `catalog/indexes.ts` (`byId`, `lotsOf`, `lotStats`, `fromLabel`, `similar`, `sameLayoutOtherFloors`, `quizBuckets`, `parking`, `storage`, `commercial`, `activeOffers`, `publishedOffers`, `getQueueLegal`, `queuesOf`, `feedDescription`, `companyFacts`, `zhkFacts`, `zhkView`, `lotView`, `planView`, `plansOf`, `landings`, `legendSync`, `familyLimitPrice`).
- **Тесты**: `pricing`, `status` (в т. ч. `view` и `viewLine` на всех сторонах), `load` (схемы файлов, инварианты, `[legend-sync]`, эпоха + 92), `indexes` (посадочные — снимок §10.8, 50 слагов, проекции, факты), `seo` (670 лотов), `generate` (sha256, ёмкость, штуки §10.6, статусы, порядок ключей, удаление корпуса), `client` (670 строк, поля = LotView, слоты = SSR).

## Решения и отклонения (в рамках 10-data, ядро не меняют)

1. **Порядок ключей лота** в `catalog/*.json` — `id, kind`, затем база и свои поля (как `LotBase` 10 §10.13); `priceOld` — сразу за `price`. Тест сверяет порядок со схемой.
2. **Студия:** `areaKitchen: null` (кухня в общей комнате), в 10 — `M2`. Фиды — без `kitchen-space` у студии.
3. **Клиентский JSON v3 — три добавки** (нужны слотам карточки, иначе клиент ≠ SSR): `dict.zk[i][3]` — имя ЖК, `dict.b[i][7]` — ключи по ДДУ (`null` у сданных), `dict.pm[i] = [id, chip, end]` вместо `id`. Колонки — как в 10 §10.14.
4. **`lotSlots()` живёт в `lib/catalog/status.ts`** (чистый модуль без zod и fs): `slotLotOf(LotView)` — SSR, `slotLotOfRow(json, i)` — клиент, `lotSlots()` — тексты слотов. D18 называет `lib/catalog/view.ts` (catalog) — catalog реэкспортирует оттуда.
5. **`viewLine(view)` возвращает строку** (D66), ветку для иконки даёт `viewLineKind()` (`km` · природа · `sun`).
6. **`plans/derived.json`** — путь по 10 §10.30 в. 12 (глоб plans). Генератор и `load.ts` читают его, если он есть; нет — номинал и цели `[plan-target]` из `catalog.config.ts`, экспликация `null`.
7. **`ConstructionUpdate.id`** хранится от anchor (`tz-2026-07`), `load.ts` пересчитывает после сдвига. Стадии по месяцам (10 §10.21 их не задаёт): ТЗ К1–К3 — `facade` (07, 08) → `engineering` (09, 10); ТЗ К4–К6 — `frame`, `floorsDone` 7/6/5 → 9/8/7 (каркас закрыт с сентября); ОЯ К1–К3 — `roof`; ОЯ К4–К6 — `frame`, до 3/3/2 эт. к октябрю.
8. **Посадочные «у порога»** — по правилу 50 §50.4 (любая не прошедшая с ≥ 2 лотов): кроме четырёх T05 из §10.8, ещё T05t `sg/taunhausy` и T16 `penthausy`, `s-otdelkoy`, `sdacha-2028`, `s-vysokimi-potolkami`, `taunhausy`. В строках `near` — поле `fail` (какой порог не прошёл).
9. **`QueueLegal`** — поля §7.3 А2 + `id`, `projectId`, `n`, `saleState` (нужны оговоркам «{n}-я очередь»); у concept `getQueueLegal()` бросает ошибку (D10).
10. **Тексты акций** — из 70 §70.6.2 (владелец финальных текстов, D97): у `vl-pervye-20` title «Скидка на первые квартиры «Высокого луга»», а не «…на старте продаж…» из 10 §10.19.
11. **Документы:** эмитенты госдокументов — «Уполномоченный орган Московской области (демо)» и т. п., не реальные ведомства; даты образцов ДКП и документов компании (в 10 не заданы) — 2024-09-16, 2025-11-26, 2026-09-01.
12. **`classSpec`** — значения 01 §5.4 со словарём D37 («холл», «стойка консьержа») и без ₽ (`[price-attr]`, D105).
13. **POI:** демонстрационный зал и центр Звенигорода — `kind: shop` (в enum нет `office`); источник — YAML-якорь `&poi`.
14. **Коммерция:** назначения по кругу `кафе · магазин · услуги · офис + медицина`; дата статуса — восьмое число `rng(com:…)`. ТХ: порядок чисел `δ, u₂, uStatus, uDate, uPlot` по 10 §10.10 (в прототипе `uPlot` был четвёртым — отличается только `plotArea`).
15. **`feedDescription()`** у сданного ЖК с двумя очередями: «Продавец — … Дома введены в эксплуатацию: 1-я очередь — …; 2-я очередь — ….».
16. **Пути к данным:** скрипты — от `import.meta.url`; `load.ts` — от `import.meta.url`, а в бандле Astro (там он указывает на чанк) — от cwd `site/` (`OKOEM_SITE_DIR`), как `seo/epoch.lock` в `lib/legend.ts`. Проверено сборкой с временной страницей.
17. **`seo.test.ts`** до `meta()` core (D79, фаза 1) держит формулы T08/T08t 50 §50.8 и `TYPE` `morph.ts` у себя; проверки не меняются при переходе на `meta()`.

## Заглушки и просьбы другим зонам

| Зона | Что | Где сейчас |
|---|---|---|
| core | правки `package.json`, `.prettierignore`, адаптеры фикстур (`chrome-data.ts`, `horizon.ts`, `published.ts`), L0 preload — **список в `docs/zones/core.md` → «Просьбы data → core»**; владелец `seo/landings.json` — core (пишет `scripts/catalog/landings.mjs`, по 10 §10.1 — `scripts/seo/landings.mjs`: может обернуть или перенести) | — |
| plans | `src/data/plans/derived.json` по схеме `Derived` (`src/types/catalog.ts`); после него — `generate.mjs` + `landings.mjs`: меняются площади и цены, не штуки; появляется экспликация (D90). Геометрия читает `catalog.config.ts`: `LAYOUTS` (`win`, `kLayout`, `outdoor`, `target`), `FLOOR_TEMPLATES`, `BUILDINGS`; зеркало и поворот лота — `placement()` в `status.ts` | генератор берёт номинал и цели |
| buy | `src/data/mortgage-programs.json` (схема `MortgagePrograms` в `types/catalog.ts`, значения — 10 §10.17); тогда `familyLimitPrice()` считать из `family.rates[children=2].limit / (1 − minDownPct/100)` | `indexes.ts`: константа 18 750 000, `// TODO(buy)` |
| catalog | `lib/catalog/view.ts` — реэкспорт `lotSlots`, `slotLotOf`, `slotLotOfRow` из `status.ts`; три добавки JSON v3 (п. 3); предикаты посадочных — `TIP_MATCH`, `facetMatch` (`indexes.ts`), фильтр клиента — те же правила по колонкам; JSON — `~/.generated/catalog.json?url` | — |
| lot | планировки — `planView()`, `plansOf()`; лот — `lotView()`, `similar()`, `sameLayoutOtherFloors()`; шахматка — корпуса n ≥ 2 со свободными (сейчас все 10) | — |
| complex | `zhkView()`, `zhkFacts()` (ВЛ = vl-1), `companyFacts()`, `construction[]` в `projects.yaml`, `documents.json`, `getQueueLegal()`/`queuesOf()`; гейт галереи (≥ 6 кадров) — по манифесту media, в `ZhkView` его нет | — |
| content | тексты посадочных — по `seo/landings.json` (`pages` ∪ `near`, 27 + 10); `legalTokens()` — фаза 1 data | — |
| media | `projects.yaml` готов к заморозке (D99): `views`, `construction[].progress` (стадии и `floorsDone` по месяцам — п. 7), ДнК и ТХ; `catalog.config.ts` — корпуса и этажность | — |
| qa | `zones.json` для data: кроме глобов §7.2 — тесты `src/lib/catalog/*.test.ts`, `src/lib/pricing.test.ts`; эталоны T08 из каталога: free — `tz-k4-118` (L13, `/zhk/tihiy-zaton/kvartira/k4-118/`), reserved — `tz-k4-22`; **«sl L30» и «ТХ T04» из §6.1 страниц не имеют** (L30 продан, T04 — ВЛ `presale`): крупный лот СЛ — `sl-k1-5` (L27, бронь) или `sl-k2-19` (L27, свободна), T08t — `sg-t2-1` (T02, свободен) и `sg-t3-1` (T02, бронь) | — |
| qa-gates | `[legend-sync]` — `legendSync()` (`indexes.ts`), эталон — `LEGEND` (`schema.ts`); `[concept-totals]` — `zhkFacts('vl')`, `zhkView('vl')`; фиды сверяют концовку с `feedDescription()` | — |

## Не сделано в фазе 0 (фаза 1 по 10 §10.29)

Фиды `src/pages/feeds/**`, PDF-образцы `scripts/docs/make-pdf.mjs` → `public/files/**`, `legalTokens()` и `legal-tokens.test.ts`, тест `programs`/`mortgage`/`psk`/`installment` (боевые — buy), спайк d (1 958 лотов в сборке, с qa).

## Открытые вопросы к ядру

Закрыты 03.11.2026: 1 → D111, 2 → D108, 3 → D109 (§7.3 А4).

<details><summary>Было</summary>

1. **Эталоны §6.1 «sl L30» и «ТХ T04»** не существуют как страницы по данным §2 (все L30 проданы, T04 — только ВЛ `presale`). Предлагаю: крупный лот СЛ — L27 (`sl-k1-5`), T08t — `sg-t2-1` (T02).
2. **D75 и §7.2** (10 §10.30 в. 12): `derive.mjs` пишет `src/data/plans/derived.json` (глоб plans), генератор читает его — подтвердить вместо «блока в `catalog.config.ts`».
3. **Клиентский JSON:** утвердить три добавки (п. 3) в §7.3 А4 или 10 §10.14.

</details>

## После ревью фундамента (03.11.2026, интегратор)

- Просьбы data → core выполнены (D108, D125): prebuild с `catalog/check`, `client`, `landings --check`; `.prettierignore` (`src/data/catalog/`, `src/data/plans/*.json`, `src/.generated/`); каркас, оговорки, `HorizonMeter` и `published()` — на `lib/catalog`, фикстура удалена.
- **`seo/landings.json` теперь файл data** (D108) и генерируемый выход `$generated`: plans, меняя геометрию, перегенерирует его вместе с `src/data/catalog/**`, prebuild сверяет побайтно.
- **`badgesFor()` и `zhkStage()`** — добавлены интегратором в `lib/catalog/status.ts` по 30 §30.10 (с vitest): лот — «Бронь» → акция → отделка не по умолчанию (`ctx.baseFinish`) → терраса или сад, ЖК — стадия с иконкой → акция, не больше двух. Каркас (`nav.stage`) и `ZhkCard` берут стадию отсюда. Владелец — data: правьте как свои.
- D3: минимумы ppm в данных (ОЯ 278,6, СЛ 634,1, ВЛ 447,8 тыс.) ≠ иллюстрации D3 — тексты «₽/м² от» — только из данных (D125).
