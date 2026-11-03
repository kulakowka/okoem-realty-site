# Зона catalog

> Выборщик (каталог, посадочные, подборки), карточка лота, фильтр и его движок; дальше — избранное, сравнение, коммерция, паркинг. Ядро — `docs/spec/SPEC.md` §7.2–7.3 (D18, D21, D46, D85, D89, D91, D94, D113, D121); модули 20 §20.8, 30 §30.9–30.10, 40 §40.7.1, 60 §60.8.3. Пути — от `site/`. Порт — 4404, `astro dev` — 4304.

## Ревью r1 (04.11.2026): правки по `docs/reviews/zone-catalog-r1-{spec,design,perf}.md`

| Проверка | Итог |
| --- | --- |
| `astro check` · `vitest` (catalog, compare, lib/catalog) | ✅ 0 ошибок · 154 теста (новые: `dz` — Dz = `zhkText` на 255 наборах очередей, `chess` — query шахматки = `normalize()`, `chips`, `engine` — `shownOf`/`oddCells`, `rows` — дополнения сравнения = LotView на 670 лотах, `url-state` — `carry {path, q}`) |
| `zone-guard catalog` · prettier · stylelint · lint-styles | ✅ чисто |
| JS по намерению (`qa/transfer.mjs`, 412 × 823, сборка зоны) | ✅ T04/T05/T15/T16: `filter-open` **7,3** · `chip-2k` 2,3 · `show-n` **7,5** · `more-24` **7,8** · `quiz` 1,4 КБ br (было 14,0 / 14,0 / 14,1); старт 3,8; JSON 6,5 отдельно. Из 7,8 у «Ещё» 3,9 — чанк `status`+`format`+`routes` (data/core): после `lotPath`/`offerPath` в main — ≈ 5,9 |
| Граф шахматки T09 (rolldown, br) | `chess` 1,3 + `data`/`view` 1,1 + `filter` 1,1 = 3,5 КБ (≤ 4,5), с оболочкой 4,8 (≤ 7; было 9,2) — страниц T09 в сборке зоны нет (lot) |
| DOM после load (transfer) | T04:tz 1 247 · T05 tz-2k 1 400 (= бюджету, +4 узла `<use>`) · T15 1 286 · T16 1 376 · T25 792 · T26 591 |
| LH desktop `[lcp-element]` | T04:tz ✅ h1 · T15 ✅ · T04:sl ❌, T05 ❌ — `img.lot-card__plan` (100 × 4, LCP 248–283 мс); `<use>` упёрся в `[contract]` — см. № 5 |
| Глазами (Playwright, `scratchpad`) | шторка 320/360 (`scrollWidth` тела = ширине, ✕ и «Показать» в окне), поповер «Комнаты» 1440 (применяется сразу, URL, «Применённые»), sticky «2 комн. · 229 квартир [Изменить]» + `--sticky-extra: 56px`, T15q `zhk=tz` — Dz одной строкой ТЗ, «Ещё» без движка (47 → 71 карточка, JS: оболочка, `more`, `data`, `view`, `cards`, `status`), T29 сравнение 360/1440 и избранное с проданной — Dz по очередям отмеченных |
| `zone.sh accept catalog` (27693a4) | ❌ шаг 4 — красные чужие и общие: `seo-assert` 21 и `link-graph` 9 (T27, `/faq/` … нет в dist — content, convert), `lint-ads` 40 (`PlanCard` lot 36, `ZhkCard` complex 4 — как в этапе 2), `iptc` 54 и `lint-content` 4 (media, core), `html-validate` — разбор JSON отчёта (qa); `uniqueness` 11 — № 8; `[contract]` 128 — `<use>` плана (№ 5), исправлено откатом. Шаги 2–3 ✅ (check, unit 1842/1845, lint-styles, zone-guard, contract src, build) |
| e2e `catalog.spec`, `fav.spec` (chromium-412, -1440, сборка 5) | 14 ✅; ❌ «ошибка JSON» — две строки с одним текстом и `Failed to fetch` без обработчика → исправлено (своя строка в шторке, `res.catch`); ❌ `fav.spec` × 4 — `frame/actions.ts` core в main пишет массив id (не `{v:1}`) |

### Архитектура JS после правок (§7.3 Ж, P0)

- **Оболочка** `islands/lot-filter.ts` движок по idle не грузит: только намерение (ввод в фильтрах, открытие шторки, html.q, `carry`), JSON — тем же моментом параллельно с `import()` движка и нужного вида; без намерения — прогрев HTTP-кеша через 3 с после load (не при saveData). Шторку оболочка обслуживает сама: форма из `<template id="tpl-filters">` и фокус на легенде — до движка; ввод до движка не теряется (`touched` — поля, `held` — кнопки выдачи). Карточки и квиз-ячейка движок не будят (квиз — свой остров).
- **Движок по сценариям:** `engine.ts` (состояние, данные, порядок) → `sheet.ts` (форма, фасеты — при открытии шторки) · `render.ts` + `dz-live.ts` (карточки, «Применённые», «Пусто», строки Dz — при перерисовке) · `url.ts` → url-state (query ↔ состояние, пресеты — при уходе от SSR или заходе с ?) · `desk.ts` (поповеры групп и sticky-сводка — только ≥ 64em) · `more.ts` («Показать ещё» в SSR-состоянии без движка: порядок SSR-выдачи — `data-json.o`). `view.ts` без `status.ts`: слоты и бейджи — `cards.ts`.
- **Шахматка** `chess.ts` — без url-state: свои ключи `rooms`, `price`, `view` поверх текущего query (`cell` и прочие QUERY_KEYS — на месте, тест = `normalize()`), ввод до движка применяется.
- **T29:** при отметках JSON и общие чанки вида — параллельно с `import()` вида (`t29(…, deps)`), лесенки «вид → импорты → JSON» нет; дополнения сравнения — по планировке и корпусу + отклонения лота (−1,2 КБ br HTML).

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 · P0 | JS по намерению выше гейта (spec P0-1) | ✅ сделано в зоне, ⏳ остаток — ROUTES (core/data): движок разнесён по сценариям (см. «Архитектура»), шахматка без url-state, «Ещё» без движка, вид T29 — параллельно. Замер — «Проверки». |
| 2 · P1 | Dz HeroUi — все очереди области (spec P1-1) | ✅ SSR — очереди SSR-выдачи пресета (`m.queues`, без vl-1 и чужих ЖК: `/kvartiry/gotovye/` — только sl, sg), строки ЖК — `span.dz-i[data-queues]` (`QueueDz`, текст = `zhkText` побуквенно, тест 255 наборов); движок удаляет строки вне очередей текущей выдачи (`dz-live.ts`), пустая выдача — все строки |
| 3 · P1 | Лид `pod-semeynuyu-ipoteku` (spec P1-2) | ✅ «Квартиры до 18,75 млн ₽. Ставка и лимит зависят от числа детей — посчитайте в калькуляторе» → `/kak-kupit/semeynaya-ipoteka/#raschet`, X — `[data-price][data-queue]` из `catalog.json fam`; `TODO(content)` — `landingText().lead` |
| 4 · P1 | Десктоп выборщика (spec P1-3) | ✅ ≥ 64em кнопки групп — поповер (та же форма, `show()`, только поля группы, применяется сразу через 300 мс, Esc/клик мимо закрывают, фокус — на легенду и обратно на кнопку); «Ещё · {n}» (n — активные группы вне полосы) — панель 440; sticky-сводка 56 после ухода полосы, `--sticky-extra` (`desk.ts`, грузится только ≥ 64em) |
| 5 · P1 | T04 desktop LCP — план (spec P1-4) | ⏳ ждёт core/qa: натуральный размер файла вдвое меньше бокса LCP не ограничил (LH desktop: T04:tz ✅ h1, T15 ✅, T04:sl и T05 ❌ `img.lot-card__plan`); `<svg><use href="….svg#plan">` у 4 карточек 1Э проверен на сборке, но гейт `[contract]` §7.3 З пускает в `<use>` только спрайт иконок (128 ошибок) — откат на `<img>`, просьба core (строка в канон) и qa (гейт), замена — одна ветка `LotCardView.astro` (`TODO(qa)`) |
| 6 · P1 | `carry` (spec P1-5) | ✅ формат 20 §20.21 `{path, q}` (`q` — строка или объект `data-carry`), только свой путь; оболочка снимает ключ при подключении и будит движок сразу (как html.q), «Ещё» при `carry` идёт в движок, а не в выдачу SSR; писатель — core (просьба) |
| 7 · P1 | `chess.ts` стирает чужие ключи (spec P1-6) | ✅ `chessSearch()` — свои ключи поверх query, `cell` и прочие на месте (тест = `normalize()`); первый клик по чипу на холодной странице не теряется |
| 8 · P1 | B19 из данных (spec P1-7) | ✅ числа — `formatNumber` («потолки 3,4–4,2 м»); абзац «как пользоваться» — только с фильтром (малый остаток — без), один на все страницы (гейт вычитает шинглы > ½ страниц — шаблон не роднит подборки, а варианты по группам роднили бы), без фразы H1 (`[kw-stuff]` семейной — 0); своё у подборки — 6 самых частых планировок с числом квартир и этажами, евроформат, этажи. ⏳ uniqueness 11 пар < 0,6 (0,46–0,60) — подборки с вложенными выборками (1-комн. ⊂ семейная, с террасой ⊂ 3-комн., сг 2k/3k): одинаковые карточки, рукописных текстов content нет (`[facet-text]`, D94) |
| 9 · P2 | T15: 2 таунхауса не найти (spec P2-1) | ✅ `kind` — резерв 20 §20.8.2, поэтому пояснение под счётчиком: «Ещё 2 таунхауса — в ЖК «Сосновая гряда»» → группа малого остатка `#g-taunhausy` |
| 10 · P2 | 3 колонки на 1280 (spec P2-2) | ✅ сетка — по вьюпорту 37.5/64/80em (см. 14) |
| 11 · P2 | Параметры визита, aria-disabled полосы (spec P2-3/4) | ✅ `catalog_filter`, `preset_change`, `empty_result` — движок, `fav_remove` — ✕ T29; `fav_add`/`fav_remove`/`cmp_add` у ♡ ⇄ — `frame/actions.ts` core (просьба: один обработчик ♡ на сайт); ошибка JSON — `aria-disabled` у кнопок полосы и чипов, строка ошибки — и в шторке |
| 12 · P2 | Таблицы T25/T16 (spec P2-5) | ✅ `role="region"` + `aria-label`, ₽/м² T25 — `[data-price][data-queue]`, T16 — ЖК · квартир · площади · цена от · ввод, «Цена от» |
| 13 · P2 | Хвосты (spec P2-6) | ✅ `pluralForm` вместо 5 копий; мёртвый `hint` убран; «Признаки» / «Все признаки»; у этажа — текст ошибки и `aria-describedby`; тесты чистых частей (`chessSearch`, `carryQuery`, `shownOf`, `oddCells`, Dz = `zhkText`, подписи чипов) · ⏸ бар `catalog` малому остатку — бар core с `SMALL_REMAINDER` ещё не в main (сейчас дал бы «Фильтры» без `#filters`); `@layer` и `.flt-sheet > *` — правки core не в main; DOM-тесты — нужен happy-dom (просьба core) |
| 14 · P1 | Сетка не по 30 §30.5.1 (design P1-1) | ✅ media 37.5/64/80em вместо `@container` в em: 600 — 2 плитки, 1024 — 3, 1280 — 4 (и с полосой прокрутки) |
| 15 · P1 | 1Э мобайла — юр. текст (design P1-2) | ✅ Dz по выдаче (без vl-1, строки удаляются), T29 — Dz + Dp у списка (видны со списком, строки — очереди отмеченных), T25/T26 — Dz из hero убран (блоки несут свой) |
| 16 · P1 | Шторка шире экрана (design P1-3) | ✅ чип переносится (`max-inline-size: 100%`, `white-space: normal`), тело и форма — `minmax(0, 1fr)` / `min-inline-size: 0`; замер `scrollWidth` 320/360 — «Проверки» |
| 17 · P1 | Фокус ♡ ⇄ (design P1-4) | ✅ рамка покоя — `border`, кольцо кита `box-shadow 5px ink-900` не перебивается |
| 18 · P1 | forced-colors (design P1-5) | ✅ выбранные полосы, ♡ ⇄, «Сравнить» — Highlight/HighlightText; вкладка T29 — полоса Highlight; переключатель — рамка и ручка CanvasText, `:checked` — Highlight; ячейки различий — outline |
| 19 · P1 | «Пусто» — пустота в 4,5 экрана (design P1-6) | ✅ после первого рендера при `html.q` — `min(SSR, содержимое + 100svh)`, со следующего — по содержимому |
| 20 · P1 | ♡ рвёт фразу (design P1-7) | ✅ `.fav__heart { display: inline-block }` |
| 21 · P1 | Таблицы < 37.5em (design P1-8) | ✅ T25 и «Сравнение ЖК» < 37.5em — строки-карточки (№ и назначение · [Обсудить] в один тап · цена · м² · ₽/м² · подписи CSS); ≥ 37.5em — тени краёв прокрутки |
| 22 · P1 | «·» начинает строку (design P1-9) | ✅ `glue()` — U+00A0 перед «·» в слотах SSR и клиента; < 390 — план 88 × 77; `text-wrap: balance` у места и вида |
| 23 · P1 | Поповеры и sticky (design P1-10) | ✅ = 4 |
| 24 · P1 | T26 landmark-unique (design P1-11) | ✅ H2 блока — «В продаже по жилым комплексам» (заголовок B14 «Машино-места и кладовые» — норматив 70 §70.14.6) |
| 25 · P1 | Лид семейной (design P1-12) | ✅ = 3 |
| 26 · P2 | Шеврон сортировки (design 13) | ✅ `.flt-sort__box { display: block }` |
| 27 · P2 | «Найдено» + сортировка в 2 ряда (design 14) | ✅ один ряд; < 390 (полоса уже 22.5em) сортировка — группой в шторке (`select name=sort` формы), в шапке скрыта |
| 28 · P2 | ♡ ⇄ на чертеже, порядок Tab (design 15) | ✅ верхнее поле бокса плана 44 px + чертёж к низу; в DOM ⇄, затем ♡ |
| 29 · P2 | «Пусто» (design 16) | ✅ ослабления — чипы 44; подсказка по группам («Измените цену — или уберите…»); T15/T16 — QuizCard (плитка квиза) |
| 30 · P2 | Ошибка JSON в шторке (design 17) | ✅ строка `status-warn` + [Повторить] — и в шторке, чипы `aria-disabled` |
| 31 · P2 | T29 вкладки, инструменты, CTA (design 18) | ✅ вкладки — вид `<Tabs>` (полоса 2 px pine-700), одна строка на 320; инструменты < 37.5em — одной строкой (иконки 44 + vh-подпись); CTA — `text-wrap: balance` |
| 32 · P2 | Сравнение (design 19) | ✅ «Только различия» — ячейки, отличные от большинства строки (`oddCells`, тест); < 37.5em — липкая шапка двух колонок (`--sticky-extra`); подписи «Слева» / «Справа»; «опция — чистовая» без тире в начале строки |
| 33 · P2 | T26 чип акции, hover (design 20) | ✅ `badge badge--promo` (30 §30.7.4), зона касания ±8 px; hover — в `(hover: hover) and (pointer: fine)` |
| 34 · P2 | Характер (design 21) | ✅ смешанная выдача (T15, T16, T29): маркер `--zhk-fg` у строки места и `--zhk-tint` у бокса плана |
| 35 · P2 | `fav__g-a` 20 px (design 22) | ✅ `min-block-size: 24px` |
| 36 · P0 | Граф `lot-filter` 14,0 (perf P0-1) | ✅/⏳ = 1; квиз-ячейка движок не будит |
| 37 · P1 | T29 старт 13,4 (perf P1-1) | ✅ параллельная загрузка, вид без лесенки; ⏳ ≤ 6 с видом списка недостижимо (слоты карточек ≈ 3,8 КБ) — D у core (просьба) |
| 38 · P1 | Desktop LCP 4 из 10 (perf P1-2) | ⏳ = 5 |
| 39 · P1 | Первый тап — 4 запроса (perf P1-3) | ✅ форму вставляет оболочка (видна через ~1 RTT), JSON и чанк шторки — параллельно с движком; L1 idle для `query` — правка core (ветка core, не в main) |
| 40 · P2 | Заглушки content-visibility (perf P2-1) | ✅ CV — только с 25-й ячейки (добавленные «Ещё»), заглушки 150 / 490 px по замеру |
| 41 · P2 | `/sravnenie/` data-json 9,9 КБ (perf P2-2) | ✅ дополнения — по планировке и корпусу + отклонения лота (тест на всех 670 лотах = LotView) |
| 42 · P2 | `show-n` и LoAF (perf P2-3) | ✅ форма — от оболочки (гонки нет), фокус и прокрутка — следующим кадром после рендера |
| 43 · P2 | DOM без запаса (perf P2-4) | ✅ T05 tz-2k 1 400 (= бюджету): у сданных лотов нет пустой строки ключей, sticky-сводка — в `<template>` (desk.ts), строка ошибки в шторке — только при сбое; `<use>` (№ 5) добавил бы +4 |

### Просьбы (`.builds/inbox/*.md`, 04.11)

- **core** («от catalog: ревью catalog r1 …»): `<Disclaimer kind="zhk" queues lines>` вместо заглушки `QueueDz`; `<use href="/plans/….svg#plan">` в §7.3 З; `param` `fav_add`/`fav_remove`/`cmp_add` в `frame/actions.ts`; `offerPath()` + `lotPath()` в main (ROUTES ≈ 1,9 КБ в каждом графе карточек); D на JS T29 с отметками; `happy-dom` для DOM-тестов; формат `carry` `{path, q}` для писателя.
- **data:** `lotSlots()` — `lotPath()` и путь акции без ROUTES. **qa:** сценарии (селекторы прежние), поповеры ≥ 64em, overflow открытой шторки, фикстуры T29 в transfer, `[contract]` — символ плана в `<use>`. **lot:** query шахматки и первый клик — исполнено. **buy:** стили LotCard — `styles/catalog/card.css` для `@import` в buy.css.

### Входящие (r1)

- **от lot** (`cell` в query шахматки) и **от core r1** (первый клик по чипу ChessFilter) — сделано: `chessSearch()` сохраняет чужие ключи, `touched` поверх URL.
- **от core r1:** бар малого остатка — профиль `zhk` остаётся до `components/layout/bar.ts` в main (профиль `catalog` сейчас дал бы «Фильтры» без `#filters`, `[contract]`); `lotPath` — ждёт main (просьба `offerPath`); строку `@layer` в `listing.css` и обход `.flt-sheet > *` оставил — postbuild 0b и `.sheet__in` core ещё не в main; ♡ ⇄ `{v:1}` — `store.ts` читает оба вида.
- **от ревью core r1 (perf):** граф `lot-filter` и LCP T04 desktop — см. P0 и P1-5/№ 38.
- **от plans:** символ `#plan` — проверен на сборке (`<svg><use>` у карточек 1Э), но гейт `[contract]` §7.3 З его не пускает — просьба core и qa, пока `<img>`.
- **от data r1:** `viewLine()` D66 — без правок у catalog; чип «−5 % · до 01.03.2027» в строке на 360 — бейдж ≤ 104 px, переносится (снимок).
- **от buy:** `LotCard` на T18/T20 — ответ в `buy.md` (`card.css`).
- **от convert:** квиз на выдаче — `<Quiz />` без пропсов, кнопки `data-place="catalog|empty"`, при одном ЖК в фильтре — `data-ctx='{"zhk":…}'`; `store.ts` → реэкспорт `lib/storage.ts`, `FinalBlock` → `LeadFinal` — когда convert в main (`TODO(convert)`).
- **от content:** B19 через `landingText()`, лид семейной — когда `components/content` в main (`TODO(content)` в `texts.ts`, `CatalogHero.astro`).
- **от qa:** формат `fav.v1`/`cmp.v1` — пишет `frame/actions.ts` core (в main ещё массив), `store.ts` читает оба.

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

- accept 2026-11-04 01:42 · `82308e6` · verify --zone catalog: ❌ красный (dist-report/verify.md)

- accept 2026-11-04 01:45 · `27693a4` · verify --zone catalog: ❌ красный (dist-report/verify.md)
