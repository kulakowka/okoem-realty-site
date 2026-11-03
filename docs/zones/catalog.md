# Зона catalog

> Выборщик (каталог, посадочные, подборки), карточка лота, фильтр и его движок; дальше — избранное, сравнение, коммерция, паркинг. Ядро — `docs/spec/SPEC.md` §7.2–7.3 (D18, D21, D46, D85, D89, D91, D94, D113, D121); модули 20 §20.8, 30 §30.9–30.10, 40 §40.7.1, 60 §60.8.3. Пути — от `site/`. Порт — 4404, `astro dev` — 4304.

## Этап 1 (03.11.2026): карточка, движок фильтров, выдача

| Проверка                                               | Итог                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `astro check`                                          | ✅ 0 ошибок, 0 предупреждений                                                                                                                                                                                                                                                                |
| `vitest run`                                           | ✅ 586 тестов (catalog — 120: `view`, `filter`, `facets`, `url-state`); `spike-lib` › `standinCss` таймаутит под нагрузкой машины (≈ 25), отдельно — зелёный (известно qa)                                                                                                                   |
| `zone-guard catalog`                                   | ✅ чисто                                                                                                                                                                                                                                                                                     |
| Сборка зоны (`audit · open · 2026-11-01`)              | ✅ 34 страницы: T04 × 4, T05 × 17, T15, T16 × 10 (+ `/`, `/404.html`); T05t и `/taunhausy/` — 0 (пороги D94)                                                                                                                                                                                 |
| Lighthouse 13.6 mobile                                 | ✅ 100/100/100/100: T04:tz (LCP 0,93 с, крит. 52,5 КБ), T04:sl (0,96 · 49,6), T05 (0,94 · 52,6), T15 (0,97 · 53,9), T15q (0,97 · CLS 0 после правки, было 0,009), T16 (0,94 · 55,8); TBT 0                                                                                                   |
| html-validate (`.htmlvalidate.json`) по страницам зоны | ✅ 0 своих; остаётся `popover` без значения в `SubNav` (core)                                                                                                                                                                                                                                |
| `[contract]`, lint-styles по файлам зоны               | ✅ 0 (общий `lint-styles` в worktree падает на симлинке медиа — известно qa)                                                                                                                                                                                                                 |
| `budget.mjs`                                           | HTML 16,8–20,5 КБ br (≤ 32/36), инлайн-CSS 6,3 (≤ 9), `catalog.css` 3,0 КБ br (≤ 8, вместе с lot и plans); DOM T04 1 048–1 263, T15 1 283, T16 1 178–1 428, T05 754–1 458 (> 1 400 — предупреждение у 3 T05 с террасой/патио); `[chrome-dom]` 469 > 450 на `/zhk/**` — каркас core (просьба) |
| Lighthouse desktop (диагностика; у зоны не эталон D98) | 100/100/100/100 на T04:tz, T05, T15 (LCP 0,28–0,29 с), но `[lcp-element]` ✗ на T04/T05: LCP — `img.lot-card__plan` первой плитки (≈ 52 000 px² > H1 и Dz); у T15 Dz длиннее — LCP текст. Решение — план символом через внешний `<use>` (просьба plans, проверено в Chrome)                   |
| JS                                                     | оболочка `lot-filter` 0,2 КБ br; намерение (движок 4,0 + общий чанк 8,1) — **12,3 КБ br при бюджете 8** (§7.3 Ж): 2,5 — таблица `routes.ts` через `lotSlots()` (просьбы core и data), остальное — query, фильтр, фасеты, слоты. JSON — 6,4 КБ br                                             |
| Глазами 360 и 1440                                     | T04 tz/sl/sg, T05, T15, T16, шторка, «Пусто», T15q; контакт-лист — `npm run shot`                                                                                                                                                                                                            |

### Что сделано

- **Движок — чистые функции `lib/catalog/{view,filter,facets,url-state}.ts`** (SSR и клиент, квиз — D70):
  - `view.ts` — `decode(catalog.json)` → `Item` (поля фильтра и сортировки, `id = {buildingId}-{n}`), бейджи строки `rowBadges()` = `badgesFor()` SSR, `rowCard()` = `lotSlots()`; словари битов без zod (копии + тест равенства с `types/catalog.ts` и `dict` JSON); реэкспорт `lotSlots` (D18).
  - `filter.ts` — `FilterState`, `compile()` (маски), `pass()/test()` по группам (ИЛИ внутри, И между), `select()`, `compare()` (свободные → бронь в конце, ключ, seq — порядок SSR = клиент), `ordered()`/`roundRobin()` (T15 без query — 6 дешёвых из каждого ЖК по кругу `tz, oy, sg, sl`, D91 п. 4). Умолчания: `kind=flat` (DEFAULTS query), бронь — только с `status=reserved` («Показывать бронь», выкл.), отделка — своя или опцией ЖК, `view=far` — `horizonKm > 5`.
  - `facets.ts` — `counts()` (значение группы — без своей группы; флаги евро, «не первый/последний», бронь), `options()` (значения области из данных), `relax()` (≤ 3 ослабления для «Пусто»).
  - `url-state.ts` — `fromQuery/toQuery/search/fromSearch` поверх `lib/query.ts` (`normalize`: без умолчаний, сортировки страницы и пресета), признаки в URL kebab-case, пресеты посадочных `presetOf(facet)` (= `landings.json`: тест всех 27), `leavePreset()` (20 §20.8.3: на посадочную нового значения, иначе T04/T15 с query), подписи «Применённые» (`roomsText`, `groupText`), `activeGroups/clearGroup`, `carryQuery()` (`data-carry` → sessionStorage `carry`).
- **LotCard** (`components/catalog/LotCard.astro`, §7.3 Г) → разметка `LotCardView.astro` (та же у `<template id="tpl-lot-tile">`): `tile` (♡ ⇄, ₽/м², «Рассчитать платёж» по hover на fine pointer, место зарезервировано), `row` (112 × 98, только ♡, бейдж ≤ 1), `compact` (B20). В выдаче < 33.5em контейнера плитка встаёт строкой (container query `cards`), поэтому в ней оба заголовка и два «места» (`placeRow` — при `showZhk`). Растяжка — ссылка заголовка, фокус — кольцо карточки; `[data-price][data-queue]`; корень — `zhk--{id}`; план — `/plans/{zhk}-{plan}{-m}.svg` 8:7 `contain`, первые 4 `eager`.
- **Остров `<lot-filter>`** (`islands/lot-filter.ts`, 0,2 КБ: ловит группу кнопки шторки до загрузки движка) → `engine.ts` (вне `islands/`, D121) или `chess.ts` (`mode="chess"`). `data-load="query"`: при `html.q` — сразу, иначе первым вводом (см. просьбу core про idle). JSON — `data.ts` (`fetch` с таймаутом 8 с; 404 — один `location.replace`, флаг `catalog.reload`; ошибка — строка `status-warn` + [Повторить], SSR остаётся).
  - Шторка `#filters` (`<dialog class="sheet flt-sheet">`, < 37.5em снизу, ≥ — панель 440): форма — в `<template id="tpl-filters">`, вставляется при первом открытии (≈ 200 узлов вне DOM 1Э), фокус — на `<legend>` группы кнопки полосы, иначе на заголовок; пока открыта — только фасеты и «Показать {n}» (`role="status"`, 300 мс); любое закрытие (✕, Esc, фон, «назад» — `pushState`) = «Показать»: `yieldToMain` → рендер → фокус на H2 «Найдено {n}». Enter в поле — тоже «Показать».
  - Полоса: [Проект]/[Корпус ≥ 3] [Комнаты] [Цена]; ≥ 64em + [Площадь] [Срок] [Вид дальше 5 км] [Все фильтры · n]; активная группа — инверсия + пузырь-счётчик (не меняет ширину — CLS 0).
  - Выдача: клон шаблона + `textContent`, пачки по 24 с `yieldToMain`, `.is-live` — fade новых; 9-я ячейка — квиз (T15, T16; карточек 23 → 24 ячейки без сирот в сетках 2/3/4); «Показать ещё 24» + «Показано {k} из {n}» (`history.state.shown`); «Применённые» чипы + «Сбросить всё»; «Пусто» — ослабления со счётчиком, [Сбросить фильтры], [Перезвоните мне] (`#lead` `callback`, `data-ctx`), квиз или «Подобрать квартиру» → `/kvartiry/#podbor`.
  - T15q: L0 ставит `html.q` + preload JSON; скрыта обёртка выдачи (`visibility`, аварийно — через 2,5 с), движок рисует, ставит `data-state="ready"`, снимает `html.q`; при n < 24 обёртка держит высоту SSR.
- **Страницы:** `pages/zhk/[zhk]/kvartiry/index.astro` (T04), `…/kvartiry/[tip].astro` (T05), `…/zhk/[zhk]/taunhausy/index.astro` (T05t), `pages/kvartiry/index.astro` (T15), `pages/kvartiry/[facet].astro` (T16), `pages/taunhausy/[...index].astro` (`/taunhausy/`) — пути только из `published()`. Шаблон `CatalogPage.astro`: HeroUi (`CatalogHero`: крошки → H1 `meta()` → «{n} квартир в продаже · от X» `[data-count]`/`[data-price]` → Dz + Dp), выдача (`LotFilter`) или малый остаток (`SmallList`: `sg`, `sl` — все лоты, группы по спальням, ТХ последними, бронь с бейджем), блоки `CatalogBlocks`: подборки-чипы, шахматка/генплан/планировки (T04, T05), планировки типа (T05), сравнение ЖК (T16), жилые комплексы (T15), тот же тип в других ЖК (T05), текст B19 из данных (`texts.ts`, без цен), B14 «Запись на показ» (`#zayavka`, dark на ЖК, tint на T15/T16). Фон блоков — чередование по факту вывода (20 §20.0).
- **Фильтр шахматки** `ChessFilter.astro` (`<lot-filter mode="chess">`) — сигнатура для lot (см. «Просьбы»).
- **CSS:** `styles/catalog/critical/listing.css` (HeroUi, инлайн; первой строкой — порядок `@layer`), `styles/catalog/index.css` (карточки, выдача, полоса, шторка, блоки). Без JS: полоса, сортировка, «Ещё» и форма скрыты; в шторке — ссылки подборок.
- **Витрина** `src/dev/catalog.astro` (`/dev/catalog/`): LotCard × 3 варианта × (квартира, евро, ТХ, зеркальная, акция и терраса, бронь) + ChessFilter над тестовой строкой ячеек.

### Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/catalog
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build catalog     # → .builds/catalog (audit · open)
bash site/scripts/qa/zone.sh serve catalog &                              # https://localhost:4404
cd site
node scripts/qa/lh.mjs https://localhost:4404 dist-report/lh --form mobile T04:tz T04:sl T05 T15 T15q T16
node scripts/qa/shot.mjs https://localhost:4404 dist-report/shots --widths 360,1440 T04:tz T15 T16
npx vitest run src/lib/catalog && npx astro check && node scripts/zone-guard.mjs catalog
bash scripts/qa/zone.sh dev catalog                                      # витрина /dev/catalog/ (порт 4304)
```

### Заглушки и TODO

- `TODO(core)` в `CatalogPage.astro`: малому остатку — профиль бара `zhk` (у `catalog` Primary «Фильтры» без шторки).
- H1 и мета — заглушка `meta()` core (T04 делится на «Квартиры» · «в ЖК …»); JSON-LD — пустой `graph()`. Переход на `meta(t, { path })` / `crumbs(path)` — когда ветка core в `main`.
- B19: только текст из данных; рукописные абзацы content (D94) и FAQ B13 — ждут content. B14 — своя раскладка + заглушка `LeadForm` convert. Блок 5 T05 — заглушка `PlanCard` lot.
- Не сделано в этапе 1 (20 §20.8.1–20.8.2): поповеры групп на десктопе (сейчас кнопки полосы открывают панель на нужной группе), sticky-сводка ≥ 64em (`--sticky-extra`), ползунок цены, удаление строк Dz по очередям выдачи (Dz — все очереди области).
- Этап 2: `fav-list` (T29 `/izbrannoe/`), `/sravnenie/`, T25, T26.

### Просьбы (`.builds/inbox/*.md`, 03.11.2026)

- **core:** бар `catalog` на малом остатке; L1 — будить `data-load="query"` и по idle; `lotPath()` без таблицы ROUTES (−2,5 КБ намерения); порядок `@layer` при критическом CSS страниц; `[chrome-dom]` 469 на `/zhk/**`, `popover` без значения в `SubNav`, высота `.sheet__in` ≥ 37.5em; `meta()` T04 одной частью.
- **data:** `lotSlots()` через `lotPath()`; словари битов без zod; `viewLine()` «0 ч солнца в марте».
- **qa:** `[contract]` ловит класс `data-table`; снять `pending` у T04, T05, T15, T15q, T16 после merge.
- **plans:** миниатюры `/plans/*.svg` с `<symbol id="plan">` — карточка ставит `<svg><use href="…#plan"/></svg>`, план перестаёт быть LCP на desktop T04/T05.
- **lot:** контракт `ChessFilter` (`td[data-lot]`, `c--match`/`c--miss`, `lot-filter:change`), `LotCard compact` для B20.
- **content:** где catalog читает тексты B19 (T05, T15, T16), ссылки qN блока FAQ.
- **convert:** B14, ключи `carry` и `catalog.reload` в реестр хранилищ, квиз и `callback` из «Пусто».

### Входящие

- **от data: T25, T26 и предикаты** — принято для этапа 2 (`premisesOf()`, `parking({ phaseId })`); `facetMatch(facet, cat?)` выборщик не зовёт: пресеты — `presetOf()` по клиентскому JSON, равенство `landings.json` держит `filter.test.ts` (порог семейной — `catalog.json fam`).
- **от core: meta()/graph() боевые (ветка zone/core)** — принято; страницы уже зовут `meta(t, ctx)`/`graph(t, ctx)` и рисуют `h1.main`/`h1.rest`; на `meta(t, { path })`, `crumbs(path)` и `pageCtx(path).stats` для «от X»/«N в продаже» перейду после merge ветки core в `main`.

## Вход от ядра (фаза 0)

- Заглушки §7.3 Г и острова — заменены (LotCard, `lot-filter`); `fav-list` — этап 2.
- CSS: вход `styles/catalog/catalog.css` (`@import` catalog, lot, plans) — первым `<link>` слота по умолчанию; свои правила — `styles/catalog/index.css`, критические — `critical/listing.css`.
- Движок `lot-filter` — вне `islands/` (D121); `[lcp-element]` — `h1, [data-disclaimer]` (D113); ленты — `.u-track` (D119); кит полей — core (D115).
