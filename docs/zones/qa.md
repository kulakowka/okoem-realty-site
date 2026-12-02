# Зона qa

> Гейты §6 одним прогоном (`verify`), владение файлами (`zones.json`, `zone-guard`), эталоны (`templates.json`), LH, раскладка, бюджеты, скриншоты. Ядро — `docs/spec/SPEC.md` §6, §7.2; модуль — `docs/spec/60-tech.md` §60.14–60.16, §60.18–60.19. Пути — от `site/`. Порт зоны — 4410.

## Ревью сайта r1 (фаза 3, 02.12.2026)

Отчёты — `docs/reviews/round-1-*.md`; у qa по триажу одна находка — mobile **P2-11**; P0 у qa нет, из P1 — часть qa в perf-a11y **P1-2** «core (+ qa)» (гейт CLS загрузки, просьба core в ящике) — сделана. `main` (`rc-1` @ `711f937`) влит fast-forward, конфликтов 0. Замеры — по сборке `rc-1` (`.builds/rc1`, h2 на 4410, `--mode open`).

### P2-11 (mobile): гейты не поймали P1-2, P1-3, P1-4, P1-6 — ✅

| Что просили | Сделано | Ловит на `rc-1` |
|---|---|---|
| `overflow` для `webkit-iphone` на 320 | `overflow.mjs --engine webkit` (`qa/cli.mjs`: `launch(engine)`, телефон WebKit — UA и DPR 3 iPhone 15 Pro; ширина содержимого — `scrollWidth`, в Chromium — CDP). `verify` `overflow-360`: после Chromium 320–412 — WebKit 320 × 568 со шторками по выборке шаблонов (`sampleUrls`: эталоны, ≤ 12 URL шаблона, лоты риска) — полный прогон 161 URL из 843, `--zone` — из URL зоны | T06 `FULL-PAGE 322 > 320`, `div.plan-card__fig` R322 ×18 (P1-4); в Chromium — 0 |
| `layout` для `webkit-iphone` на 320 | `first-screen.mjs --engine webkit` (окно в строках — «webkit 320x568», координаты 20 — только Chromium); `verify` `layout`: эталоны прогона ещё и в WebKit 320 × 568 (54 эталона — 88 с) | T06 `[overflow] scrollWidth 322 > 320`; T24 △ `[lcp]` (как в r3) |
| проверка `select` и полей < 16 px | `qa/fit-lib.mjs` `fitProbe()` из `overflow.mjs` (страница и открытая шторка, оба движка): **`[field-font]`** — текстовые `input`, `select`, `textarea` < 16 px на телефоне (и невидимые на этой ширине: кегль вычисляется; honeypot `inert`/`aria-hidden` — мимо) | `.flt-sort__sel` 14 px — T04:tz, T05, T15, T15q, T16; `.chess-tools__sel` 14 px — T09, T09k (P1-6) |
| (P1-2 и P1-3 — тем же сканом) | **`[seg-fill]`** — подпись `.seg` ниже min(44, рамка) (D102 п. 2); **`[control-fit]`** — текст `.chip`, `.btn`, `button`, `.seg > label`, `[role=tab]` с видимой рамкой или фоном ближе 4 px к краю или за ним (текст в паддинге ≥ 4 px от края — норма: кнопка T08 с паддингом 24 и залезшим текстом 5,8 px визуально цела) | `[seg-fill]` T01 B14 `fieldset.seg.lead__seg` 20 из 46 px — Chromium 320–1024 (P1-2); `[control-fit]` WebKit чипы `.chip__check` «в 0 px от рамки» — T02, T06, T13, T21 (P1-3); **новое:** T26 «Машино‑место» за рамкой сегмента на 16 px (320, оба движка), 3 px (360) |
| снимок B14 на T01 в Chromium | `shot.mjs --engine`, `--selector` без фиксированных слоёв и без `content-visibility`, нет элемента — пропуск; `verify` `shots` (полный): `section.lead-final` T01 — `shots/b14/` (Chromium 320, 360, 390, 412) и `shots/b14-webkit/` (320, 393), лист `sheet.png` | глазами — `.builds/…/shots/b14` |
| CSP `style-src-attr` в WebKit на `<select>` (T01 — 3, T04 — 1): Safari 26 и noConsole | Проверено: WebKit Playwright 27.2 — одно нарушение на каждый `<select>` и на голой странице `<select><option>` под `style-src 'self'` (у `date`, `range`, `details`, `meter`, `progress` — нет). **Safari 26.5.2** (macOS 26.5.2, `open -g`, отчёт слушателем через `fetch` на локальный сервер) — `/`, `/kvartiry/`, шахматка `rc-1` и голый `<select>`: **0 нарушений**; контроль `<div style>` и `<style>` — 2 нарушения (слушатель рабочий). Вывод: стиль теневого дерева UA в сборке WebKit Playwright, не сайт и не Safari. noConsole сужен (`qa/csp-noise.mjs`): шум — только WebKit, `style-src-attr`, `<select>` без своего `style`; раньше глушилось любое `style-src*` с целью `<select>` в любом движке | `csp-noise.test` — `<select style>` и `<div style>` → `[csp]` в обоих движках |

Пороги и формулировки — `fit-lib.mjs` (`FIELD_FONT_MIN` 16, `SEG_MIN` 44, `FRAME_GAP` 4); одинаковые нарушения ленты — одной строкой «×N». Ложных на 54 эталонах: Chromium 1440, 768, 1024 — 0 `[control-fit]`; Chromium 320 — только T26.

### perf-a11y P1-2 (core + qa): CLS загрузки — гейт его не видел — ✅

- **`qa/cls-load.mjs`** + `verify` гейт `cls-load` (шаг 6, после `inp`; полный — все эталоны, `--zone` — свои): профиль ревью — 1,6 Мбит/с вниз, 750 Кбит/с вверх, RTT 150, CPU × 4 (CDP), холодный кеш (контекст на страницу), 412 × 823 (DPR 1,75) и 1440 × 900; CLS по окнам сессии (`clsOf`) до load + `fonts.ready` + 1,5 с; **✗ > 0,1** («good» Web Vitals), **△ > 0,01** (§6.1); в строке — узлы самого большого сдвига; под lock LH.
- **Ловушка:** Chromium с эмуляцией телефона (`isMobile`, `hasTouch`) метит сдвиги загрузки `hadRecentInput: true` — с фильтром по нему `/kvartiry/2-komnatnye/` 412 давал 0 (без эмуляции — 0,1147). Гейт ввода не шлёт, поэтому считает все сдвиги. `cls-load.test` × 3.
- **На `rc-1`** (54 эталона × 2 = 108 замеров, 4,5 мин при load ≈ 100): ✗ 1 — T16 `/kvartiry/2-komnatnye/` 412 **0,115** (у ревьюера 0,1147); △ 22, max 412 — T15/T15q 0,081, max 1440 — T25 0,060, ТЗ `kvartiry/2-komnatnye` 0,049 (у ревьюера 0,049). Причина — фолбэки шрифтов, правка у core (`bcf18d0`, в `rc-1` не влита): после влития ✗ ожидается 0.

### Отложено (r2)

- **lot perf P2-1:** `T09k` → ОЯ К4 и `inp: 'T09k'` у `chess-filter` — после влития правки lot `.c--*` (на `rc-1` LoAF 79 > 50 — гейт покраснел бы до правки); смена эталона двигает LH, `budget` DOM, `transfer` — нужен полный прогон.
- **△ `cls-load` 1440** (ТЗ, шахматки, T25 до 0,060) — предупреждения, не ✗; если после фолбэков core останутся > 0,01 — вопрос порога к Антону (§6.1 CLS ≤ 0,01 сформулирован для LH simulate).

### Ящик (r3 и после)

| От | Просьба | Итог |
|---|---|---|
| интегратор r3 | `verify --only` затирает `verify.{json,md}` полного прогона | ✅ `--only` пишет `dist-report/verify-only.{json,md}` (`reportName` + тест); полный и `--zone` — как было |
| core 02.12 (r2) | `dialogs.spec` webkit-iphone: цель до L2, Playwright докручивает к краю под бар | ✅ `reach.mjs` `firstReachable`: ждёт `html.motion-ready` (≤ 3 с; без `html.js` — сразу), цель — `scrollIntoView({ block: 'center' })`, покой бара, `elementFromPoint` в центре (`hitCenter`, подпись поля — тоже попадание); перекрыта — следующая видимая, все — первая (как раньше). Ранний клик D46 — `need(…, { early: true })`: без правки `need()` ждал L2, и тест «frame не пришёл за 1 с» на 1440 упал (поймано прогоном). `reach.test` × 4 |
| catalog 02.12 (ревью r1) | гейт полей < 16 px; `.flt-show`, имена чипов, «Фильтры · {n}» | ✅ `[field-font]`; e2e ищет чипы по `[name][value]`, `SHOW` совпадает — правок нет |
| buy 02.12 (business P2-19) | по умолчанию 2 ребёнка — `calc.spec`, `a11y.spec` кликают отмеченное | ✅ клик «3», ждём `children=3` (работает при SSR 1 и 2); `templates.json` T19 `lcp` += `.lede` (D133) |
| core 02.12 (perf-a11y P1-2) | замер CLS загрузки под DevTools-троттлингом в `verify` | ✅ гейт `cls-load` — раздел выше |
| core 02.12 (seo P2-7) | `h2.mjs` отдаёт 200 на `/index.html`, Firebase — 301 | ✅ `h2-resolve.mjs` `redirector()`: `hosting().redirects` раньше файлов, как Firebase — `regex` RE2 (`(?P<p>…)` → `:p`), `source` с сегментами `:имя`, `**`; 301/302 с query; `h2-resolve.test` × 3. Правило `/index.html` — в `hosting.config.mjs` core (до влития — 200, lifecycle MVP пуст) |
| data через core 02.12 | `$generated` += выходы `genplan.mjs` | ✅ `src/data/genplan/*.json`, `src/data/location/*.json`, `by` += `node scripts/plans/genplan.mjs` (`--check` в prebuild); `zone-guard.test` зелёный |
| content 02.12 (desktop P2-24) | `/o-kompanii/` — кадр в 1Э, `lcp` → `img[data-lcp]` | ✅ `templates.json` T27:o-kompanii (D113); на `rc-1` до влития content — △ `[lcp]` в `layout` |
| lot 02.12 (perf P2-1) | `T09k` → ОЯ К4 (или второй эталон `chess-filter`) | ⏸ r2 — «Отложено» |
| convert 02.12 | `#lead`/`#napisat` < 37.5em пишут историю; B14 — `div.seg`; квиз | к сведению: e2e «закрыть → сразу goto» в qa нет; снимок B14 после влития convert — ровный (`[seg-fill]` на `rc-1` — 20 из 46) |
| (сам) | снимок `--selector` в WebKit: липкая шапка ложилась на верх B14 | ✅ `shot.mjs` прячет и `sticky` вне блока; проверено глазами (Chromium 320, 390; WebKit 320) |

### Прогоны

- `2c8e4c7` (P2-11, до остановки по лимиту 16:42): accept 15:41 МСК оборван на e2e 4 757 / 5 410 — без отчёта, строка «❌» внизу — от обрыва, не от гейта.
- `77dc3b2` (ящик): accept 16:55 МСК — check 0 (720 файлов), lint, lint-styles, lint-content, contrast ✅, unit 4 888 из 4 896 ✅ (8 skip), красный только `zone-guard` — незакоммиченный `cls-load.mjs` (сдача по коммиту) → коммит `d882363`.
- `d882363`: `astro check` 0 / 0 / 0 (722 файла); vitest `cls-load`, `h2-resolve`, `verify-lib`, `zone-guard` — 48 + 34 ✅; `cls-load` по `rc-1` — 108 замеров, ✗ 1, △ 22 (4,5 мин); снимки B14 `rc-1` глазами: Chromium 320 — подписи сегмента 20 из 46 (P1-2, до convert), WebKit 320 — без шапки поверх кадра.
- `b7be5d9` (заметка; строка внизу — `4aa1244`, SHA берётся в конце прогона): accept 17:59 МСК, 53 мин — красный только `e2e`: ✓ 2 033, ✗ 6, skip 3 371 — `nojs.spec` × 3 × (chromium-360, chromium-1440), таймаут 45 с в `settleBar` (моя правка P2-11 `reach.mjs`: в контексте без JS rAF не приходит). Остальное: build, budget, seo-assert, lint-ads, feeds-assert, link-graph, iptc, media, motion, ad-area, contract, links (2 312, битых 0), glyphs ✅; storage-check △ 1; overflow-360, layout, transfer, inp, cls-load, lh, photocontrast — skip (у qa нет эталонов). Правка — `4aa1244` (+ `reach.test` «контекст без JS»: на старом коде 8 с таймаут); `nojs.spec` по сборке прогона — 226 из 226 ✅ (44 с).
- `4aa1244`: accept 18:47 МСК — **✅ зелёный**, 38,5 мин: check 0, unit 4 892 из 4 900 (8 skip), zone-guard, contract, build, step 4 ✅ (△ budget 696, lint-content 3 066, uniqueness 75, lint-ads 6 — прежние), links ✅, **e2e ✓ 2 039 · ✗ 0** (skip 3 371 — шаблоны не qa), storage-check △ 1, glyphs ✅.

### Не моё — письма

| Кому | Что |
|---|---|
| core | `[control-fit]` WebKit-чипы `.chip__check` (P1-3; core сделал); `.seg` кита — колонки `minmax(0, 1fr)`; ответ: `cls-load` с цифрами `rc-1`, редиректы `h2`, `$generated` |
| convert | `[seg-fill]` T01 B14 20 из 46 (P1-2; convert сделал `div.seg`); **новое** `[control-fit]` T26 «Машино‑место» за рамкой сегмента +16 px на 320, 3 px на 360 (форма `LeadFormBody`) |
| lot | T06 WebKit 320 `FULL-PAGE 322` (P1-4), `[field-font]` `.chess-tools__sel` 14 px (P1-6) — lot сделал; `T09k` → ОЯ К4 — отложено; △ `cls-load` T08 |
| catalog | `[field-font]` `.flt-sort__sel` 14 px — T04:tz, T05, T15, T15q, T16 (P1-6); e2e под их правки не меняется |
| buy | e2e «3 ребёнка», T19 `lcp` += `.lede` |
| content | T27:o-kompanii `lcp` → `img[data-lcp]` сделан; `cls-load` в их accept |
| data | `$generated` genplan/location сделан |

## Интеграция r2 (фаза 2, 02.12.2026)

Сортировка: `docs/reviews/integration-r2.md` (`main` @ `ef22cbf` → `a9bad48`; полный прогон остановлен — сон крышкой с 00:03). `main` влит (`e8c7e59`, fast-forward, конфликтов 0). Код — `1cf12f3`, `3a15e4c`, `b811d21`, `70257b6`, `9ba5839` и коммит заметок. Машина: крышка закрыта и 02.12 (`AppleClamshellState` = Yes, DarkWake «CPU Network»); `caffeinate -i` DarkWake не держит, `caffeinate -s` (PreventSystemSleep, от сети) — держит: сна с 06:45:54 до конца работы не было (`kern.sleeptime`). Перепрогон и accept — под `caffeinate -s -i … slot.sh`.

### Пункты qa (4 из 4)

| № | Гейт · что | Итог |
|---|---|---|
| 1 | `glyphs` — падение `page.goto` 30 с на T07 (сон) | ✅ `qa/cli.mjs` `eachPage` (glyphs, cells, crumbs, hyphen, photocontrast): исключение на странице (таймаут, `Target closed`, сбой проверки) — повтор на новой вкладке; второй — строка `[page] … сбой × 2 — <причина>` и следующая страница, отчёт `--json` пишется. Тест — заглушка браузера (таймаут, сбой fn, pending, 404, сбой `close`). Перепрогон: `glyphs` ✓ 30 с (54 эталона × 360, 1440) |
| 2 | `inp` `more-24` T15 — `locator.waitFor` 5 с | ✅ не сон: повторилось на бодрой машине. Касание замера (`press`, `e2e/scenarios.ts`) брало рамку сразу после `scrollIntoView`, а прокрутка будит `content-visibility` соседей T15, и якорь прокрутки сдвигал «Показать ещё» на 64 px — касание шло мимо. Рамка — после покоя (два равных замера), узел сверху цели — ошибка с его именем; `inp.mjs` — сбой прогона ✗ с причиной (было «△ … ошибка: ошибка», а verify считал его «пропуском: шаблон не сдан»). Тест — кнопка уезжает на 64 px (старый `press` — ✗). `verify --only inp`: ✓ 10 из 10, `more-24` INP 32 · LoAF 0 |
| 3 | `lh`, `shots`, `lh-closed`, `seo-mode`, `lh-ym`, `ym-diag`, `consent`, `pdf-check`, `integration` — не измерены | ✅ перепрогон `verify --only build,lh,shots,lh-closed,seo-mode,lh-ym,ym-diag,consent,pdf-check,storage-check,glyphs,inp,integration --keep-going` (3 541 с, `dist-audit` 843 страницы): **lh** 108 из 108 × 3 ✓ — Performance 100 везде, LCP mobile 0,92–1,36 с, desktop 0,25–0,37 с, TBT 0, CLS 0, крит. ≤ 121 / 155 КБ, сбоев LH 0; **shots** ✓ (54 × 4, forced-colors 4 × 2); **lh-closed** 3 из 3 ✓ (SEO 100); **seo-mode** ✓; **lh-ym** 2 из 2 ✓ (T01 1,35 с, T08 0,98 с); **ym-diag** △ 12 — в полном прогоне ✗ × 12: инлайн T09, T09k в `dist-ym` 9 222 > 9 216 Б br (без YM 8 964, `cookie.css` +258) — письма lot, core; LH desktop T08:sl-free, T29e ✓; **consent** △ 1 (✓ 261 · ✗ 0); **pdf-check** — внутри `lint-ads`; **storage-check** △ 1 (`[storage-cookie]`, диагностика); **integration** ✓ (pending 0, `known.json` 0); `inp` ✗ 1 — п. 2. Причина падения LH в r2 — у нас: отказ CDP в обработчике событий Lighthouse (`Target.setAutoAttach timed out`) — unhandledRejection, процесс умирал после 4 из 54. `lh-summary.mjs` `strayTrap` + `lh.mjs`: такой отказ и исключение прогона — сбой в `faults`, перезапуск Chrome и повтор (до 2, как `runFault`); тест — в отдельном node |
| 4 | методика `unit` — `src/.generated/catalog.json` от 26.11 | ✅ `verify` `unit`: перед vitest — `scripts/catalog/client.mjs` (0,3 с, без браузера); тест, читающий `src/.generated/<файл>` без генератора в `UNIT_GENERATED` (`verify-lib`), — ✗ `[unit]` (сейчас тесты читают только `catalog.json`: `fav-view`, `quiz`, `rows`); тест `generatedIssues` + сверка по всем `*.test.*` сайта |

### Сверх сортировки

| Что | Итог |
|---|---|
| Команда перезапуска из отчёта r2 — без `build` | В worktree она взяла `dist-audit` от 03.11 (эталонов 3 из 54), прогон остановлен и повторён с `build`. `templates` (спутник гейтов по сборке): сборка без `build` в этом прогоне и со штампом не с HEAD / грязного дерева / без штампа — △ `[dist] … в --only добавьте build` (`distStale` + тест). Интегратору: в `--only` перезапуска — `build` |
| ящик catalog 26.11 — тест поповера | ✅ `catalog.spec` (1440): «Цена» → Shift+Tab → кнопка «Цена» (поповер открыт) → Shift+Tab → «Комнаты», `#filters` закрыт; по `dist-audit` `main` `e8c7e59` ✓ |
| ящик catalog 26.11 — `[clip]` у `.vh`-предка | ✅ `overflow.mjs`: срезающий предок 1 × 1 px (образец `.vh`, `clip-path: inset(50%)`) — текст для чтения с экрана, не потеря; снимает 20 △ шапки таблицы `/o-kompanii/` < 37.5em; кейс в `overflow.test` (без правки — ✗) |
| ящик qa-gates 26.11 — `process.exit()` обрезает вывод | Правка не нужна: гейты qa verify читает из `--json` (`overflow`, `budget`, `lint-styles`, `qa/*` через `qaJson`), строки stdout в счёт не идут |

### Прогоны

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 713 файлов, 0 / 0 / 0 |
| vitest зоны (`scripts/qa`, `budget`, `zone-guard`, `lint-styles`) | ✅ 32 файла, 337 из 337 (+ 8: `eachPage` × 2, `generatedIssues` × 2, `distStale`, `strayTrap` × 2, `more-24` сдвиг) |
| `zone-guard qa` | ✅ чисто, меток своих 0 |
| перепрогон r2 (`--only`, `zone/qa` @ `70257b6` = `main` `e8c7e59` + гейты) | ❌ только `inp` 1 (п. 2, исправлено) · ✓ build 843, templates 54/54, glyphs, lh 108/108 × 3, shots, lh-closed, seo-mode, lh-ym, integration · △ storage-check 1, ym-diag 12, consent 1 |
| `verify --only inp` (`9ba5839`) | ✅ 10 из 10: filter-open 32, chip-2k 48, show-n 32, more-24 32, chess-cell 56, calc-slider 16, plan-open 24 мс; LoAF 0 везде |
| `slot.sh … zone.sh accept qa` (`9ba5839`, 512 с) | ❌ только чужой: `budget [frame] L2 core ≈ 2,62 > 2,6` (D107, core — пункт r2). Свои ✓: check 713, lint, contrast, lint-styles, unit 4 857 из 4 865 (161 файл; `.generated/catalog.json` перед vitest), zone-guard, contract src и dist, build 843, templates 54/54, html-validate 843, seo-assert, url-lock, feeds-assert, link-graph, iptc, media, motion, ad-area; △ lint-ads 6, lint-content 3 066, uniqueness 75. Браузерные гейты accept не идут после красного шага 4 (у qa эталонов нет) |

### Не моё — письма

- **lot** (+ **core**): `ym-diag [css-inline]` T09, T09k — 9 222 > 9 216 Б br в `dist-ym` (полный verify — ✗ × 12); запас T01 — 5 Б (9 211).
- **core:** `storage-check` △ `[storage-cookie]` баннера — к сведению.

## Интеграция r1 (фаза 2, 26.11.2026)

Сортировка: `docs/reviews/integration-r1.md` (полный `verify` по `main` @ `64ccaeb`, 18 красных гейтов). `main` влит (`fbe144c`, fast-forward, конфликтов нет; повтор после остановки по лимиту — `main` не двигался). Код — `83ad285`, после остановки — `ca16b44` (ящик 26.11), `373dd31` (`known.json`). Проверка правок — по копии `dist-audit` и `dist-ym` полного прогона (`main` @ `fbe144c`), h2 на 4410/4419.

### Пункты qa (12 из 12)

| № | Гейт · что | Итог |
|---|---|---|
| 1 | `lint-styles` 4 · `[css-import] lot.css?url` | ✅ `URL_CSS` += `lot/lot` (D129), текст ошибки и кейс в тесте; `lint-styles`: новых 0 |
| 2 | `integration` 142 · `known.json` | ✅ 141 устаревшая запись снята (все — «исправлено?» в полном прогоне, e2e — `passed`); осталась 1 живая — печать лота (plans), письмо plans |
| 3 | `unit` · тесты на живом `pending` | ✅ `QA_TEMPLATES` — фикстура списка эталонов (только под vitest: `VITEST` в env, verify её не видит); `ad-area.test` × 2 — фикстура T18/T23a, `first-screen.test` — «хорошая» страница с формой показа |
| 4 | `e2e` ≈ 93 · методика | ✅ NBSP — `\s` в регулярках квиза и брони, шаг 3а квиза (смена экрана по вопросам, `screenOf`), клик по подписи (`label:has()` — прежний `has:` не находил); уходящий бар — `qa/reach.mjs` (`firstReachable`, `settleBar`, `waitOpen`) в `need()`, сценариях, `a11y-modes`, `overflow`; кольцо предка через `:has(:focus-visible)` и прозрачный контрол (`.seg input`) — в `keyboard` и forced-colors; `video` без V1 — skip `media:V1`, инвариант «ни кнопки, ни запросов» — и без V1; `page.clock` на эпоху (waitlist ВЛ, «Скоро» в квизе); ⇄ — только 1440 + тест «< 600 только ♡»; крошки `.last()`; тап по ячейке T09 — только 412; префилл формы после отправки («{Имя}, {телефон} · Изменить») |
| 5 | `overflow-360` 35 · SHEET «не открылась» | ✅ перед шторкой — наверх (шапка `/zhk/**` внизу не возвращается) и покой бара, кнопка не из уходящего бара, `dialog[open]` ≤ 3 с и конец въезда вместо 400 мс: 9 URL × 3 ширины — SHEET 0 (было 50 строк SHEET в полном прогоне); остаток — `.ad-body` buy |
| 6 | `layout [dialog]` `/zapis-na-prosmotr/` × 2 | ✅ форма показа в `<main>` вне `<dialog>` (`inPage`) — проверять нечего |
| 7 | `layout [page-length]` | ✅ после прокрутки до конца шагами 600 px (D131) — эталоны и `--length` |
| 8 | `transfer` T04:sl × 4, `show-n` 22,2 | ✅ `notOn` сценария: `main .cat-small` (малый остаток, 20 §20.8.5) — пропуск «не относится», при > 24 карточках — ошибка; намерение — только новые URL (повтор графа после `location.replace` при выключенном кеше не в счёт) |
| 9 | `inp` `filter-open` LoAF 50 > 50 | ✅ действие замера — `touchscreen.tap` по координатам после паузы в кадр (`setTapInput`); LoAF — кадры ответа от первого события до +500 мс (просьба catalog r3/final: отложенный кадр `show-n`). Замер (412, CPU × 4, × 3, load ≈ 20): `filter-open` INP 48 · LoAF 0 ✓; `show-n` LoAF 67 ✗ — дефект catalog (`writeUrl`), письмо; `chip-2k` 54 (под нагрузкой) |
| 10 | `links` таймаут; CLI-тесты под нагрузкой | ✅ linkinator: `--timeout 30000 --concurrency 16 --retry-errors`, упал без отчёта — повтор без таймаута (8 соединений), разбор `parseLinks()`, иначе ошибка с хвостом вывода; прогон — 2 307 ссылок, битых 0. `verify` держит Mac бодрым (`caffeinate -i -w pid`); тайм-ауты CLI-тестов qa ×2 (`ports` 120, `overflow` 180, `first-screen` 120 с) |
| 11 | `consent` 24 · `layers` в `dist-ym` | ✅ решение без core: строка cookie — законный слой бара до ответа (D42, D88 п. 4), её проверяет describe «cookie в слоте бара»; прочим тестам `layers` в `dist-ym` — ответ «Отклонить» до теста. `dist-ym`: `layers` + `cookie` — ✓ 252 · ✗ 3 (core: бар после blur поля) |
| 12 | ящик | ✅ `LOCAL_ANCHOR` += `t\d+` (D141) + тест; `ym-diag` — `[css-inline]` ошибкой в полном прогоне (T01 `dist-ym` 9 328 > 9 216 — письма core, complex); `lcp` T11, T13 (`img[data-lcp], h1, [data-disclaimer], .lede`), T24 (`h1, .lede, img[data-lcp]`); `TODO(qa)` × 2 в `kit-*.css` content — `[css-import]` пускает `components/ui/kit/*.css` (D115), письмо content снять обёртки |

### Ящик 25–26.11 (сверх сортировки)

| От | Просьба | Итог |
|---|---|---|
| core 25.11 (SPEC 1.4) | D131 длина; D126 `[contract]`; D129 доли `site.css`; D140 п. 9; `known.json` | ✅ D131 — п. 7; **D126** — остров с импортом `layout/frame/*` (статический, `import()`, реэкспорт) — ошибка `[contract]`, тест; **D129** — `budget [css-share]`: склейка `src/styles/site.css` (lightningcss bundle, br — ±2 Б от сборки) и маржинальный br верхних `@import` по владельцу: core 4,40 · complex 2,59 · convert 2,17 · content 1,02 КБ (квоты 5,6 · 3,1 · 2,25 · 1,05), всего 11,31 из 12 (> 95 % — предупреждение); **D140 п. 9** — LH desktop × 1 на всех эталонах зоны; `known.json` — п. 2 |
| синк media / lot 26.11 | таймауты CLI-тестов, `caffeinate` | ✅ п. 10 |
| ревью core r1 spec | `dates.spec` «Старт продаж · {d}» | ↪ файл qa-gates (`e2e/legal`) — переслано в `inbox/qa-gates.md` |
| complex 25.11 | known `place-self`; e2e и гейты в accept | ✅ п. 2, 4, 5, 7, 8 |
| complex final | `lcp` T11, T13, T24; SHEET | ✅ п. 12, 5 |
| lot 25.11, lot final | `URL_CSS`; `overflow --dialogs` | ✅ п. 1, 5 |
| ревью lot r3 perf / spec | `ym-diag [css-inline]`; `#t{n}` | ✅ п. 12 |
| catalog r3 25.11 | e2e поповера с клавиатуры (1440) | ✅ `catalog.spec`: Tab с последнего поля «Цены» — закрыт, фокус на «Площадь»; Shift+Tab — на «Цена» (✓ на `main`). Замечено: Shift+Tab дальше — поповер открыт (письмо catalog) |
| catalog final perf / final | LoAF `filter-open` касанием; `show-n` | ✅ п. 9 |
| content r3 | `[css-import]` и кит core | ✅ п. 12 |
| синк lot 26.11 (`bda2391`) | `form-dup-name` shared += checkbox; браузерные CLI-тесты под `caffeinate` | ✅ правка интегратора принята; `caffeinate` — п. 10 |
| plans 26.11 | `[contract]` `genplan-{zhk}-t{n}.svg` (D141 п. 4); `known.json` печати | ✅ `genplan-[a-z]{2}(?:-[kt]\d+)?\.svg` + тест; запись снята — `known.json` пуст (`373dd31`; до влития `zone/plans` e2e печати красный — ожидаемо) |
| lot 26.11 | `chess-filter`: сначала «Фильтры» (панель `#filters` закрыта) | ✅ 2 строки в `chess-filter.act`; `chess.spec` «фильтр шахматки» по `.builds/main` — 412, 1440, webkit-iphone ✓ 3 |
| convert 26.11 | `nojs.spec` — текст D135; черновик `#lead`; ♡ webkit | ✅ `/включите\sв\sбраузере\sвыполнение\sскриптов/`; черновик — правка convert; ♡ до L2 — правка core `84ea955`, тест не трогаю |
| content 26.11 | `CATALOG_OK` += T23a; `[css-import]` кит | ✅ T23a — по смыслу D129 (LotCard «Подходящие квартиры», 20 §20.17), буква — у core; кит — п. 12 |
| buy 26.11 | `keyboard` `lot-card__a`, бар T17, `ad-area` в `known.json` | ✅ п. 4; записей `ad-area` нет |
| core 26.11 (`84ea955`) | D142 `fx`; `layers` «фокус в поле»; `ISLANDS[tag].media`; мета `[date-text]` | ✅ `zones.json` `core.css` += `fx`; `layers`: после blur ◀ уводится выше окна — на /zapis-na-prosmotr/ `.cta-in-view` законно прячет бар (D88 п. 3): `.builds/main` 360/412 ✓ 2, прежний вариант ✗ 2 — дефекта core нет; `[contract]` `data-media` по канону (с `contracts-v1.1`, до него выключено) + тест; `[date-text]` — `lint-content` qa-gates, переслано |
| qa-gates 26.11 | `mutate` по кругу; `param-href` на хелперах qa; `stepNo` и NBSP | ✅ `stepNo` по `\s` — уже в `83ad285`; `mutate` — их файл |

### Прогоны

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 718 файлов, 0 / 0 / 0 |
| vitest зоны (`scripts/qa`, `budget`, `lint-styles`, `zone-guard`) | ✅ 32 файла, 328 из 328; после `373dd31` — 329 (+ `data-media`): в прогоне параллельно с тремя `verify` других зон (load 42) ✗ 2 — `overflow --dialogs`, `ad-area` (нагрузка, не правки), отдельно ✓ 15 из 15; в `unit` accept — ✓ |
| `zone-guard qa` | ✅ чисто, меток своих 0 (ждут зону 2 — чужие); после `373dd31` — 40 файлов, чисто |
| `slot.sh … zone.sh accept qa` (`83ad285`) | ❌ только чужие гейты: ✓ check (718), lint (известных 0 — 6 устаревших сняты), lint-styles, lint-content, unit 4 784 из 4 793 (159 файлов), zone-guard, contract src и dist, build 843, templates 54 из 54, html-validate 843, seo-assert, url-lock, feeds-assert, link-graph, iptc, media; △ budget 699 (`[html]`, `[dom]`; `[css-share]` в пределах); ✗ lint-ads 2 637 (convert), uniqueness 4 (qa-gates · content), motion 1 (convert `.quiz__bar i`), ad-area 10 (content Г1) — все из сортировки. Шаги 5–6 accept не идут после красного шага 4 — браузерные гейты отдельно (строка ниже) |
| `transfer` T04:sl, T05, T16 (копия `main`) | ✅ 0 ошибок: T04:sl — сценариев выборщика пропущено 4 («малый остаток»); `show-n` T05, T16 — 3,3 КБ (было 22,2) |
| `slot.sh … zone.sh accept qa` (`373dd31`, 533 с) | ❌ только чужие гейты, свои ✓: check 718, lint, contrast, lint-styles, unit 4 786 из 4 794, zone-guard, contract src и dist (новые правила — 0 ошибок), build 843, templates 54 из 54, html-validate 843, seo-assert, url-lock, feeds-assert, link-graph, iptc, media; △ budget 699, lint-content 3 857; ✗ lint-ads 368 (convert: `data-queue` брони, `[data-price]` — в `zone/convert` `bfd1b29`), uniqueness 4 (qa-gates · content), motion 1 (convert `.quiz__bar i`), ad-area 10 (content Г1) — те же, что в сортировке |
| Точечно после остановки (26.11) | `layers` «фокус в поле» по `.builds/main` 360/412 ✓ 2 (прежний ✗ 2); `chess.spec` «фильтр шахматки» 412/1440/webkit-iphone ✓ 3; `transfer` T09, T09k mobile — 0 ошибок, `chess-filter` 2,7 КБ; мега-меню D130 (`<template>`) по `.builds/core`: `keyboard` + `a11y` + `motion` ✓ 7 — тесты qa к шаблону готовы; `nojs` — ждёт влития convert (`.builds/convert` от 10.11) |
| e2e по копии `main` (`fbe144c`) | `quiz` ✓ 15 (было ✗ 15); `dialogs` ✓ 143 · ✗ 0; `fav` + `video` + `motion` ✓ 356 · ✗ 1 (♡ T08 webkit-iPhone — ранний клик до L2, core правит в `zone/core` `84ea955`); `keyboard` + `a11y-modes`: 412 ✓ 214 · ✗ 6 (lot 2 — `.chess-tools__flt` 46 px; buy/content 3 — ♡ ⇄ 24 px без `catalog.css`; core 1 — `.tabs__tab`), прочие проекты ✓ 333 · ✗ 2 (core `.tabs__tab`); `a11y` состояния квиза ✓ 6; `layers` + `cookie` по `dist-ym` ✓ 252 · ✗ 3 (core) |

### Не моё — письма

- **catalog:** `show-n` LoAF 67 (кадр после `popstate`, `writeUrl`); поповер при Shift+Tab мимо не закрывается; класс `.cat-small` — маркер малого остатка.
- **content:** снять обёртки `kit-{pager,data-table}.css` и 2 метки `TODO(qa)`.
- **qa-gates:** `param-href` (4 ✗) — взять `quiz-walk.ts` и `need()`/`reach.mjs`; `dates.spec` (пересылка core r1); предел `feeds-assert.test`.
- **core, complex:** T01 `dist-ym` инлайн 9 328 > 9 216; core — `.tabs__tab`, бар после blur.
- **plans:** запись `known.json` печати снята (`373dd31`), `[contract]` знает `genplan-*-t{n}.svg`.
- **26.11 после остановки:** core — `fx`, `layers` (не дефект), `data-media`, T23a; qa-gates — `[date-text]` по мете (пересылка core), `stepNo`; lot — `chess-filter`; convert — `nojs`; content — `CATALOG_OK`.

## Фаза 1 · ревью r3 (10.11.2026) — правки

Отчёты: `docs/reviews/zone-qa-r3-spec.md`, `docs/reviews/zone-qa-r3-adversary.md` (18 находок: 4 P1, 14 P2). main подтянут (уже был влит, `5e8ec6f`). P1 — 4 из 4, P2 — 14 из 14 (п. 8 — склейка разовая, по сдаче не гоняется; п. 13 — блок flex/grid — контейнер, как предложено). Код — `053a609`, `cec74f2` (мутанты ring-lib, `place-self`), `f5988b6` (VT по сдаче T03), `a72befa` (`hookTimeout` 90 с).

### Прогоны

| Проверка | Итог |
|---|---|
| `slot.sh … zone.sh accept qa` | ✅ зелёный, `a72befa`: ошибок 0; известных — `lint` 6, `motion` 2 (core), `e2e` 27 (core); e2e 27 спеков — ✓ 117 · ✗ 27 (known) · skip 4 831; unit 3 059 из 3 062. До него: `053a609` ❌ (грязное дерево и `place-self` — запись вернул: в main воспроизводится), `f5988b6` ❌ ×2 (VT на «/» заглушки main → 404 цели; затем `feeds-assert` afterAll > 30 с при load 80+ → `hookTimeout` 90 с) |
| `astro check` | ✅ 367 файлов, 0 / 0 / 0 |
| vitest | ✅ 86 файлов, 3 059 из 3 062 (3 skip — чужие `skipIf`) |
| `zone-guard qa` | ✅ 51 файл, меток 0 |
| `[motion-css]` по сборкам зон (17:00–17:05) | main — 2 (core, known.json); core — `@keyframes crumbs-fade` (`--crumbs-fade`); buy — `.offer__img img` scale; catalog — `.flt-sum` visibility, `300ms`, `.cmp__diff input:before` translate; lot — `box-shadow`; content — 3 translate/rotate вне `no-preference`; complex, convert — 0. Всё — в inbox зон |
| `[motion-scope]` по сборкам | complex: `frame × 7–8` на T03 sl/tz/vl, `ul.zhk-snap[data-reveal=up]` на T13; lot: 82 лота ОЯ — `draw` в hero; прочие 0 |
| `[contract]` dist (все 8 сборок) и src (11 worktree) | 0 новых: локальные `<dialog>` с именем, лишних файлов в `islands/` нет (`fmt-inst.d.ts` в buy уже снят) |
| `[tamper]` по 12 worktree | 0 |
| e2e на копиях сборок | complex: `motion.spec` ✓ 47 (VT T01 → T03 «vt», при reduce «null»), `layers` cta ✓ 13; convert: ранний клик ✓, правило ◇ — `partneram`/`spasibo` предупреждение core; lot: soldout/sold/T07 soldout ✓, печать ✗ `g.plan-dims` (plans); catalog: бейджи ✗ 23 карточки, поповер ✗ 481,6 → 395,9 (дефекты catalog r2 design); buy: FamilyCheck reduce и sticky ✓; content: `/faq/` кольцо ✓ |
| `[header-fit]` text-spacing | `.builds/core` — 0; main — шире на 72–88 px (1024/1280/1600) → у чужих зон предупреждение |
| `[page-length]` 360 | T03: tz 15 433, oy 15 328, vl 14 376, sg 14 151, sl 13 905; T01 14 703; лоты: tz k4-57 8 629, sg k9-6 8 434, oy k6-87 8 151 — known.json на core с `max` |
| склейка lot + convert + catalog (main + 3 ветки, 785 страниц) | CLS пути клавиатуры = 0 (412, 1440, WebKit 1440; `#lead` — со второго Enter, известный дефект core); форма в `#lead` ✓; черновик `#lead` ✗ на 1440 (412, iPhone ✓) — convert |

### Ревью r3: по находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P1 гейты 40 §40.12, 30 §30.18 | ✅ гейт verify `motion` (шаг 4). `[motion-css]` — `lint-styles.mjs --dist`, lightningcss (AST с вложенностью, контекст `prefers-reduced-motion` по предкам): свойства §40.11.2 (дискретные — `allow-discrete`/`0s`, `block-size` — `::details-content`), `transition: all` (и неявный), `will-change`, `backdrop-filter`, `filter: blur`, `mix-blend-mode`, сдвиг/масштаб/поворот вне `no-preference` (переходы и анимации по кадрам всей сборки; спиннер `*spin` — исключение), литералы `ms`/`s`/`cubic-bezier(` вне деклараций tokens.css (0s, `.01ms`/`150ms` в reduce, 800ms у спиннера), `@view-transition` и `::view-transition-*` — только инлайн и в `no-preference`, `100vw` в ширинах, `vh` у hero и шторок, LCP — без CSS-фона и `content-visibility`. Зона — по префиксу класса. `[motion-scope]` (`qa/motion-scope.mjs`): где можно, запрет на и внутри (hero, LCP, данные, формы, оверлеи, слои), абзацы, `frame` ≤ 6 и один img, вложение draw в up*, `<video>` T01, `<source>` в `<template>`, кнопка острова; `[lcp]` lazy. `[video-assets]`: без V1 — файлов /video/ быть не должно; с V1 — оба файла, бюджеты, bytes, шов и приёмка `media/qa/v1.json`. `motion.spec`: прокрутка при reduce на всех эталонах и действия (шторка, меню, ячейка, ♡, FamilyCheck) по журналу `transitionrun`/`animationstart`/`animate`; T01 → T03 `pagereveal` null; `[vt]` 1440. Печать T08 — без `opacity < 1`. Тесты: 11 на `[motion-css]`, 11 на `[motion-scope]`/`[video-assets]` |
| 2 | P1 known.json по просьбам | ✅ 3 записи `/dokumenty/` → complex; `iptc` G-OFFICE — 5 ключей / 13 вхождений на core; ответы в inbox content и convert |
| 3 | P1 входящие без ответа | ✅ таблица «Входящие после r2» ниже: 17 просьб, все с ответом |
| 4 | P2 `[contract]` islands | ✅ любой файл в `components/*/islands/`, кроме `<тег>.ts`, — ошибка (D121); тест на 7 имён; `budget` — предупреждение о пустом чанке |
| 5 | P2 `layers` cta молчит | ✅ ◀ в окне — по геометрии (доля ≥ 0,99 ниже шапки): ждём класс ≤ 3 с и пустой нижний слой; класс без ◀ в окне — нарушение; эталоны с ◀ по 20 §20.2.7 без ◀ — нарушение; профиль lot — мимо |
| 6 | P2 ранний клик | ✅ ≤ 1 000 мс + `E2E_SLACK` (verify: 500 при loadavg > 16); после сдачи convert — `#lead[open] form [name="lead"][value^="viewing"]` |
| 7 | P2 ◇ на каркасе | ✅ кнопки в каркасе (шапка, бар, футер, #menu) на эталонах чужих зон — предупреждение core, на эталонах core — провал |
| 8 | P2 путь «лот → показ» | ✅ разовая склейка в scratchpad (main + lot + convert + catalog, удалена): CLS = 0, форма ✓, черновик ✗ на 1440 → convert. Тест пути: второй Enter — с предупреждением (дефект core — отдельный тест) |
| 9 | P2 состояния | ✅ sold — корпус с проданными из каталога, шахматка из сборки (нет — по сдаче); T07 soldout (`Нет в продаже`, [Перезвоните мне] callback, без ◇ показа, `<Raschet>` и «Отделки»); пустой фильтр — callback и QuizCard |
| 10 | P1 инверсия | ✅ e2e: `expectedStatus` не passed/skipped — ошибка; результат passed/skipped с errors — «исход подменён»; unit: `.fails` — ошибка в любом файле; `[tamper]` (`qa/tamper.mjs`, AST oxc): присвоения `task.fails/mode/result`, `result.state/errors`, `expectedStatus`, `status` у TestInfo (в e2e — любое), `Object.assign`/`defineProperty`/`Reflect.set` с ними, псевдонимы — гейты unit и e2e. Тесты на живом Playwright (2 проекта: timedOut, afterEach status, failed, опечатка проекта) и живом vitest (`task.fails`, `result.state`) |
| 11 | P2 `[page-length]` только эталоны | ✅ verify передаёт `--length`: T03 всех ЖК (projects.yaml) и 2 самых длинных лота каждого ЖК × тип (отбор по тексту и секциям `<main>` сборки, мерит браузер); ключ лота — «T08 длиннейший в {ЖК}» (не зависит от того, какой лот выбран); в полном прогоне и у зон с T01/T03/T08 |
| 12 | P2 храповик без величины | ✅ запись known.json `{zone, n, max}`: длина > max + 2 % — ошибка с другим ключом; запись без `max` — ошибка. 15 записей на core с `max` |
| 13 | P2 `[sep-lead]` flex и псевдо | ✅ блок flex/grid-элемента — контейнер; `::before`/`::after` с «·»/«—» — по первому (последнему) фрагменту элемента; тест: «—», flex-wrap, `li+li::before` — 3 из 3, нормы (первый в блоке, `::after` в конце) — 0 |
| 14 | P2 `aria-labelledby` у любого dialog | ✅ все `<dialog>` в dist (и без id); тест |
| 15 | P2 пустые проверки | ✅ soldout — ожидаемые из `plansOf()` (sl 2, sg 1), расхождение — по сдаче; T06 нет при планировках — по сдаче; cta — п. 5 |
| 16 | P2 мутанты | ✅ ringBands — уже в r2 (3 тени, outline + 2 — в `ring-lib.test`); `dialogVerdict` top < 0; `lhFaults` один эталон в двух формах; граница `said = fails + 1`; `[sep-lead]` «—»; e2e-report на JSON живого Playwright |
| 17 | P2 «не идёт нигде» | ✅ тест, пропущенный во всех проектах по одной причине (кроме url/zone/media/ym), — ошибка в полном, иначе предупреждение; qa-gates — просьба `only()` повторена |
| 18 | P2 ложные итоги в просьбах | ✅ `form` ждёт `lead-form:defined` (inline и `#lead`); кольцо — `scrollIntoView` ленты + `scrollIdle` по предкам |

### Входящие после r2 (`.builds/inbox/qa.md` 399–480)

| От | Просьба | Ответ |
|---|---|---|
| convert | `iptc` G-OFFICE в known.json | ✅ core, 13 вхождений |
| content (+ ревью content r2 spec) | T28d `lcp: "h1, [data-disclaimer]"` | ✅ |
| ревью core r2 design | фокус под cookie (dist-ym) | ✅ `cookie.spec`: низ кольца ≤ верх строки (точка focusProbe этого не видела) |
| ревью core r2 design | `[header-fit]` при text-spacing | ✅ `first-screen` 1024/1280/1440/1600 с `bypassCSP`; чужим зонам — предупреждение |
| ревью core r2 design | низ мега-панели 1024×700, 1180×740 | ✅ `keyboard.spec` (main ✓) |
| ревью core r2 perf | `[frame]` без sourcemap | ✅ предупреждение, в полном — ошибка |
| ревью core r2 perf, core r2 | `[chrome-dom]` dist-ym ошибкой | ✅ в полном прогоне (`ym-diag`); зоны его не гоняют |
| catalog | `lcp` T04:sl, T05 + `img[data-lcp]`; T29 `fav-2` | ✅ `lcp`; T29 — `<use>` (клиентская выдача без preload, `img[data-lcp]` дал бы поздний LCP) |
| ревью buy r2 design | `[motion-css]`, reduce в FamilyCheck | ✅ находка 1; тест FamilyCheck «Да» при reduce |
| content | `/dokumenty/` → complex | ✅ |
| ревью media r2 perf, media | `fsModuleCache`, budget-presets | ✅ отвечено в r2 (`fsModuleCache: false`); к сведению |
| ревью buy r2 perf | дыра `[contract]`, CLS на касании | ✅ находка 4; `inp.mjs touch-cls` — диагностика (RTT 600, 1,6 Мбит/с, CLS без ввода за 3 с > 0,01 — предупреждение) |
| content | кольцо у чипа за краем ленты | ✅ `scrollIntoView` nearest ленты перед замером |
| qa-gates | `QA_ZONE` в env e2e | ✅ в `deliveredEnv` (e2e и гейты qa) |
| ревью convert r2 perf | `form` до `lead-form:defined` | ✅ |
| buy | sticky шапка `.way-sec` | ✅ `calc.spec` 1024/1440 × 5 страниц |
| complex r1 | `scrollIdle`, `gallery` на T13, `place-self` | ✅ `scrollIdle`, `gallery`; ◐ `place-self` не снята: в main (`zhk/index.css:31`) воспроизводится — сниму после синка complex (снятие красило `lint` всех зон, опыт accept 16:26) |
| core r2 | ♡ T08, `ad-area --write`, known.json stylelint/`[d37]` | ✅ `fav.spec` — `t`, `l`; `bypassCSP`; ◐ записи stylelint и `[d37]` сниму после синка core (в main ещё воспроизводятся — снятие покраснит accept всех зон) |
| ревью catalog r2 design | `shot` и `content-visibility`, e2e бейджей и поповера | ✅ стиль перед полным снимком (`bypassCSP`); 2 теста в `catalog.spec` — на сборке catalog красные (дефекты зоны) |

### Отклонения и что осталось

- **Спиннер:** исключение «`spin`» 40 §40.12 п. 1 расширено до `*-spin` (`lead-spin` convert): общего `@keyframes spin` в каркасе нет.
- **`visibility` с `--dur-3`** у слоёв каркаса — по букве §40.11.2 нарушение (known.json core); правка — `0s` с задержкой или `allow-discrete`.
- **Склейка** не встроена в accept: по D112 первый совместный прогон — интеграция; черновик `#lead` 1440 — у convert.
- **known.json** stylelint (5) и `[d37]` (2) core, `place-self` complex — до синка зон в main.

## Фаза 1 · ревью r2 (10.11.2026) — правки

Отчёты: `docs/reviews/zone-qa-r2-spec.md`, `docs/reviews/zone-qa-r2-adversary.md` (19 находок: 4 P1, 15 P2). main подтянут (`80708ea`, синк plans). P1 — 4 из 4, P2 — 15 из 15 (п. 8 — рассрочка отклонена по D50, п. 13 — V1 иначе, чем предложено; аргументы ниже). Код — `0675e0b`, `44a780e` (метка в комментарии), `b901c97` («#lead с бара»).

### Прогоны

| Проверка | Итог |
|---|---|
| `slot.sh … zone.sh accept qa` | ✅ зелёный, `b901c97`, 469 с: ошибок 0; известных — `lint` 6, `lint-content` 2, `e2e` 27 (все core, как в r1); e2e 27 спеков — ✓ 107 · ✗ 27 (known) · skip 4 501; unit 3 026 из 3 029; сборка — в `.builds/qa.next` → `.builds/qa` (п. 17). До него `44a780e` ❌ `e2e` 2: «#lead с бара» на «/» с owner core — у T01 в баре «Подобрать квартиру», а не #lead (80 §80.1), раньше тест молча уходил в skip по T01; теперь — только при сданном convert (страница с формой показа) |
| `astro check` | ✅ 363 файла, 0 / 0 / 0 |
| vitest (VITEST_FAILS) | ✅ 84 файла, 3 026 из 3 029 (3 skip — чужие `skipIf`), инверсий `.fails` 0 |
| `zone-guard qa` | ✅ 38 файлов, меток 0 |
| `catalog.spec` по копии `.builds/catalog` (14:40), QA_DELIVERED catalog, 412 + 1440 | ✅ 17 из 20, ✗ 0 (skip 3: «Ещё 24» — лот не в сборке, ≥ 64em на 412); было ✗ 6 из 14. Axe «шторка фильтров» и `filters-open` T04, T15q × 412/1440 — ✓ 6 |
| `chess`, `states`, `fav`, `lot` по копии `.builds/lot` (13:27), QA_DELIVERED lot | новые ✓: статус не только цветом (412, 1440, iPhone), каждая свободная ячейка в `#spisok`, генпланы 5 ЖК из данных, soldout, нет хранилища (T08, T29e). ✗ — WebKit «подписи инлайн-плана» (сборка lot со старым plans, ревью plans r2: влить main) и ♡ T08 до правки (`fav.v1` — список id каркаса → теперь skip до сдачи convert) |
| `dialogs`, `layers` по копии `.builds/convert`, QA_DELIVERED convert | новые ✓: partner без согласия клиента и ИНН из 11 цифр (412, 1440), ранний клик с owner core, `cta-in-view` на T27 (kontakty, partneram — ◀ в SSR). Прежние ✗ core (closedby, правило ◇, клавиатура с первого раза) — как в known.json |
| `first-screen` 360×640 по `.builds/complex` (14:32) и `.builds/lot` | `[page-length]`: T01 14 703 (+34 %), T03 tz 15 433, sl 13 905, vl 14 376; T08 8 461–8 541, T08t 8 596–8 635 — 10 записей known.json `layout` на core |
| `hyphen` `[sep-lead]` 320/360/390 по сборкам complex, catalog, lot, buy, content, convert | complex 0 своих, catalog 2, lot 26, buy 2, content 0; core — метка ИИ (T01, T13), HorizonMeter (T08), `/karta-sayta/` → known.json core + inbox зон |

### Ревью r2: по находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P1 `catalog.spec` ✗ 6 из 14 на сданной сборке catalog | ✅ `scenarios.ts` `openDialog(id, { whole })`: `filter-open` — открывающая кнопка без `value` или с `value=""` (вся шторка: «Фильтры» бара, «Ещё» полосы), close/request-close исключены; кнопка группы в тесте поповера — `[value]:not([value=""])`. Статус ошибки JSON — `main` → видимый узел (строка и в шторке, и над выдачей) + проверка над выдачей после Esc. Опыт — «Прогоны» |
| 2 | P1 нет гейта длины на 360 | ✅ `[page-length]` в `first-screen` на 360×640: `PAGE_LENGTH` T01 11 000, T03 12 000, T08/T08t 8 000 (`judgeLength`, ключ без замера, замер — предупреждением). Записи known.json `layout` — на **core** (не complex/lot): обе зоны своё сжали и ждут D ядра (inbox core — lot «длина T08», complex этап 2 п. 4, «T08 со всеми боевыми»); с записью на зоне их accept был бы красным без выхода. Тесты: вердикт + CLI на фикстуре (T01 11 500 px при QA_DELIVERED) |
| 3 | P2 20 §20.25 п. 6, 8, 10 без сценариев | ✅ `layers.spec` «бар скрыт при .cta-in-view и возвращается, когда ◀ ушёл» (тест на эталон, 360); `catalog.spec` «смена пресета T16 2 → 3-комн.: уход, ЖК — в query, новый пресет выбран», «пустой фильтр `?price=-1`: заголовок, 1–3 ослабления «→ n», [Сбросить фильтры]»; новый `states.spec`: нет хранилища (init-скрипт: `localStorage`/`sessionStorage` бросают) — T29e без ошибок консоли и счётчиков, T08 ♡ → `data-store="0"`, память — после сдачи convert; soldout — «Нет в продаже» без цены и в конце на T06 всех ЖК (из projects.yaml), sold-ячейка без ссылки; нет акций — часы после последнего `data-end` T19 → «Сейчас акций нет», подписка, карточек 0 |
| 4 | P2 80 §80.17 п. 4, 7, 11 | ✅ `dialogs.spec`: черновик `#lead` переживает Esc (имя, телефон на месте, согласие снято); partner без `clientConsent` — ошибка у поля и 0 `lead:stub`; ИНН 11 цифр — «ИНН — 10 или 12 цифр», 0 заявок. `keyboard.spec`: путь «каталог → шахматка → лот → показ» копит layout-shift без ввода в sessionStorage по страницам — `{}` (CLS = 0), со сдвинутыми узлами в сообщении |
| 5 | P2 `[dialog]` не ошибка после сдачи convert | ✅ `dialogVerdict(d, { convert })`: «не открылся», «нет кнопки», «нет ни ◇, ни ссылки» — предупреждения до `zoneDone('convert')`, ошибки после; кнопка вне окна — всегда ошибка. Тест + CLI на фикстуре |
| 6 | P2 элементы core на «/» без owner | ✅ `dialogs.spec`: ранний клик ×2 и «клавиатура с первого раза» (#lead) — `LEAD_OWNER` (owner core), «возврат фокуса с бара» «Написать» — owner core; «#lead с бара» — только при сданном convert (на «/» бар T01 — «Подобрать квартиру», #lead там нет по 80 §80.1 — опыт первого accept), owner convert; кнопка квиза T01 — по шаблону страницы |
| 7 | P2 §6.2 `aria-labelledby` не проверяется | ✅ `[contract]` dist: у `dialog#{DIALOG_IDS}` (и в `<template>`) и `#cell-preview` — `aria-labelledby` на узел **внутри** (нет, нет узла, вне диалога, на себя — ошибки). Сборки catalog, lot, convert, buy, complex, content, core — 0 нарушений. Тест на 6 случаев |
| 8 | P2 e2e слабее заголовков | ✅ `chess.spec`: у каждой `td.c--*` подпись статуса (текст с `.vh`, aria-label, title) и у разных статусов нет общего «рисунка без цвета» (стиль рамки, видимый текст, псевдоэлементы с картинкой/рамкой); каждая свободная ячейка — ссылкой в `#spisok` (20 §20.11 п. 5 — список свободных). `calc.spec` комбо — «Покажу квартиры до X» и `data-carry`. ◐ Рассрочка — **отклонено**: D50 «внутри ипотеки — «Покажу квартиры до X»», формула 10 §10.18.4 только ипотечная, у `installment-calc` слота `budget` нет |
| 9 | P2 DoD п. 8 «нет следа донора» без гейта | ✅ гейт `todo` (полный прогон) — второй маркер (путь проекта «Сажень», собран из частей, как метка заглушки), своя подпись в ошибке; тест |
| 10 | P2 входящие media | ✅ гейт `img`: ошибка — только `!lab && !pending`, `pending` — «предел ждёт {зона}», счётчики в note. Записи `[latin] og.config` — ждут merge zone/media в main (там ещё `frame: 'vl-EXT'`, `be279e3`), ответ — inbox media |
| 11 | P1 инверсия обходом | ✅ e2e: `t.expectedStatus === 'failed'` или аннотация `fail` — ошибка во **всех** спеках (qa-gates тоже), `fixme` — у qa. unit: репортёр `scripts/qa/vitest-fails.mjs` (`testCase.options.fails`) → `VITEST_FAILS`; в файлах qa — ошибка, чужие — предупреждение; сверка с «N expected fail» vitest (нет отчёта или меньше — ошибка); регэксп `INVERTED` удалён. Тесты: 3 обхода + прямой вызов на живом vitest (`vitest-fails.test.ts`), JSON e2e с `expectedStatus` без аннотаций, `test.fail` в `legal/` |
| 12 | P1 `known.test.ts` `--list` зависит от сборки | ✅ тест убран из unit: сирот ловит `orphanKnown` по настоящему прогону в гейтах `e2e` и `consent` (п. 15); вариант с фикстурой отклонён — спеки qa-gates читают dist при сборе, набор тестов всё равно от сборки |
| 13 | P2 основания `project`/`waits`/`ym` не сверяются | ✅ `only()` сверяет имена с `info.config.projects` (опечатка — провал); skip по `project` во всех проектах прогона — ошибка «не идёт нигде»; `ym` — ошибка в прогоне по dist-ym; `waits` удалено (неизвестное основание). V1 — **не `awaitZone('media')`**: у media нет эталонов в zones.json, `zoneDone('media')` всегда «сдана», тест был бы красным сразу. Вместо — `awaitMedia('V1')`: основание `media:V1`, отчёт сверяет с `media-manifest.json` (id есть — skip уже ошибка) |
| 14 | P2 `ringBands` складывает наложенные тени | ✅ видимая часть тени i — от `max(spread_j, j < i)` до `spread_i` без участка под outline (две полосы — большая). Тесты: «зазор + кольцо» (ink 2 px — провал), 1 + 2 px одного цвета (видно 2), нижняя уже верхней, outline с отступом |
| 15 | P2 набор тестов по файлам сборки | ✅ `GENPLANS` — `PROJECTS` из `projects.yaml` (helpers) + `src/data/genplan/{id}.json`; `orphanKnown` — и в гейте `consent` по `known.consent` |
| 16 | P2 повтор сбойного LH не виден | ✅ `lh.mjs` пишет `faults: [причины]` в каждую строку summary.jsonl (и при падении); `lhFaults()` по всем строкам эталона × формы: предупреждение «сбоев LH k: … — причины», в полном прогоне ≥ 2 — ошибка (pending — диагностика); note — «сбойных прогонов n». Тест |
| 17 | P2 `.builds/<z>` пересобирается на месте | ✅ `zone.sh build\|accept` собирают в `.builds/<z>.next`, `publish()` — два rename (без `index.html` — старая сборка не трогается), `.next` чистится trap; `serve` — только при `index.html`. Опыт этого прогона: `.builds/complex` и `.builds/catalog` пересобирались во время замеров — копии через `cp -c` |
| 18 | P2 4 мутанта из 19 | ✅ `INVERTED` удалён (п. 11); `riskLots` — кейс «самая длинная цена при коротких .main/.rest»; `hasAdHtml` — `offer`, `compare`, не-section — не цель; `mergedZones` — «Merge branch 'zone/<z>'» фазы 2 и «revert: Sync …», «Merge branch 'main' into zone/…» — нет; `bfcache.spec` `allowErrors` — фикстурой по проекту (только chromium-412) |
| 19 | P2 входящие buy, media, complex | ✅ T19 `lcp: "h1, img[data-lcp]"`; media — п. 10; `[sep-lead]` — в `hyphen.mjs` (гейт `layout`) на 320/360/390: «·»/«—» первым видимым знаком строки внутри блока (блок — ближайший не-inline предок, предыдущий знак — и в соседних узлах); тест на фикстуре |

### Входящие (10.11, после r1)

| От | Просьба | Ответ |
|---|---|---|
| media (`--budget --json`) | снять 2 записи `[latin]`, читать `pending` в `img` | ✅ `pending`; записи — после merge zone/media (inbox media) |
| buy | T19 `lcp` | ✅ `"h1, img[data-lcp]"` |
| ревью complex r1 design | `[sep-lead]` | ✅ `hyphen.mjs` 320/360/390; места зон — inbox complex, lot, catalog, buy; каркас — known.json core + inbox core |
| lot | html-validate JSON обрезан | ✅ сделано в r1 (`-f json=…`, ревью r2 подтвердило) |
| ревью media r2 perf | кеш трансформов vitest и `import.meta.glob` | ✅ `vitest.config.ts` `fsModuleCache: false` (цена — трансформ с нуля: полный unit 98 с при load 40–90) |
| ревью core r2 spec | e2e снимка ♡ с лота | ✅ `fav.spec` «♡ на лоте T08»: `p` = цена `[data-price]`, `fp` (если пишется) — не `genplan-`/`lokaciya-`, = `{zhk}-{слаг T07 из крошек}`; пока `fav.v1` не `{v:1, items}` — skip до сдачи convert |
| qa-gates (`seo-mode`), complex (photocontrast), lot (шахматка) | — | ✅ отвечено в r1 (ниже) |

### Отклонения и что осталось

- **Рассрочка «Покажу квартиры до X»** — нет по D50 (п. 8).
- **V1** — по манифесту media, а не `awaitZone` (п. 13).
- **Длина страниц** — 10 записей known.json на core до D ядра; после D — правка нормы (`PAGE_LENGTH`) или записи на зоны.
- **Не прогнаны на живой сборке**: черновик `#lead` после Esc и CLS пути клавиатуры — нужна сборка с convert + catalog + lot вместе (включатся при сдаче; до того skip по шаблонам).
- **Наблюдение** (не правка qa): на копии `.builds/convert` «возврат фокуса с бара, ✕» для `#lead` на T27:kontakty (chromium-360) ✗ — и до правок; у `#napisat` то же известно (core).

## Фаза 1 · ревью r1 (10.11.2026) — правки

Отчёты: `docs/reviews/zone-qa-r1-spec.md`, `docs/reviews/zone-qa-r1-adversary.md` (перезапуск 10.11: 20 находок — 2 P0, 5 P1, 13 P2). Работа прерванного запуска 04.11 (правки ревью r2, 44 пути) закоммичена контрольной точкой `2c9b01d`, main подтянут (`b234f30`, plans). Все P0 и P1 сделаны, P2 — 13 из 13.

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 356 файлов, 0 / 0 / 0 |
| vitest | ✅ 82 файла, 2 329 из 2 332 (3 skip — чужие `skipIf`); новые и расширенные: `overflow.test.ts` 4 (CLI на h2), `cli.test.ts` 2, `e2e-report` +6, `verify-lib` +2 (`unitIssues`, `mergedZones`, риск-выборка), `h1-lib` 3, `ad-area` +1 (и взнос в макете), `known` +1 (`--list`), `budget` +2 (доли L2), `lh-summary` +1 (`runFault`), `ring-lib` (тёмная поверхность), `ports` +1 (`photocontrast` под баром), `inp` +1 (form T27) |
| `zone-guard qa` · `--self-test` | ✅ чисто (до синка — 71 файл, меток 0; после «Sync zone/qa into main» `0971d7a` — 0) · ✅ 958 файлов |
| `slot.sh … zone.sh accept qa` | ✅ зелёный, `b95211c`, 482 с: ошибок 0; известных — `lint` 6, `seo-assert` 20, `lint-content` 4, `link-graph` 9, `iptc` 38, `e2e` 27 (все core: ◇ ×2, мега-меню ×4, axe 1600, кольцо ×8 — до merge core r2 и правки кольца); e2e 24 спека — ✓ 100 · ✗ 27 (known) · ~ 1 (WebKit «Cannot find parent object browser» — сбой Playwright под нагрузкой, повтор — skip) · skip 3 892, все с `qa-skip`; «каркас core» — 17 предупреждений. До него: `635d820` ❌ `unit` (`it.fails` ловился в строке своего теста — регэксп теперь только в начале строки), `c68f040` ❌ `e2e` 9 (бар «Написать» мерился до прокрутки — правка теста; кольцо core на T27:karta-sayta и T29e → known.json) |
| `bfcache.spec` по копии `.builds/catalog` | ✅ 2 из 2 (412, 1440); без `allowErrors` — ✗ только «Transition was aborted… Viewport size changed» на 412 |
| `lot.spec` §6.2 по копии `.builds/lot` (QA_DELIVERED lot) | ✅ 13 (8 эталонов T07/T08/T08t, 5 генпланов); мутанты `role="group"`, без caption, без HTML-двойника — ✗ |
| `catalog.spec` поповер ≥ 64em по `.builds/catalog` | ✗ `scrollY 0 → 934` — дефект catalog (их P0 r1 design), → inbox catalog |
| `calc.spec` CLS захода с `#prog=` по `.builds/buy` | ✅ 3 из 3 (412, 1440, iPhone) |
| `keyboard.spec` по `.builds/qa` | ✗ по core: футер — кольцо 2 px (ink 1,03:1 к pine), `::details-content` срезает 5 px; крошки `ol` (`overflow`) — срез 5 px → known.json core + inbox core |
| `h1-lib` по `.builds/lot` | 8 nom T08 + таунхаус T08t; риск-лоты (`.main`, `.rest`, цена) — 12 URL |
| Мутанты (вручную) | `ad-area` `el.min → el.max` — убит; `[clip]`, `hyphens`, «шторка не открылась» — тестами `overflow.test.ts` |

### Ревью r1 (10.11): по находкам

| № | Находка | Итог |
|---|---|---|
| 1, 9 | P0 работа не закоммичена, accept красный, нет раздела r2 и ответов на входящие | ✅ 44 пути — коммит `2c9b01d` (prettier `contract.mjs`), правки r1 — отдельными коммитами; таблица «ревью r2» и «Входящие» ниже; accept — в «Прогонах» |
| 2 | P1 `bfcache.spec` падает всегда | ✅ `goBack({ waitUntil: 'commit' })` + ожидание `pageshow.persisted` (без bfcache — `load` и причины `notRestoredReasons`). VT-ошибка «Transition was aborted… Viewport size changed» — шум эмуляции: на 412 Playwright при восстановлении заново применяет эмуляцию устройства, окно «меняет размер», Chrome обрывает кросс-документный VT (`@view-transition`, JS переходов на сайте нет; на 1440 ошибки нет) → `allowErrors` с пояснением. По копии `.builds/catalog`: ✓ 2 из 2 (412, 1440); без `allowErrors` — ✗ ровно этой ошибкой |
| 3, 13 | P1/P2 ключ e2e `helpers.ts › …`, 7 ошибок вне known.json | ✅ `e2e-report.mjs`: спек — файл корневого suite (`eachTest`), а не место вызова `test()`; qa-gates тоже по нему. `orphanKnown()` — запись known.json без теста в отчёте — ошибка гейта `e2e`; тест `known.test.ts` «каждый ключ known.e2e — существующий тест» по `playwright test --list` (4 005 тестов). known.json: запись core «правило ◇» → `T27:karta-sayta` и `T29e`, + мега-меню 1024/1440 × chromium/webkit-1440 (4), axe «каркас на 1600» T29e (1) — до merge core r2 |
| 4 | P2 h1-lines не «по самым длинным `nom`» | ✅ `h1-lib.mjs`: `lotFacts()` делит H1 на `.main` (nom + №) и `.rest`; `longestLots()` — по лоту на каждый nom (самый длинный `.main`), длинные первыми, T08 и T08t; verify `--longest 20` (все nom). По `.builds/lot`: 8 nom T08 (евро-3/евро-5 № 1xx, пентхаус, студия …) + таунхаус. Тест: `.rest` не в счёт, T08t свой |
| 5 | P2 нет проверки §6.2 «план role=img + title + экспликация; генплан — дубль-список» | ✅ `lot.spec`: эталоны T07/T08/T08t — `svg.plan[role=img]` с непустым `<title>` по `aria-labelledby`, таблица с caption «Экспликация» (помещение · м²); генпланы T10 всех ЖК — каждая ссылка корпуса в SVG есть HTML-ссылкой, `#k{n}` — секция со строками. По `.builds/lot` ✓ 13; мутанты (`role="group"`, нет caption, нет HTML-двойника) — ✗ |
| 6 | P2 намерение `form` без inline-форм | ✅ `scenarios.ts`: есть `main lead-form input[type=tel]` — ввод в неё, иначе `#lead`; `on` += `T27:zapis-na-prosmotr`, `T27:kontakty`, `T27:partneram` (по варианту: у карты сайта формы нет — тест `inp.test.ts`) |
| 7 | P2 `[contract]` пускает `<use …#plan>` раньше канона | ✅ правило помечено «временно» в коде и в тексте ошибки, ссылка на просьбу core (`.builds/inbox/core.md` «от qa-gates … п. 8» и «от qa: символ плана») — после строки в §7.3 З снять пометку, при отказе — убрать ветку |
| 8 | P2 `zone.sh setup` без skip-worktree | ✅ после симлинков: `git ls-files -z -- site/src/assets/media site/public/video \| git update-index -z --skip-worktree --stdin` |
| 10 | P1 инверсия и пропуски проходят гейты | ✅ e2e: аннотация `fail`/`fixme` в спеке qa — ошибка «инверсия прячет провал». unit: `unitIssues()` — код ≠ 0 без упавших в JSON — ошибка; в файлах qa (`zones.json`) `skipped`/`todo` — ошибки, `it.fails` (в JSON — passed) — по исходнику (в начале строки). Тесты на оба |
| 11 | P1 skip по шаблону страницы, а не по владельцу элемента | ✅ `need(…, { owner })`, `needAttached`, `notDelivered(url, why, owner)` → `awaitZone(owner)`: skip, только пока владелец не сдан. Каркас core: мега-меню (`keyboard`), кнопки `#lead`/`#napisat` (`dialogs` `openBy`, бар 360), бар (`layers`), `#lead` без JS (`nojs`). На `/` (T01 complex pending) пропажа шапки core — теперь провал |
| 12 | P1 `overflow.mjs` без тестов, шторка молча пропускается | ✅ `overflow.test.ts` (h2 + фикстуры): широкий блок (FULL-PAGE, OVERFLOW), текст под `overflow-x: hidden` — `[clip]` предупреждением (карусель `auto` — норма), шторка шире окна, «кнопка есть — шторка не открылась» — нарушение, `[mid-word]` и `hyphens: auto`. `a11y-modes` D102: не открылась — `bad` (у сданного — провал). verify: `warns` → предупреждения |
| 14 | P2 белый список skip по тексту причины | ✅ `qaSkip(основание, текст)`: `url:/путь`, `zone:z`, `project`, `waits`, `ym` — аннотация `qa-skip`; отчёт пускает skip спека qa только с ней и сверяет с текущей сдачей (`pendingAt`, `zoneDone` по QA_DELIVERED). Опыт ревью «`test.skip(true, '… — шаблон не сдан')`» — ошибка (тест) |
| 15 | P2 «снять pending» ложно на T01 | ✅ `templateIssues(…, { ownerMerged })`: только если зона-владелец влита в ветку сборки (`mergedZones()` по коммитам «Sync zone/<z> into main»); тест |
| 16 | P2 выборка T08 в `--zone` равномерная | ✅ `zoneUrls(…, risk)` + `riskLots(dist, 3)`: топ по длине `.main`, `.rest` (адрес) и цены на T08 и T08t — к равномерной выборке («T08: 60 из 663 + риск 9») |
| 17 | P2 `[mid-word]` и `hyphens: auto` | ✅ узел с вычисленным `hyphens: auto` не считается разрывом (тест на фикстуре) |
| 18 | P2 выжившие мутанты, `seed`/`fixtureOf` без тестов | ✅ `ad-area`: макет считает кредит с взносом — мутант `el.min → el.max` убит (проверено); `h1-lib` — кейс T08t; `cli.test.ts`: `fixtureOf`, `seed` — фикстура в своей вкладке, вторая вкладка — чистое хранилище, reload ввод не сбрасывает |
| 19 | P2 `ad-area` — жёсткий `AD_T` | ✅ `adTargets(entries, hasAd)`: + любой эталон, чья страница в сборке несёт `section[data-ad=mortgage\|installment]` (`hasAdHtml`); тест |
| 20 | P2 LH: медиана по неполной серии — предупреждение | ✅ в полном прогоне (D98 × 3) `lhPartial` — ошибки; у зоны (× 1) — предупреждения |

### Ревью r2 (04.11): по находкам

Сделано в работе 04.11 (коммит `2c9b01d`), сверено ревью r1 10.11 («Что в порядке»).

| Находка r2 | Итог |
|---|---|
| spec P1-1 `[contract]` `data-kind` | ✅ `kind: ['guide']` + элемент `article` (D105, просьбы content) |
| spec P1-2, adv P1-5 фикстуры эталонов | ✅ `seed()` в `cli.mjs` — `transfer`, `inp`, `first-screen`, `overflow`, порты; T29 меряется с `cmp-2`/`fav-2` |
| spec P2-3, adv P1-8 входящие | ✅ ниже, «Входящие» |
| spec P2-4 h1-lines по `nom` | ✅ сделано в r1 10.11 (п. 4) |
| spec P2-5, adv P1-6 overflow 390, `--zone` только эталоны | ✅ `--zone` — все URL маршрутов зоны (`zoneUrls`), ширины 320/360/390/412 |
| spec P2-6 bfcache | ✅ `bfcache.spec` (правка r1 10.11 п. 2) |
| spec P2-7 layers: клавиатура прячет бар, cookie в слоте бара | ✅ `layers.spec` (поле в main, `dist-ym` шаг 8) |
| spec P2-8 шахматка: другая ячейка, `tap()` | ✅ `chess.spec`, `scenarios` `chess-cell` |
| spec P2-9 файлы V1 | ✅ `budget [video]` |
| spec P2-10, adv P1-3 known.json своей зоны | ✅ `gateResult`: свои записи — ошибки, свои исчезнувшие — «убрать» |
| spec P2-11 «фокус перекрыт» многострочной ссылки | ✅ `focus.ts` — `getClientRects()[0]` |
| adv P0-1 `ad-area` не доходит до худшего | ✅ ввод цены 25/60 млн после фокуса, предусловие «два договора» |
| adv P1-2 агрегированные e2e | ✅ `eachTemplate()` — тест на эталон |
| adv P1-4 `test.only` | ✅ `--forbid-only`, `CI=1`, vitest `--allowOnly=false` |
| adv P1-7 cookie-слой | ✅ `cookie.spec` + `layers` по `dist-ym` |
| adv P2-9 опечатка `--only` | ✅ `unknownIds()` → код 2 |
| adv P2-10 варианты по разу на гейт | ✅ `builtNow` — память сборок прогона |
| adv P2-11 «снять pending» | ✅ гейт `templates` (r1 10.11: только у влитых зон) |
| adv P2-12 снимки | ✅ `shot.mjs`: кадр 1Э отдельно, страница без фикс-слоёв; 1440 в листе крупнее |
| adv P2-13 a11y-modes и кольцо | ✅ шторки D102, inset-кольцо — фон самого элемента, выборка по main (`sampleMain`) |
| adv P2-14 мутанты, схема known.json | ✅ кейсы `dirtyIssues`, `[lcp-weight]` границы, blur 0,5/0,6; тест схемы |
| adv P2-15 шум: flaky, `runs n/N` | ✅ flaky в полном прогоне — ошибка; `runs n/N` в строке LH и `lhPartial` |

### Входящие (10.11, ответы на `.builds/inbox/qa.md` с 04.11)

| От | Просьба | Ответ |
|---|---|---|
| content (×2), ревью content r1 spec | `[contract]` `data-kind` | ✅ `['guide']` + `article` |
| ревью catalog r1 design, catalog | overflow в открытой шторке | ✅ `overflow --dialogs`: `#filters`, `#lead`, `#menu`, `#napisat`; «не открылась» — тоже нарушение |
| ревью catalog r1 perf, catalog | `transfer` T15q и `fixture`, `need()` без ожидания | ✅ T15q — бюджет T15, фикстура — `seed()`, `need()` ждёт `visible` до 5 с |
| ревью complex r1 design, content r1 design | `[mid-word]` 1024/1280, h1–h3 и заголовки карточек | ✅ `overflow --words` в `--zone` и полном прогоне |
| ревью core r2 spec | ветка отстала от main по media | ✅ `zone.sh build\|accept` — `media_fresh()` до сборки |
| ревью core r2 spec | `[commandfor=lead][value]` без формы | ✅ `[contract]` dist: `template#tpl-lead-X` или `lead-form.lead--X` |
| ревью core r2 design, core | e2e мега-меню, axe 1600 | ✅ `keyboard` «мега-меню 1024/1440», axe «каркас на 1600» — красные по core → known.json до merge core r2 |
| plans | WebKit-подписи у plans | ✅ принято; печать и forced-colors — `lot.spec`, `shot --forced` |
| ревью content r1 design | overflow `--zone` по маршрутам зоны | ✅ `zoneUrls()` + риск-лоты |
| ревью content r1 spec | `keyboard` `getClientRects()[0]`, `fonts.ready`, свежий контекст | ✅ `focus.ts`; `overflow` — контекст на URL, `fonts.ready` |
| convert | `legal/forms.spec` (`name` до таймаута, `partner`) | → qa-gates: `e2e/legal/**` — их файлы (`zones.json`) |
| convert | ранний клик D46 — страница с формой показа | ✅ `LEAD_PAGE` = `T27:kontakty`, когда convert сдан |
| ревью buy r2 spec | `ad-area` вводом | ✅ (r2 adv P0-1) |
| ревью plans r2 design | axe «Этаж», перекрытие ссылок генплана | ✅ состояния `tab-floor`, `tab-genplan`; `lot.spec` «генплан … не закрыта чужой ссылкой» 600/704/800 |
| ревью buy r2 perf | CLS взаимодействия на RTT 300, LCP-узел 360×640 / 1920×1080 | ◐ отложено (диагностика, «решение ваше»): `[cls]` меряет загрузку и скролл; зонд с `emulateNetworkConditions` и окна вне LH — фаза 2, после сдачи T18/T19 в main |
| синхронизация | `first-screen.test.ts` таймаут хуков | ✅ `beforeAll` 60 с, `afterAll` 90 с |
| core (ревью r2) | порядок фокуса мега-меню, axe 1600, гейт `[commandfor=lead]`, `#prog=` CLS | ✅ / ✅ / ✅ / ✅ `calc.spec`: заход с `#prog=` — CLS без ввода ≤ 0,01 |
| qa-gates r2 | PDF, мутанты, e2e | ✅ принято; `mutate` — шаг полного прогона (`seo/fixtures/mutate.mjs`) |
| core | pending по варианту T27 в `seo-assert` | → qa-gates (`scripts/seo-assert.mjs`, их файл); в verify `awaited()` — по URL |
| core | кольцо у `<Chip type="radio">` | ✅ скрытый `input.vh` — кольцо и перекрытие меряются у `label` |
| core | `[contract]` символ `#plan` | ✅ временно (п. 7) |
| оркестратор 10.11 | skip-worktree в `zone.sh setup` | ✅ (п. 8) |
| оркестратор 10.11 | прерванный запуск | ✅ закоммичено (п. 1) |
| ревью core r1 perf | `[frame]` по долям D107; сбойный прогон LH в медиане | ✅ `budget`: `sourceShares()` по sourcemap v3 → core ≤ 2,6, forms ≤ 0,8 (оценка br пропорционально знакам); карт в сборке нет — просьба core: `build.sourcemap: 'hidden'` в профиле audit. `lh.mjs`: `runFault()` (runtimeError, LCP не измерен, Performance 0) — повтор до 2 раз, причина в логе, в медиану не идёт |
| content | `data-kind` только `guide`; снять pending | ✅; pending — при merge content в main (D112) |
| ревью core r1 design | кольцо на тёмном и в `<details>` | ✅ `ring-lib`: видимая толщина — сумма полос ≥ 3:1 к фону (кольцо 30 §30.6 на pine — 2 px); `keyboard` `ringProbe` — обрезка предком с `overflow` и `::details-content`; тест «кольцо в футере и в #menu» (T29e, 412/1440) — красный по core (1,03:1; срез слева 5 px) → known.json, inbox core |
| ревью core r1 spec | параллельный accept одной зоны | ✅ `zone.sh build\|accept` — замок `.builds/<zone>.lock` (pid, мёртвый снимается); в `verify.md` — pid и время старта |
| ревью qa-gates r1 spec | `seo-mode` closed не по 50 §50.14 | ✅ `--only` + `h1,len,desc-all,h1-title,intent-kw,nbsp,dup,question,asset-noindex,favicon` |
| complex | `photocontrast` под фиксированным баром | ✅ `probeRuns`: над текстом слой `fixed`/`sticky` (стек `elementsFromPoint`) — участок не меряется; тест в `ports.test.ts` |
| lot | шахматка `visible` на касании | ✅ принято (`warm` оставлен); e2e `main` против 20 §20.11 — правка уже в `zone/qa`, уйдёт с merge |
| ревью catalog r1 design (повтор) | overflow 390/412 в `--zone`, e2e поповера ≥ 64em | ✅ ширины `--zone` 320/360/390/412; `catalog.spec` «≥ 64em: поповер группы в окне, страница не прыгает, Esc — фокус на кнопку» |

### Отклонения и что осталось

- **Доли L2 (D107)** меряются только при sourcemap в сборке: без карт гейт молчит (не ложный зелёный по долям — сумма L2 ≤ 3,4 проверяется как раньше). Просьба core — `vite.build.sourcemap: 'hidden'` в audit.
- **CLS взаимодействия на медленной сети и LCP-узел вне 412/1350** (ревью buy r2 perf) — отложено до сдачи buy в main: диагностика, не гейт.
- **Строгий `ring-lib`** делает кольцо core на тёмных поверхностях красным везде, где выборка Tab его встречает: футер — отдельным тестом, `main` — у эталонов с `.surface--dark`; правка — у core (P1-1 ревью core r1 design).

## Фаза 1 · ревью r1 — правки (04.11.2026)

Отчёты: `docs/reviews/zone-qa-r1-spec.md`, `docs/reviews/zone-qa-r1-adversary.md` (31 находка: 4 P0, 17 P1, 10 P2 — с пересечениями). Все P0 и P1 сделаны, P2 — 9 из 10 целиком, одна частично (h1-lines по `nom`).

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 344 файла, 0 / 0 / 0 |
| vitest | ✅ 75 файлов, 1780 из 1783 (3 skip чужих); новые и расширенные: `verify-lib` 8, `ring-lib` 5, `templates` +3, `known` +1, `budget` +3 (`[island]`), `lh-summary` +2 (`[lcp-weight]`), `transfer` +2 (T15q, сумма без повторов), `h2-resolve` +2, `e2e-report` +1, `ad-area` +2, `first-screen` +1 (вход 600 мс), `lint-styles` +3 (10 обходов), `fixture-data`, `inp` |
| `zone-guard qa` · `--self-test` | ✅ 58 файлов, меток 0 · ✅ 946 файлов |
| `slot.sh … zone.sh accept qa` | ✅ зелёный, `398bd63`, 336 с: ошибок 0; известных — `lint` 6, `seo-assert` 20, `lint-content` 4, `link-graph` 9, `iptc` 38, `e2e` 13 (все core, до merge core r1); новый гейт `templates` — 3 из 54 в dist, своих 0; e2e 23 спека — ✓ 64 · ✗ 13 (known) · skip 823, сводка skip — 82 строки `[e2e:skip] причина × N`. Первый accept (`1b252dd`) — ❌ `seo-assert [route-contract] /.qa-build.json`: штамп сборки лежал в dist — перенесён в `.cache/qa-build` |
| Новые спеки по `.builds/qa` (main: T01-скелет, 404, карта сайта) | a11y-modes, keyboard (кольцо), a11y (19 состояний), layers, video, lot, chess, cookie — ✓ 50 · ✗ 0 · skip 505 |
| По `.builds/lot` с `QA_DELIVERED` lot (как будет в accept lot) | chess: 11 ✓ (касание — превью, 1440 — сразу на лот), «фильтр» — skip до catalog; красное по делу (inbox lot, core, plans): подписи плана в WebKit вне комнат (T07 ×2, T08 ×4, T08t ×2), `tab-floor` axe `label-content-name-mismatch` × 4, кольцо `.tabs__tab` (core) и `.lot-gp__a` — только outline 2 px 1,1:1, ячейка шахматки 46 × **42**, `btn--tertiary` 81 × **44** (core); dialogs — известные core |
| `budget [island]` по сборкам зон | catalog: lot-filter движок **13,42 > 5**, chess **9,52 > 4,5**, fav-list **9,34 > 3**; convert: lead-form **7,35 > 6**, quiz-flow **11,51 > 6**; buy, lot, complex — в бюджете (mortgage-calc 3,33, chess-grid 1,38, plan-viewer 1,78) |
| `transfer` по `.builds/catalog` | T15q: старт 3,8 (каркас), `query` 14,0 > 8 (ложные `[js-start] 17,7` и `[dom] 1216` ушли); T05: `chip-2k` и `show-n` проходят (раньше TimeoutError), сумма намерений — без повторов движка |
| h2.mjs | `/404.html/` → 404, `/%` → 400, `Range: bytes=-0` → 416 (curl) |

### Ревью r1: по находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P0 шахматка против 20 §20.11 | ✅ `chess.spec`: касание (412, webkit-iphone, `tap()`) — превью, Esc → ячейка, ✕, повторный тап → лот; 1440 — Enter и клик → URL лота; `keyboard.spec` путь «ячейка → лот → запись» без превью; a11y «превью ячейки» — только 412 (T09k); `chess-cell.warm` — фокус в `chess-grid` + `customElements.get` (до правки L1) |
| 2 | P1 transfer T15q | ✅ `jsBudget`/`domBudget` по `base(t)` (11/8, 1400); на `…q` JS сверх каркаса (инлайн + граф `frame.*.js` по телам ответов CDP) до тишины сети — намерение `query` (≤ 8 + JSON ≤ 16), старт — каркас; тест с числами ревью (17,7 / 1216 → только `[js-intent] query`) |
| 3 | P1 сценарии намерения | ✅ `chip-2k` — ждёт чипов движка (рисуются после JSON), «2», если не отмечен, иначе первый `:not(:checked)`; `slide` и `chess-cell` — `warm` (фокус → `customElements.get`), INP меряет остров; в `transfer` прогрев — часть намерения; `form` — ввод в `tel` (ревью convert r1 perf) |
| 4, 21 | P1 острова без `import()` | ✅ `budget` `chunkGraph`: статика + режимы (каждый `import()` оболочки со всем достижимым; кавычки, апострофы, бэктики), без чанков L2; `[island]`: lot-filter — оболочка ≤ 3, движок ≤ 5, `chess` ≤ 4,5, прочие — оболочка + худший режим ≤ §7.3 Ж. По сборкам зон: lot-filter движок 13,42, chess 9,52, fav-list 9,34, lead-form 7,35, quiz-flow 11,51 — в inbox catalog и convert |
| 5 | P1 вес LCP-ресурса | ✅ `lh-summary` `lcpResource()`: `<img>` из `lcp-breakdown-insight` × `network-requests` (кадр по имени src, время — по подчастям LCP) → `[lcp-weight]` > 42 / 150 КБ — ошибка; картинка без запроса — ошибка; тесты |
| 6 | P1 axe 11 из 19 состояний | ✅ 19: + мега-меню (1440), поповер подменю ЖК (412), комбо (`#prog=combo`, 20 млн), квиз шаг 4 и результат (`e2e/quiz-walk.ts`), бронь, ошибка JSON (`route.abort` + `allowErrors`), cookie — `e2e/cookie.spec.ts` в шаге 8 по `dist-ym` (`QA_YM=1`); плюс `states` эталонов (`filters-open`, `tab-floor`) |
| 7 | P1 forced-colors, зум, цели | ✅ `e2e/a11y-modes.spec.ts`: forced-colors — outline у 15 фокусов, статусы шахматки различимы без цвета; 640 × 360 (= 1280 @ 200 %) — без горизонтального скролла, H1 и ◀ видны, sticky ≤ ½ окна; D102 на 412 — кнопки ≥ 48, чипы и ♡ ⇄ ≥ 44, ячейки ≥ 32 × 44 (зона — `elementFromPoint` от центра, с псевдоэлементами) |
| 8 | P1 неполный финальный verify | ✅ полный прогон строгий: гейт `todo` (метки заглушек в `site/`, `git grep -c`), `integration` (pending и непустой known.json — ошибки); skip у сданного — провал (п. 15); `delivered()` в `e2e/helpers.ts` |
| 9 | P2 переносы и цены | ✅ `hyphen --widths 320,360,390,412` + `[price-line]` (`[data-price]` в 2+ строки); ◐ h1-lines «по самым длинным `nom`» — не сделано: нужен выбор лота с самым длинным H1 из каталога (просьба к data о проекции `nom` — фаза 2), эталоны T08 и так крайние лоты §6.1 |
| 10, 30 | P2 templates.json, фикстуры | ✅ `T29:izbrannoe` — `fixture: "fav-2"`; в `fav-2` — `p` (цена каталога, сверяется тестом); тест формата: `fav.v1` — ровно `{id, t, p, l}`, `cmp.v1` — `{id, t}`; `fav.spec` требует `p` и `l`; `states` проверяются схемой (`STATE_IDS`) и подключены к axe |
| 11, 31 | P2 зона без эталонов | ✅ `selectTemplates(x, [])` → `[]` (все — только `all`); ветка «у зоны нет эталонов LH» жива; тест |
| 12 | P2 префикс `c` у lot | ✅ `zones.json` → `lot.css` + `c` |
| 13 | P2 видео и INP шахматки | ✅ `video.spec`: `saveData`, 3g, 2g (подмена `navigator.connection`) — ни кнопки, ни запросов; 3 цикла (×16) → кроссфейд, `aria-pressed=false`, пауза; INP `chess-cell` — на T09k |
| 14, 29 | P2 устаревшие `dist-closed`/`dist-ym` | ✅ штамп сборки `.cache/qa-build/<сборка>.json` `{sha, dirty, env}` (не в dist: иначе `[route-contract]`); готовая — только со свежим штампом чистого коммита (`stampFresh`), иначе пересборка (`seo-mode`, `ym-diag`, `consent`, `lh-closed`, `lh-ym`) |
| 15 | P0 skip у сданного | ✅ `helpers.ts` `notDelivered()`: `need`/`needAttached`/`requirePage`/`run`/`presentTemplates` — skip только у pending (по URL эталона, иначе по шаблону; QA_DELIVERED), у сданного — провал с причиной; хук острова другой зоны (`Scenario.owner`) — skip, пока та не сдана; `inp`/`transfer` — `[scenario] … хук не найден` ошибкой; `e2e-report` — сводка `[e2e:skip] причина × N` |
| 16 | P0 сдача без страниц | ✅ гейт `templates` (шаг 4, спутник любого `--only` по сборке): сданный эталон (в `--zone` — свои) без страницы — ошибка «сдан зоной z, нет в dist»; `budget` и `ad-area` получают QA_DELIVERED |
| 17 | P0 LH упал на середине | ✅ `lh.mjs`: try/catch на прогон, перезапуск Chrome, строка `[lh] сбой Lighthouse: …`, код 3; verify: `lhExpected` × `lhMissing` — недостающий «эталон × форма» — ошибка |
| 18 | P1 `[motion-1e]` и короткий вход | ✅ `recordMotion` (init-скрипт): `animationstart` (кроме scroll-driven), `transitionstart`, `Element.animate` с начала навигации; цели в 1Э — ошибки; тест «H1 600 мс + WAAPI 500 мс → видно через 1 с» |
| 19 | P1 known.json без счётчика | ✅ `{zone, n}` (строка = n 1): сверх n — ошибка «сверх known.json»; меньше — «уменьшить»; ключи `_astro` — по кадру без хешей (iptc 38 → 29 записей); тесты |
| 20 | P1 ad-area | ✅ по эталонам T07, T08, T08t, T18 + Г1 (pending — по T23a); сданный без страницы или `section[data-ad]` — ошибка; `--all` — все страницы (вне CI); skip с ошибками — провал (`gateResult`) |
| 22 | P1 e2e без QA_DELIVERED | ✅ verify передаёт `QA_DELIVERED` в `e2e` и `consent`; `TEMPLATES = delivered(loadTemplates())` |
| 23 | P1 грязное дерево | ✅ `--zone`: `git status --porcelain` (кроме `docs/zones/<z>.md`) — ошибки `zone-guard` |
| 24 | P1 кольцо фокуса | ✅ `qa/ring-lib.mjs`: стиль в фокусе против стиля без фокуса (`blur()` без transition), полосы outline и внешних теней без размытия, видимая толщина ≥ 3 px и ≥ 3:1 к фону ближайшего непрозрачного предка (цвет — через canvas); декоративная тень не в счёт; тесты |
| 25 | P1 verify без тестов | ✅ `qa/verify-lib.mjs` (выбор эталонов, `templateIssues`, `awaitedFn`, `gateResult`, `scriptMarks`, `lhExpected`/`lhMissing`, `dirtyIssues`, `todoIssues`, `integrationIssues`, `stampFresh`) + `verify-lib.test.ts` — опыты ревью кейсами |
| 26 | P2 h2.mjs | ✅ битый %-код → 400, `/404.html/` → 404, `parseRange`: суффикс, за концом, `bytes=-0`, обратный → 416 (`content-range: bytes */N`); тесты |
| 27 | P2 lint-styles на регэкспах | ✅ AST `@astrojs/compiler-rs` (компилятор Astro, есть в `node_modules`): атрибуты и spread, `<STYLE>`, вложенный JSX в выражениях, `<script>` и фронтматтер ESTree; .ts/.mjs — как фронтматтер; sink: + `el["innerHTML"]`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `createContextualFragment`, `Function()`, таймер строкой; запасной разбор — регэкспы; 10 из 10 обходов — в тестах |
| 28 | P2 summarizeE2E | ✅ `report.errors` (webServer, global setup) и `interrupted` — ошибки; общий провал — при коде ≠ 0 без упавших тестов, независимо от known |

### Входящие (ревью r1, ответы на `.builds/inbox/qa.md`)

| От | Просьба | Ответ |
|---|---|---|
| lot | шахматка против 20 §20.11, `pre` холодного тапа, префикс `c` | ✅ п. 1, 12 выше |
| catalog | `chip-2k` на T05; печать `/izbrannoe/` | ✅ п. 3; печать — каркас core (`known.json` при merge catalog) |
| ревью buy r1 (perf) | `calc-slider` до острова | ✅ `warm` (п. 3) |
| ревью convert r1 (spec) | `budget` без `import()` | ✅ п. 4 |
| ревью convert r1 (perf) | `form` без первого ввода | ✅ ввод в `tel` |
| ревью plans r1 (design) | e2e WebKit-подписей, печать плана, forced-colors | ✅ `lot.spec` (подписи в своих помещениях 1440/768, `svg.plan` в печати > 0), `shot --forced` T07, T10, T12 в полном прогоне |
| media | `[img]` из `scripts/media/lib.ts` | ✅ гейт `img` (полный и `--only img`): `import-media --budget --json`, сверх предела — ошибка, `lab` — предупреждение |
| qa-gates r1 | QA_DELIVERED в e2e, PDF одним гейтом, `mutate`, `--only` exit 2 | ✅ / шаг `pdf-check` сам пропускается, когда `lint-ads` зовёт `qa/pdf-check` / гейт `mutate` полного прогона / — (у них) |
| qa-gates | `[dialog]` на 404 и карте сайта | ✅ нет кнопки `viewing`, но есть ссылка `/zapis-na-prosmotr/` — без предупреждения (80 §80.1) |
| complex, core | `deliveredFn` по варианту | у qa-gates (`seo-assert`, c564946 «pending по странице»); в verify `awaited()` — по URL |
| complex | `html-validate` JSON обрезан | ✅ ещё на этапе 2 (`-f json=…`) |
| complex, content, convert | снять `pending` (T11, T14, T24, T27:dokumenty, T28, T28d, …) | при merge зон в main (D112) — списки в «Входящих этапа 2» |
| core r1 | снять записи core из known.json | после merge core r1 в main (сейчас main — dd6497f, до правок) |
| core r1 | бюджет базы инлайн-CSS ≤ 6,5 | нет: нужен D ядра (§6.1 — 9 КБ) |
| convert | `[redirect-chain]` регистр | ✅ этап 2 (`h2-resolve`) |
| синхронизация | merge 068fd7c | ✅ main подтянут |

### Отклонения и что осталось

- **h1-lines «по самым длинным `nom`»** (п. 9) — не сделан: выбор лота нужен из каталога, это проекция data; T08 эталоны — крайние лоты §6.1.
- **`[island]` теперь честно красный** у catalog (lot-filter, fav-list) и convert (lead-form, quiz-flow) — их бюджеты §7.3 Ж; просьбы — в inbox. До merge этих зон в main гейт `budget` qa зелёный (в main их островов нет).
- **Строгий skip** делает видимыми регрессы сданных шаблонов, но и требует, чтобы чужие острова на странице зоны ждали сдачи своей зоны (`Scenario.owner`, `awaitZone`): шахматка T09 «фильтр» — skip до catalog.

## Фаза 1 · этап 2 — e2e и прогон по main (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 326 файлов, 0 ошибок, 0 предупреждений, 0 подсказок |
| vitest | ✅ 70 файлов, 1611 из 1613 (2 — skip чужих); свои новые: `e2e-report`, `h2-resolve`, `fixture-data` — 10 тестов, `budget` +2 (`[layer-order]`, план ТХ) |
| `zone-guard qa` · `--self-test` | ✅ · ✅ 914 файлов, 12 зон |
| Сборка зоны (`slot.sh … zone.sh build qa`) | ✅ 3 страницы (T01-скелет core, T27:karta-sayta, T29e) по main c4fd987, сборка 4,7 с (ожидание слота — 7 мин при load 120–140) |
| e2e (13 спеков qa + 2 seo qa-gates до merge их этапа 2; 745 тестов на 5 проектах) | по `main` (c4fd987): ✓ 48 · ✗ 13 (все — core, в `known.json`) · skip 681 (шаблоны не в main); по сборкам зон — ниже |
| Полный `verify --keep-going` по `main` | 33,9 мин при load 100–140: ✅ env, contrast, lint-styles, unit, zone-guard, contract ×2, build, html-validate 0, budget, url-lock, media, feeds-assert (0 ошибок — data исправил), overflow, transfer, INP (10 сценариев, 9 — шаблон не сдан), glyphs, photocontrast, LH, shots, lh-closed, seo-mode, lh-ym, ym-diag; ✗ было: `check`/`prettier` — свои (исправлено), `lint` 3 stylelint, `layout` 3 `[hyphen]` (karta-sayta), `e2e` 13 — всё core → `known.json`; `lh-ym` — ENOENT `.cache/media-crops` (симлинк на main в момент пересборки кеша), повтор `--only lh-ym,ym-diag` — ✅ |
| Lighthouse mobile (эталоны main: T01-скелет, T27:karta-sayta, T29e; у qa своих нет) | mobile × 3: T27:karta-sayta 100 × 4 (LCP 925 мс, TBT 0, CLS 0, крит. 53,8 КБ), T29e 100 × 3 (922 мс); desktop: 100 × 4 / × 3 (248 мс); T01-скелет 100 × 4, `[lcp-element]` Dz (pending, D113); closed SEO 100; ym T01 100 × 4 |
| Глазами (`npm run shot`, 360 и 1440) | T01, T27:karta-sayta, T29e × 360, 1440 (`dist-report/shots`): раскладка цела, переполнений нет; на 360 в Dz футера — «№ 50-00-\|000103-2025» (`[hyphen]`, core) |
| `zone.sh accept qa` | ✅ зелёный (`71f1d81`, 8,5 мин, после merge qa-gates этапа 2): ошибок 0; известных — `lint` 6, `seo-assert` 20, `lint-content` 4, `link-graph` 9, `iptc` 38, `layout` 6, `e2e` 13; e2e 21 спек — ✓ 55 · ✗ 13 (известные core) · skip 707; LH mobile T27:karta-sayta 100 × 4 (927 мс), T29e 100 × 3 (917 мс), T01-скелет 100 × 4 (`[lcp-element]` Dz — pending); первый accept (`f293303`) — ❌ на новых гейтах qa-gates в main, внесены владельцам |

**e2e по сборкам зон** (`.builds/<zone>`, h2 на свободном порту, `BASE_URL` + `OUT_DIR`): спеки отлажены на настоящих шаблонах до merge.

| Сборка | Итог | Красное — дефекты зон (inbox) |
|---|---|---|
| convert | квиз (до результата, VIP, «Продолжить с шага 3», ошибка JSON), «Написать», формы — ✅ | core: Enter на ◇ (L1), 404 — ◇ без формы |
| catalog | фильтр → URL → reload, T15q, шторка Esc/✕/«назад», ошибка JSON, T29 `cmp-2`/`fav-2` — ✅ | catalog: формат `fav.v1`/`cmp.v1`, первый клик «Ещё 24», `/plans/*.svg` 404 |
| lot | печать лота, вьюер «Увеличить», pinch (CDP) — ✅; T09 ещё не собран | — |
| buy | калькуляторы (семейная, комбо, рассрочка, hash), FamilyCheck fit/not_fit — ✅ 15/15 | — |
| complex | ✅ (кроме core) | — |

### Сделано

- **`e2e/**`** (60 §60.15.5): `catalog`, `chess`, `lot` (печать, pinch через CDP), `fav`, `calc`, `quiz`, `dialogs` (ранний клик D46, Enter/Space с первого раза, возврат фокуса с бара, правило 80 §80.1), `layers`, `keyboard`, `video`, `nojs`, `motion`, `a11y` (axe по всем эталонам 390/1440 + 11 состояний). Общее — `e2e/helpers.ts`: нет страницы или элемента контракта — `test.skip` «шаблон не сдан» (D112), pending со страницей — нарушения аннотацией `warning`; обход эталонов — `presentTemplates()` с тайм-аутом по числу страниц; `hasDeep()` ищет и в `<template>`; `requireConvert()` — без `lead-form` диалоги считаются заглушкой core.
- **`e2e/fixtures.ts`**: `noConsole` (console.error, pageerror, requestfailed, ≥ 400, CSP; `allowErrors` — только тесты ошибки JSON), `forceFallbacks` в проектах WebKit (удаляет `command`, `commandForElement`, `closedBy`, `requestClose`, `CommandEvent`, гасит нативный `command`), `fixture` — `storageState` до загрузки. Данные — **`e2e/fixture-data.ts`** (`cmp-2`, `fav-2`: `tz-k4-118`, `tz-k4-9`, формат 80 §80.12), их же ставят `qa/lh.mjs` (CDP: кеш и origin стёрты → localStorage → LH с `disableStorageReset`, `qa/lh-fixture.mjs`) и `qa/shot.mjs` (init-скрипт, хранилище пустое у прочих). Тест `scripts/qa/fixture-data.test.ts`: лоты свободны в каталоге, формат, `fixture` в templates.json объявлен.
- **`e2e/scenarios.ts`** по хукам зон: `chip-2k` — `[name^="rooms"]` (catalog: `rooms[]`), `show-n` — «Показать {n}», `plan-zoom` — `button:is([value="in"], [aria-label^="Увеличить"])` (lot), `gallery` — `gallery-view :is(button, a)` (complex).
- **`playwright.config.ts`**: `E2E_WORKERS` (4), `E2E_RETRIES` (1 — общая машина, повтор → «нестабилен» предупреждением), тайм-аут 45 с, `forceFallbacks` у WebKit; WebKit — `npx playwright install webkit` (2370 уже в кеше).
- **`verify` `e2e`** — JSON-отчёт → `qa/e2e-report.mjs` (тест): ключ ошибки «[e2e] файл › describe › тест [проект]» без текста (храповик), причина — `[e2e:why]`, нестабильный и pending — предупреждения; заметка «✓ · ✗ · ~ · skip».
- **`verify` — гейты qa-gates этапа 2** (пропуск, пока файлов нет в main): `pdf-check` (шаг 4), `storage-check` (шаг 6, с `--base` и `--urls` эталонов — ревью qa-gates r1), `consent` (шаг 8: сборка `dist-ym`, `e2e/legal/consent.spec.ts`), `ym-diag` (шаг 8, ревью core r1 perf: `[chrome-dom]` по `dist-ym` и LH desktop × 1 T08 СЛ и 404 — предупреждения).
- **`budget [layer-order]`** (просьба complex): фактический порядок слоёв по первому появлению имени в инлайн-`<style>` и `<link>` страницы ⊂ оператор `@layer` из `reset.css`; оператор порядка не обязателен (минификатор его убирает). На сборках qa, complex, catalog, buy, convert, content — 0.
- **`budget [svg-inline]`** (просьба lot): корень плана — план целиком (`aria-labelledby="plan-{id}-{lvl}[m]-t"`): уровни ТХ и «Зеркально» — один план. На `.builds/lot` (727 страниц) — 0 (было: T07 2–6, T08t 3).
- **`qa/h2-resolve.mjs`** (ревью core r1 spec): путь сверяется посегментно с `readdir` — другой регистр = 404 и на APFS (`e2e/seo/http.spec.ts` «регистр — 404» зелёный); h2.mjs берёт его.
- **`zones.json`**: тесты `scripts/qa/{iptc,pdf,storage}-check.test.ts` — qa-gates (просьба core).
- **`verify html-validate`** — отчёт `-f json=dist-report/html-validate.json` (просьба media: JSON в stdout обрезался); **`qa/ad-area.mjs`** — перед замером состояний `#prog=…` фокус на поле калькулятора будит остров (просьба buy).
- **`templates.json`**: `T27:karta-sayta` сдан (core в main) — `pending` снят; `lcp` T21, T23 → `img[data-lcp]` (content).
- **`known.json`** (храповик по main, 101 запись): core — `e2e` 13, `lint` +3, `layout` +3, `iptc` 38 (postbuild IPTC), `lint-content [d37]` 2; convert — страницы `/kontakty/`, `/zapis-na-prosmotr/`, `/partneram/` (`seo-assert`, `link-graph`), `consent` 2; content — `/o-kompanii/`, `/o-proekte/`, `/dokumenty/`, `/vladelcam/`, `/faq/`; complex — `link-graph [karta]` (T03 нет в main); media — `lint-content [latin]` 2. Страницы зон уйдут с их merge — `verify` покажет «убрать из known.json». Просьбы — `inbox/{core,convert,content,complex,media}.md`.
- **`zone.sh setup`**: `sparse.expectFilesOutsideOfPatterns true` в worktree-конфиге — иначе после merge media в main 179 путей `src/assets/media/**` видны «удалёнными» (beyond a symbolic link) и `git merge main` падает на авто-stash. **Уже созданным worktree** (все зоны, кроме media): `git config --worktree sparse.expectFilesOutsideOfPatterns true`, затем убрать симлинк `site/src/assets/media`, `git sparse-checkout reapply`, вернуть симлинк (`ln -s <main>/site/src/assets/media site/src/assets/media`).

### Как запускать (этап 2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
OUT_DIR=../../../.builds/qa npx playwright test                       # сервер h2 на порту зоны поднимет сам
BASE_URL=https://localhost:4419 OUT_DIR=../../../.builds/catalog npx playwright test e2e/catalog.spec.ts --project chromium-412
E2E_WORKERS=2 E2E_RETRIES=0 npx playwright test e2e/quiz.spec.ts      # машина занята — меньше воркеров
node scripts/verify.mjs --only e2e --dist ../../../.builds/qa         # гейт e2e с ключами храповика
node scripts/verify.mjs --keep-going                                  # полный по main: все гейты, отчёт dist-report/verify.md
```

### Решения и отклонения этапа

1. **e2e по сборкам зон до merge** — спеки сверены с настоящими шаблонами catalog, lot, buy, convert, complex; в `main` их страниц нет, поэтому на main такие тесты — skip «шаблон не сдан», а не провал.
2. **Повтор 1** (`retries`) — при load average 60–120 Playwright ловит тайм-ауты; повтор с зелёным — «нестабилен» (предупреждение), не ошибка.
3. **Квиз проходится по группам шага** (`fieldset` с `legend`, вложенная «младше 7»), не по заголовку: у шагов нет `h2`; ответы «с запасом» (≥ 6 лотов).
4. **`[img]` по `scripts/media/lib.ts`** — не сделан: соответствие файла dist правилу требует разбора srcset по ключам манифеста; §6.8 закрывает гейт `media` (`import-media --check`, зелёный в main). Этап фазы 2.
5. **Снятие `pending`** — только у шаблонов зон, влитых в `main` (D112): сейчас core (`T27:karta-sayta`). Сданные в ветках (catalog, lot, buy, complex, content, convert) — снимать при их merge, список — «Входящие».

### Заглушки и чего ждут гейты

- T09 (шахматка) нет ни в main, ни в `.builds/lot` — `chess.spec.ts` целиком skip; `keyboard` «каталог → шахматка → лот → показ» — skip.
- Квиз на T01 и «Написать» с бара — до merge complex/convert (на main — заглушки core, `requireConvert()`). Квиз «с клавиатуры» (Space на варианте, Enter на «Далее») добавлен после пересборки convert 22:53 (кнопки квиза на T01 там больше нет) — на сборке не прогнан, логика шагов та же, что у проверенного прохода указателем.
- `consent`, `storage-check`, `pdf-check` — до merge qa-gates этапа 2.

### Входящие этапа 2 (ответы на `.builds/inbox/qa.md`)

| От | Просьба | Ответ |
|---|---|---|
| оркестратор | прерванный запуск этапа | ✅ продолжено с рабочей копии (18 путей), не переписано |
| ревью core r1 (spec) | h2.mjs: 200 на путь в другом регистре | ✅ `qa/h2-resolve.mjs` (тест), `e2e/seo/http.spec.ts` «регистр — 404» зелёный |
| lot | `[svg-inline]` корни плана ТХ и «Зеркально» | ✅ считается план (`plan-{id}-{lvl}[m]-t`), `.builds/lot` — 0 |
| complex | гейт порядка `@layer` | ✅ `budget [layer-order]` |
| core | `!scripts/qa/{iptc,pdf,storage}-check.test.ts` | ✅ — у qa-gates (`zones.json`) |
| core, catalog | дубли селекторов core в `lint` блокируют accept | ✅ `known.json` → core (3) |
| qa-gates | `known.json` для core и data | ✅ core; `feeds-assert [yml]` в main уже 0 ошибок (data исправил) — не вносил |
| media | html-validate: отчёт в файл | ✅ `-f json=dist-report/html-validate.json` |
| catalog | хуки `rooms[]`, «Показать {n}», фикстуры в `lh.mjs`/`shot.mjs` | ✅ `[name^="rooms"]`; `lh.mjs` — CDP + `disableStorageReset`, `shot.mjs` — init-скрипт |
| complex | хук `gallery` — `<button>` на T13 | ✅ `gallery-view :is(button, a)` |
| convert | хуки квиза | ✅ шаг — группы `fieldset`/`legend` (вложенная «младше 7»), результат — видимый экран; ошибка JSON ✅ на `.builds/convert` |
| content | `lcp` T21, T23 → `img[data-lcp]` | ✅ |
| buy | `ad-area`: состояния `#prog=…` = SSR | ✅ фокус на поле калькулятора перед замером |
| ревью core r1 (design) | e2e: Enter/Space с первого раза, возврат фокуса с бара | ✅ `dialogs.spec.ts` (красные на main — core, `known.json`) |
| ревью qa-gates r1 (spec) | `storage-check` только с `--base` | ✅ шаг 6 с `--base` и `--urls` эталонов (после merge qa-gates этапа 2) |
| ревью core r1 (perf) | `dist-ym`: `[chrome-dom]` и LH desktop | ✅ `ym-diag` (шаг 8, предупреждения) |
| qa-gates | `lint-styles` EISDIR в worktree | ✅ ещё на этапе 1 (`walk()` пропускает симлинки), в main с 41a7e04 |
| core | `[chrome-dom]` 450 на `/zhk/**` и лотах | без изменений (порог 60 §60.14); `ym-diag` покажет и `dist-ym` |
| core, catalog, lot, buy, complex, content, convert | снять `pending` | ✅ `T27:karta-sayta` (core в main); при merge зоны: catalog — T04 ×2, T05, T15, T15q, T16, T25, T26, T29:izbrannoe, T29:sravnenie; lot — T06, T07 ×2, T08 ×4, T08t ×2; buy — T17, T18 ×2, T19, T20; complex — T02, T03 ×3, T12, T13; content — T21, T22, T23, T23a, T27:faq, T27:o-kompanii, T27:o-proekte, T27:vladelcam; convert — T27:kontakty, T27:zapis-na-prosmotr, T27:partneram, T29:spasibo |
| complex | снять `lint` `place-self` из `known.json` | при merge complex (в main правило ещё срабатывает) |

## Фаза 1 · этап 1 — гейты (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 222 файла, 0 ошибок, 0 предупреждений, 0 подсказок |
| vitest | ✅ 42 файла, 580 тестов (новые — 9 файлов, 51 тест + 7 в `contract`, `budget`: каждый гейт — чистые функции + CLI на нарочно сломанной сборке-фикстуре через `h2.mjs`) |
| `zone-guard qa` · `--self-test` | ✅ · ✅ 335 файлов, 12 зон |
| Сборка зоны (`slot.sh … zone.sh build qa`) | ✅ 2 страницы (T01-скелет core, T29e), 4,8 с |
| `verify --dist .builds/qa --only lint,lint-styles,contrast,contract,html-validate,budget,ad-area,media,layout,transfer,inp,glyphs,photocontrast` | ✅ зелёный за 127 с: известных 6 (3 stylelint, 3 `[hyphen]` — core, complex), `media`/`ad-area` — пропуск (нет страниц и скрипта), INP — 9 из 10 сценариев «шаблон не сдан» |
| Lighthouse mobile (у qa своих эталонов нет — `templates: []`; проверка `lh.mjs` после выноса lock) | T01 100 × 4, LCP 957 мс, крит. 57,7 КБ (`[lcp-element]` — Dz, T01 pending); T29e 100 × 3, LCP 923 мс |
| Глазами (`npm run shot`, 360 и 1440) | T01, T29e — без изменений страниц; на 360 в футере видно то, что ловит `[hyphen]`: «№ 50-00-\|000103-2025» |
| Спайк d (1 958 лотов, `qa/spike-d.mjs`) | ✅ `concurrency` 1 / 2 / 4: холодная 78 / 71 / 70 с, с кешем 48 / 39 / 49 с, RSS ≤ 1,10 ГБ (≤ 6 мин / ≤ 90 с / ≤ 4 ГБ); load average 23–26; совпадает с data (73 / 72 / 96, 45 / 39–43 / 73 с) |

### Сделано

- **`qa/first-screen.mjs`** + `first-screen-lib.mjs` (`probe()` в странице, `judge*()` в Node) + `first-screen.coords.json`. 11 окон 03 §4 (+ 1024 × 768 для `[header-fit]`, 1280 × 800 — координаты каталога), `no-preference`, замер через 1 с после load. Ошибки: `[cta]` ◀ целиком в окне (низ ≤ vh − 16) или бар с CTA; без ◀ — бар или CTA шапки; `[h1]` верх выше середины, один H1; `[price]` T08/T08t — в 1Э или в баре; `[lcp]` LCP-узел в 1Э (не по `templates.json.lcp` — предупреждение, гейт — LH); `[dz]` D89 п. 7 на `/zhk/{zhk}/**` (лот — после цены в том же блоке, прочие — под H1); `[motion-1e]` анимации DocumentTimeline на целях в окне, `.reveal-on`, `/video/`; `[overflow]`; `[bar-fit]` 320/360/390/412 (дети бара `scrollWidth ≤ clientWidth`, без многоточия — меряется и у спрятанного `cta-in-view` бара); `[header-fit]` 1024, 1280 (ряд без переполнения, перекрытий и переносов, высота ≤ `--header-h`) и номер `.hdr__phone` на 1280, 1440; `[dialog]` кнопка формы `viewing` в `#lead` на 360 × 640 и 375 × 553 (нет формы — предупреждение). Координаты 20 §20.5–20.15 > 24 px — `diag` → `verify.md` «Первый экран».
- **`qa/transfer.mjs`** + `transfer-lib.mjs`: 412 × 823 DPR 1,75 и 1440 × 900, новый контекст на замер, кеш выключен (CDP). Старт — внешний JS по проводу + br инлайн-скриптов до тишины сети (3 с после load, 0 в полёте 500 мс); DOM — в этот момент; прокрутка 400 px / 100 мс до футера; `[js-start]` (60 §60.14, ≤ 15), `[json]` ≤ 16, `[fonts]` ≤ 70, `[traffic]` 0,9 / 1,5 МБ без видео, `[third-party]`, `[cls]` по окнам сессии, `[dom]` (бюджет `budget.mjs`, ошибка ≥ +15 %), `[js-intent]` по сценариям эталона (mobile), сумма ≤ 30.
- **`qa/inp.mjs`** + `inp-lib.mjs`: Chrome 412 × 823 touch, CPU × 4, медиана 3; окно — от `act()` сценария до +1 с, INP — Event Timing по `interactionId`, LoAF — кадры, пересекающие взаимодействия окна (кадры проверок Playwright перед кликом не считаются), прокрутка `scroll:T01|T03:tz|T15` — все кадры. web-vitals attribution — отдельным прогоном у провала (подпись `pointer html>body>main>button [0/306/54]`): его наблюдатели под CPU × 4 сами удлиняли кадр (тривиальный клик 56 → 128 мс). Под lock LH (`qa/lock.mjs`, вынесен из `lh.mjs`).
- **`e2e/scenarios.ts`**: 15 сценариев 60 §60.15.3, `act()` → `ready()` (ожидания Playwright опрашивают страницу в rAF — после окна замера), `pre`, `ScenarioSkip` (нет элемента — шаблон не сдан), `scenariosFor(key, t)`, `play()`. Хуки — только контракт §7.3 и классы 30 (просьбы зонам — inbox).
- **`qa/contrast.mjs`** (шаг 2): `[tokens-css]` — каждая переменная tokens.json в tokens.css, кегли — значение clamp на 360 = min и на 1440 = max (±0,05 px, 30 §30.4.2), под-темы `.zhk--{id}`, `--ad-warn-fs-*`, `--ad-psk`; `[contrast]` — 26 пар `contrast[]` + 10 производных (`--zhk-fg` на тинте, chalk-50, chalk-200), ближе всего к порогу cedar-600/chalk-200 4,60; `[var]` — `var(--x)` без объявления и запасного значения в CSS/.astro/TS (`setProperty` — объявление).
- **`[contract]` по dist** (`contract.mjs --dist`, шаг 4): data-* и значения (Е), только на `<html>` — `data-pd-ver`, `data-ad-ver`, `data-store`; custom elements ⊂ острова Ж и их `data-load`; цели `commandfor`/`popovertarget` есть (или `tpl-{id}`); `closedby` диалогов Д; классы `<html>`; варианты `zhk-card--`, `lot-card--`, `plan-card--`, `hm--`, `badge--`, `disclaimer--`, `zhk--`; пути и имена файлов `/plans/`, `/og/`, `/video/`; `<use>` — спрайт; `#cell-preview` — `<section popover="manual">`; `<main id="main">`.
- **`qa/ad-area.mjs`**: `--dist` (h2.mjs на свободном порту) или `<base>`; 360/390/768/1280/1440 × SSR, `#prog=combo`, `#prog=combo&down=0`; правило 5 % 70 §70.4.6 полностью (ширина, padding ≤ 12, текст ≥ 70 %, без `min-block-size`, высота секции, обе фразы); `--write` — подбор `ad.warnFs` {18, 20, 24} по группам s/m/l в tokens.json + `npm run tokens` (коммит — core).
- **`qa/smoke.mjs <url> --mode [--local]`** (60 §60.17, D101): 301 `/zhk`, 404, Range видео, заголовки по `hosting({mode})` и `FILES` (тот же разбор, что h2.mjs), robots/Sitemap по режиму, sitemap и llms в closed — 404, фавиконы из `<link>`, canonical зеркал. Локально по h2.mjs — `--local` (без HSTS).
- **Порты «Сажени»** (через общий `qa/cli.mjs` → `eachPage()`): `crumbs` (320 × 256, 844 × 390: крошка под sticky-шапкой и подменю, фокус не перекрыт, 2.4.11), `cells` (360/390: ячейка < 60 знаков выше 4 строк, ячейки шахматки `c--*` — вне), `hyphen` (360/390/1440: перенос сразу после «-»), `glyphs` (unicode-range ⊆ cmap через fontkit, BASIC и U+2011, курсив; `<text>` планов ⊂ Onest; og.config.mjs; видимый текст: SS4-узлы ⊂ SS4, Onest-узлы ⊂ Onest, U+2060 и прочие \p{Cf} — не глифы), `photocontrast` (текст на видимом `<img>`, p5 ≥ 4,5 / 3).
- **`.stylelintrc.json`**: standard без правил оформления (prettier) и без `no-descending-specificity` (с BEM сравнивает разные элементы), BEM-паттерн классов, запреты 30 §30.18 (backdrop-filter, mix-blend-mode, will-change, blur, анимация геометрии, `transition: all`, 100vw в ширинах, vh в высотах). В `verify` — гейт `lint` (ключ храповика без «at line N»).
- **`verify.mjs`**: новые гейты `contrast` (2), `contract` по dist, `media` (4, `import-media --check` после сдачи media), `ad-area --dist` (4), `layout` (first-screen + crumbs + cells + hyphen; полный — ещё overflow 768–1600 и h1-lines; `--zone` — на своих эталонах), `transfer`, `inp`, `glyphs`, `photocontrast` (6); `qaJson()` читает `--json` гейтов, `QA_DELIVERED` снимает pending у эталонов зоны (D112); `verify.md` — раздел координат 1Э; `runScript` берёт и «△» в предупреждения.
- **Инфраструктура:** `qa/serve.mjs` (`serveDist()`, порт 0), `h2.mjs` печатает фактический порт, `qa/cli.mjs` (аргументы, цели, Chrome, контексты, `eachPage`, `delivered`), `qa/fixture-dist.ts` (сборка-фикстура для тестов), `qa/lock.mjs`.
- **Спайк d** — `qa/spike-d.mjs`: стенд — копия сайта в `.cache/spike-d` (вне git), страница на каждый из 1 958 лотов (Base, инлайн-`PlanSvg` лота, `<Img>` «Вид» по паспорту у лотов с плитой, Dz, блоки spike до ≈ 29,6 КБ br), `build.concurrency` из env, `/usr/bin/time -l`. Итог выше: `concurrency: 2` оставить, фолбэки 60 §60.19 не нужны; риск — настоящие мастера media (кодирование), резерв — postbuild (вывод data).

### Как запускать (этап 1)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site                                    # сервер зоны: bash scripts/qa/zone.sh serve qa (в фоне), порт 4410
B=https://localhost:4410
node scripts/qa/first-screen.mjs $B T01 /404.html [--viewports 360x640,1440x900] [--json f]
node scripts/qa/transfer.mjs $B T15 [--form mobile] [--no-intent]
node scripts/qa/inp.mjs $B more-24 chip-2k scroll:T01 [--url /moya-stranica/] [--runs 3]   # под lock LH
node scripts/qa/contrast.mjs               # статично
node scripts/qa/contract.mjs --dist ../../../.builds/qa   # без --dist — по src
node scripts/qa/ad-area.mjs --dist ../../../.builds/qa [--write]
node scripts/qa/smoke.mjs $B --mode open --local          # после деплоя: <url> --mode closed|open
node scripts/qa/{crumbs,cells,hyphen,photocontrast}.mjs $B [T… /url …]
node scripts/qa/glyphs.mjs --dist ../../../.builds/qa $B T01
npx stylelint "src/**/*.css"
bash ../../../.builds/slot.sh node scripts/qa/spike-d.mjs [--concurrency 1,2,4] [--lots N]
node scripts/verify.mjs --dist ../../../.builds/qa --only layout,transfer,inp,glyphs,photocontrast,contract,contrast
```

### Решения и отклонения этапа

1. **`ad-area --check` на шаге 4** — гейт сам поднимает `h2.mjs` на свободном порту (`--dist`): правило 5 % — геометрия, без браузера не проверить; ключ `--check` 60 §60.15.2 = режим без `--write`.
2. **web-vitals в INP — только подпись провала** (см. «Сделано»): значение INP и LoAF — из Event Timing/LoAF своих наблюдателей; иначе гейт мерил бы web-vitals.
3. **Под нагрузкой машины** (load 25–30) пустой клик при CPU × 4 — 40–90 мс, LoAF 50–80: INP-гейт на общей машине шумит, тест «хорошего» примера сравнивает с плохим, а не с порогом. Финальный INP — в фазе 2 на спокойной машине, медиана 3.
4. **`hadRecentInput`** под CDP-эмуляцией касаний бывает `true` без ввода — `transfer` считает все сдвиги (ввода в замере нет).
5. **Ячейки шахматки** (`c--*`) — вне `cells`: у них своя сетка (30 §30.3.3); их проверит e2e chess.
6. **Новые id гейтов** сверх 60 §60.15.2: `contrast`, `glyphs`, `photocontrast`, `media` (у §60.15.4 они есть, в списке id — нет).

### Заглушки и чего ждут гейты

- Хуков сценариев на страницах ещё нет — INP и намерения «пропуск» (просьбы: catalog, lot, buy, convert, complex — inbox).
- `[dialog]` формы показа — предупреждение до convert; `ad-area` — пропуск до T18 buy; `media` — до `scripts/media/import-media.mjs`; `glyphs` OG — до `scripts/media/og.config.mjs`.
- `e2e/**` спеки (`fixtures.ts` с `forceFallbacks`, `cmp-2`; catalog, chess, lot, fav, calc, quiz, dialogs, layers, keyboard, video, nojs, motion, a11y) — этап 2.

### Входящие (ответы на `.builds/inbox/qa.md`)

| От | Просьба | Ответ |
|---|---|---|
| complex, catalog, lot | `[contract]` ловит класс кита `data-table` | ✅ значения `class`/`class:list` вне поиска, `.data-table` в селекторах — тоже; тест |
| complex, core, qa-gates, content, buy, lot | `lint-styles` EISDIR на симлинке `src/assets/media` | ✅ `walk()` пропускает симлинки |
| core, plans, qa-gates, lot | таймаут `spike-lib.test.ts` под нагрузкой | ✅ `testTimeout`/`hookTimeout` 30 с в `vitest.config.ts` + 30 с у теста |
| complex | T02 `lcp` | ✅ `img[data-lcp], h1, [data-disclaimer]` |
| complex | `html-validate` в `verify --zone` без конфига | ✅ `--config .htmlvalidate.json` |
| complex | `budget [preload]` не понимает `(37.5em <= width < 64em)` | ✅ `mediaMatches()` — диапазоны и обратная запись; тесты |
| complex | гейт порядка `@layer` инлайн-CSS | принято в план этапа 2 (`budget` `[layer-order]`) |
| complex | `links` в `--zone` на несобранные свои страницы | без изменений (ожидаемо) |
| core | префикс `fy` | ✅ `zones.json` → `core.css` |
| core, catalog, content, buy, lot | снять `pending` (T27:karta-sayta, T04, T05, T15, T15q, T16, T27:faq, T18 ×2, T06, T07 ×2) | при merge зон в `main` (D112): до этого в `main` этих страниц нет — `[templates]` «нет в dist» |
| lot | T06 `lcp` + `img[data-lcp]` | после решения ядра по `PlanCardProps.priority?` |
| buy | `#prog=…` — не якорь | ✅ hash-состояние `k=v(&k=v)*` вне `[contract]` |
| qa-gates | `△` → предупреждения, `--zone` гейтам, `seo-mode`, `url-lock --dist`, `OUT_DIR` e2e, known.json 404 | ✅ всё: `runScript(…, {zoneArg})`, шаг 7 `seo-assert --dist dist-closed --mode closed --only mode,robots,clean-param-sync,sitemap,llms` (полный и `--only seo-mode`), три записи core в `known.json` |
| qa-gates | `astro dev` lock в общем `node_modules` | ✅ `zone.sh dev` → `npm run dev -- --ignore-lock`; `astro dev stop` не звать |
| content | `zone.exclude` у media | ✅ `zone.sh setup media` — без `core.excludesFile` (уже созданному `.wt/media`: `git config --worktree --unset core.excludesFile`) |
| media | бюджеты кадров `scripts/media/lib.ts`, `import-media --check` | ✅ гейт `media` (шаг 4) после merge media; `[img]` в `budget` — этап 2 по `budgetPlan()` |
| data | спайк d | ✅ повторён `qa/spike-d.mjs` — совпадает (выше) |
| convert | lint-styles EISDIR; `pending` у T27:zapis-na-prosmotr, T29:spasibo; хуки `#lead` | ✅ / при merge / `[dialog]` и сценарий `form` берут единственный `button[type=submit]` и `#lead[open] form` — с `.lead__form`, `.lead__btn` совпадает; `lead:stub` — для e2e этапа 2 |

# Фаза 0

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `npm run verify` (полный, D98: LH mobile и desktop × 3) | отрабатывает за 2,5 мин, отчёт `dist-report/verify.{json,md}`: ❌ 1 красный гейт (`lh`: `[lcp-element]` на 404 — core), ⚠️ 7 с предупреждениями, ⏭️ 16 пропущено (зона не сдана), ✅ 9 |
| `npm run verify:quick` | ✅ зелёный (известные нарушения — предупреждения, см. ниже) |
| `verify --zone core` | ✅ работает: эталоны зоны, LH mobile × 1, `zone-guard core`, порт 4401 |
| `verify --dist dist --mode closed --only …,lh:T01,lh:T08` (гейты D72 `deploy-demo.sh`) | ✅ работает без сборки |
| `zone-guard --self-test` | ✅ 275 файлов репозитория, у каждого ровно один владелец |
| `zone-guard` на тестовой ветке | ✅ см. «Проверка zone-guard» |
| vitest | ✅ 487 тестов (свои — 101: zone-guard, budget, lint-styles, lh-summary, templates, html-tree, known, html-validate) |
| `astro check` | ✅ 153 файла, 0 ошибок |
| html-validate `dist-audit` | ✅ 0 |
| Lighthouse 13.6 (open, × 3) | T01 (временная главная) 100 × 4 mobile/desktop, LCP 0,90 / 0,24 с, критических 57 / 55 КБ; 404 — 100 × 3 (без SEO), но LCP-узел `p.lead`; closed T01 SEO 100; audit-ym T01 100 × 4 |
| overflow 320/360/390 и 768–1600, h1-lines 360/390/412 | ✅ 0 нарушений на `/` и `/404.html` |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
npm run verify                         # полный: сборки audit/closed/ym, все гейты, LH × 3 (≈ 2,5 мин сейчас, ≈ 1,5 ч на 840 страницах)
npm run verify:quick                   # шаги 1–3 + budget + LH T01, T04, T08 mobile × 1
node scripts/verify.mjs --zone lot     # сдача зоны: эталоны zones.json, LH mobile × 1 (+ desktop T01, T03, T07, T08, T13, T22), zone-guard lot
node scripts/verify.mjs --dist dist --mode closed --only html-validate,budget,overflow-360,lh:T01,lh:T08
node scripts/verify.mjs --only budget --keep-going --verbose          # любой набор гейтов; --skip, --runs N, --port P
node scripts/zone-guard.mjs lot [--base main] [--head zone/lot]       # дифф зоны ⊂ её глобы; --self-test
npm run test:budget | test:html | test:layout | test:links | test:lh -- T01 T29e
PORT=4400 INDEXING_MODE=open OUT_DIR=dist-audit npm run serve           # h2.mjs для lh / shot руками
npm run lh -- T01 T08:free             # LH mobile × 1 по ключам templates.json или URL
npm run shot -- T01 --widths 360,1440  # скриншоты; npm run qa:shots — матрица + контактный лист
```

## Что сделано

- **`scripts/zones.json`** — 12 зон §7.2: порт, глобы `own` (picomatch от `site/`, `../` — корень, `!` — исключение), префиксы CSS (60 §60.18), эталоны сдачи. Неявно зоне принадлежат `../docs/zones/<z>.md` и `src/dev/<z>.astro`; тест `x.test.*` без своего глоба — владельцу `x.*`.
- **`scripts/zone-guard.mjs`** — `git diff --raw --no-renames <base>...<head>` ⊂ глобы зоны; `[own]` (чужой или ничей файл, включая удаление), `[type]` (смена типа, симлинк); печатает метки `TODO` в своих файлах и сколько меток ждут зону. `--self-test` — зоны и порты по ядру, у каждого файла репозитория ровно один владелец. `--head` — проверка ветки зоны без checkout.
- **`scripts/verify.mjs`** — шаги 1–9 60 §60.15.2, флаги `--quick --zone --dist --mode --only --skip --runs --port --keep-going --verbose`. Реально запускает: env (версии §60.1, git-lfs, `.pem`, Chrome, lock), `astro check`, prettier, `lint-styles`, vitest, `zone-guard`, сборку `audit` (+ «сборка не меняет генерируемое»), html-validate, `budget`, h2.mjs, linkinator, overflow, h1-lines, LH по `templates.json` (D98), скриншоты и контактный лист, сборки `dist-closed` (LH SEO) и `dist-ym` (LH). Гейт без скрипта — «skip: зона X ещё не сдана». Отчёт — `dist-report/verify.{json,md}`: шаги, ошибки, известные нарушения по зонам, LH, топ-10 HTML и DOM, слои JS, эталоны вне прогона; логи — `dist-report/logs/`.
- **`src/data/templates.json`** — 53 эталона (§6.1 + эталоны сдачи зон), поле `pending: true` — шаблон зона ещё не сдала (URL — план по каталогу). Не pending — только T29e `/404.html`.
- **`scripts/qa/`**: `lh.mjs` (ключи эталонов или URL; критические байты, `[lcp-element]`, `[no-console]`, медиана; `<out>/{mobile,desktop}/<key>.json` + `summary.jsonl`), `lh-summary.mjs` (чистые функции разбора LH 13), `templates.mjs` (ключи, выборка, гейт `[templates]`), `overflow.mjs` (+ `--json`), `shot.mjs` (эталоны × ширины), `sheet.mjs` (контактный лист `index.html` + `sheet.png`), `h1-lines.mjs` (SS4 против «SS4 Fallback», D40), `html-tree.mjs` (разбор HTML сборки без зависимостей), `known.mjs` + `known.json` (храповик известных нарушений).
- **`scripts/budget.mjs`** (D76, 60 §60.14) — статично по `dist`: HTML br и DOM по шаблонам (предупреждение на бюджете, ошибка ≥ 15 %), глубина, инлайн-CSS, три CSS и `[css-set]`, шрифты и пороги `tokens.json`, `[preload]` на 8 вьюпортах, `[charset-1024]`, `[frame]` (L0, L1 инлайн, L2 и cookie по графу статических импортов, острова по `ISLANDS`), `[boot-inline]`, `[client-deps]`, `[svg-inline]`, `[chrome-dom]`, `[fuse]`, `[templates]`, `[route]`. Бюджеты — из `contracts.ts` (`JS_LAYERS`, `ISLANDS`) и таблицы §6.1.
- **`scripts/lint-styles.mjs`** — `[no-style]` (`<style>`, `style=`), `[no-hex]`, `[media]` (список 30 §30.2, и у `media=`), `[important]`, `[css-rule]` (внешний `@import`, `backdrop-filter`, `#id`), `[css-import]`, `[css-owner]` (самый длинный префикс), `[no-sink]` (вкл. `on…=`). Тесты и `src/dev/**` (витрины, только `astro dev`) — вне `[no-sink]` и `[css-import]`.
- **Конфиги:** `vitest.config.ts` (`getViteConfig` Astro: `~/`, `astro:env`; `VITEST_JSON` — отчёт для verify), `playwright.config.ts` (проекты 60 §60.15.5, Chromium — на Chrome stable, сервер — h2.mjs или `BASE_URL`), `.htmlvalidate.json` + `htmlvalidate-elements.json` (14 островов, Invoker Commands, `closedby`, `popover`).
- **npm-скрипты** (в `package.json` core — по заданию фазы 0, только `scripts`): `lint`, `lint:styles`, `test:{html,budget,seo,legal,feeds,e2e,lh,inp,transfer,layout,links}`, `lh`, `shot`, `qa:shots`, `zone-guard`, `verify`, `verify:quick`; `test:lh` пишет в `dist-report/lh/open`.

## Решения и отклонения

1. **`pending` в `templates.json`** — расширение §7.3 А6: без него «эталоны только существующих страниц» теряют план покрытия. Pending без страницы — пропуск; pending со страницей (временная главная core) — LH, раскладка и ссылки идут **диагностикой** (предупреждения); после интеграции (pending нет) — всё ошибки. Снимает `pending` qa по записи зоны «сдано: T…» в этом файле или при интеграции.
2. **Ключ эталона** — `t`, если запись одна, иначе `t:variant` (`T03:tz`, `T27:kontakty`); выборка `T08` берёт все варианты. `t` = `match(url).t` дословно: ТЗ К4 — `T09k`, статья — `T23a`, документ — `T28d`, 404 — `T29e`; `T15q` сверяется без суффикса `q`.
3. **Лоты T08** — по каталогу data: `tz-k4-118` (free), `tz-k4-22` (reserved). «sl L30» и «ТХ T04» §6.1 страниц не имеют (вопрос data к ядру): взяты предложения data — СЛ `sl-k2-19`/`sl-k1-5` (L27, 5k-182m), T08t — `sg-t2-1`/`sg-t3-1` (T02). T07: `tz` 3e-72m (планировка эталонного лота), `vl` 3e-64m (presale). T05/T16 — 2-комнатные (есть в `landings.json`), T20 — `tz-terrasy-5`, T22 — Н6, T23a — Г4.
4. **`lcp` эталонов** — по таблице §6.1 («LCP-ресурс»): кадр (`img[data-lcp]`) — T01, T02, T03, T11, T13, T22, T23a; прочие — `h1`. Владельцы шаблонов поправят просьбой сюда.
5. **Известные нарушения (`scripts/qa/known.json`)** — храповик для правил, которые qa вводит после кода: ключ ошибки без номера строки → зона-владелец; совпавшее — предупреждение «известно (зона)», новое — ошибка, исчезнувшее — «убрать из known.json» (в полном прогоне). Сейчас 42 записи, все — core. Нарушения гейтов, существовавших до сдачи зоны (LH, `[lcp-element]`), в храповик не идут.
6. **`[links]`** — битая ссылка на страницу шаблона, у которого нет сданного эталона, — предупреждение «T03 ещё не сдан» (сейчас 41: меню и футер ведут на будущие страницы); на сданный шаблон, на ресурс и после интеграции — ошибка. Ссылки на `https://localhost/` без порта (canonical, `og:image` в `audit`) linkinator не ходит — их проверяют `seo-assert` и `[og]` (qa-gates).
7. **`[svg-inline]`** — символы `brand-*` в инлайн-спрайте шапки (вордмарк, решение core № 5) не считаются иконками: лимит 5 — только `i-*`. `hm__bar` (вопрос core № 3) не разрешён — до решения ядра.
8. **`[css-set]`** — T29: `catalog.css` разрешён, не обязателен (избранное и сравнение — да, «Спасибо» — нет); T29e (404) — без `catalog.css`. `buy.css` обязателен на T17–T20 и при `#raschet`/`section[data-ad="mortgage"]`, в остальных — лишний.
9. **DOM в `budget`** — статично по HTML (без содержимого `<template>`, D77); DOM после `load` на 412 × 823 — `qa/transfer.mjs` (фаза 1). Расхождение на каркасе — ≈ 0.
10. **Прогоны LH** (D98) — полный: все эталоны, mobile и desktop × 3; зона: mobile × 1 + desktop × 1 только T01, T03, T07, T08, T13, T22; quick и `lh:<T>` — mobile × 1; closed — T01, T03:tz, T08:free только SEO; ym — T01, T08:free.
11. **prettier в verify** — с `--ignore-path ../.gitignore`: сгенерированное вне git (`src/.generated/`) не проверяется.
12. **zones.json сверх §7.2** (по 60 §60.3, §60.9, §60.18 и факту репозитория): core — `package-lock.json`, `.nvmrc`, `.prettier*`, `src/lib/{images,phone,render-content}.ts`, `heading-ids.mjs`, `media.fixture.json` (временная), `scripts/{build-tokens,no-preload-helper,ph-stub}.mjs`; data — `src/lib/catalog/seo.test.ts` (просьба data «`*.test.ts`» шире — задела бы тесты catalog `filter/facets/url-state/view`); media — `public/apple-touch-icon*` (строка `FILES`); qa — `.htmlvalidate.json`, `htmlvalidate-elements.json`, `.stylelintrc.json` («конфиги», 60 §60.3); `core` получил префиксы `page` (`.page--show`, D40) и `disclaimer` (класс §7.3 Е).

## Проверка zone-guard (тестовая ветка `qa/zone-guard-test`, удалена)

Worktree во временной папке, ветка от `main`. Коммит 1 — только файлы qa (`zone-guard.mjs`, `zones.json`, тест, `docs/zones/qa.md`, `src/dev/qa.astro`): `zone-guard qa` — ✓ чисто, `--self-test` — ✓. Коммит 2 — правка `src/styles/ui.css`, удаление `src/data/market.json`, `cert.sh` → симлинк, новый симлинк `qa/link.mjs`, правка `docs/spec/SPEC.md`, файл `src/lib/catalog/filter.test.ts`: `zone-guard qa` — 6 нарушений (`[own]` ×4: core, data, catalog, «владельца нет»; `[type]` ×2), код 1; `zone-guard core` — 12 (все файлы qa и чужие). Ретроспектива фазы 0 (`--base X~1 --head X`): core 131d6ee — 7 (стабы convert и complex, qa-скрипты по заданию), data 909d4f8 — 2 (`docs/zones/core.md`, `seo/landings.json`), plans ac0722d — 4 (перегенерированный каталог data) — всё описано в заметках зон, фаза 0 шла последовательно в `main`.

## Просьбы другим зонам

| Зона | Что | Где сейчас |
|---|---|---|
| core | **404: LCP-узел — `p.lead`, а не `h1`** (`[lcp-element]`, D98 п. 3; mobile и desktop). Сделать H1 крупнее лида или лид короче/мельче — единственный красный гейт полного verify | `dist-report/lh/open/*/T29e.json` |
| core | `.prettierignore`: `src/data/catalog/`, `src/data/plans/*.json` (просьбы data и plans) — 12 записей `lint` в `known.json` | known.json |
| core | `lint-styles` — 29 записей в `known.json`: HEX в `theme-color` (`Head.astro`, взять из `tokens.json`); `!important` у `[hidden]`, `.vh`, `.mobile-bar` (60 §60.7 п. 7 — только reduced motion); `#napisat` и `#cell-preview` в селекторах (п. 2 «без ID»); классы без префикса core: `mobile-bar`, `logo`, `sprite`, `num`, `nowrap`, `eyebrow`, `chips`, `surface--*`, `has-subnav`, `hy`, `hy-run`; `.lead` — префикс convert, `.zhk--{id}` — префикс complex. Переименовать или вынести на решение ядра (список префиксов core) | known.json |
| core | `git lfs install` на машине (git-lfs не найден; D95 — мастера медиа и видео в LFS); `realty-site/.venv` (сейчас fonttools — из `furniture-site/.venv`) | env |
| qa-gates | CLI гейтов для verify: `node scripts/<gate>.mjs --dist <dir> [--mode open\|closed] [--profile realty]`, код ≠ 0 — провал, строки «✗ …» — ошибки (в отчёт); `lint-content --src`, `seo-lock --check`, `qa/iptc-check.mjs` — так же. Спеки — `e2e/{legal,seo}/**` | `verify.mjs` → `runScript` |
| все | Сдали шаблон — запишите сюда «сдано: T…» (qa снимет `pending`); другой URL или `lcp` эталона — просьбой сюда | `src/data/templates.json` |
| media | `/og/*.jpg` пока нет (ссылаются Head на всех страницах) — проверит `[og]` qa-gates | — |

## Открытые вопросы к ядру

Закрыты 03.11.2026: 1 → D112 (`pending` в §7.3 А6); 2 → D111; 3, 4 → D115; 5 → D114; 6 → D111 (эталон T09 ТЗ К1); `[lcp-element]` mobile (спайк a) → D113.

## Правки по ревью фундамента (03.11.2026, интегратор)

Итоги — `docs/reviews/foundation-fixes.md`. Сделано в файлах qa (просьбы — интегратором, зона их принимает как свои):

- **`scripts/qa/zone.sh setup·build·serve·dev·accept <zone>`** + **`zone.exclude`** (60 §60.18, D124): worktree `.wt/<zone>` на `zone/<zone>` от `contracts-v1`, sparse-checkout без мастеров медиа и видео, симлинки `node_modules`, `src/assets/media`, `public/video`, `.cache/media-{crops,ph}` на `main`, копия `.cache/astro`, сертификаты, `core.excludesFile` в worktree-конфиге; `build` → `../.builds/<zone>` (профиль zone), `serve` — h2 на порту зоны, `dev` — порт − 100, `accept` — `verify --zone` + строка в `docs/zones/<zone>.md`. Требует `extensions.worktreeConfig = true` и git-lfs — включены в репозитории.
- **Порт по worktree** — `scripts/qa/port.mjs` (`portOf()`): npm-скрипты (`serve`, `test:lh`, `test:links`, `lh`, `shot`, `dev`), `verify` без `--zone`, `playwright.config.ts`. В `main` — 4400.
- **`h2.mjs`:** кеш brotli вынесен в `qa/br-cache.mjs` — одно обещание на файл до `await`, tmp `pid.счётчик`, тест 20 параллельных запросов и двух процессов на пустом `.cache/br`.
- **`verify`:** `--zone z` — свои эталоны сданы (ошибки), повтор провала × 3 с медианой (D112); `OUT_DIR` — каталог сборки; шаг 2 `[contract]` — `scripts/qa/contract.mjs` (data-*, `commandfor`, якоря `<a>`, острова §7.3 Ж; тест).
- **`templates.json`:** `lcp` — списки (D113), эталон T09 `/zhk/tihiy-zaton/shahmatka/` (D111); `lh-summary.lcpMatches` и `[templates]` понимают списки.
- **`zones.json`:** `$generated` (D108), владелец `seo/landings.json` — data, префиксы core (D115), формы страниц `dir.astro` и `dir/index.astro` (D122), у lot — эталон T09; `zone-guard` пишет `[gen]`, `lint-styles` — исключения D115.
- **`known.json`** пуст: нарушения core исправлены.
## Спайки фазы 0 (03.11.2026, тех-лид)

Итоги и цифры — журнал SPEC, строка 1.2.

- **`scripts/qa/spike.mjs` + `spike-lib.mjs`** (тест `spike-lib.test.ts`): сборка `SPIKE=1` в `dist-spike` (open) и `dist-spike-closed`; заглушки входов зон `catalog.css` 8,0 и `buy.css` 5,0 КБ br (`.cache/spike/`, страницы берут их через `import.meta.glob`); весовой LCP — AVIF-плейсхолдеры добиты боксом `free` до бюджета (42 КБ на 768w, 150 на 1920w, прочие ширины — по площади); варианты страниц спайков a (`head`, `sazhen`, `inline`) и b (`onest`, `none`, `ss4all`); LH через `h2.mjs` и `lh.mjs` (mobile и desktop × 3, медиана); FOUC (внешний CSS +1,5 с, AVIF +2 с: стиль и геометрия 1Э до и после, CLS); время появления бара при троттлинге LH; `h1-lines`; robots.txt 50 §50.11 до `pages/robots.txt.ts`; тест антиквы (instancer + subset, `qa/shot.mjs` 320–1600). Пригодится спайкам фазы 1 (h — реальная T01 × 5, «T08 реальный»).
- **`lh-summary.lcpMatches`**: селектор-тег засчитывает потомка по `path` LH — у H1-split LCP-узел `h1 > span.main` (t08 desktop был красным); в сводке — `lcpPath`.
- **`known.json`**: ключ `.chips` — `ui.css` → `base.css` (правило переехало в критический CSS, нарушение то же).

**Открытый вопрос к ядру — `[lcp-element]` на T04/T08 mobile.** LCP-узел — Dz `p.disclaimer` (372 × 60, больше H1 в одну строку 24 px), в той же отрисовке, что H1 (FCP = LCP: t04 961, t08 1052 мс). С `lcp: 'h1'` гейт красный на T04, T08 mobile (ожидаемо и на T05, T15, T16; desktop — `h1`). Предложение: значение `lcp: 'hero'` (узел — потомок слота hero, не cookie и не поздний узел выдачи) или `[data-disclaimer]` для mobile. До решения — `templates.json` не трогаю.

- accept 2026-11-03 22:24 · `f293303` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 22:34 · `71f1d81` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-03 22:44 · `d96acc3` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-04 00:51 · `398bd63` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 12:05 · `635d820` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 12:12 · `c68f040` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 12:25 · `b95211c` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 14:15 · `b901c97` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 16:26 · `053a609` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 16:37 · `cec74f2` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 16:39 · `f5988b6` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 16:41 · `f5988b6` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 16:52 · `a72befa` · verify --zone qa: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-26 12:25 · `83ad285` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-11-26 13:16 · `373dd31` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 07:31 · `9ba5839` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 15:41 · `2c8e4c7` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 16:55 · `77dc3b2` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 17:59 · `4aa1244` · verify --zone qa: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 18:47 · `4aa1244` · verify --zone qa: ✅ зелёный (dist-report/verify.md)
