# Ревью сайта, раунд 1 — что сделано (фаза 3, SPEC §7.4)

02.12.2026 · отчёты `docs/reviews/round-1-{business,desktop,functional,mobile,perf-a11y,seo}.md` (сборка `rc-1`) → правки зон в ветках → слияние в `main` → полный `verify --keep-going` (две части, 03.12). **Повторной проверки ревьюерами не было — решение Антона.** Снимки ревьюеров — рядом с отчётами: `docs/reviews/round-1-{business,desktop,functional,perf-a11y,seo}/` (75 файлов, 13 МБ; у mobile папки нет).

Знаки: **✅** — закрыто · **◐** — закрыто частично, остаток отложен (что и куда — в ячейке) · **⏸** — отложено, ждёт решения (D ядра или Антона) · **❌** — отклонено (аргумент — в ячейке). Подробности по каждой — в `docs/zones/<зона>.md`, раздел «Ревью сайта r1».

## Сводка

| Ревью | P1 | P2 | ✅ | ◐ | ⏸ | ❌ |
|---|---|---|---|---|---|---|
| business | 4 | 15 | 15 | 1 | 1 | 2 |
| desktop | 7 | 19 | 24 | 1 | 1 | 0 |
| functional | 3 | 14 | 16 | 1 | 0 | 0 |
| mobile | 7 | 11 | 14 | 3 | 0 | 1 |
| perf-a11y | 3 | 11 | 11 | 3 | 0 | 0 |
| seo | 1 | 12 | 6 | 3 | 3 | 1 |
| **Всего** | **25** | **82** | **86** | **12** | **5** | **4** |

P0 — 0. **P1: 19 ✅ · 5 ◐ · 1 ⏸** (business P1-3 и mobile P1-5 — одна находка). Открытые части P1:

| P1 | Что осталось | Чего ждёт |
|---|---|---|
| desktop P1-7 | фонового видео V1 в hero T01 нет | **решение Антона** (media: карточка в `docs/zones/media.md`) |
| business P1-3 = mobile P1-5 | 1Э T15/T16/T15q на 390 × 844: первая карточка 674 / 692 / 734 при норме 656 (было 743–846) | D ядра: Dz Г короткой формой на выдаче (70 §70.3.3) |
| desktop P1-2 | H1 T17–T20 ✅ (40, D133); T24 и `/dokumenty/` — SS4 80 | D ядра по H1 хабов (письмо complex) |
| seo P1-1 | город в title T03, T04, T05, T07 ✅; H1 T03 `.rest` с городом — нет | complex, r2 (ответ core «да») |
| mobile P1-7 | экспликация под планом ✅ (lot); номера вместо названий во вьюере `.is-near` | plans, отложено с аргументом (`inbox/lot.md`) |

## Слияние (интегратор)

11 веток с новыми коммитами, порядок §7.4: core (10) → data (5) → plans (3) → catalog (8) → lot (6) → complex (2) → buy (4) → convert (2) → content (7) → media (5) → qa (6) — 58 коммитов зон. `zone-guard <зона> --base main --head zone/<зона>` — ✓ у всех; `git merge --no-ff` — конфликтов 0. qa-gates — новых коммитов нет.

| Коммит | Стык |
|---|---|
| `2c376c5` | **data ↔ plans:** `genplan --check` ✗ 5 после азимутов data (b7951a1) и ТЗ plans (1521dff) — `genplan/{tz,oy,vl}.json`, `location/{vl,portfolio}.json` пересобраны `genplan.mjs` (с r1 они в `$generated`), `--check` ✓ 11 |
| `afa1750` | **data ↔ qa-gates:** `feeds-assert.test` искал лот с солнцем < 0,5 ч — после инсоляции ≥ 2 ч таких нет; `sun = 0,2` задаётся образцу на время теста, 96/96 ✓ |
| `d511ee9` | **convert ↔ core:** `lint-styles [css-owner]` — `.lead--parking .seg` (префикс core в `forms.css`) → класс `lead__kind` на сегменте T26, поведение прежнее |
| `2182ecc` | **overflow-360 (после ночного verify):** CTA бара лота при `@container bar < 21.5em` (lot), сегмент «Комнат» trade-in классом `lead__kind` (convert), таблица `/partneram/` на 320 (convert); `budget` 0 ошибок, инлайн T08 +2 Б, T08t +1 Б, T27 −1 Б |

Письма — `.builds/inbox/{plans,qa-gates,convert,core,complex,catalog}.md` (02.12, «от интегратора»).

## Проверка

**Итог:** P0 — 0; LH 108/108 по 100 × 3; e2e 2 038 ✓ / 0 ✗. Красное: `transfer` 17 и `cls-load` 1 — исключения **D147** (принято Антоном 03.12); **ночной `layout` ✗ 179 — вне D147, ждёт решения** (ниже). Из P1 открыты 5 ◐ и 1 ⏸ (таблица в «Сводке»).

Сборка `site/dist-audit` (профиль audit, open, эпоха 2026-11-01, 843 страницы): ночью — на `d511ee9`, после overflow-правок пересобрана на `2182ecc` (штамп `.cache/qa-build/dist-audit.json`). Полный `verify --keep-going` прошёл двумя частями; заново не запускался (решение Антона 03.12).

**Часть 1 — ночной прогон** (ночь 02→03.12, ≈ 7,7 ч до конца layout, `d511ee9`; убит на шаге e2e). Логи `site/dist-report/logs/*.log`, отчёты `site/dist-report/*.json`, сводка гейтов — `.builds/main-verify-review-r1.log`.

| Гейт | Итог |
|---|---|
| check | ✓ 724 файла: 0 error · 0 warning · 0 hint |
| lint · contrast · lint-styles · lint-content (src) | ✓ · пар 36 · новых 0 · ✓ |
| unit | ✓ 5 034 из 5 035 (1 пропуск), файлов 165 |
| zone-guard · todo · mutate · contract | ✓ self-test 1 432 файла, зон 12 · меток 0 · мутантов 0 (круг после `d511ee9`) · ✓ |
| build · templates · html-validate | ✓ 843 страницы · эталонов 54 из 54 · 843 HTML, 0 ошибок |
| budget | △ 0 ошибок, 690 предупреждений (на `2182ecc` — так же: 0 / 690; `site.css` 11,99 КБ > 95 % квоты 12) |
| seo-assert · url-lock | ✓ 843 страницы, 0 / 0 · ✓ 842 строки |
| lint-ads · lint-content (dist) | △ 0 ошибок, 6 предупреждений · △ 0 ошибок, 3 066 предупреждений (`[review]` D37 — юристу) |
| feeds-assert · link-graph · uniqueness | ✓ офферов 653 · ✓ глубина ≤ 3 · △ 0 ошибок, 75 предупреждений (минимум 0,52) |
| iptc · media · img · motion · ad-area | ✓ ИИ-кадров 1 197, с меткой 1 197 · ✓ записей 442 · △ замеров 810, 19 предупреждений · ✓ · ✓ 11 страниц × 5 ширин × 3 состояния |
| links | ✓ ссылок 2 151, битых 0 |
| overflow-360 | ✗ 23 → ✅ закрыто: Chromium 21 из 3 372 (843 URL × 320/360/390/412), WebKit 320 — 2 из 161. Правки — `2182ecc` (CTA бара лота 320–343, «Студия» trade-in, таблица `/partneram/`); шторка `#napisat` ТЗ 360 и 5 «ошибок замера» — сеть ночью (9 из 9 перемеров чисто). **Перемер на `2182ecc`:** 21 URL × 4 ширины `--dialogs` — 0 из 84; WebKit 320 — 0 из 5; выборка 36 лотов + T27 × 320/360 — 0 из 78 |
| layout | ✗ **179 ошибок · 9 предупреждений** — см. «Красное вне D147» |

**Часть 2 — остаток на `2182ecc`** (03.12 07:00 → 09:12 UTC, 7 932 с; `verify.mjs --keep-going --only budget,e2e,storage-check,transfer,inp,cls-load,glyphs,photocontrast,lh,shots,lh-closed,seo-mode,lh-ym,ym-diag,consent,integration`). Лог `.builds/verify-rest.log`, отчёт `site/dist-report/verify-only.{md,json}`. Итог: зелёных 11 · с предупреждениями 5 · красных 2 (оба — D147).

| Гейт | Итог |
|---|---|
| e2e | △ 27 спеков: ✓ 2 038 · ✗ 0 · ~ 1 нестабильный · skip 3 371; 149 предупреждений |
| storage-check | △ 1 предупреждение |
| **transfer** | ✗ 17 — **D147** (54 эталона × mobile, desktop) |
| inp | ✓ сценариев 10 |
| **cls-load** | ✗ 1 — **D147** (54 эталона × 412, 1440; 17 предупреждений) |
| glyphs · photocontrast | ✓ · ✓ |
| **lh** | ✓ **108 из 108 замеров × 3 — все 100** (54 эталона × mobile, desktop) |
| shots | ✓ контактный лист 54 × 4, forced-colors dark 4 × 2, B14 T01 (Chromium 320–412, WebKit 320/393) |
| lh-closed · seo-mode | ✓ 3 из 3 · ✓ |
| lh-ym · ym-diag | ✓ 2 из 2 · ✓ (T08:sl-free, T29e) |
| consent | △ ✓ 261 · ✗ 0 · skip 374; 1 предупреждение |
| integration | ✓ pending 0, `known.json` — 0 записей |
| templates | △ «dist-audit собрана не с HEAD (дерево грязное)»: штамп `2182ecc`, грязь — неотслеживаемые `docs/reviews/*.md`, в сборку не входят |

### Исключения rc-2 (D147, принято Антоном 03.12)

Не чинится и не перемеряется до релиза; до релиза — вернуть в бюджет. Гейты и бюджеты D107, D146, §6.7 не меняются, `known.json` пуст.

| Гейт | Где | Замер | Порог | Перевес |
|---|---|---|---|---|
| transfer `[js-start]` | T02, T11, T24, T27 `o-kompanii` × mobile, desktop (8) | 6 276 Б | 6 144 Б (6 КБ) | +132 Б |
| transfer `[js-start]` | T29 `izbrannoe` × mobile, desktop (2) | 14 337 Б | 14 336 Б (14 КБ) | +1 Б |
| transfer `[js-intent] form` | T07 `sale`; T08 `free`, `reserved`, `sl-reserved`; T08t `free` — mobile (5) | 8 237 Б | 8 192 Б (8 КБ) | +45 Б |
| transfer `[js-intent] form` | T08 `sl-free`, T08t `reserved` — mobile (2) | 8 260 Б | 8 192 Б | +68 Б |
| cls-load | T28d `/pravovaya-informaciya/politika/`, 412 × 823 (1,6 Мбит/с, RTT 150, CPU × 4) | 0,103 | 0,1 | +0,003 (сдвиг `aside.legal-demo`, `div.container`) |

### Красное вне D147 — ждёт решения

Ночной гейт **layout** (`site/dist-report/logs/layout.log`, `d511ee9`) — ✗ 179. В записке интегратора его не было; на `2182ecc` перемерена только `/partneram/`. D147 его не покрывает.

| Проверка | Ошибок | Что | Статус на `2182ecc` |
|---|---|---|---|
| first-screen `[motion-1e]` (Chromium, 11 окон) | 172 | «анимация в 1Э»: `nav.crumbs` `@keyframes crumbs-fade` — scroll-driven тень крошек (`site/src/styles/layout.css:422`, core) на всех шаблонах с крошками, 320–1920 | не перемерено; `2182ecc` крошки не трогал |
| first-screen `[cta]` (Chromium 320/360/375/390 + WebKit 320) | 5 | `/zapis-na-prosmotr/` (T27): ◀ `[data-hero-cta]` ниже 1Э (верх 706–776 при низе окна 537–648), бара с ней нет | не перемерено |
| first-screen `[overflow]` 320 | 1 | `/partneram/` — `scrollWidth` 328 > 320 | ✅ `2182ecc`, перемер 0 |
| h1-lines | 1 | T27 `/o-kompanii/` 360: SS4 — 4 строки, фолбэк — 5 (129 / 168 px) | не перемерено |

Остальные проверки layout — ✓: overflow ≥ 768 с `[mid-word]` 0 из 270, crumbs 108 (0 ошибок), cells, hyphen 216 (0).

## По находкам

### business (P1 4 · P2 15)

| № | P | Зона | Итог |
|---|---|---|---|
| 1 | P1 | core (+ content, convert) | ✅ страж деплоя `epoch.mjs --deploy` (эпоха ≤ 7 дней, старт presale не на эпохе); `/o-proekte/` (content), бейдж `/partneram/` после старта ВЛ (convert). Re-anchor эпохи — интегратор перед деплоем |
| 2 | P1 | data | ✅ инсоляция ≥ 2 ч у всех квартир (секции ОЯ +45°, ВЛ +35°, ТЗ +2°). ❌ часть «строка стороны при < 2 ч» — по инварианту ветка недостижима (D134) |
| 3 | P1 | catalog | ◐ = mobile P1-5 (см. выше) |
| 4 | P1 | lot | ✅ наружное с k = 0 — «Сад N м² — не в общей площади» (`compositionText()`) |
| 5 | P2 | convert | ✅ подписи чипов ослабления — из `TOL` (`match.ts`, тест) |
| 6 | P2 | complex | ❌ до D: 20 §20.5 — ◀ T01 ведёт в T15 по портфелю; путь к ВЛ — бейдж и `ZhkCard feature` (варианты — `inbox/core.md`) |
| 7 | P2 | buy | ✅ текст по `partnerBanks().length` |
| 8 | P2 | buy | ✅ тизер рассрочки в `[data-ad]` с условиями застройщика |
| 9 | P2 | buy (+ data) | ✅ список квартир акции `vl-pervye-20` по 10 §10.19 |
| 10 | P2 | buy (+ data) | ✅ срок закрепления (`tradeInFixDays`) и цена услуги |
| 11 | P2 | lot · catalog | ✅ «Вид и солнце» |
| 12 | P2 | lot | ✅ H2 «Паркинг и кладовые 1-й очереди» |
| 13 | P2 | catalog | ❌ до D: D91 п. 4, D139 п. 2, 20 §20.8.4 — «по 6 самых дешёвых по кругу» |
| 14 | P2 | content | ✅ Dz под карточками не дублируется; «Локация» |
| 15 | P2 | content | ✅ `formatNumber()` — «1 121» |
| 16 | P2 | data (+ complex) | ✅ свой процент у корпуса; строки T11 по этапам |
| 17 | P2 | complex · data · plans | ⏸ POI T12: рендер готов (complex), данные готовы (data), с полным набором падают 11 тестов подписей plans — r2 |
| 18 | P2 | data | ✅ «Можайское шоссе» |
| 19 | P2 | buy (+ qa) | ✅ по умолчанию 2 ребёнка; e2e под это |

### desktop (P1 7 · P2 19)

| № | P | Зона | Итог |
|---|---|---|---|
| 1 | P1 | convert | ✅ `div.seg role=radiogroup` вместо `fieldset` |
| 2 | P1 | buy (+ complex, core) | ◐ T17–T20 — Onest 40 (D133); T24, `/dokumenty/` — D по H1 хабов |
| 3 | P1 | plans | ✅ схемы локации — метки в px, линии `non-scaling-stroke` |
| 4 | P1 | plans (+ media) | ✅ превью генплана в px, окно 4:3 под бокс, без наложений (тест на 8 ширинах) |
| 5 | P1 | complex | ✅ `PlanCard tile` в боксе, подписи в линию |
| 6 | P1 | complex (+ buy) | ✅ лента без кадров блоков; `offerCover()` по таблице 90 |
| 7 | P1 | media | ⏸ V1 — решение Антона |
| 8 | P2 | core | ✅ лицо Onest/SS4 только на U+202F (`size-adjust`) |
| 9 | P2 | catalog | ✅ строка места Onest 14/20 |
| 10 | P2 | complex | ✅ фон плиты `::before` до края |
| 11 | P2 | complex | ✅ бейдж по краю контейнера |
| 12 | P2 | core | ✅ шапка с открытым мега-меню — фон |
| 13 | P2 | core | ✅ ✓ чипа в левом поле, без сдвига текста |
| 14 | P2 | content | ✅ = business 14 |
| 15 | P2 | content, lot | ✅ кадры без скругления (30 §30.5.2) |
| 16 | P2 | complex | ✅ `DocCard` — действия внизу |
| 17 | P2 | complex | ✅ `.build__media` 16:9 |
| 18 | P2 | catalog | ✅ T05 ≥ 64em — сетка с переносом |
| 19 | P2 | plans | ✅ план по центру; ① санузла на плане |
| 20 | P2 | lot | ✅ B20 — одна своя планировка, остальные — другие; sticky с H1 и ♡ |
| 21 | P2 | core | ✅ `.surface--dark .img` — `pine-950` |
| 22 | P2 | buy | ✅ «Шесть способов оплаты» = `PAY_CARDS` (тест) |
| 23 | P2 | media | ✅ одна плита вида на ленту, дубли сняты |
| 24 | P2 | content | ✅ `/o-kompanii/` — кадр в 1Э (`lcp: img[data-lcp]` — qa) |
| 25 | P2 | complex | ✅ T12 «Время в пути» — две колонки; горизонт квиза — convert (r2) |
| 26 | P2 | catalog | ✅ сравнение ≥ 64em — план 224 × 196, таблица на всю ширину |

### functional (P1 3 · P2 14)

| № | P | Зона | Итог |
|---|---|---|---|
| P1-1 | P1 | catalog | ✅ submit гасит оболочка до движка — фильтр не теряется на Fast 3G |
| P1-2 | P1 | convert, core | ✅ `pushState` у `#lead`/`#napisat` (convert, чанк `forms/open.ts`) и `#menu` (core) |
| P1-3 | P1 | lot (+ catalog) | ✅ шахматка красит фильтр из query при входе, «назад», перезагрузке |
| 1 | P2 | catalog | ✅ факты hero — каждой перерисовкой |
| 2 | P2 | catalog | ✅ круг ЖК только без фильтров |
| 3 | P2 | lot | ✅ статус брони в превью |
| 4 | P2 | lot | ✅ ссылки корпусов несут фильтр и `cell` |
| 5 | P2 | lot | ✅ «от 10 млн ₽» |
| 6 | P2 | content | ✅ q40 верен до и после старта |
| 7 | P2 | lot · core · complex | ◐ lot ✅ (`html:not(.js)` прячет ♡ ⇄ ↗ 🖨); бургер (core) и «Визуализация · ИИ» (complex) — r2 |
| 8 | P2 | convert | ✅ `<noscript>` сразу под кнопкой |
| 9 | P2 | convert | ✅ одно число: `catalogQuery()` в `match.ts` |
| 10 | P2 | buy | ✅ при невалидной цене результат скрыт (`aria-hidden` = `aria-invalid`) |
| 11 | P2 | plans | ✅ зона касания корпуса — штрих контура |
| 12 | P2 | content | ✅ НК РФ → consultant.ru |
| 13 | P2 | content | ✅ формулировка без согласования числа |
| 14 | P2 | lot → core | ✅ копия ссылки и тост (`frame/acts.ts`, чанк по клику) |

### mobile (P1 7 · P2 11)

| № | P | Зона | Итог |
|---|---|---|---|
| P1-1 | P1 | core (+ catalog) | ✅ `.sheet__foot`, `.sheet__body:last-child`, `.flt-sheet__foot` — `env(safe-area-inset-bottom)`; на iPhone не проверено (Playwright не эмулирует) |
| P1-2 | P1 | convert | ✅ = desktop 1; гейт `[seg-fill]` (qa) |
| P1-3 | P1 | core | ✅ `.chip__check` в поле; гейт `[control-fit]` WebKit (qa) |
| P1-4 | P1 | lot | ✅ `.plan-card__fig` в WebKit; `overflow --engine webkit` (qa) |
| P1-5 | P1 | catalog | ◐ = business 3: ритм hero, крошки, факты, полоса — первая карточка 674 / 692 / 734 (норма 656); остаток — Dz Г (D ядра) |
| P1-6 | P1 | catalog, lot | ✅ `select` 16 px на `pointer: coarse`; гейт `[field-font]` (qa) |
| P1-7 | P1 | lot (+ plans) | ◐ экспликация под планом (lot ✅); номера во вьюере `.is-near` — plans отложил с аргументом |
| P2-1 | P2 | core | ✅ бар прячется, пока B14 в кадре |
| P2-2 | P2 | catalog | ✅ «Фильтры · {n}» |
| P2-3 | P2 | convert | ✅ = functional P1-2 |
| P2-4 | P2 | convert | ✅ цели 44 |
| P2-5 | P2 | convert | ❌ автопереход 250 мс уже есть (80 §80.10.1) — проверено тапом в Chrome и WebKit |
| P2-6 | P2 | catalog | ✅ ♡ 40, зона 48 |
| P2-7 | P2 | core | ✅ цели 24 («О проекте», футер, крошки) |
| P2-8 | P2 | complex | ✅ лайтбокс — safe-area, цели 44 |
| P2-9 | P2 | lot (+ plans) | ◐ «млн ₽», замок, превью в альбоме ✅ (lot); пин T10 — зона 44 (plans) отложена |
| P2-10 | P2 | core (+ lot) | ✅ альбом ≤ 30em — Primary в баре; вьюер — столбец справа |
| P2-11 | P2 | qa | ✅ `overflow --engine webkit`, `[field-font]`, `[seg-fill]`, `[control-fit]`, снимок B14 |

### perf-a11y (P1 3 · P2 11)

| № | P | Зона | Итог |
|---|---|---|---|
| P1-1 | P1 | core | ✅ кольцо фокуса текущего пункта подменю |
| P1-2 | P1 | core (+ qa) | ✅ фолбэки по кириллице (Onest 101,5 %, SS4 Georgia 93,4 %); гейт `cls-load` под троттлингом (qa) |
| P1-3 | P1 | catalog | ✅ «1 комната, в продаже: 166» |
| 1 | P2 | lot | ✅ LoAF фильтра ОЯ К4: `:has()` без `[class~=…]` |
| 2 | P2 | lot (+ core, convert) | ◐ lot не растёт; шаблоны форм и диалогов в чанк — core и convert (письма), r2 |
| 3 | P2 | convert | ✅ `.lead-final__tel` 181 × 44 |
| 4 | P2 | core | ✅ цели 24 |
| 5 | P2 | core | ✅ `tab-set` выполняет первую клавишу |
| 6 | P2 | core | ◐ фокус меню — «Закрыть» ✅; порядок Tab бара до `main` — r2 |
| 7 | P2 | core | ✅ имя ЖК в 2 строки |
| 8 | P2 | catalog | ✅ без `command` у submit; `aria-expanded` |
| 9 | P2 | complex | ✅ имя ссылки с имени ЖК |
| 10 | P2 | convert | ✅ `aria-labelledby` у `<progress>` |
| 11 | P2 | complex (+ core) | ◐ инлайн hero −114…−194 Б; пресеты `heroHome`/`zhkFeature` — core не берёт, `site.css` — D129 |

### seo (P1 1 · P2 12)

| № | P | Зона | Итог |
|---|---|---|---|
| 1 | P1 | core (+ data, complex) | ◐ город в title T03, T04, T05, T07 ✅ (`Project.seo.city` — data); H1 T03 — complex r2 |
| 2 | P2 | core | ✅ `h1Sep()` — знак между `.main` и `.rest` |
| 3 | P2 | content | ✅ B04 T03 → Г4, Г5; перелинковка журнала |
| 4 | P2 | core | ⏸ `lastmod` у 44 URL — D к D93 (копия правила у qa-gates) |
| 5 | P2 | core (+ media) | ⏸ OG новостей и статей — D к D62 |
| 6 | P2 | core | ✅ `#org` с `name`, `logo` |
| 7 | P2 | core (+ qa) | ✅ `/index.html` → 301 (`hosting()`), `h2` — так же |
| 8 | P2 | catalog | ❌ до D: 50 §50.3 п. 3 — переход на посадочную только с T05/T16 |
| 9 | P2 | content (+ catalog) | ◐ FAQ фасетов у content ✅; `<Faq facet>` на B13 T05/T16 — catalog r2 (было в другой ветке) |
| 10 | P2 | core (+ data) | ⏸ посадочные ТХ и пентхаусов — решение Антона (D94) |
| 11 | P2 | core (+ complex) | ◐ `graph('T13', { gallery })` — каркас ✅; кадры T13 — complex r2 |
| 12 | P2 | content | ✅ ссылки на источники в статьях |
| 13 | P2 | core | ✅ Clean-param: `fbclid`, `utm_id`, `ref` |
