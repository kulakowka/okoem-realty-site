# Зона catalog

> Выборщик (каталог, посадочные, подборки), карточка лота, фильтр и его движок; дальше — избранное, сравнение, коммерция, паркинг. Ядро — `docs/spec/SPEC.md` §7.2–7.3 (D18, D21, D46, D85, D89, D91, D94, D113, D121); модули 20 §20.8, 30 §30.9–30.10, 40 §40.7.1, 60 §60.8.3. Пути — от `site/`. Порт — 4404, `astro dev` — 4304.

## Этап 2 (03.11.2026): избранное, сравнение, коммерция, паркинг

| Проверка | Итог |
| --- | --- |
| `astro check` · `vitest` (catalog, compare, lib/catalog) | ✅ 0 ошибок · 149 тестов (новые: `store`, `shared`, `page` — «одна правда» HeroUi = `pageCtx(path).stats` по всем T04/T05/T15/T16, `compare/rows`) |
| `zone-guard catalog` · prettier · stylelint · lint-styles | ✅ чисто (58 файлов, TODO 12, ждут зону 0) |
| Сборка зоны | ✅ 39 страниц: + T25, T26, T29 × 2 (T05t и `/taunhausy/` — 0, пороги D94; правило — тест и витрина) |
| Lighthouse 13.6 mobile (`qa/lh.mjs`) | ✅ 100/100/100/100: T25 (LCP 0,93 с, крит. 53,3 КБ), T26 (0,92 · 55,2), T29:izbrannoe (0,92 · 64,2), T29:sravnenie (0,93 · 54,0); с фикстурами `cmp-2` и `fav-2` (localStorage через CDP, `disableStorageReset`) — тоже 100 × 4, CLS 0 (у `fav-2` был `heading-order` 98 — карточки T29 стали h2); verify `--keep-going` — LH 10 эталонов зоны ✅ |
| lint-ads (qa-gates) по `.builds/catalog` | 729 → 40: `[price-attr]` ₽/м² и `[offers]` чип акции — 0; осталось 40 `[legal-zhk]` у чужих карточек (36 `PlanCard` lot, 4 `ZhkCard` complex) |
| seo-assert по сборке зоны | ✅ 0 ошибок на страницах зоны (`[count-sync]`/`[price-sync]` T15: «627 в продаже: 625 квартир и 2 таунхауса») |
| JS T29 | оболочка `fav-list` 0,17 КБ br; старт пустого T29 — 4,1 КБ br (каркас 2,35 + `fav`/`compare` 0,2 + `store` 0,7 + `shared` 0,7), вид списка (`fav-view` 1,7 / `compare-view` 2,5 + `data` 4,8 + карточки) — только при отметках |
| INP (CPU × 4, медиана 3) | `more-24` T15 — 48 мс (был таймаут: ранний клик терялся), `filter-open` — INP 64–72 мс ✅, LoAF 56–64 > 50 (скриптов > 5 мс в кадре нет — шаги отрисовки открытия `Sheet`; load avg 60–110) |
| Глазами 360 · 768 · 1440 | T25, T26, T29 (пусто, `cmp-2`, `cmp-4`, `fav-2`, проданная в избранном, `?ids=`), T04 `filters-open`, HeroUi T15; сценарии ♡ ⇄ → T29, «Только различия», ✕, «Сохранить себе», чип акции, «Показать» = submit — Playwright, консоль чистая |
| **`zone.sh accept catalog`** (`36fa084`) | ❌ красный на шаге 4 — гейты чужих зон в `main`: `seo-assert`/`link-graph` (T27, `/spasibo/` не собраны — content, convert), `lint-ads` 40 (`PlanCard` lot, `ZhkCard` complex), `lint-content` (404, `llms.txt` core; `og.config` media), `iptc` 54 (media), `html-validate` (`popover` без значения в `SubNav` core + разбор JSON отчёта), `uniqueness` 8 (B19 из данных до текстов content: `sg` 2k/3k, T16 1k ↔ семейная, 3k ↔ с террасой 0,59) |
| verify `--zone catalog --keep-going` (диагностика шагов 5–6) | LH mobile 10 эталонов зоны — 100/100/100/100 (LCP 0,92–0,93 с, CLS 0, TBT 0; крит. 55,9–81,7 КБ; T29:sravnenie — с `cmp-2`); overflow 320/360 ✅; glyphs ✅; e2e зоны: `catalog.spec`, `nojs`, `a11y` зелёные, красные — `fav.spec` × 5 (`actions.ts` core пишет массив id вместо `{v:1}`) и `legal/print` `/izbrannoe/` (`.demo-bar` и строка демо печати — core); `layout` — 64 `[hyphen]` в Dz (номера разрешений, core); `transfer` — `[js-intent]` 14,0 КБ > 8 (известно с этапа 1: `routes.ts` 2,5 + `url-state` 3,8 + `data` 4,8; просьбы core, data) и `chip-2k` на T05 (пресет «2» уже выбран — сценарий qa); `inp` — LoAF `filter-open` 50 мс (порог 50) |

### Что сделано

- **♡ ⇄ и хранилище** — `components/catalog/store.ts`: сигнатура `lib/storage.ts` convert (`StoredList`, `fav` ≤ 50, `cmp` ≤ 4, `{v:1, items:[{id, t, p?, l?, fp?}]}`, новые первыми, `add → 'added'|'exists'|'full'`, `onStore`, `store:change`, нет хранилища — память вкладки и `data-store="0"`); читает и массив id `actions.ts` core и пишет тем видом, что нашёл (иначе ♡ выдачи затёр бы снимки, а ✕ на T29 — счётчики шапки). Имя кнопок — «Добавить в избранное: кв. 118» / «Сравнить: таунхаус 5» (SSR и клон).
- **`<fav-list>`** (`islands/fav-list.ts`, 0,17 КБ): `mode` → `fav.ts` / `compare.ts` — старт `t29()` (`shared.ts`): счётчики вкладок «Квартиры {n} · Сравнение {m}», «Пусто», «нет хранилища» (тексты 70 §70.14.6), пополнение в другой вкладке; вид списка грузится `import()` только при отметках:
  - `fav-view.ts` — карточки `LotCard tile` из `catalog.json` (клон `tpl-lot-tile`, `cards.ts` — общий с выдачей) + «Свободна/Забронирована» и чип «Сравнить»; нет в JSON — строка снимка «{l} — больше не продаётся» → T07 планировки (`fp`) + ✕ (фокус — на соседний ✕); [Сравнить выбранные] → `/sravnenie/`; «Отправить близким» — Web Share, иначе копия `/izbrannoe/?ids=tz/k4-118,…` (≤ 20); `?ids=` — плашка «Подборка по ссылке» + [Сохранить себе]; 🖨; [Записаться на показ этих квартир] — `#lead viewing`, `data-ctx {favorites}`. Снятое ♡ не убирает карточку до ✕/перезахода.
  - `compare-view.ts` + `compare/rows.ts` (чистые функции, тест): `<table>` — шапка (план 96, «2-комн. (евро-3) · 72,1 м²», цена `[data-price][data-queue]`, ✕, `th[data-lot]`), 17 строк 20 §20.21 (экспликация, санузлы, потолок, открытые — дополнения страницы, их нет в JSON); «Только различия» (переключатель 44 × 24) прячет одинаковые и выделяет pine-50 + 600; ≥ 64em — sticky-шапка (`--sticky-extra`), 37.5–64em — прокрутка вбок с липким признаком (область в Tab, только если прокручивается), < 37.5em — две колонки с `<select>` («№ 118 · 72 м²»), признак строкой над значениями (роли таблицы — у элементов); ширина таблицы по числу квартир.
- **T29** `pages/{izbrannoe,sravnenie}/index.astro`: Text hero (`TextHero`: крошки → H1 → вкладки → Dz всех очередей + Dp; LCP — h1/Dz), бар `catalog` / `default`.
- **T25** `CommercialTable.astro`: сводка по ЖК («9 помещений · 72,8–135,2 м²», «от 29,1 млн ₽ с НДС», `[data-count]`/`[data-price]` с очередями), таблица 19 строк по ЖК → цене (№ и назначение · «Цена с НДС, ₽» · м² · ₽/м² · потолок · вход · мокрая точка · кВт · статус · [Обсудить] → `#zayavka`, `data-ctx {unit, zhk}`); < 37.5em — прокрутка с липкой первой колонкой и подписью ЖК; Dz ЖК + Dp; B14 `commercial`.
- **T26** `ParkingList.astro`: карточка ЖК — «{free} из {count} в продаже», «{от}–{до} ₽ с НДС», кладовые «{free} в продаже · 3–7 м²», «от … ₽ с НДС», чип `oy-parking-30` (ссылка на правила, `data-end`), [Получить список] → `#zayavka`; ВЛ — «Со старта продаж: 128 машино‑мест и 72 кладовые»; B14 `parking`.
- **T05t** — правило: путь `url.townhouses`, мета `T05t`, «3 таунхауса в продаже», «Найдено 3 таунхауса» (SSR и движок); страниц 0 (D94), проверка — `page.test.ts` и витрина `/dev/catalog/`.
- **T04 `filters-open`**: шторка открывается первой видимой `[commandfor="filters"]`; «Показать {n}» — `type="submit" form="cat-form"` (+ `command="close"`, пока форма не вставлена), скрытый submit убран; первое открытие — без второго прохода `writeForm`/`facets`.
- **Выдача, правки этапа 2:** мета и крошки — `meta(t, { path })`, `crumbs(path)`, JSON-LD — `graph()` из `Head` (core); HeroUi — `heroFacts()` = `pageCtx(path).stats` (T15: «627 в продаже: 625 квартир и 2 таунхауса», разделитель «·» не начинает строку); ₽/м² — `[data-price][data-queue]`; чип акции — `<a class="badge badge--promo" href="/akcii/{slug}/" data-end>` над растяжкой, страницы передают `dates.end`; ранние клики кнопок выдачи до движка придерживает оболочка и повторяет после `start()`; карточки ниже 1Э — `content-visibility: auto`; H2 сравнения ЖК T16 — без фразы H1 (`[kw-stuff]`); B14 — `FinalBlock.astro`.

### Как запускать (этап 2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/catalog
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build catalog
bash site/scripts/qa/zone.sh serve catalog &                       # https://localhost:4404
cd site
node scripts/qa/lh.mjs https://localhost:4404 dist-report/lh --form mobile T25 T26 T29:izbrannoe T29:sravnenie
node scripts/qa/shot.mjs https://localhost:4404 dist-report/shots --widths 360,1440 T25 T26 T29:izbrannoe T29:sravnenie
node scripts/qa/inp.mjs https://localhost:4404 filter-open more-24 --runs 3
npx vitest run src/components/catalog src/components/compare src/lib/catalog
bash ../../../.builds/slot.sh bash scripts/qa/zone.sh accept catalog   # из .wt/catalog: bash … site/scripts/qa/zone.sh accept catalog
```

### Заглушки и TODO (этап 2)

- `TODO(convert)` `store.ts` — тело → реэкспорт `lib/storage.ts` (+ поле `fp`); `FinalBlock.astro` → `LeadFinal`.
- `TODO(core)` `shared.ts`, `fav-view.ts` — `actions.ts` пишет мимо `store:change` (синхронизация после его клика); `CatalogPage.astro` — бар малого остатка.
- `TODO(content)` T25 `<Faq refs={[35]} />`, T26 `<Faq refs={[34]} />`; B19 — `landingText()`, когда `components/content` в `main`.

### Просьбы этапа 2 (`.builds/inbox/*.md`)

- **core:** `actions.ts` — запись `{v:1, items}` через `lib/storage.ts`/`store.ts` + `favSnapshot()`, событие `store:change`, счётчики `count()`; тосты 20 §20.21; правило `.ended-{d} [data-end="{d}"]` в критическом CSS (D83); дубли селекторов `layout.css`/`ui.css` (lint `main`); Dz — номера разрешений рвутся на дефисе (`[hyphen]` × 64 на T04–T26).
- **lot:** `PlanCard` — `data-queue` у цены (`[legal-zhk]` × 36 на T05).
- **qa:** `chip-2k` — `name="rooms[]"` (уже `[name^="rooms"]`) и на T05 пресетный чип уже выбран; снять `pending` у T25, T26, T29 × 2; `known.json` для дублей core (внесено); печать `/izbrannoe/` — каркас core; h2.mjs на нечувствительной к регистру ФС (`/IZBRANNOE/` → 200, `seo/http` `[redirect-chain]`).
- **convert:** `fp` в `FavItem`, B14 T25/T26/T29 через `LeadFinal`. **content:** B13 T25/T26. **qa-gates:** итог lint-ads (729 → 40).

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
- **от core: meta()/graph() боевые (ветка zone/core)** — сделано в этапе 2: все страницы зоны — `meta(t, { path })`, `crumbs(path)`, JSON-LD — `graph()` из `Head`; «N в продаже · от X» HeroUi — `pageCtx(path).stats` (`heroFacts()`, тест по всем страницам выборщика).
- **от content: тексты B19 и B13 через API** — принято; `landingText()`/`<Prose>`/`<Faq>` ещё не в `main` — B19 пока из данных (`texts.ts`), B13 — `TODO(content)`; H2 B19 с фразой H1 — один (`[kw-stuff]`: H2 сравнения ЖК T16 без неё). `pod-semeynuyu-ipoteku`: Dz — в hero рядом с лидом.
- **от qa: хуки сценариев выдачи** — `filter-open`, `show-n` (теперь `button[type="submit"]` шторки), `more-24` (ранний клик больше не теряется) совпадают; `chip-2k` — имена `rooms[]` (просьба поправить селектор). INP: `more-24` 48 мс, `filter-open` 64–72 мс (LoAF 56–64 — открытие `Sheet`).
- **от convert: хранилище, B14, «Пусто»** — `store.ts` повторяет сигнатуру `lib/storage.ts` (+ `fp`, просьба); «Пусто» — `[value="callback"][data-place="empty"]`, `data-ctx {label: "Подбор: …"}` пишет движок; B14 — `FinalBlock` до `LeadFinal` в `main`.
- **от qa-gates: юр.-гейты (728 ошибок)** — `[price-attr]` (₽/м² → `[data-price][data-queue]`) и `[offers]` (чип акции — ссылка с `data-end`) закрыты; `[legal-zhk]` сводок зоны — 0, осталось 40 у `PlanCard` (lot) и `ZhkCard` (complex).

## Вход от ядра (фаза 0)

- Заглушки §7.3 Г и острова — заменены (LotCard, `lot-filter`); `fav-list` — этап 2.
- CSS: вход `styles/catalog/catalog.css` (`@import` catalog, lot, plans) — первым `<link>` слота по умолчанию; свои правила — `styles/catalog/index.css`, критические — `critical/listing.css`.
- Движок `lot-filter` — вне `islands/` (D121); `[lcp-element]` — `h1, [data-disclaimer]` (D113); ленты — `.u-track` (D119); кит полей — core (D115).

- accept 2026-11-03 21:17 · `906997b` · verify --zone catalog: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 22:34 · `36fa084` · verify --zone catalog: ❌ красный (dist-report/verify.md)
