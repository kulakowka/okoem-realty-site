# Зона lot — фаза 1

> Планировки T06–T07, лот T08/T08t, шахматка T09, генплан-страница T10; `PlanCard`, `<plan-viewer>`, `<chess-grid>` + `#cell-preview`, `<genplan-map>`. Ядро — SPEC §7.2–7.3, D45, D65, D77, D90, D110–D113; модули 20 §20.9–20.12, 30 §30.9.2, §30.13.4, §30.14, 40 §40.7.3. Порт — 4411, `astro dev` — 4311. Пути — от `site/`.

## Этап 3 «Шахматка и генплан» (04.11.2026) — сделано

| Проверка | Итог |
|---|---|
| `astro check` · vitest зоны | ✅ 0 · 0 · 0; 62 теста зоны (+18: `chess` — 12, `genplan-page` — 6: 12 шахматок, 1 252 ячейки, Σ colspan = стояки, rowspan, тексты ячейки SSR = остров, ≥ 80 / ≥ 120 слов, режимы T10, href строк = ссылки схемы) |
| `zone-guard lot` · `[contract]` · `lint-styles` · stylelint · prettier | ✅ чисто (57 файлов, своих TODO 19, ждут зону 0) |
| Сборка зоны (`zone.sh build lot`, open) | ✅ 745 страниц: T06 × 5, T07 × 50, T08 × 667, T08t × 3, **T09 × 2, T09k × 10, T10 × 5** |
| `budget` по `.builds/lot` | ✅ ошибок 0 (было 645 `[css-inline]` T08 и 50 `[layer-order]` T07 после влития plans — исправлено); T09 HTML ≤ 22,3 КБ br (≤ 40), DOM ≤ 1 230 (≤ 1 500), инлайн-CSS 8 294 Б; T10 HTML ≤ 21,9, DOM ≤ 960, инлайн 8 039; T08 инлайн 9 157 (≤ 9 216) |
| Lighthouse mobile T09, T09k (ТЗ К4), T10 | ✅ 100/100/100/100 · LCP 930–947 мс · TBT 0 · CLS 0 · крит. 56,8–59,1 КБ (load avg ≈ 35–110) |
| html-validate T09, T09k, T10 | ✅ своих 0 (`popover` без значения — подменю core, как на T06–T08) |
| `lint-ads` qa-gates (main) по `.builds/lot` | T09, T10 — ✅ 0 ошибок (`data-queue` на самом `[data-price]`: main-версия гейта не ищет его у предка); T06–T08 — чужие: заглушки `LotCard`/`ZhkCard`/`<Raschet>` (catalog, complex, buy), цена бара `lot` в `nav` (просьба qa-gates этапа 2) |
| `uniqueness` (T07) | ✅ минимум 0,41 (было 11 ошибок у ВЛ `presale` — см. ниже) |
| `[contract]` по dist | ✅ (вариант-класс `plan-card--{state}` → `is-{state}`) |
| Острова | `chess-grid` 1,42 КБ br (≤ 3), `genplan-map` 0,42 КБ br (≤ 1,5); превью — 0 JSON |
| INP тапа по ячейке (412 × 823 touch, CPU × 4, остров поднят) | 48–56 мс (T09 ТЗ К1, T09k ОЯ К4, × 3); холодный первый тап — см. просьбу core |
| Глазами 360 и 1440 | T09 ТЗ К1, T09k ТЗ К4 и ОЯ К4 (n = 8), T10 tz, sg, vl (presale), превью на 360 (Playwright: открытие 53 мс, фокус на заголовок, смена ячейки, Esc → фокус на ячейку, второй тап → лот, «Площадь» → `?cell=area`, консоль чистая), T08 после влития plans («Этаж» — боевая `<FloorScheme>`) |

- **T09 / T09k** (`pages/zhk/[zhk]/shahmatka/{index,[k]}.astro` → `components/chess/ChessPage.astro`, модель `chess.ts`): HeroUi (крошки, H1/title/description — `meta('T09'|'T09k', {path})`, Dz очереди корпуса) → `<nav aria-label="Корпуса">` чипы 48 «К1 · 31» (сетка равных чипов — swap шрифта их не сдвигает; продан — «К{n} · продано» без ссылки, D44) → `<chess-grid data-load="intent">`: тулбар (skip-link → `#spisok`, «В ячейке» `select[name=cell]` цена · площадь, [Фильтры · {n}] → панель `ChessFilter` catalog, [Списком ↓]) → легенда 14/20 (+ «Подходит» по `:has(td.c--match)`, 0 JS) → `<table>` на секцию: `<caption>` «Корпус 4, секция 1 · 21 из 49 в продаже», этажи сверху вниз `th scope=row` sticky, колонки — стояки `pos`; этаж с меньшим числом квартир (1-й, верхний) — `colspan` по площади (наибольший остаток), двухуровневые — `rowspan` в строке верхнего этажа (в данных tz/oy их нет, правило покрыто тестом) → Dp → `#cell-preview`. Ниже: `#spisok` «Свободные квартиры корпуса» (строка 56: ссылка «Кв. N» растянута на строку) → «О корпусе» (`buildingLine()` + цены свободных + как читать шахматку, ≥ 80 слов; файл `/plans/genplan-{zhk}-k{n}.svg`; «Генплан ЖК» → T10; «Все квартиры корпуса» → T04 + `data-carry='{"korpus":"4"}'`).
- **Ячейка** (30 §30.3.3, D43): `<td class="c--free" data-lot><a href data-price data-queue data-json>2к⏎18,4<span class="vh"> млн ₽, кв. 118, 64,2 м², свободна</span></a></td>` — 3 узла (перенос строки — `white-space: pre-line`, первая строка 600 — `::first-line`); бронь — штриховка `::before` + замок CSS; продана — крест `::before`, `<span class="vh">кв. 148, продана</span>`; не в продаже — пунктир; фильтр — `c--match` рамка 2 / `c--miss` `--cell-muted`, `.vh` «, не подходит под фильтр» — CSS `::after`. < 64em ширина `min(48, (W − 32 − 3n)/n)` через `table-layout: fixed` + `min/max-inline-size` по `--n`; n ≥ 8 — обёртка-скролл `<figure tabindex=0 aria-label>` (на 320), ≥ 64em — 56 (n ≥ 8 — 48), секции рядом. Без JS — все ячейки-ссылки работают (D43).
- **`<chess-grid>`** (`islands/chess-grid.ts` + общие тексты `cell.ts`): касание (pointerType клика или последнего `pointerdown`; при `(pointer: coarse)` — любой указатель) → `#cell-preview` (`<section popover="manual">`, слоты из `data-json` ячейки: план 96, «№ 118 · 2-комн. · 64,2 м² · эт. 7», цена, `HorizonMeter line`, [Открыть квартиру], ♡ с `data-lot`, ✕ `popovertarget`, Dz), фокус на заголовок, другая ячейка — смена содержимого и кольцо 2 px, повторный тап — переход; мышь, клавиатура (`detail 0`) и ⌘/Ctrl — сразу на лот (20 §20.11). Esc/✕ → фокус на ячейку. «В ячейке» — тексты ячеек и `.vh` + `cell` в query (`replaceState`, чужие ключи сохраняются), на входе с `?cell=area` — при подъёме острова. «Фильтры · {n}» — число условий по `lot-filter:change`. Бар уходит по CSS core (`:has([id=cell-preview]:popover-open)`), вход превью — `translate` 100 % → 0 `--dur-3` `--ease-sheet`, `reduce` — fade 150 мс.
- **T10** (`pages/zhk/[zhk]/genplan.astro`, модель `lot/genplan-page.ts`): HeroUi (H1 — `meta('T10')`, «6 корпусов · 236 в продаже» — `[data-count]` = `zhkView.counts.free`; presale — «старт продаж 14 ноября 2026» / после старта — «продажи 1-й очереди открыты», D83) → `<genplan-map>`: `<GenplanSvg variant="full">` 7/12 + список «Корпуса/Дома» 5/12 (HTML-дубль: «К2 · 8 этажей · 22 свободны» + «от 15,1 млн ₽»; продан — серым без ссылки; блок ТХ — свободные таунхаусы строками на лот; vl-2 — пунктир «2-я очередь · проект на стадии проектирования. Продажи не ведутся.» в `data-queue-status="concept"`) → раскрытия `#k{n}` (`:target`/`:has(:target)`, 0 JS): sg, sl — этажи «Этаж 2 · 1 свободна» → `#k{n}-e{m}` списки квартир; vl — `PlanCard row` планировок дома → текст из данных (≥ 120 слов) → B13 q2, q26 → B14 dark (presale — зал + `waitlist`). Ссылки строк = ссылки схемы plans (`chess ?? #k{n}`, лот ТХ) — `<genplan-map>` подсвечивает пару по общему `href` (`is-active`, вид = hover plans), hash `#k2-e7` подсвечивает корпус.
- **После влития plans (этап 3):** T08 «Этаж» / «Участок» — боевая `<FloorScheme>`, вкладка «Генплан» — файл корпуса `genplanSize()`/`genplanAlt()`; T09 «О корпусе» — тот же файл; T10 — `styles/plans/critical/genplan.css` вторым импортом. Иконки `share-2`, `printer`, `maximize-2` в спрайте media уже есть — фолбэки `hasIcon()` больше не срабатывают.
- **T07 — uniqueness планировок (≥ 0,4, гейт qa-gates в `main`):** у 11 пар `presale` ВЛ было 0,33–0,40 — над «Особенностями» строка состава из экспликации (`compositionText()`: помещения, самые большие, по уровням у ТХ, наружное) и где квартиры (`placesText()`: дома, этажи, стороны света; у ТХ — блоки и участки). Строка — не в `<header>` блока: uniqueness шапки не считает. Итог — минимум 0,41, ошибок 0.
- **Правки T06–T08 этапа:** `[layer-order]` — строка порядка слоёв и в общих `head.css`, `plan-box.css` (Vite выносит общий файл в отдельный чанк, он встаёт в инлайн-CSS первым); инлайн-CSS T08 9 226 → 9 157 Б br (после влития plans): состояния после загрузки (`aria-pressed`, фокус сегмента) и черновой план `lot-marks` — в `lot/index.css`; `LotFaq` — + q2, q26 (T10).

### Спайк c (T09 ТЗ К4, 146 ячеек; ТЗ 60 §60.19: DOM ≤ 1 500, HTML ≤ 40, TBT ≤ 30, INP ≤ 100)

Сборка-интеграция в scratchpad (без git): `.wt/lot` + файлы зоны `catalog` (`ChessFilter`, движок `chess.ts`, `lot-filter`), plans — уже в `main`.

| Что | `.builds/lot` (без фильтра) | спайк (+ `ChessFilter`) | Бюджет |
|---|---|---|---|
| HTML br ТЗ К4 · максимум (ОЯ К4) | 21,7 · 21,8 КБ | 22,05 · 22,17 КБ | ≤ 40 ✅ |
| DOM ТЗ К4 · максимум (ОЯ К4, 130 ячеек × n = 8) | 1 212 · 1 230 | 1 247 · 1 265 | ≤ 1 500 ✅ |
| LH mobile ТЗ К4 | 100 × 4 · LCP 947 · TBT 0 · CLS 0 | 100 × 4 · LCP 943 · TBT 0 · CLS 0 · крит. 63,2 КБ | TBT ≤ 30 ✅ |
| INP тап → превью (CPU × 4) | 48–56 мс | — | ≤ 100 ✅ |

- **Итог:** бюджеты T09 держатся с запасом (HTML − 45 %, DOM − 16 %), ядру менять нечего. Найдено и исправлено в спайке: панель фильтра, открытая на ≥ 64em, приходила со стилями catalog.css после hero — LH desktop CLS 0,243 (perf 88); теперь панель на всех ширинах — по кнопке «Фильтры» (как тулбар 30 §30.14.4), без сдвига. Фильтр «2-комн.» — 31 совпадение, рамка 2, «Подходит» в легенде, `.vh` — CSS; первый клик по чипу на холодной странице теряется (просьба catalog).
- **DOM-рычаги, найденные по дороге:** U+2011 («2‑комн.») внутри `<a>` postbuild превращает в `span.nowrap` + обёртку строки (+ 2 узла на строку списка, + 170 на ОЯ К4) — строка списка теперь: ссылка «Кв. N» + текст рядом; `<br>` в ячейке заменён `pre-line`.

## Этап 2 «Карточка квартиры и таунхауса» (03.11.2026) — сделано

| Проверка | Итог |
|---|---|
| `astro check` · vitest зоны | ✅ 0 · 0 · 0 (295 файлов); 44 теста зоны (+14 `lot-page`: 670 моделей, вкладки, экспликация Σ = area, характеристики, B20, другие этажи, документы, даты акций, роза) |
| prettier · html-validate | ✅ файлы зоны; html-validate у T06–T08 — 0 своих (остался `popover` без значения в подменю core) |
| `[contract]` · `lint-styles` | ✅ канон §7.3 · новых 0 |
| vitest весь набор | 1 116 ✓ · 1 ✗ — `pages/feeds/_lib/feeds.test.ts` (data): снапшот YRL `tz-k4-118` (`living-space`/`kitchen-space` из точной геометрии L13 — так и предупреждала plans) |
| `zone-guard lot` | ✗ 48 `[own]` — **все чужие из `d0cdc5a`** («Sync zone/plans into main», откатанное в `main` в 20:11 слияние plans, попало в zone/lot через `merge main` в 20:10): файлы plans, побайтно как в `d0cdc5a`, зона их не меняла; своих нарушений 0. Уйдёт, когда plans снова вольют в `main` |
| Сборка зоны (`zone.sh build lot`, open) | ✅ 728 страниц: T06 × 5, T07 × 50, T08 × 667, T08t × 3 |
| Бюджеты T08/T08t (заглушки соседей) | HTML ≤ 25,0 КБ br (≤ 28) · DOM ≤ 1 054 (≤ 1 400) · инлайн-CSS 8 844 Б (≤ 9 216) · глубина 19 · каркас 447 |
| Lighthouse mobile, 6 эталонов T08/T08t | ✅ 100/100/100/100 · LCP 935–1 051 мс · TBT 0 · CLS 0 · крит. 58–61 КБ · `[lcp-element]` ✓ (load avg ≈ 100–120) |
| Lighthouse desktop T08:free, T08t:free | ✅ 100 × 4 · LCP 251–255 мс |
| Регресс T06, T07 sale, presale (mobile) | ✅ 100 × 4 · LCP 929–969 мс |
| Overflow 320/360/390/1024/1440 | ✅ 0 из 50 (6 эталонов, акция `tz-k1-42`, `oy-k1-111`, T06, T07) |
| `lint-ads` qa-gates по `.builds/lot` | ✅ ошибок 0; предупреждения зоны сняты (см. «Входящие»), остались чужие заглушки и бар в `nav` |
| Глазами 360 и 1440 | T08 free/reserved (`tz-k4-118`, `tz-k4-22`), крупный СЛ (`sl-k2-19`, `sl-k1-5`), ТХ (`sg-t2-1`, `sg-t3-1`), акция (`tz-k1-42`); вкладки «Этаж · Генплан · Вид» и вьюер (Playwright: открытие 38 мс, Esc закрывает, 0 ошибок консоли) |

- **Маршруты:** `pages/zhk/[zhk]/kvartira/[lot].astro`, `…/taunhaus/[lot].astro` — `published()` (T08, T08t: `free`/`reserved`, D6), разметка — `components/lot/LotPage.astro`, модель — `lot-page.ts` (`lotPage(id, {hasFrame, hasGenplan?})` поверх `lotView`, `planView`, `zhkView`, `buildingView`, `getQueueLegal`, `parking`/`storage`, `documentsOf`).
- **1Э (20 §20.10.1):** крошки и H1/title/description — SEO-слой core (`meta(t, {path})`, `crumbs(path)`, JSON-LD — Head); мета: «Свободна» / `Badge warn` «Бронь» · один бейдж (акция — ссылка `/akcii/{slug}/` с `data-end`, D83 через `Base dates.end`) · `HorizonMeter line` · ♡ ⇄ 44 (`data-act`). Вкладки `<Tabs>` «План · Этаж (ТХ — Участок) · Генплан · Вид»: один бокс 328 × 224 (≥ 64em — 4:3), цена под ним не прыгает (D65). «План» — `LotPlan inBox` (уровни ТХ — сегмент радио, «Мебель», «Размеры» ≥ 37.5em, [⛶] поверх бокса), роза `north = roseAngle(азимут, rotationDeg, mirrored)`. Цена 24/32 `tnum` + «было» + «{ppm} · Рассчитать платёж ↓» + «С чистовой отделкой — {total}» (≥ 64em скрыта, 20 «Д») → Dz + Dp → `free`: ◀ [Записаться на показ] L + [Запросить бронь] (`lot`, `book`, `data-queue`) + подпись брони; `reserved`: «По данным на {asOf} … забронирована» + ◀ [Сообщить, если освободится] (`lot`, `notify`) → ↗ · «Печать» · «Купить без визита» (`free`). ≥ 64em — вкладки и характеристики 7/12, H1 и сводка 5/12 sticky до конца блока 2.
- **Бар `lot`:** слот `p.lot-bar` — цена и «кв. N · ₽/м²» в `[data-price][data-queue]`, CSS — в критическом.
- **Блоки (20 §20.10.2):** 2 «Характеристики» `<dl>` (`specsOf()`: площади, комнаты по ДДУ/договору + евро, спальни, санузлы, потолок, наружное с коэфф., участок ТХ, окна, отделка с опцией, «Вид из окон» — `HorizonMeter scale` `#gorizont`, корпус · секция · этаж / блок · уровни, ввод и ключи (`built` — «Сдан …, ключи сразу, ДКП»), договор, застройщик) + экспликация лота (`explicationOf(…, mirrored)`: Σ = `area`, итог уровня у ТХ) → 3 `<Raschet>` (`tint`) → 4 B04 → 5 «Эта планировка на других этажах» (`otherFloors()`: ≤ 6 строк, сначала свой корпус и ближние этажи; ТХ — «в других блоках») → 6 B20 (`similarLots()`: 4 `LotCard compact`, ±15 % площади и ±20 % цены в своём ЖК → тот же `roomsLegal` в других → свой ЖК; у сданного ЖК добор только из сданных; мобайл — snap-ряд) → 7 «Паркинг и кладовые» (агрегат очереди, D25; нет свободных — блока нет) → 8 «О ЖК» (`ZhkCard compact`) · «Документы {n}-й очереди» (строится: декларация, РНС, ДДУ; сдан: разрешение на ввод, ДКП; → T14, наш.дом.рф) → 9 B13 q3, q4, q12, q23 + Dp. `reserved` — B20 сразу после hero (20 §20.10.4). Фоны — `surfaceAt()` (tint у расчёта на месте).
- **Печать (D63, 70 §70.15.5):** H1, мета, план, экспликация, характеристики, цена + Dz + Dp; скрыты вкладки, CTA, блоки 3–9 и `[data-ad]`, вместо расчёта — «Расчёт ипотеки — на странице {url}#raschet» (`LotPrintCalc`, и на T07).
- **Правки T06/T07 этапа:** `meta(t, {path})`, `crumbs(path)`, JSON-LD — Head; `[data-price]`/`[data-count]` с `data-queue` (`PlanCard` — `plan.queues`, B19 — очереди ЖК через `Price.astro`); Dz в секции сетки T06 и в B19; у `presale` расчёт без рассрочки (`raschet.installment`, 70 §70.3.1); `dates.end` акций карточек; общий бокс плана — `lot/critical/plan-box.css`.

### Спайк «T08 реальный» (D111: `tz-k4-118`, `sl-k2-19`, `sg-t2-1`)

Сборка-интеграция в scratchpad (без git): `.wt/lot` + закоммиченные изменения зон `plans` (этап 2, 43 точные геометрии), `buy` (боевой `<Raschet>`), `catalog` (`LotCard`), `complex` (`ZhkCard`), `content` (`Faq` вместо `LotFaq`), `convert` (`LeadDialog`, формы); собраны только T08/T08t (670 страниц).

| Эталон | HTML br | DOM | LH mobile |
|---|---|---|---|
| `tz-k4-118` (free) | 29,17 КБ | 1 183 | 100 × 4 · LCP 1 051 мс · крит. 73 КБ |
| `sl-k2-19` (крупный СЛ) | 29,31 КБ | 1 153 | 100 × 4 · LCP 1 201 мс · крит. 76 КБ |
| `sg-t2-1` (ТХ) | 28,98 КБ | 1 180 | 100 × 4 · LCP 1 051 мс · крит. 76 КБ |
| максимум по 670 | 29,66 КБ (`tz-k4-98`) | 1 231 (`oy-k1-111`) | — |

- **HTML — над бюджетом 28 на 3,5–6 %** (D76: предупреждение, ошибка с 32,2). Вклад (br, удалением блока): `<head>` 10,0 (инлайн-CSS 8,8), шаблоны форм `<template>` convert 2,8, `<Raschet>` buy 2,6, шапка/мега-меню 2,7, hero лота 3,4 (из них план 1,5), футер 1,0, FAQ content 0,75, «О ЖК» 0,7. Своё в зоне ужато (панели вкладок 2–4 — вне критического CSS, `head.css` T06/T07 на T08 не грузится: инлайн 9 110 → 8 844 Б); дальше — только за счёт каркаса и соседей (просьбы ниже). `<FloorScheme>` боевой (≈ 50 узлов, ≈ 1 КБ) ещё добавит.
- **DOM 1 151–1 231** — в бюджете 1 400 ✅. `[chrome-dom]` 451 > 450 у `tz`/`oy` — каркас core с формами convert. `[fuse]` — чип акции `ZhkCard` complex с `data-before`: у лота теперь `dates.end` = акции ЖК, лота и B20 (`lotPage().ends`), в спайке ещё без этой правки.
- **Длина на 360:** 11 309 px при лимите 8 000 (20 §20.10.2): `<Raschet>` ≈ 2 900 (полные Dm, 70 §70.4), футер 1 860, блоки зоны ≈ 6 550. Лимит недостижим без решения ядра (просьба core — с цифрами).

## Этап 1 «Планировки» (03.11.2026) — сделано

| Проверка | Итог |
|---|---|
| `astro check` · vitest | ✅ 0 · 0 · 0; зона — 30 тестов (`plans`, `plan-page`, `explication`, `viewer`), весь набор зелёный (кроме нестабильного под нагрузкой `spike-lib.test.ts` qa — в одиночку проходит) |
| `zone-guard lot` · `[contract]` · правила `lint-styles` по файлам зоны · prettier | ✅ чисто |
| Сборка зоны (`zone.sh build lot`, open) | ✅ 57 страниц: T06 × 5, T07 × 50 |
| Lighthouse mobile T06, T07 sale, T07 presale | ✅ 100/100/100/100 · LCP 0,94–0,95 с · TBT 0 · CLS 0 · крит. 50–53 КБ · `[lcp-element]` ✓ |
| Lighthouse desktop T07 sale, presale (D98) | ✅ 100 × 4 · LCP 0,27 с |
| Lighthouse desktop T06 (вне D98 зоны) | 100 × 4, но `[lcp-element]` ✗: LCP — миниатюра первой карточки (см. «Просьбы», core/qa) |
| Бюджеты T07 (§6.1) | HTML ≤ 22,4 КБ br (≤ 25) · DOM ≤ 1 064 (≤ 1 200) · инлайн-CSS 7,4 КБ br (≤ 9) · `plan-viewer` 1,84 КБ br (≤ 2) |
| Overflow | ✅ 0 на 320/360/390 у всех 55 страниц, 600–1600 — у эталонов и ТХ |
| html-validate | ✅ у зоны 0; остаётся `popover` без значения в подменю core |
| Глазами | 360 и 1440: T06 `tz`, `vl`; T07 sale `tz-3e-72m`, presale `vl-3e-64m`, soldout `sg-4k-112m`, ТХ `sg-taunhaus-172m` (уровни, экспликация по уровням), вьюер на 360 |

- **`PlanCard`** (`components/lot/PlanCard.astro`): `tile` — бокс 8:7, миниатюра `/plans/*.svg` вписана абсолютно; `row` — 112 + текст. Тексты §7.3 Г: «от … млн ₽ · {n} свободно» (`[data-price]`), «Цена со старта продаж от …», «Нет в продаже». ≤ 14 узлов. CSS — `styles/lot/plan-card.css` (в `catalog.css` для T05, T10, и в критическом T06).
- **T06** (`pages/zhk/[zhk]/planirovki/index.astro`): hero (≥ 64em — H1 7/12, сводка и Dz + Dp 5/12) → чипы комнат (радио + `:has()`, 0 JS, работает и без JS) → сетка 2/3/4 → [Прислать планировки и цены] (`callback`, `prices`) → B19 из данных `plansText()` (≥ 120 слов у всех 5 ЖК, цены в `[data-price]`) → B13 q20, q22, q23 → B14 на `dark` (`presale` — зал + `waitlist`).
- **T07** (`pages/zhk/[zhk]/planirovki/[plan].astro`, модель `planPage()`): hero — H1 · сводка «от … до … млн ₽ · N свободно» · Dz + Dp · ◀ · «этажи · Рассчитать платёж ↓» · план; ≥ 64em — план 7/12, сводка 5/12 sticky. Варианты: `sale` ◀ показ; `presale` ◀ `waitlist` → после старта `callback` (D83, `data-before/after`); `soldout` «Нет в продаже» + ◀ `callback` + «Похожие планировки» → T06 и B20. Блоки и фоны — по 20 §20.9 (`surfaceAt()`: выпавший блок сдвигает чередование, tint/dark — на месте).
- **План 1Э** (`LotPlan.astro`): инлайн `<PlanSvg>`, бокс 328 × 224 → 4:3; уровни ТХ — `<Tabs>` core (`tab-set`); «Мебель» / «Размеры» (≥ 37.5em) / «Зеркально» (если есть зеркальные лоты, D20) — чекбоксы и `:has()`. Экспликация (`LotExpl.astro`, `explicationOf()`) — номинал, номера кружков по уровням, наружное с коэффициентом; у черновиков (D110) — только расшифровка номеров (`markerLegend()`).
- **`<plan-viewer>`** (`islands/plan-viewer.ts` + математика `viewer.ts`): `<dialog id="plan-viewer">` на весь экран (вход — только opacity), клон видимого плана нужного уровня и стороны (id `z-…`), pinch 1–4×, двойной тап 2,5×, колесо, `+ = − 0` и стрелки, [+] [−] [Сброс], «Масштаб 150 %», возврат за границу, `pushState` (назад закрывает), фокус — обратно на [⛶], цель `plan_zoom`. «Мебель»/«Размеры» вьюера переключают чекбоксы hero (диалог внутри той же `.plan-view`). Проверено Playwright: открытие 140–160 мс с загрузкой острова, зум, колесо, перетаскивание, клавиши, двойной клик, Esc, «назад», уровни и слои.
- **Блоки T07:** `PlanLots.astro` (≥ 37.5em — таблица по метрикам кита, < 37.5em — строки «Кв. 118 · цена» + «корп. · эт. · вид»; > 24 — шахматки корпусов из `planView.buildings`), `PlanFeatures.astro` (3–6 из `planFeatures()`), `LotFinish.astro` (B04), `LotFaq.astro` (B13), `LotOffice.astro` (B14).
- **Данные — проекции data** (`planView`: `priceFrom/To`, `floors`, `queues`, `buildings`, `salesStart`; `lotView`, `zhkView`, `plansOf`). Похожие — свои `similarPlans()` (`plans.ts`): правило ±1 комната или ±15 %, добор до 4 ближайшими по площади, проданные в конце, таунхаусы — с таунхаусами (у `similarPlans()` data добора нет: у `sl-3e-92m` было бы 0).

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/lot
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build lot     # → .builds/lot (audit · open · 2026-11-01)
bash site/scripts/qa/zone.sh serve lot                                # https://localhost:4411 (в фоне, потом остановить)
cd site
npx vitest run src/components/lot && npx astro check && node scripts/zone-guard.mjs lot && node scripts/qa/contract.mjs
node scripts/qa/lh.mjs https://localhost:4411 dist-report/lh/open --form mobile T06 T07 T08 T08t T09 T09k T10   # desktop: --form desktop T07 T08:free T08t:free
node scripts/qa/shot.mjs https://localhost:4411 dist-report/shots --widths 360,1440 T06 T07 T08 T08t T09 T09k T10 /zhk/sosnovaya-gryada/genplan/ /zhk/vysokiy-lug/genplan/
npx vitest run src/components/chess src/components/lot/genplan-page.test.ts                          # шахматка и генплан
node scripts/qa/overflow.mjs https://localhost:4411 /zhk/tihiy-zaton/kvartira/k4-118/,/zhk/sosnovaya-gryada/taunhaus/t2-1/,/zhk/tihiy-zaton/planirovki/3e-72m/ 320,360,390
node scripts/budget.mjs --dist ../../../.builds/lot --json dist-report/budget.json                     # HTML, DOM, инлайн-CSS по шаблонам
node ../../qa-gates/site/scripts/lint-ads.mjs --dist ../../../.builds/lot --mode open --root .    # юр.-гейты qa-gates (чтение)
DEV_PORT=4311 npm run dev                                             # витрина /dev/lot/: PlanCard × 3 × 2, ссылки на T06–T10 (эталоны D111 и по лоту ЖК × вид × статус)
```

## Решения и отклонения (в рамках 20, 30; ядро не меняют)

1. **Порядок `@layer`.** Чанк CSS страницы встаёт в инлайн-`<style>` раньше чанка `Base`, а строку порядка из `reset.css` минификатор убирает — слой `components` оказывался слабее `base` (ссылки и карточки рисовались стилями базы). Критические `lot/critical/{plan,plans}.css` первой строкой повторяют `@layer reset, tokens, base, layout, components, utilities;` и импортируются страницей раньше `plans/critical/plan.css`. Просьба core — ниже.
2. **Таблица «Свободные квартиры» — свои классы по метрикам `.data-table`** (14/20 tnum, строки 56, рамка chalk-300): класс кита в разметке `[contract]` читает как атрибут `data-table` (просьба qa). Мобильная раскладка строками — без второй разметки (+1 ячейка «meta» на строку).
3. **Экспликация — строки 44, не 56:** план и экспликация вместе в 1Э десктопа; стили — в критическом CSS (таблица в 1Э).
4. **Иконки вьюера:** в спрайте-заглушке нет `maximize-2`, `zoom-in`, `zoom-out` — до спрайта media [⛶] — лупа `search`, [+] [−] — знаки (`hasIcon()`, `TODO(media)`).
5. **Иконки в кнопках/чипах плана — `pointer-events: none`:** L1 повторяет ранний клик по острову через `target.click()`, у SVG его нет — первый клик по иконке [⛶] терялся (просьба core).
6. **«{n} свободно»** — буквально по §7.3 Г, без склонения («1 свободно»).
7. **«Похожие планировки» у `soldout`** — ссылка на T06: локальных якорей вне §7.3 Д нет, блок и так второй после «Особенностей».
8. **B04, B13, B14 — обёртки зоны** (`LotFinish`, `LotFaq`, `LotOffice`) с данными из проекций и `<LeadForm>` convert; тексты B04 и ответы B13 — рабочие до коллекций content (`TODO(complex)`, `TODO(content)`).
9. **«Вид» лота — кадр и метка ИИ без `HorizonMeter scale`:** шкала со строкой и оговоркой в боксе 328 × 224 закрыла бы кадр, а бокс один на все панели (D65: цена не прыгает); `scale` и `#gorizont` — строкой «Вид из окон» в «Характеристиках» у всех лотов (один `#gorizont` на странице).
10. **«Эта планировка на других этажах» — ≤ 6 строк** (D90: ≤ 8): длина T08 на 360 (просьба core); сначала свой корпус и ближние этажи, в таблице — по корпусу и этажу, корпус колонкой — если корпусов несколько.
11. **Генплан корпуса до файлов plans** — во вкладке подпись «Корпус N · ЖК · секция · этаж» и [Генплан ЖК] → T10 (если опубликован); `<img src="/plans/genplan-{zhk}-k{n}.svg">` — как только plans отдаст список файлов (`hasGenplan`).
12. **Иконки ↗ 🖨:** в спрайте нет `share-2`, `printer` — ↗ — `arrow-up-right`, печать — словом «Печать» (`hasIcon()`, `TODO(media)`).
13. **Участок ТХ — до десятых сотки** («3,1 сот.»), как H1 и description core (50 §50.8).
14. **B20 сданного ЖК — только сданные ЖК** (`[built]`, 70 §70.3.6: на странице сданного дома нет «проектных деклараций» и «эскроу»), Dz B20 — по каждому ЖК карточек, а не общая «Г».
15. **Превью ячейки — без JSON** (20 §20.11 допускает «Данные не пришли за 300 мс — скелетон»): слоты превью — в `data-json` ссылки ячейки (≈ 90 Б на ячейку, + 0,4 КБ br на ТЗ К4), остров 1,42 КБ br; `lotSlots()`/`viewLine()` в клиенте тянули бы таблицу `routes.ts` (≈ 1,7 КБ br, замер rolldown) — бюджет `chess-grid` ≤ 3 не вместил бы.
16. **Когда превью, а когда лот:** клавиатура (`detail 0`) и мышь при `(pointer: fine)` — сразу на лот (20 §20.11, 30 §30.14.4, 40 §40.7.2); касание (`pointerType` клика или последнего `pointerdown`) и любой указатель при `(pointer: coarse)` — превью (так Playwright-клик в touch-контексте qa тоже открывает превью).
17. **«В ячейке» при входе с `?cell=area`** — применяет остров при подъёме (до первого ввода — цена, `select` тоже «Цена», рассинхрона нет); просьба core — поднимать остров при `html.q`.
18. **Классы статусов `c--*`** (канон 30 §30.3.3) без префикса зоны — в CSS через `[class~='c--…']`, пока qa не добавит префикс `c` в `zones.json`; `.vh` «, не подходит под фильтр» — CSS `::after` (движок catalog ставит только классы).
19. **Обёртка-скролл секции (n ≥ 8)** — `<figure tabindex=0 aria-label>`: `div role=region` html-validate просит заменить на `<section>`, а `<section>` — граница блока цен `[legal-zhk]` (Dz внутри каждой).
20. **T10 sg/sl** — раскрытия `#k{n}` с этажами и квартирами (20 §20.12), блоки ТХ — строками на лоты (у блока на схеме ссылки нет, D65 plans); **vl** — раскрытие дома с `PlanCard row` его планировок; vl-2 — строка без цифр и ссылок (D10, D82).
21. **Строка `#spisok`:** ссылка — «Кв. N» (растянута на строку), тип и площадь — текстом рядом: U+2011 и даже обычный дефис внутри `<a>` postbuild оборачивает в `span.nowrap` + `span` строки (+ 2 узла × 85 строк ОЯ К4).

## Заглушки и `TODO`

- `TODO(catalog)` — `lot/optional.ts`: `ChessFilter` берётся `import.meta.glob` — в `main` его ещё нет, тулбар T09 до влития catalog — без кнопки «Фильтры» (без JS она скрыта и так); после влития подхватится без правок (проверено в спайке c).
- `TODO(content)` — `LotFaq.astro` (T06, T07, T08, T10: q2, q3, q4, q12, q20, q22, q23, q26): после влития content — `<Faq refs surface>`, `LotFaq` удалить.
- `TODO(data)` — `lot-page.ts`: азимут корпуса для розы — из сырого каталога, пока в `main` нет `LotView.building.azimuthDeg`.
- `TODO(complex)` — `LotFinish.astro`: B04 — после влития complex `<ZhkSection section="finish">`.
- Чужие заглушки на страницах: `<Raschet>` (buy), `<LeadForm>`/`LeadDialog` (convert), `ZhkCard compact` (complex), `LotCard compact` (catalog). plans влита: `<GenplanSvg full>`, `<FloorScheme>`, файлы генплана корпусов — боевые; иконки media — боевые (фолбэки `hasIcon()` сняты).

## Просьбы (написаны в `.builds/inbox/<зона>.md`)

- **core:** (1) порядок `@layer` в инлайн-CSS (п. 1); (2) `boot.ts`: повтор раннего клика — `closest('button, a, label, summary, [tabindex]')`, не `target.click()` по SVG; (3) `SubNav`: `popover="auto"` (html-validate); (4) спрайт-заглушка: `maximize-2`, `zoom-in`, `zoom-out`; (5) контракт `PlanCardProps.priority?` (первая карточка T06: eager + `fetchpriority` + `data-lcp`) — desktop T06 иначе ✗ `[lcp-element]`.
- **qa:** (1) `[contract]` ловит класс `data-table` как атрибут; (2) `lint-styles` `lintAll` падает EISDIR в worktree (симлинк `src/assets/media`); (3) T06 `lcp` — `h1, [data-disclaimer], img[data-lcp]` вместе с п. 5 core; (4) `spike-lib.test.ts` — таймаут под нагрузкой.
- **media:** `maximize-2`, `zoom-in`, `zoom-out` в спрайте 95.
- **content:** `faq.yaml` с id `q{n}` (q3, q20, q22, q23 — T06/T07), чтобы `LotFaq` читал коллекцию.
- **complex:** B04 «Отделка» — источник текста `finish` для T07 (общий компонент или договорённость читать `content/zhk`).
- **Этап 2 — core:** (6) бар `lot` у брони — Primary «Сообщить» (`lot`, `notify`) вместо «Записаться»; (7) `<tab-set>` и вложенные вкладки (`tab.closest('tab-set') === this`); (8) длина T08 на 360 — 11 309 px в спайке при лимите 8 000 (`<Raschet>` ≈ 2 900, футер 1 860, зона ≈ 6 550): решение ядра; (9) **canonical у `c`** — Head ставит self-canonical лоту, нужен `pubOf(path).canonical` (планировка, D90 п. 4).
- **Этап 2 — plans:** `<FloorScheme>` для вкладки «Этаж» и схема блока ТХ («Участок», `section` = id блока или проп `block`); список файлов генплана корпусов (`hasGenplanFile()`/`genplanFiles()`) и их `width`/`height`.
- **Этап 2 — data:** азимут корпуса в проекции (`LotView.plan.north` или `building.azimuthDeg`).
- **Этап 2 — media:** `share-2`, `printer` в спрайте.
- **Этап 2 — qa:** `[svg-inline]` — корни плана `levels × сторон` (+ схема этажа): красные T08t `sg-t2-1`, `sg-t3-1` (3 > 2) и 21 T07 (ТХ и «Зеркально»); снять `pending` у 6 строк T08/T08t `templates.json` при влитии.
- **Этап 2 — qa-gates:** `[legal-zhk]` D89 п. 6 — исключить слот бара `nav.mobile-bar .bar__lot` (цена бара `lot` по §1.2 А в `[data-price]`, иначе `[price-attr]`).
- **Этап 2 — buy, convert (к сведению, спайк):** на T08 `<Raschet>` — 2,6 КБ br и ≈ 2 900 px на 360, шаблоны форм `<template>` — 2,8 КБ br; HTML T08 с ними 29,0–29,7 КБ при бюджете 28.
- **Этап 3 — core:** L1 — ранний тап по ячейке шахматки (`a[href]` в `<chess-grid>` при `(pointer: coarse)`): держать клик, поднять остров, повторить `PointerEvent('click', {detail: 1, pointerType: 'touch'})`, > 1 с — `location.assign`; без этого первый тап на холодной странице уходит на лот (qa `chess-cell`, INP T09, e2e `chess`/`layers` — красные); P2 — поднимать `chess-grid` при `html.q` с `cell=`.
- **Этап 3 — qa:** (1) `chess.spec`/`keyboard.spec` ждут превью после Enter и клика мышью на `chromium-1440` — по 20 §20.11 это переход на лот; (2) до правки L1 — `pre` у `chess-cell` (фокус на `select[name=cell]` + `whenDefined`); (3) префикс `c` у lot в `zones.json` (классы `c--*` 30 §30.3.3).
- **Этап 3 — catalog:** (1) `chess.ts` `replaceState` стирает чужие ключи query (`cell`); (2) первый клик по чипу `ChessFilter` теряется (`start()` перезаписывает `checked` из пустого URL).

## Входящие

- **data (проекции T06–T10):** взяты `planView.{priceFrom, priceTo, floors, queues, buildings, salesStart}` — цена, этажи, Dz и шахматки T07 теперь из них («одна правда»). `similarPlans()` data не взят (нет добора до 4, таунхаусы смешаны с квартирами) — свои правила в `plans.ts`. `lotView.explication`, `sectionId`, `pos`, `buildingView()` — этап 2–3.
- **core (боевые `meta()`/`graph()`, `crumbs()`):** в `main` их ещё нет (ветка core); страницы зовут `meta(t, ctx)`/`graph(t, ctx)` заглушки, после влития — `meta(t, { path })`, `crumbs(path)`.
- **catalog (`ChessFilter`, `td[data-lot]`, `LotCard compact`):** фильтр шахматки — этап 3; `LotCard compact` стоит в B20 T07 `soldout`; `PlanCard tile` для T05 готов (CSS — в `catalog.css`).
- **Этап 2 — core (боевые `meta()`/`graph()`, `crumbs()`):** ✅ T06, T07, T08, T08t — `meta(t, { path })`, `crumbs(path)`, JSON-LD — Head (`graph(t, {path})`); «одна правда» — цены из тех же проекций.
- **Этап 2 — buy (`<Raschet>`):** ✅ `<Raschet price zhk queue lotId programs?>` + `buy.css` на T07, T08; у `presale` T07 — `programs` без `installment` (70 §70.3.1), у `built` — решает `Raschet` (только ипотека + «по ДКП у менеджера»). В `main` — заглушка; боевой проверен в спайке.
- **Этап 2 — content (`Faq`):** в `main` компонента нет — `LotFaq` до влития (в спайке `<Faq refs={[3, 4, 12, 23]}>` проверен: 0,75 КБ br, LH 100).
- **Этап 2 — qa (хуки):** `plan-open` — `[commandfor="plan-viewer"]` видимый (≥ 1 кнопка [⛶] на лоте; [✕] вьюера тоже `commandfor`, сценарий берёт видимую), `plan-zoom` — `#plan-viewer button[aria-label^="Приблизить"]` есть; первый экран — `[data-price]` в 1Э и в баре, Dz сразу после цены в `.lot-top__buy`. Ответы qa на просьбы этапа 1 (`data-table`, EISDIR, таймаут) — ✅ приняты.
- **Этап 2 — convert (формы лота):** ✅ `leadForms={['viewing', 'lot']}`, `leadContext={zhk, korpus, lotId, lotPrice, lotStatus}`; кнопки `commandfor="lead" command="show-modal"` — `viewing` (◀), `lot` + `data-intent="book"` / `notify`, `data-place="hero"`, `data-ctx`.
- **Этап 2 — qa-gates (юр.-гейты):** ✅ `[data-price]`/`[data-count]`/`book` зоны — с `data-queue`; Dz в секции сетки T06 и B19; `#rassrochka` у `presale` убран; печать 70 §70.15.5 — `LotPrintCalc`; `[offers]` (чип акции — ссылка с `data-end`), `[built]` (B20 сданных), `[price-attr]` (₽/м², отделка, паркинг). Остались: бар в `nav` (просьба), заглушки `LotCard`/`ZhkCard`/`<Raschet>`, `[literals]` `LotFaq` (до `Faq` content).
- **Этап 2 — от оркестратора (прерванный запуск):** незакоммиченная работа прошлого запуска (22 пути) продолжена, не переписана.

- accept 2026-11-04 00:02 · `caaff82` · verify --zone lot: ❌ красный (dist-report/verify.md)
- **Этап 3 — plans (`<FloorScheme>`, файлы генплана, `<GenplanSvg full>`):** ✅ взяты после влития plans в `main`: T08 «Этаж»/«Участок» (`section` = id блока у ТХ), вкладка «Генплан» и «О корпусе» T09 — `/plans/genplan-{zhk}-k{n}.svg` с `genplanSize()`/`genplanAlt()`; T10 — `genplan.css` plans + `<GenplanSvg full>`, подсветка `is-active` по общему `href`.
- **Этап 3 — catalog (`ChessFilter`, `td[data-lot]`, `c--match`/`c--miss`, `lot-filter:change`):** ✅ по контракту, через `optional.ts` (в `main` нет); вид совпавших/неподошедших, «Подходит» в легенде, «Фильтры · {n}» — lot. Просьбы — выше.
- **Этап 3 — catalog (`PlanCard` `data-queue`):** ✅ было с этапа 2 (`plan.queues`); вариант-класс состояния `plan-card--{state}` → `is-{state}` (`[contract]` вариантов qa).
- **Этап 3 — complex (`ZhkSection` для B04):** в `main` нет — `LotFinish` до влития complex (`TODO(complex)`).
- **Этап 3 — data (`LotView.building.azimuthDeg`):** в `main` нет — роза по-прежнему из сырого каталога (`TODO(data)`).
- **Этап 3 — qa (хуки `chess-cell`, `chess-filter`):** ✅ `main td.c--free a` → `#cell-preview:popover-open`, `lot-filter[mode="chess"] label:has([name^="rooms"][value="2"])` → `td.c--match` (проверено Playwright: превью 53 мс; фильтр — со второго клика, см. catalog). `plan-zoom` — `value="in"`/«Увеличить» (так в `lot.spec` qa).


- accept 2026-11-04 00:45 · `87fd9c9` · verify --zone lot: ❌ красный (dist-report/verify.md)
