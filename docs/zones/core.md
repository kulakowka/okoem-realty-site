# Зона core

> Каркас Astro, токены, шрифты, слои JS, каркас страницы, UI-компоненты §7.3 Г, маршруты и SEO-основа. Ядро — `docs/spec/SPEC.md` §3, §6, §7; модули 30, 40, 50, 60, 70.
> Пути — от `site/`. Порт зоны — 4401, `astro dev` — 4300 (`DEV_PORT`).

## Фаза 3 · Ревью сайта r1 — правки core (02.12.2026)

Отчёты — `docs/reviews/round-1-{desktop,mobile,seo,perf-a11y,business,functional}.md`; у core 26 находок (P1 — 7, P2 — 19). `git merge main` — `rc-1` (`711f937`), рабочее дерево было чистым. Ящик r3 интегратора — к сведению (SPEC 1.5 внесён, D144/D145 в коде).

### Готовность

accept `0253b52` (02.12, 4 634 с, load 16–45) — ❌ только `e2e` **1 ✗ чужой**: `keyboard.spec` T01 webkit-1440 «фокус виден…» — таймаут 90 с (`scrollIdle`/`keyboard.press`); отдельно воспроизводится и на сборке `rc1` (1:38, тот же таймаут) — методика qa под нагрузкой (письмо). Своё зелёное: `check` 0, `lint`, `lint-styles`, `unit` 4 877 ✓, `zone-guard` ✓, сборка 843 стр., `budget` 0 ошибок, `seo-assert`, `feeds-assert`, `link-graph`, `links` 2 312 / битых 0, `overflow-360`, `layout`, `transfer`, `glyphs`, LH `/karta-sayta/` и `/404.html` 4 из 4; e2e ✓ 2 038. Путь к нему: прогон `83ed3cf` — ✗ `feeds-assert` 10 (город в H1 T05 ≠ имени фида, откатил), ✗ e2e 37 (33 `pages-structure` — `.vh`-знак H1 в innerText, 3 `#napisat` — перенос бара из L2; исправлено/откатано), два unit под нагрузкой (`inp.test`, `plan/css.test` — чужие, отдельно ✓). Точечно по сборке `0253b52`: `pages-structure` + `dialogs` chromium-360/webkit-iphone — 84 ✓. Глазами (Chrome/WebKit, dev 4301): мега 1440 — шапка `rgb(246 244 238)`; чипы T02 390 — 100/99 px Chromium/WebKit, текст по центру; reveal на тёмной — `pine-950`; фокус «Шахматка» 1440 — кольцо внутри пункта; имя ЖК 320 — 2 строки 128 px; альбом 740×360 — «Фильтры» 95×40 справа внизу; «О проекте» 24, «MAX» 44; разряды «11 878 440 ₽» видны.

### По находкам

| № | Ревью | Находка | Итог |
|---|---|---|---|
| 1 | desktop № 8 | разряды U+202F в Onest 0,11 em — «22849820 ₽» слитно | ✅ `fonts.css` (+ `build-fonts.sh`): второе лицо `Onest` и `SS4` того же файла только на `U+202F` — `size-adjust` 182 % / 160 % → ≈ 0,2 em; `ascent/descent-override` ÷ size-adjust — строка не растёт. Разметка, `lib/format`, острова, фиды — без правок (word-spacing к U+202F не применяется) |
| 2 | desktop № 12 | прозрачная шапка — полоса неба над мега-меню | ✅ `.site-header:has([aria-expanded='true'])` — `--color-bg` (`ui.css`) |
| 3, 6 | desktop № 13, mobile **P1-3** | ✓ чипа держит место — текст смещён; WebKit теряет 16 px ширины иконки | ✅ `base.css`: `.chip__check` — `position: absolute` в левом поле, поля чипа с ✓ 26/26, с выбором 36/16 — ширина та же (40 §40.7.1), текст без выбора по центру; `.chip .icon { flex: none }`. Ширина чипа от иконки больше не зависит — WebKit = Chromium |
| 4 | desktop № 21 | светлая подложка кадра reveal на тёмной секции | ✅ `.surface--dark .img` — `pine-950` |
| 5 | mobile **P1-1** | шторки без safe-area снизу | ✅ кит: `.sheet__foot` — `max(12, env(safe-area-inset-bottom))`, без подвала — `.sheet__body:last-child` (< 37.5em; ≥ 37.5em поля 24/20 ≥ 21). `.flt-sheet__foot` — catalog (письмо). На устройстве не проверено: `env()` Playwright не эмулирует |
| 7 | mobile P2-1 | бар над B14 закрывает сводку ошибок | ✅ IO `header.ts` наблюдает и `main lead-form` (B14, `#zayavka`): форма в кадре — `html.cta-in-view` (бар спрятан) |
| 8 | mobile P2-7 | цели DemoBar/футера; крошки в WebKit | ✅ ссылки оговорок — `padding-block: 4px` вместо псевдоэлемента (бокс 24, в плашке 28 — больше 44 не даёт D80); «MAX» — `min-inline-size: 44`; «/» крошек — поля с двух сторон без `gap`. Маски не было нигде, не только в WebKit: lightningcss сворачивал `animation-timeline: --crumbs` в шорткат `animation`, а там timeline — reset-only, и Chrome и WebKit отбрасывали декларацию (`animation-name: none`); postbuild шаг 8 теперь разворачивает и именованные timeline (`--x`), не только `scroll()`/`view()` (+ тест) |
| 9 | mobile P2-10 | альбом 740 × 360: нет CTA и фильтров, CTA меню не прилипает | ✅ `ui.css` `(max-height: 30em) and (width < 64em)`: бар — одна Primary кнопкой 40 в правом нижнем углу («Фильтры» T04, «Забронировать» лота), футер с полем под неё; `#menu` — прокручивается только тело, CTA — в строке шапки слева от ✕ (кнопка 40). Кнопки вьюера — lot (письмо) |
| 10 | seo **P1-1** | город не в title и H1 | ✅ title / ⏸ H1. `CITY` (`lib/seo.ts`: tz Мытищи, sg Истра, oy Апрелевка, sl Одинцово, vl Звенигород) — варианты 2–3 title T03, T04, T05, T07. Сборка open: гео (город или место) в title T03 **5/5**, T04 0/4 → **3/4**, T05 2/17 → **10/17**, T07 0/50 → **6/50** — остальным T07 город не влезает в 53 из-за « · демо»; в prod (60) — 48/50. H1 — **без города**: `.rest` T05 «…, Мытищи» красит `feeds-assert` (имя фида YML = H1 = «{h1} в {Z}», 50 §50.10, 10 ошибок) — откатил; город в H1 T03/T05 — D к 50 §50.8 п. 5 и §50.10 (data — имя фида, qa-gates — правило). `/novostroyki/zapad/` (D68) — к Антону |
| 11 | seo P2-2 | H1 `.main`+`.rest` без знака | ✅ `h1Sep()` (`lib/typograf.ts`): перед прописной «.», перед цифрой и не предлогом «,», с предлога — без знака; `h1Text()` (name, headline JSON-LD) и postbuild 1b (`<span class="vh-sep">` последним в `.main` всех зон, кегль 0: `.vh` absolute блокифицируется, innerText давал «Окоёма» . Новостройки» — e2e `pages-structure` 33 ✗) — одно правило. «Дом с горизонтом. Новостройки…», «… № 118, 72,1 м²…», «Шахматка …, корпус 4». Длинные `.rest` в лид — content/convert (письма) |
| 12 | seo P2-4 | 44 URL без `lastmod` | ⏸ нужен D к D93 (50 §50.11): у гейта `[lastmod]` своя копия правила (qa-gates) — правка одной `published.ts` красит его. Предложение правила — письмо qa-gates |
| 13 | seo P2-5 | одинаковые OG | ⏸ нужен D к D62: карточки — media (`make-og`), `ogFile` — core, копия `[og]` — qa-gates. Письма media, content |
| 14 | seo P2-6 | `#org` без name | ✅ заглушка — `name`, `logo` (`schema/nodes.ts`) |
| 15 | seo P2-7 | `/index.html` 200 | ✅ `hosting()`: `/index.html` → `/`, `^/(?P<p>.+)/index\.html$` → `/:p/` 301 (+ тест). `h2.mjs` их не читает — письмо qa |
| 16 | seo P2-10 | нет посадочных ТХ и пентхаусов | ⏸ решение Антона (D94: presale ВЛ в T16) — письмо data |
| 17 | seo P2-11 | пустой `ImageGallery` | ✅ каркас: `graph('T13', { gallery })` → `image: ImageObject[]` (`contentUrl`, `caption`, `creditText` «ИИ-визуализация»); кадры передаёт страница complex (письмо с кодом) |
| 18 | seo P2-13 | Clean-param без `fbclid`, `utm_id`, `ref` | ✅ `AD_KEYS` |
| 19 | perf-a11y **P1-1** | фокус текущего пункта подменю невидим | ✅ `.subnav__item[aria-current]:focus-visible` — полоса + кольцо одной тенью (< 64em `inset 2px 0`, ≥ 64em `inset 0 -2px`); ≥ 64em лента — `content-box` с полем 7 (`margin: -7px`), кольцо обычных пунктов не режется сверху и снизу |
| 20 | perf-a11y **P1-2** | CLS подмены шрифта до 0,115 | ✅ фолбэки пересчитаны по кириллице сайта: Onest/Arial 102,9 → **101,5 %** (400) + лицо **104 %** для 500–600, Georgia 90,4 → **93,4 %**, Times 98,8 → **102,8 %**, Noto Serif 83,3 → **86,1 %**; ascent/descent — ÷ size-adjust. Подбор: ширины текста 12 эталонов (fontkit), сдвиги строк 1Э (шрифты заблокированы против загруженных) и CLS загрузки под троттлингом ревью (1,6 Мбит/с, RTT 150, CPU × 4, Chrome, 11 случаев): rc-1 → правка **Σ 0,404 → 0,194**, `/kvartiry/2-komnatnye/` 412 **0,093 → 0,005**, `/kvartiry/` 0,066 → 0,004, лот k4-118 0,039 → 0,002, T07 0,021 → 0,001; максимум — ТЗ `kvartiry/2-komnatnye` 1440 0,049 (< 0,1): «↗» оговорки нет в Arial — глиф из символьного шрифта шире, строка переносится иначе. Замер в `verify` — qa (письмо). Preload SS4 на mobile не добавлял (LCP-бюджет T03/T08, ревью complex final perf) |
| 21 | perf-a11y п. 4 | цели < 24 | ✅ = № 8: «О проекте» 24, `.ftr__links a` — `padding-block: 2px` (24) |
| 22 | perf-a11y п. 5 | `tab-set` теряет первую стрелку | ✅ L1 (`boot.ts`) кладёт последнюю клавишу на остров (`el.k`, +12 Б br), `<tab-set>` при подключении выполняет её (`key()`), если фокус ещё на вкладке |
| 23 | perf-a11y п. 6 | бар до `main` в порядке Tab; фокус меню на скрытом h2 | ✅ `#menu` — `autofocus` на «Закрыть». ⏸ порядок Tab бара: перенос `nav.mobile-bar` в конец `<body>` из L2 откатил — перестановка после загрузки меняла индексы `firstReachable` (`reach.mjs` в `main`, `nth(i)`): e2e `dialogs` webkit-iphone `#napisat` × 3 брали футер, а проверяли кнопку бара. Вернуть после qa `2c8e4c7` в `main` (ждёт `motion-ready`) или SSR-порядком (бар после `<footer>`, спайк a) — D |
| 24 | perf-a11y п. 7 | имя ЖК в подменю — многоточие | ✅ < 64em имя — до 2 строк 14/16 (`-webkit-line-clamp`), поля полосы −12, «{Раздел} ▾» — поля 4: на 320 имени 128 px вместо 96 |
| 25 | business **P1-1** | эпоха 01.11 в декабре | ✅ страж деплоя `scripts/seo/epoch.mjs --deploy` (в `deploy-demo.sh` open): эпоха ≤ 7 дней от сегодня (МСК) и ни один старт presale на эпохе не наступил — иначе ✗ с командой re-anchor (`--write {сегодня} --apply`, `seo-lock --write`, коммит). Сейчас: ✗ (эпоха 31 день, старт ВЛ 14.11 прошёл) — перед деплоем re-anchor. Тексты `/o-proekte/` (content) и бейдж `/partneram/` (convert) — письма. Демо после re-anchor живёт до старта ВЛ (+13 дней) — повторный деплой |
| 26 | functional **P1-2** | `#lead`/`#napisat` без `pushState` | ✅ у convert (`forms/frame.ts`, их письмо 02.12 — общий механизм не дублирую); у core — `#menu` (`frame/menu-history.ts`): запись `{sheet: 'menu'}` кадром после клика, «назад» закрывает меню, если текущая запись уже не меню; ✕/Esc/фон — `back()`, только если мы на записи меню; `#lead` поверх меню — своя запись convert |

### Бюджеты

Сборка зоны (open, 843 стр.) против `rc1`, br 11: **инлайн-CSS** T01 `/` 8 921 → **8 864** (−57), шахматка T09k К4 8 964 → **8 924** (−40), T03 ТЗ 8 573 → 8 543, лот k4-118 8 416 → 8 356 — запас `dist-ym` (T09 1 Б, T01 13 Б по r3) вырос; лицо U+202F, ✓ чипа, `.vh-sep` — в инлайне, фокус подменю, альбом, мега — после отрисовки (`ui.css`). **L2 frame** 3 106 → **3 297 Б** (+191: `menu-history`, IO формы B14, мега/шапка; доля core ≈ 2,49 КБ ≤ 2,6), **L1** +22 Б (клавиша вкладок на остров). `budget` — 0 ошибок (предупреждения `[html]` T03/T08 > 28–30 КБ — как в rc-1).

### Входящие (ревью r1, 02.12)

- **convert:** «назад» `#lead`/`#napisat` — у них, у core `#menu` (ответ письмом). **buy:** description T18 `ipoteka` — «программы банка-партнёра … заявка через ипотечный отдел» (`lib/seo.ts`). **qa:** `[control-fit]` чипов WebKit — закрыто № 3/6. **media:** кадры T13 8–14 — для `ImageGallery` (№ 17). **complex п. 4** (`heroHome` 1440w): не делал — LH 100, +2 кандидата в srcset/preload T01. **data:** `zones.json` `$generated` — файл qa (переслано); тексты 10 и 90 — в патч SPEC.
- **Ждут D (SPEC, не код core):** catalog — Dz Г короткой формой на выдаче (70 §70.3.3) и `replaceState` фильтра = посадочной (50 §50.3); business P2-13 «Рекомендуем» (D91 п. 4); buy — порядок формы показа (D86 п. 3, 80 §80.7); complex — ◀ T01, обложка `vl-pervye-20`, H1 хабов T24 и `/dokumenty/`; plans — 30 §30.14 / D141 (метки в px, номер помещения); data — тексты 10 §10.4–10.21, 90 §90.3.

### Отложено (P2 и чужое — вне квоты раунда)

- **№ 12** `lastmod` у 44 URL — D к D93 (копия правила у `[lastmod]` qa-gates). **№ 13** OG новостей, статей, подборок — D к D62 (media `make-og`, content). **№ 16** посадочные ТХ и пентхаусов с presale ВЛ — решение Антона (D94), data.
- **№ 10** — H1 T03 `.rest` с городом (complex), гео в title T08 (в рекомендации ревью нет), `/novostroyki/zapad/` (D68) — Антону; `CITY` в `lib/seo.ts` = `Project.seo.city` data (`e37c76b`) — после влития data перейти на `z.seo.city`.
- **№ 25** re-anchor эпохи — интегратор перед деплоем (страж `epoch.mjs --deploy` сейчас ✗: 31 день, старт ВЛ 14.11 прошёл). **№ 5** — проверка safe-area на iPhone (Playwright `env()` не эмулирует). **№ 20** — замер CLS под троттлингом в `verify` (qa), preload SS4 cyr на mobile (LCP-бюджет).
- perf P2-5 (письмо lot): HTML T08 > 28 КБ — шаблоны диалогов и меню в чанк по намерению, спрайт иконок (core + convert). complex п. 4 — `heroHome` 1440w.

### После правок (02.12, вечер)

- **lot, functional P2-14:** ↗ без `navigator.share` — копия и тост с [ВКонтакте] (`frame/acts.ts`, `83ed3cf`; чанк по клику, L2 не растёт). **catalog:** «Фильтры · {n}» — у Primary `filters` текст без вложенных узлов, правок не нужно (ответ письмом).

### Для SPEC (следующая версия)

30 §30.4.1 — метрики фолбэков (№ 20) и лицо U+202F (№ 1); 30 §30.7.2 / 40 §40.7.1 — ✓ чипа в поле (№ 3); 50 §50.8 п. 1, 5 — город во 2–3 вариантах title T03–T07 (в H1 — вместе с §50.10), знак `h1Sep` в полном H1 (№ 10, 11); 20 §20.23 — в альбоме < 30em Primary бара кнопкой 40, CTA меню в шапке (№ 9); 60 §60.17 — страж эпохи deploy-demo (№ 25); 40 §40.5 M16 — `#menu` с записью истории (№ 26).

### Письма (02.12)

catalog (`.flt-sheet__foot`, T05 H1), lot (вьюер в альбоме), complex (`gallery` T13, H1 T03), content (`/o-proekte/`, OG), convert (`#menu`, `/partneram/`), media (OG, D62), qa (CLS под троттлингом, `/index.html` в h2, e2e меню и бара, `$generated` от data), qa-gates (lastmod D93), data (`Project.seo.city`, посадочные — к Антону).

## Фаза 2 · Интеграция r2 — красное core (02.12.2026)

Отчёт — `docs/reviews/integration-r2.md` (пункты core 1–5). `git merge main` — fast-forward на `e8c7e59`, рабочее дерево было чистым. Код — `0a28db9`, `cf8802c`. e2e по сборке зоны: `dates.spec` «карта сайта» — тело ✓ (остался ✗ «в `<template>`» — complex); мега-меню `keyboard` 1024/1440 и 1024×700, 1180×740, `a11y`, `motion` — 8 ✓ (chromium-1440, webkit-1440); `dialogs` + `layers` webkit-iphone и chromium-1440 — 151 ✓.

### Готовность

accept `cf8802c` (02.12, 2 199 с) — ❌ только `e2e` 16 ✗, все чужие: buy × 5 (`calc` «семейная, 2 детей» × 3, `a11y` «FamilyCheck: результат» × 2), complex × 1 (`keyboard` T03:vl — кольцо `PlanCard` срезано `ul.zhk-apt__plans`), `dates.spec` × 10 — 8 `[data-after] скрыт` (`div.lead__ctx[hidden]`, методика qa-gates) и 2 «в `<template>`» (мега `ZhkCard menu` — complex `pageDated`). Своё зелёное: `budget` 0 ошибок (L2 frame **3 106 Б br**, core ≈ 2,30 КБ), `check` 0, `unit` 4 849 ✓, `zone-guard` ✓, `contract` ✓, `transfer` ✓, `layout`, `overflow-360`, `links` ✓, LH `/karta-sayta/` и `/404.html` 100 × 4. e2e: ✗ 18 → 16 (минус `dialogs` webkit-iphone × 2), `dates.spec` — 0 строк «без `[data-before]`» вне `<template>`.

### По пунктам r2

| № | Пункт | Итог |
|---|---|---|
| 1 | D по D129 `quiz.css` и D131 (длина T01/T03) | ✅ проект **SPEC 1.5** — D144, D145, D146 (+ пометки v1.5 в D129–D131, §6.7, §1.1). `docs/spec/SPEC.md` в ветке зоны не правим (`zone-guard [own]`: владельца нет) — патч `.builds/core-spec-1.5.patch` (58 строк, `git apply` к `main`), вносит интегратор. **D144:** `quiz.css` — страничный CSS T01, T15, T16 (инлайн complex и catalog), доля convert ≤ 2,25 без квиза; метку `TODO(convert)` снимает catalog. **D145:** `[page-length]` T01, T03 ≤ 18 000 (замеры r2: 17 174 · ТЗ 17 232 · ОЯ 16 987); порог `PAGE_LENGTH` — qa. **D146:** мега-меню чанком L2 по намерению; выехавший бар 200 мс не принимает касание (40 §40.6.4 читать так). Патч проверен `git apply --check` к `main` `e8c7e59` |
| 2 | `budget [frame]` L2 core ≈ 2,62 > 2,6 | ✅ мега-меню — чанк `frame/mega.ts` по намерению (D146). Сборка зоны 07:21: frame **3 414 → 3 094 Б br** (доли sourcemap: core **2 358 Б ≈ 2,30 КБ** ≤ 2,6, `forms/frame.ts` 736 ≤ 0,8; `header.ts` 958 → 610), `mega` 611 Б — только по наведению, фокусу или клику ≥ 64em |
| 3 | `transfer [js-start]` T02, T11, T24, T27 `o-kompanii` 6,2 > 6; T29 14,2 > 14 | ✅ `transfer` по той же сборке (`--no-intent`): T02, T11, T24, T27 `o-kompanii` **6,23 → 5,92** (≤ 6), T29 `izbrannoe` **14,25 → 13,93** (≤ 14), T01 6,36 → 6,05 (≤ 9), T08 free 5,85 → 5,54; на старте — `frame` без `mega` (проба chromium и webkit 1440: наведение → чанк → панель ✓, уход ✓, клик ✓) |
| 4 | `dates.spec` `/karta-sayta/` — «Старт продаж · 14 ноября» без `[data-before]` | ✅ `StageBadge dated` (пара D83: «Старт продаж · {d}» → «Продажи 1-й очереди открыты»; дата — в `<html data-start>` каждой страницы, D138). ✗ «в `<template>`» на `/karta-sayta/`, `/akcii/`, `/akcii/tz-terrasy-5/`, `/404.html` — `ZhkCard menu` в шаблоне меги: complex, `pageDated` → `() => true` (письмо) |
| 5 | `dialogs.spec` webkit-iphone `#napisat` не открывается | ✅ каркас + → **qa** (методика). Не `commandfor` и не ранний клик L1: по трейсу r2 `firstReachable` взял `.ftr__btn` (бар скрыт SSR `cta-in-view` до L2), Playwright докрутил её к низу окна (y 599–643 из 659), в эти же ≈ 100 мс пришёл L2, IO снял `cta-in-view`, бар выехал, и тап (102, 621) попал в «Звонок» `tel:` (кадр screencast). `dialog-fallback` был загружен до клика (777 221 < 777 525 мс). **Каркас:** L2 `header.ts` — бар, выехавший по IO ◀, первые 200 мс не принимает касание (`pointer-events: none`, короче выезда `--dur-3`): тап — тому, что было под пальцем. Проба гонки (кнопка футера у нижнего края → тап через 30 · 120 · 250 мс, webkit-iphone и chromium-412): до — «Звонок» 5 из 6, после — `#napisat` — 3 из 6 (30 мс оба движка, 120 мс chromium; дальше — вне окна); accept `cf8802c`: оба теста `#napisat` ✓, 20/20 `--repeat-each 5`. qa — ждать frame перед выбором цели (письмо) |

### Мега-меню чанком (D146)

`frame/header.ts` держит только шлюз (и окно 200 мс бара, п. 5); общее L2 — `frame/env.ts` (`root`, `reduce` — один `matchMedia` вместо трёх, −27 Б br): `pointerover`/`focusin` шапки при `(width >= 64em)` или клик по `button[aria-controls^="mega-"]` → `import('./mega')` → `initMega(header)` (клон `<template id="tpl-mega-*">`, hover-intent 150/300, Esc, фокус, касание вне шапки, прокрутка > ½ окна) → переключатель группы. Клик до чанка не теряется (делегирован, чанк — потом `toggle`); наведение раньше чанка — по `:hover` кнопки. < 64em и без ввода чанка нет. Оценка rolldown (та же склейка, br q11): frame **3 450 → 3 120 Б**, `mega` 611 Б по намерению.

### Письма (02.12)

qa (`#napisat` — гонка бара, `PAGE_LENGTH` по D145, мега чанком), catalog (D144 — снять `TODO(convert)` в `catalog/critical/quiz.css`), convert (D144, `#napisat` — не формы), complex (D145, `pageDated`, `.zhk-b14`).

## Фаза 2 · Интеграция r1 — красное core и SPEC 1.4 (26.11.2026)

Отчёт сортировки — `docs/reviews/integration-r1.md` (пункты core 1–9), ящик `inbox/core.md` 25–26.11. `git merge main` — fast-forward на `fbe144c` (без конфликтов, `$generated` не трогали). Код — `84ea955`, тег `contracts-v1.1`.

### Готовность

accept 26.11 12:26 и 12:53 — ❌ (`budget [boot-inline]` × 843, `[frame]` L2 core 2,69 > 2,6) → `43779e7` вернул L1 и L2 в бюджет; итог — в полном прогоне интеграции r2 (`docs/reviews/integration-r2.md`) и разделе «Интеграция r2» выше.

### По пунктам r1

| № | Пункт | Итог |
|---|---|---|
| 1 | e2e H1 T27 (`o-kompanii`, `o-proekte`, `vladelcam`, `faq`), T28 ≠ `meta().h1` × 10 | ✅ `pageCtx(path)` для T27/T28 читает frontmatter `pages/{id}.md` (`pageEntry()`, как у T22/T23a): `meta(t, {path})` без `entry` даёт тот же H1 (`.main` «О компании «Окоём»» + `.rest`), title и description, что страница content. Токены — `{{d}}` и `{company.<поле>}`; иной — ошибка сборки. Тест `seo.test` |
| 2 | e2e кольцо `.tabs__tab` срезано `div.tabs__list` × 3 (D143) | ✅ лента — `padding: 6px`, `margin: −6px −6px −5px`, линия под вкладками — фоном на месте рамки (forced-colors — рамкой) |
| 3 | axe `label-content-name-mismatch` T29 × 3 | ✅ ♡ и ⇄ шапки — имя скрытым текстом `.vh` вместо `aria-label` (число счётчика входит в имя); ♡ бара — видимая подпись «Избранное» (D134 п. 13), счётчик — значком |
| 4 | e2e `layers` — бар не возвращается после blur × 3 | → qa (методика): замер на сборке core, 360 × 640 `/zapis-na-prosmotr/` — фокус в поле (y 56), blur и `scrollBy(200)` → кнопка формы `[data-hero-cta]` (◀) в окне целиком (402–458 из 640) → `html.cta-in-view` → бар скрыт по D88 (40 §40.6.4), `:has(:focus)` снят верно. Тесту — страница без ◀ рядом с полем или ◀ вне окна (письмо qa) |
| 5 | `pageerror` «Transition was aborted… Viewport size changed» × 2 | ✅ L0: `pagereveal`/`pageswap` → `viewTransition.ready/finished.catch()` — прерванный переход M8 (смена окна: клавиатура, поворот, переполнение `.ad-body` buy на 412) не ошибка страницы |
| 6 | `budget` △ HTML/DOM, D130 | DOM ✅ (12 △ → 0): T01 1 497 → 1 377, T03 ТЗ 1 481 → 1 380, ОЯ 1 354 (≤ 1 400). HTML △ 687 → 654: T01 30,3 из 30, T03 ТЗ 30,2, ВЛ 30,1, T08 × 648 (28,1–29,6 из 28), T08t × 3 (28,5–28,8) — `<template>` меги br HTML почти не уменьшает (−0,9 КБ у T01); дальше — D по норме HTML с боевыми блоками соседей (просьбы complex и lot 25.11) |
| 7 | SPEC 1.4 | см. ниже |
| 8 | Ящик 25.11 | см. ниже |
| 9 | 11 меток `TODO(core)` | `contracts.ts:166` — снята (текст комментария); 10 — в файлах зон, контракт для снятия готов (письма в ящиках), сами метки снимают владельцы |

### SPEC 1.4 (D126–D143)

| D | Сделано |
|---|---|
| D126 | L1: `pointerover` в событиях намерения; клик по радио, флажку и `label` в неопределённом острове — без `preventDefault`, только `up()`; крошки к концу — во втором кадре (без синхронного чтения раскладки); ранний клик `[data-act]` до L2 — гасится и повторяется после frame (ящик catalog, convert 26.11); тост событием `toast` (L2 слушает, L1 повторяет до L2) |
| D129 | `.surface--dark` — `--color-text-2: var(--night-muted)` (`build-tokens.mjs`, forced-colors — `CanvasText`); кит (диалоги, шторки, тост, поля, `kit/*.css`) — `@layer components.kit`; база инлайна ≤ 6 450 (тест; `text-wrap-style` кнопки, forced-colors вкладок, «Фильтры» без JS — в `site.css`) |
| D130 | мега-меню — `<template id="tpl-mega-{группа}">` за кнопкой, клон в `initHeader()` по первому `pointerenter`/`focusin` шапки или клику; без JS — ссылка `.hdr__item--nojs` на обзорную группы |
| D133 | токен `--fs-h1-text` 32→56 (`--lh-h1-text` 1,12; `tokens.json`, `contrast` сверяет по `fs`); `.page--ui h1 .rest` — `--fs-lead`; H3 — 500 |
| D134 | п. 1 (бар presale) — было; п. 2 — почта в `#menu` строкой с адресом (иконка `mail` — у media); п. 3 — H1 T25; п. 5 — `quartersText()`, description T03, T04, T09, T10 «Ввод — II и IV кв. 2027»; п. 13 — «Избранное» у ♡ бара |
| D135 | `tp()`: U+00A0 после «корпус», «секция», «этаж», «блок», «кв.», «эт.»; после запятой перед числом — нет; номера документов — обычный дефис, `nowrapCodes()`/`DOC_CODE` в `lib/typograf.ts`, `<Disclaimer>` и postbuild (текст `<body>`) — `span.nowrap`. Даты: {x:text} — `dateLegal()` («… года»), llms.txt — тоже; `dateText()` = `{asOf}` меты 50 §50.7 без «года». ◐ Буквально «`dateText()` с «года»» — отложено: пробный прогон дал 27 ✗ unit в 11 файлах пяти зон и «года года» в текстах (у data, buy, content, complex, lot после `dateText()` — ручное « года»); зоны переходят на `dateLegal()` (письма), затем одна строка в `format.ts` |
| D136 | `published()` снимает строку `landings.json` ниже порога D94 на эпохе сборки (`landingMin()`) |
| D138 | `contracts-v1.1`: `Disclaimer {queues, lines, variant 'line', offer → offerDisclosure()}` (неизвестный id — ошибка), `DisclosureLine.href`, `ImgProps.altSuffix` (+ `<Img altSuffix>`), `LotCardProps.priority`, `PlanCardProps.priority` (`CardPriority`), `ZhkCardProps.cols`, `HorizonMeterProps.reveal`, `IslandSpec.media` (`chess-grid`, `hero-video`), `DataKind`; `Base` — `salesStarts() ∪ chipStarts()` в `dates.start`, `offerEnds()` в `dates.end` на каждой странице; подвал и `#menu` — пара D83 у старта ВЛ |
| D139 | п. 1 `N1` с двумя знаками; п. 8 `<Disclaimer variant="line">`; п. 10 `lot_view` — L2 `frame/goal.ts`; п. 12 `/plans/**` — `max-age=86400, stale-while-revalidate=604800` |
| D142 | `render()` уже прижимает ширины (`clampWidths`); `.fx-*` — ждёт префикс `fx` в `zones.json` (qa), пока `.img--fx-*` |
| D143 | `HorizonMeter` в forced-colors; `text-wrap-style: balance` у `.btn`; кольцо вкладок; `btn--tertiary` 48 — было; `.btn--s::before` −5/−1 — зона 48 и с рамкой (ящик lot 26.11); `footer.ftr` `content-visibility: auto` (1 800 / 640) |

### Ящик 25–26.11

- **catalog final spec:** «Фильтры» в баре без JS — скрыта (`html:not(.js)`); description T26 — только `sale`/`built` (522 машино-места, 328 кладовых). **complex final spec:** T13 — рубрики по кадрам (`galleryKinds()`), у СГ без «холлов». **catalog 26.11:** ранний ♡ ⇄ — L1. **lot 26.11:** `.btn--s`. **complex 26.11:** `--color-text-2`. **data 26.11:** `dateLegal()` прежний — «года года» нет. **media 26.11:** вордмарк парсится регэкспом без split — ок.
- **Ждут D ядра (не код core):** D131 — нормы длины T01/T03 по боевым блокам (complex: T01 17 816, ТЗ 17 874, ОЯ 17 629, ВЛ 16 710); HTML T08/T08t ≈ 31 КБ (lot), T01 31,2 > 30 (шаблон меги в HTML не уменьшает байты br — `budget` считает `<template>`); якорь «Похожие планировки ↓» T07 `soldout` в §7.3 Д; D129 `quiz.css` (convert, complex); B13 сданных ЖК (lot, content); D137 п. 5 (data); буквы 30 §30.16.3, 90 §90.15.3 (media).

### Письма зонам (26.11)

catalog, lot, complex, content, buy, data, convert, qa, qa-gates, media — что снимать после влития `zone/core` (метки `TODO(core)`, «года года», селекторы строк Dz, обёртки `--color-text-2`, `fx`, `mail`, `[price-sync]`).

## Фаза 1 · ревью r3 (запуск 10.11) — правки (10.11.2026)

Отчёты — `docs/reviews/zone-core-r3-{spec,design,perf}.md` (10.11). Сначала `git merge main` (`c67c048`: синк data, без конфликтов), код — `2169c7c`; второй `git merge main` (`60e3e90`: синк qa, media, qa-gates — без конфликтов) и `galleryFrames()` по `same-as.json` media — `f342e01`.

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (385 файлов) |
| `vitest run` | ✅ 3 343 из 3 356 (13 skip), 98 файлов; новые — `seo` +2 (T09k «Сдача» по корпусу ТЗ К4 и ОЯ К5, T20 машино-места), `published` +1 (строка без лотов снимается; «посадочные» — строки файла с лотами на эпохе), `postbuild` +2 (`hero.css` не у лотов с `hdr__cta--fixed`; `chips.css`, `cookie.css`, `styles/<зона>/opt/<класс>.css` по классу), `critical/base.test.ts` — предел 6 450, отклик и CSS по месту не в базе, прогноз T08 (после влития lot) |
| `zone-guard core` | ✅ чисто (94 файла) |
| Сборка зоны | ✅ 3 страницы. Инлайн-CSS: база **6 377** Б br (r3: 6 814, −437), `/` 6 438 (−471), 404 6 973 (−434), карта 7 170 (−315) · `site.css` сборки 5 598 (+236: отклик из базы, переходы чипа, футер ≥ 64em, #menu в альбоме) · L1 1 191 из 1 229 · frame **2 612** из 2 662 (+15: мега на iPad минус упрощения шапки) · каркас audit 405 · DOM карты 932 (+5 `<h4>`) |
| `[motion-css]` (verify qa `--only motion` по `.builds/core`) | ✅ 0 ошибок; 2 предупреждения «исправлено — снять из known.json» (visibility шапки и бара) |
| accept (`f342e01`) | ✅ зелёный (строка внизу), 573 с: unit 3 343 / 3 356, e2e ✓ 145 · ✗ 0, LH 100 × 4 карта (LCP 943, `span.rest`) · 100 × 3 404 (LCP 927, `h1`), TBT 0, CLS 0; overflow-360, transfer, glyphs, budget, html-validate, contract, url-lock ✅; motion — 0 ошибок. Первый прогон (`2169c7c`) остановил `zone.sh`: ветка отстала от `main` по media — второй `git merge main` |
| Глазами (Chrome + WebKit) | футер 1024/1280/1440/1600 (общие вертикали, подписи ::before, без переносов на 1024); карта 390/768/1024/1440 (чипы до края — пятый подглядывает с 377; «Планировки» в ряд с соседями); 404 1440 + forced-colors (стрелки LinkText, без линии); cookie ym 1024/1440/1600/390 — Tab до конца: 0 под карточкой; WebKit iPad Pro 11 альбом — мега закрывается тапом вне шапки и прокруткой 600; DemoBar text-spacing 320/390 — 2 строки, без многоточия; #menu 568×320 — низ не sticky, 390 — почта в колонке |

### По находкам (ревью r3, 10.11)

| № | Находка | Итог |
|---|---|---|
| 1 | P1 cookie ≥ 64em закрывает конец страницы | ✅ `critical/cookie.css`: ≥ 64em, пока `html:not(.consent-set)`, у `.ftr` `padding-block-end: calc(32px + max(--dock-base, 18rem))` (слой components, как у футера). `--dock-base` пишет L2 (274 на 1024–1600), до L2 и без JS — 18rem. Замер ym: Tab по 404 и карте на 1024/1440/1600 — под карточкой 0 (было 3/2/2), на 390 — 0. e2e — у qa (просьба ревью) |
| 2 | P1 description T09k — срок ЖК | ✅ `readyOf()`: «Сдача — {квартал очереди корпуса}» (`buildingView`), у сданного — «Корпус введён в эксплуатацию.». Тест: ТЗ К4 и ОЯ К5 — срок корпуса ≠ сроку ЖК, в description — корпуса. T03, T04, T09, T10 у ЖК из двух очередей — вопрос № 23 |
| 3 | P1 `[motion-css]` × 3 | ✅ маска крошек — `.crumbs::before` (градиент цвета фона, `opacity` от `scroll-timeline: --crumbs` ленты через `timeline-scope`; без поддержки и без прокрутки — `opacity: 0`); `@property --crumbs-fade` и кадры по нему сняты. Шапка, подменю и бар: `visibility 0s linear var(--vis-out, 0s)` — задержку `--dur-3` ставит спрятанное состояние (layout.css), появление — сразу. verify motion — 0 |
| 4 | P2 summary «Планировки» на карте ≥ 37.5em | ✅ `<h4 class="site-map__label">` вне `<summary>` (как у соседних колонок); summary «Планировки» — только < 37.5em (h4 там — для читалки, визуально скрыт); шире, при `::details-content`, summary `display: none`, ссылки раскрыты. Без `::details-content` (Chrome < 131, Safari < 18.4) — везде `<details>` |
| 5 | P2 URL руками | ✅ `llmsTxt` — `url.kvartiry()`, `url.kakKupit()`, `url.akcii()`, `url.company('o-kompanii' \| 'kontakty' \| 'faq' \| 'o-proekte')`; 404 «Главная» и логотипы шапки и футера — `url.home()` |
| 6 | P2 `published.test` после re-anchor ≥ 2028-03-16 | ✅ одно правило гейта — `landingLots(r)` (T05, T05t, T16) в `published.ts`; тест ждёт строки `landings.json` с лотами на эпохе тестов + отдельно «строка без лотов не публикуется» |
| 7 | P2 входящие после r2 | ✅ ответы — «Входящие» ниже и в ящиках зон |
| 8 | P2 ждут D (№ 11, № 1, № 2, № 7) | ✗ без изменений: ждут D (вопросы ниже) |
| 9 | P1 мега на iPad | ✅ `initMega`: пары кнопка → панель, открытая — `cur`; `pointerdown` (capture, passive) вне шапки и прокрутка дальше ½ окна от точки открытия → `closeAll()`. WebKit iPad Pro 11 альбом: тап вне — `false`, прокрутка 600 — `false`, 200 — открыта. e2e — у qa |
| 10 | P1 forced-colors шапки над фото-hero | ✅ `critical/hero.css`: `@media (forced-colors: active) { html:not(.hero-passed) .site-header--over { background: Canvas; border-block-end-color: CanvasText } }` (+≈ 25 Б br только страницам с фото-hero). Глазами на T01/T03 — после синка (hero в сборке core нет) |
| 11 | P1 футер под cookie ≥ 64em | ✅ = п. 1 |
| 12 | P2 `<details>` футера ≥ 64em закрыты при видимых ссылках | ✅ без JS (L2 у предела): при `::details-content` summary `display: none` (ни Tab-остановки, ни «свёрнуто»), подпись колонки — `aria-label` группы `<details>` через `::before { content: attr(aria-label) / '' }` (как подписи мега-меню); узлов каркаса +0. Без `::details-content` — подписи-summary нажимаются (раньше были `pointer-events: none` и колонки пустые в Safari < 18.4) |
| 13 | P2 футер 64–99.99em — разные вертикали | ✅ одни треки `--ftr-cols` (1 · 1.3 · 1 · .7) у строки «Связи» и колонок: x 40 · 282 · 589 · 831 на 1024 — совпадают (сдвиг 0, было до 88); «Коммерческая недвижимость» на 1024 — в строку |
| 14 | P2 «Планировки» на карте ниже на 8 px | ✅ = п. 4: подпись — тот же `.site-map__label`, первая ссылка вровень с соседними |
| 15 | P2 DemoBar и text-spacing | ✅ `min-block-size: var(--demo-h)`, без `nowrap`/многоточия: при text-spacing текст переносится (320 — 60 px, 390 — 65 px), «О проекте» не рвётся; без text-spacing — 28, одна строка |
| 16 | P2 стрелки 404 в forced-colors | ✅ `@media (forced-colors: active) { .site-dest__item .icon { color: LinkText } }` (404 1440 — видны) |
| 17 | P2 чипы-якоря карты не подглядывают | ✅ лента до краёв окна: `.site-map__jump` `margin-inline: −page-margin`, у `.chips` поля страницы внутри (`padding-inline`, `scroll-padding-inline`); 390: пятый чип с x 377 при окне 390 |
| 18 | P2 #menu: почта не в колонке | ✅ `.menu__channels a:not(:has(.icon))` — `padding-inline-start: calc(24px + 12px)`: текст MAX, ВК и почты с x 56 |
| 19 | P2 ✓ чипа меняет ширину | ✅ `.chip__check { opacity: 0; scale: .6 }` → 1 при `:checked` (база), переходы подложки, цвета, рамки и ✓ — `--dur-1` в `no-preference` (ui.css, 40 §40.7.1) |
| 20 | P2 #menu в альбоме | ✅ `@media (max-height: 30em)`: диалог прокручивается целиком, низ с CTA — в потоке, шапка с ✕ — sticky; 568×320: под пункты 264 px (было 183) |
| 21 | P2 404 вне системы | ✅ вертикальной линии у «Офиса продаж» нет (отделяет поле, 30 §30.1 п. 1); ≥ 64em стрелка — у имени раздела (сетка `auto 1fr`). H1 — решение зоны (ниже): шаг шкалы `--fs-h2`, LCP-узел D113 |
| 22 | P2 бейдж стадии на карте `s` | ✅ размер по умолчанию (m, 24) — как в меге и футере |
| 23 | P1 инлайн T08 после склейки | ✅ (а) база −437 Б: cookie — по месту (`critical/cookie.css` при `<cookie-banner>`, только `PUBLIC_YM_ID`), лента `.chips` — по месту (`critical/chips.css`), отклик (hover, `:active`, `aria-expanded`, `.is-hidden`) — в `site.css` теми же слоями; `hero.css` не у лотов с `hdr__cta--fixed` (−46 у T07/T08/T08t — в прогнозе ревью его не было, после синка он бы добавился). Прогноз по методу ревью (база + lot.css + plan.css + калибровка): ≈ 8 840–8 885 демо, ≈ 9 050–9 090 прод. (б) тест прогноза в `critical/base.test.ts` (≤ 9 116, с cookie ≤ 9 216; пропуск до влития lot). (в) квоты — вопрос № 24. `cta-in-view` в `hero.css` не переношу: на T08 (◀ в слоте, профиль lot) его ставит L2 — правило нужно лоту |
| 24 | P2 L2 после склейки | ◐ convert: Метрику зовёт `cookie-banner` после синка `lib/metrika.ts` (ответ в их ящике, −≈ 93 Б доли форм); доля core 2 612 (+15 к r3: закрытие меги на iPad +≈ 55, минус `NaN`-ветка шапки, пары кнопка → панель, `ariaExpanded`, регэксп команд) — до 2 560 без потери функций не дошёл; квота форм — № 24 |
| 25 | P2 `catalog.css`/`buy.css` после `site.css` | ✅ `Base`: `<link rel="preload" as="style">` в `<head>` для каждого `<link rel="stylesheet">` слотов hero и контента. Проверка `cssq.mjs` — на сборках catalog/content после синка |
| 26 | P2 склейка `site.css` 97,7 % | ◐ CSS по месту открыт для зон: `styles/<зона>/opt/<класс>.css` по классу в разметке (просьба content: `.prose__table` −≈ 220). Доля core +236 (5 598 в сборке): отклик из базы −437 инлайна каждой страницы стоит +151 в кешируемом `site.css`. Прогноз склейки ≈ 12,26 КБ (99,8 %) до переноса таблиц content → ≈ 12,04. Квоты по зонам — № 24; предупреждение > 95 % — просьба qa (`budget.mjs` у них) |
| 27 | P2 M2 в горизонтальных рядах | ✅ третий IO `motion.ts` — `scrollMargin: '0px 100%'` (запас у промежуточных лент, Chrome ≥ 120) |
| 28 | P2 L1 96,7 % | ✗ ждёт D № 20 (предложение ниже: перенос внутри каркаса 6,0 — квота cookie 0,85 → 0,75, `BOOT_MAX` 1,3). L1 1 191 — hash `<details>` остаётся в L1 |

### Входящие (ответы, ревью r3 10.11)

- **lot r1 spec (T09k):** ✅ п. 2. Ранний тап шахматки — № 10. **lot r1 perf:** инлайн T08 ✅ п. 23 (ответ и квоты — в их ящике); `catalog.css` 8,8 > 8 КБ, HTML T07 25 → 28, `PlanCardProps.priority?` (contracts-v1.N) — № 33. **lot r1 design:** `intent` по наведению (`genplan-map`) — № 26; «0 ч солнца» — № 27.
- **complex r2 design:** forced-colors ✅ п. 10; presale-карточка, Dz T02 — № 31. **complex r2 perf:** M2 в рядах ✅ п. 27. **complex r2 spec:** срок ЖК из двух очередей — № 23; ратификация отклонений ради длины и две нестыковки букв — № 31.
- **catalog r2 design:** ✓ чипа ✅ п. 19; порядок SSR T15 и 1Э Д — № 30. **catalog r2 perf:** CSS по очереди ✅ п. 25; D бюджетов — № 22; сдвиг шрифта T15q 0,0087 — у core фолбэки с метриками (`size-adjust`, `ascent-override`) на месте, остаток — текстовые узлы выдачи (зона), порог 0,01 держится. **catalog r2 spec:** `[hyphen]` номера разрешения и печать `.demo-bar` — в ветке core (U+2011 в `tp()` DOC_NUMBER, `@media print`), придут с синком; `N1` с двумя знаками — № 25; L1 по `shown` — снято самой catalog (idle-пробуждение). **catalog (D по островам):** № 22 с их новыми числами.
- **content r2:** `NEWS_LEAD` (`* 0.6`) и `ARTICLE_FRAME` (790 / `66.67vw − 61px`, `[360, 800, 1080, 1320]`) ✅ в `lib/images.ts`; таблицы текстов — CSS по месту `styles/content/opt/prose__table.css` ✅ (механизм; перенос — их); имена юрлиц в `<Disclaimer>` — `tp()` QUOTED_NAME (r2), с синком. **content r2 perf:** `buy.css` ✅ п. 25; бюджет HTML T23a / T27 `faq` — № 32.
- **convert r2:** признак ◀ вне слота — `Base` ищет `data-hero-cta` и в контенте (r2), скрипт зоны можно снимать после синка; три буквы T27/T29 и короткая подпись зала 70 §70.14.6 — № 35; кит `.dlg` — № 21. **convert № 7 (Метрика):** ✅ решение п. 24, в их ящике. **e2e фокус с бара после ✕** (convert r2 п. 6): переход `visibility` бара теперь `0s` с задержкой только при уходе — при закрытии диалога бар видим сразу, `initFocusReturn` ставит фокус на кнопку бара.
- **qa (`motion`):** ✅ п. 3; `known.json` — снимать после синка. **qa-gates r3:** «MAXВКонтакте» — пробел (r2 `35d185b`); «рукописные слова» — № 29.
- **data r3:** B20 «тот же вид», предел цены добора, ДДУ на странице сданного — № 16. **data r4:** ✅ п. 6.
- **buy r3 spec:** T20 «квартиры-участники» у машино-мест ✅ («машино-места по акции»); расхождения 10/20/70 по акциям — № 28. **buy r3 design:** разрывы имён ЖК в футере 1024 — `tp()` QUOTED_NAME + общие треки (п. 13): «Квартиры» 283 px, переносов 0 — с синком.
- **complex r1 п. 5 (`same-as.json`):** ✅ после синка media — `galleryFrames()` без плиты двойника (`f342e01`, тест `chrome-data.test.ts`), ответ в их ящике.
- **media r3:** места «офис» в `--budget` — № 34; `iptc-dist.sh` в postbuild есть в ветке core (шаг 7), в `main` — с синком. **plans r3:** к № 15.

### Вопросы к ядру (новые и открытые)

1–22 — как в r2 (10.11) ниже; открыты все. Дополнения:
- **№ 11 (блокирующий):** без изменений — каркас ym 418 (audit 405), прогноз `/zhk/{tz,oy}/**` 446–447 из 450; мега в `<template>` — −154 узла и −1,1 КБ br HTML.
- **№ 20 (L1):** L1 1 191 из 1 229; очередь — `intent` buy (≈ 35), `query` catalog снят ими. Предложение: внутри каркаса 6,0 — квота `cookie-banner` 0,85 → 0,75 (занято 0,60), `BOOT_MAX` 1,2 → 1,3 (0,55 + 1,3 + 3,4 + 0,75 = 6,0).
- **№ 23 (новый):** срок ввода ЖК из ≥ 2 очередей в hero и паспорте T03, B01, бейдже `zhkStage()`, description T03, T04, T09, T10: «Ввод — II и IV кв. 2027» (как `readyLine()` T24) или «с II кв. 2027»; сейчас — ближайший (первая очередь). T08 и T09k — срок своей очереди (сделано).
- **№ 24 (новый):** квоты инлайна T08 (9 216): база каркаса ≤ 6,45 (+ cookie ≤ 0,25 в проде), `lot/critical/lot.css` ≤ 1,76, `plans/critical/plan.css` ≤ 1,40; квоты склейки `site.css` (12 288) по маржинальному br с допуском ≈ 290: core ≤ 5,65, complex ≤ 3,15, convert ≤ 2,40, content ≤ 1,20 (после таблиц по месту); D107 L2 — доля core 2,6 / формы 0,8 без изменений.
- **№ 25 (новый):** `N1` 50 §50.2 — второй знак после точки в `price` (лимит семейной ипотеки 18,75 → `18.8` пропускает 2 лота дороже D85); грамматика — `lib/query.ts` core, правка — одна строка после буквы.
- **№ 26 (новый):** `genplan-map` по наведению (lot r1 design): `load: ['visible']` (0,42 КБ) или `pointerover` для островов `intent` в L1 при `(hover: hover)` — L1 без № 20 места не имеет.
- **№ 27 (новый):** HorizonMeter line при `sunH < 0,5` — строка 70 («Окна во двор, без прямого солнца в марте» или вид без числа).
- **№ 28 (новый, buy r3 spec):** акции — 10 §10.19 название `vl-pervye-20`, 20 §20.16 строка статуса и действия T20 против 70 §70.6 (в коде — 70 для текстов, 20 для действий).
- **№ 29 (новый, qa-gates):** «рукописные слова» 50 §50.13 / D94 п. 3 — по исходнику (токен = слово, предложение qa-gates) или по отрисованному.
- **№ 30 (новый, catalog r2 design):** T15 без `?` — SSR «по 6 дешёвых из ЖК по кругу» под подписью «Сначала дешевле» (нейтральный пункт или настоящий `price-asc`); что обязано быть в 1Э Д (цена первой плитки).
- **№ 31 (новый, complex):** presale-карточка (две строки «… со старта продаж» — «… в 1-й очереди»), Dz hero T02 одной строкой; ратификация отклонений ради длины на 360 (B03 без {n}, B06 без схемы, блоки 10–12 T03 одной полосой, B21 — кадры не со страницы); «3 из 18» (20 §20.14) против «3 / 12» (30 §30.13.3); «Что за окном» (20 §20.3 против 30 §30.11).
- **№ 32 (новый, content r2 perf):** HTML текстовых шаблонов после влития (Г1 ≈ 27,3 КБ из 25, `/faq/` 25,7) — бюджет T23a / T27 `faq` ≤ 28 (как T08) или квота каркаса.
- **№ 33 (новый, lot r1 perf):** деление CSS-бюджета (`catalog.css` ≈ 8,8 > 8 при `site.css` ≈ 5,4 своей доли), HTML T07 25 → 28 (как T08, D76), `PlanCardProps.priority?` — contracts-v1.N (T06 desktop `[lcp-element]`).
- **№ 34 (новый, media r3):** места «офис» в 90 §90.15.3 — полоса 21:9 (1920w q50 ≤ 150) и 3:2 (540w ≤ 45).
- **№ 35 (новый, convert r2):** `/kontakty/` порядок «Офис → Павильоны → Как добраться» ради LCP, H1 `/spasibo/` — SS4, строка D81 на `/kontakty/` («указаны внизу страницы»), короткая подпись зала 70 §70.14.6 «Записаться в зал».
- **№ 15 (plans r3):** + порядок вариантов номера помещения (круг 18 → выноска 18 → круг 14 → выноска 14 → над дверью → без круга), `LEANS` D77, локация T12 в боксе 21:9, плашка генплана ≥ 920.

### Решения зоны (r3)

- **404, H1 `max(2.25rem, var(--fs-h2))`** (36→56) вместо `--fs-h1-ui` (24→40) `.page--ui`: H1 — LCP-узел (D113); на шкале `--fs-h1-ui` лид «Возможно, квартиру уже продали.» 18–22 px по площади обгоняет H1 на 360–412. Шаг шкалы, не своё значение.
- **CSS по месту** (postbuild 2b) — общий механизм: каркас — `components/layout/critical/*.css` по признаку разметки, зоны — `styles/<зона>/opt/<класс>.css` по классу; в `astro dev` — плагин `okoem:opt-css`.
- **Отклик каркаса** (hover, `:active`, `aria-expanded`, `.is-hidden`) — в `site.css`, в прежних слоях `base`/`layout`: до прихода `site.css` навести и открыть нечего, а в инлайне он стоил каждой странице ≈ 160 Б br.

### Заглушки и TODO

- `frame/actions.ts`: `fav.v1`/`cmp.v1` → `lib/storage.ts` convert после синка; `cookie-banner` → `import('~/lib/metrika')` после синка convert.
- `IMG.newsTile` — пресеты ленты у content (media `ZONE_PRESETS`: `newsTile`, `newsLead` — content); копия core — значения content.

### Как запускать (ревью r3, 10.11)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH; cd .wt/core/site
npx astro check && npx vitest run && node scripts/zone-guard.mjs core
bash ../../.builds/slot.sh bash scripts/qa/zone.sh build core   # из .wt/core: site/scripts/qa/zone.sh
bash ../../.builds/slot.sh bash scripts/qa/zone.sh accept core
# cookie: OUT_DIR=<tmp> PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 PUBLIC_YM_ID=test npm run build
# motion (из .wt/qa/site): OKOEM_ROOT=../.. node scripts/verify.mjs --dist ../../../.builds/core --mode open --zone core --only motion
```

## Фаза 1 · ревью r2 (запуск 10.11) — правки (10.11.2026)

Отчёты — `docs/reviews/zone-core-r2-{spec,design,perf}.md` (10.11). Сначала `git merge main` (`4e1c1b5`, 33 коммита qa, qa-gates, plans — без конфликтов), код — `56aa9b0`, тест базы к владельцу — `c6c2b65`, пробел между каналами футера (`lint-content`) — `35d185b`, правки по e2e accept и новым входящим — `153b704`.

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (371 файл) |
| `vitest run` | ✅ 3 079 из 3 081 (2 skip), 90 файлов; новые — `cta.test.ts` 3 (T01 — ◇), `bar` +2 (шаблон viewing по `need`), `acts.test.ts` 6 (разметка T08, карточка, превью ячейки, генплан/локация/чужой ЖК, `l`, имена = ZHK), `epoch.test.ts` +2 (на данных: `published()` на 2027-11-01 без `sdacha-2027`; 301 `sdacha-2027` → `/kvartiry/`), `typograf` +2 («ч.», «гл.», «п. п.»), `postbuild` +3 (CSS по месту), `critical/base.test.ts` 2 (предел базы 6 900 Б) |
| `zone-guard core` | ✅ чисто (90 файлов) |
| Сборка зоны | ✅ 3 страницы. L1 **1 188** Б br из 1 229 (+75: клон `#menu` по pointerdown, `<details id>` по hash) · frame **2 596** из 2 662 доли core (+222: ступени шапки, cookie в `--dock-base`, состояние в памяти) · `acts` 912 (по клику; `l`, `fp`, имена ЖК) · motion 341 · `site.css` **5 349** (+158) · инлайн: база ≈ 6 820 (−57 у страниц без hero; тест), `/` 6 891, 404 7 382, карта 7 465 · каркас audit **405** (было 414), ym **418** (было 429) |
| accept (`153b704`) | ✅ зелёный (строка внизу): unit 3 079 / 3 081 (2 skip), e2e ✓ 128 · ✗ 0, LH 100 × 4 карта (LCP 933, TBT 0, CLS 0) · 100 × 3 404 (LCP 917), overflow-360, transfer, glyphs ✅; красные прогоны до него — тест базы без владельца (`c6c2b65`), «MAXВКонтакте» в `lint-content` (`35d185b`), e2e `#lead` на главной и обрезка кольца (`153b704`) |
| Глазами (Chrome, сборка ym) | футер 360/768/1024/1280/1440 — 1280 без переносов; мега × 3 на 1024×700, 1180×740, 1280×800, 1440×900 — «Проекты» влезает (контент = окно: 580/580, 639/639); 1024 «О компании» — «Стройка →», «Акции →» слева; cookie 320–1440 — кнопки равные (92/112/326); карта 390 — чипы под H1, «Планировки» свёрнуты; шапка 1024/1280/1600 с text-spacing — без переполнения |

### По находкам (ревью r2, 10.11)

| № | Находка | Итог |
|---|---|---|
| 1 | P1 ветка отстала от `main` | ✅ `git merge main` (без конфликтов); accept — внизу |
| 2 | P1 снимок ♡ с лота: `fp = genplan-…` | ✅ `acts.ts` `planOf()`: только `{zhk}-{plan}` по `PLAN_RE` — `/plans/{zhk}-{plan}(-m).svg` карточки или ссылка на свою T07 (на лоте — в крошках); генплан, локация, чужой ЖК — мимо; контейнер — `article, [popover], main` (превью ячейки — свой план). Тест — разметка `k1-14` lot: `fp = tz-4e-86m` |
| 3 | P1 re-anchor без 301, `published()` без гейта на `asOf` | ✅ `published()` снимает строку `landings.json` без лотов на эпохе сборки (T05, T05t, T16); `epoch.mjs` «после» — `published()` на новой эпохе с посадочными из `landingsAt(v)` (data). Тест на данных 2026-11-01 → 2027-11-01: 301 `/kvartiry/sdacha-2027/`; ответ data — в их ящике |
| 4 | P2 `fav.v1` не по 80 §80.12 | ✅ `{id, t, p, l, fp}`: `l` — «Кв. 118, корп. 4 · Тихий затон» (имена ЖК — `ZHK_NAMES`, тест = `ZHK` каркаса); сбой записи — состояние в памяти вкладки + `data-store="0"` (счётчики скрыты, ui.css); снимок — через `write()` и `store:change`. Переход на `fav`/`cmp` из `lib/storage.ts` — после синка convert |
| 5 | P2 типограф: «ч.» | ✅ U+00A0 после «ч.», «Ч.», «гл.» перед числом; заодно перед «п. п.» (70 §70.17); тесты |
| 6 | P2 URL руками, `TODO(content)` | ✅ `url.legalDoc('cookies')`, `url.company('o-proekte')`; метка снята (TODO( в своих файлах — 0) |
| 7 | P2 переходящие (llms, presale, lastmod «ЖК») | ✗ ждут D: вопросы № 1, № 2; толкование «ЖК» = T03 (T06, T09, T10, T12–T14 без lastmod) — добавлено к № 7 |
| 8 | P1 фокус под cookie | ✅ `syncDock()`: `--dock-base` = max(бар без `cta-in-view`, от верха `.cookie` до низа окна; ≥ 64em — карточка с отступом); `ResizeObserver` и на cookie (согласие, «Настройки cookie»). 404 360/390: Tab по hero — под cookie 0, `--dock-base` 57; тост — над cookie |
| 9 | P2 мега «Проекты» на планшете в альбоме | ✅ `max-block-size: calc(100dvh − header − demo)`; 64–79.99em — кадр 16:9, поля 24, ряды 20: 1180×740 — 639/639, 1024×700 — 580/580 (без прокрутки) |
| 10 | P2 мега 64–79.99em: подписи и группы | ✅ в «В жилом комплексе» — «ЖК «…»» (полная — `aria-label`, футер, `#menu`; `NavLink.short`); «Акции →», «Стройка →» — строками слева под обзорной (`li` −2 узла). На 1024 в 2 строки — 1 из 12 («…под семейную ипотеку») |
| 11 | P2 шапка и text-spacing | ✅ `header.ts`: `ResizeObserver` на ряд и пункты, `scrollWidth > clientWidth` → `.is-fit-1…4` (хвост CTA → «Написать» → «Акции»/«Стройка» в «О компании» → номер — иконкой ☎). С 1,5/.12em/.16em: 1024 1032 → 944/944, 1280 и 1600 — без переполнения. `[header-fit]` с text-spacing — qa |
| 12 | P2 forced-colors в футере | ✅ `.ftr a:not(.btn) { color: LinkText }` в `forced-colors` |
| 13 | P2 вкладки уже 48 | ✅ `.tabs__tab { min-inline-size: 48; text-align: center }` |
| 14 | P2 «Подробнее» в cookie, hover номера | ✅ зона ±4 px псевдоэлементом (65 × 24); номер ≥ 64em — подчёркивание 2 px по hover, как пункты меню (ui.css — не в критическом) |
| 15 | P2 футер 80–99.99em | ✅ строка «Связи» над 4 колонками — до 100em (как 64–79.99em); ≥ 100em — 5 колонок по самым длинным строкам (1.3 · 1 · 1.15 · .9 · .9): на 1280 и 1600 переносов нет |
| 16 | P2 карта сайта на мобайле | ✅ < 64em — чипы-якоря под H1 (ЖК · Подборки · Покупка · Акции · Компания; «Новости» — когда есть лента), < 37.5em — «Планировки» ЖК в `<details>` (ссылки в DOM; шире — раскрыты, подпись не нажимается): 320 — 9 387 → 7 615 px |
| 17 | P1 `[chrome-dom]` в prod 453–458 | ◐ каркас ym 429 → **418** (−11): cookie без обёртки кнопок (−1), «Настройки cookie» — в последнем пункте ряда (−1, порядок 70 §70.14.5), «Связь» без групп (−2, раскладка сеткой), павильоны — строками одного `<p>` (−3), каналы — `<p>` (−2), «Акции»/«Стройка» мега — без `li` (−2). Прогноз ТЗ/ОЯ: lot 457 → ≈ 446, catalog ≈ 447 (≤ 450). Строки cookie не сливал: блок ≥ 64em одним абзацем обгоняет H1 карты (LCP, D113). Мега в `<template>` — вопрос ядру № 11, **блокирующий** (цифры ниже); `[chrome-dom]` по dist-ym ошибкой — просьба qa |
| 18 | P1 M2 блокирует lazy | ✅ `motion.ts`: кадр `frame` в `.reveal-on` — в третий IO `rootMargin: '1250px 0px'` → `img.loading = 'eager'` (motion 296 → 341 из 819). Ответ complex — в их ящике. Проверка m2 — на сборке complex после синка (в сборке core кадров M2 нет) |
| 19 | P2 `#menu` клон в click | ✅ клон по `pointerdown`/`keydown` на `[commandfor=menu]` (у click — showModal; click без них — клон там же). L1 +≈ 20 Б |
| 20 | P2 `[frame]` без sourcemap | ✅ `vite.build.sourcemap: 'hidden'` при `PUBLIC_SITE_ENV=audit` (в demo/prod — нет); `.map` встроенной L1 postbuild удаляет. `frameShares()` по `.builds/core` — `{core: 2596, forms: 0}` |
| 21 | P2 инлайн T08 99 % | ✅ правила шапки над hero (`site-header--over`, CTA → Primary по `hero-passed`) и `.site-hero` — в `critical/{hero,site-hero}.css`: postbuild (шаг 2b) кладёт их в инлайн только страницам с `[data-hero-cta]`/`.site-header--over` или `class="site-hero"` (`<style>` в .astro запрещён `[no-style]`; `astro dev` — плагин `okoem:opt-css`); без ◀ CTA — `btn--primary` классом. База −57 Б у лотов (T08 ≈ 9 076 из 9 216). Предел базы **6 900 Б** — `critical/base.test.ts` (lightningcss + brotli, расхождение со сборкой 0,4 %) |
| 22 | P2 ♡ / копирование — 2 RTT | ✅ `Promise.all([acts, toast])` (у print — без тоста) |

### Входящие (ответы, ревью r2 10.11)

- **complex r1 perf:** M2 + lazy ✅ (п. 18), меню ✅ (п. 19). **complex r1 (10.11):** `dated` — вариант (б) кладёт даты на каждую страницу (+ правило предохранителя в инлайн всех, у T08 запас 0,1 КБ) — ядру вариант (а), вопрос № 13; `galleryFrames()` и `same-as.json` — после синка media.
- **content:** `<details id>` по hash — в L1 ✅ (1 188 из 1 229); `.site-hero` — по месту, импорт не нужен; `NEWS_TILE` в `IMG` — после синка media. `.rest` H1 текстовых шаблонов — ядру (№ 5 r1 + D113).
- **buy:** `ad.warnFs.s = 24` ✅ (`tokens.json`, `tokens.css`; комбо 360 — 4,92 % и при 24, правило `--write` берёт 24); `ad-area --write` падает на CSP — qa. Крошки — с `2147d41`. `no-preload-helper` и `.then()`: postbuild роняет сборку, если чанк импортирует встроенную L1. D85 высота ≈ 2 400 на 360, колонка 22em ≥ 37.5em, H1 hero «Text» — ядру (№ 14).
- **qa r2 (spec):** `npm run lint` со stylelint и `lint-content --src` — уже в `package.json`.
- **plans:** `genplan.mjs --check` в `prebuild` ✅ (0,7 с). Отклонения (6 ступеней `--plan-k`, круг 18, hover схемы, генплан ТХ `#t{n}`, шрифт файлов) — ядру (№ 15).
- **data r2 (adversary), data r3:** 301 `sdacha-*` ✅, посадочная без лотов снимается в `published()` ✅ — ответ в ящике data; порог 1…count−1 — № 7. **data r2 (10.11):** L17 3,15, `minsToMkad.asOf`, B20, корзины квиза — ядру (№ 16).
- **lot:** снимок ♡ ✅; `chess-grid` — № 10; «корпус / 4» — № 12; `[canonical]`, `[schema-req]`, `[hyphen]`, печать `.demo-bar` — были в ветке, приходят с синком core.
- **media r1:** `IMG.newsTile` — после синка media (правила `--budget` в `main` нет); `~win-4x3` и сетка T13 — ядру (№ 17). **convert:** XMP кропов `G-OFFICE` — `scripts/media/**`, переслано media.
- **qa-gates:** `[forms-no-pii-url]` — правило ваше; толкования 50 §50.10, §50.12, T07 → «T05 типа» — ядру (№ 18).
- **catalog r1 (spec):** `data-carry` — писатель в frame есть с r2 (04.11). **catalog (повтор 10.11):** L1 по `history.state.shown > 24` — нет: L1 1 188 из 1 229, idle-пробуждение `query` закрывает сценарий за ≤ 2 с; бюджет — № 20. Нормы островов, «24 карточки», группировка T05, пара подборок — ядру (№ 22).
- **buy r2 perf (10.11):** `.d.ts` в карте островов — у core карта по тегам, glob нет; `scrollLeft` крошек в L1 — оставлен (с первой отрисовки, 30 §30.7.5; TBT 9 на T18); радио `intent` без `preventDefault` — № 20. **buy r2 spec:** D85 одним решением — № 14.
- **qa r2:** `[sep-lead]` ✅ — U+00A0 перед «·» в метке ИИ и HorizonMeter; `[page-length]` — № 19; `fav.spec` — формат v1 в ветке core уже есть. **qa (accept):** e2e `#lead` на главной — T01 ◇ всегда (80 §80.1: B14 с `viewing`; без B14 — шаблон), `#napisat` в DOM раньше `#lead` (`param-href` брал крестик `#lead`); обрезка кольца в колонках футера — поле 8 снаружи текста (гейт не учитывает `overflow-clip-margin`), `.chips` — `scroll-padding-inline: 8px`. Просьбы к qa — в их ящике.
- **convert r2:** ◀ вне слота hero — Base ищет `data-hero-cta` и в контенте ✅; кит `.dlg` в подслое `components.kit` — № 21. **convert r2 perf:** нормы островов — № 22.
- **content r2 (design):** имена юрлиц в `<Disclaimer>` — `tp()` core уже склеивает («СЗ „Окоём⍽Луг“»), уйдёт с синком.
- **plans r2:** `GenplanFile.structures?` — № 15. **media r2:** `mcd`, `horizon`, OG-линии и раскладка, мастер EXT 3:2, новые места `--budget` — № 17. **data r3 (spec, adversary):** вариант (б) — посадочная без лотов снимается ✅; B20 (вид, предел цены), «Время в пути» 7:30/8:00, `minsToMkad.asOf` в `.strict()` — № 16.

### Вопросы к ядру (новые и открытые)

1–10 — как в r1 (10.11) ниже. Дополнения:
- **№ 7 (D94 × D7):** + толкование lastmod «ЖК» в 50 §50.11 как только T03 (у T06, T09, T10, T12–T14 lastmod нет; так и у копии qa-gates); + посадочная с 1…count−1 лотами на эпохе сборки — `below` или ошибка гейта (0 лотов `published()` уже снимает).
- **№ 11 (блокирующий): мега-меню в `<template>`.** 60 §60.8.1 «в DOM всегда мега-меню» против `[chrome-dom]` ≤ 450: 4 панели — 156 узлов и ≈ 1,1 КБ br HTML на каждой странице. После сжатия r2 каркас ym 418 (ТЗ/ОЯ после склейки ≈ 446–447) — запас 3–4 узла на любую правку каркаса или подменю. Предложение: панели в `<template id="tpl-mega-*">`, клон в `initHeader()` по `pointerenter`/`focusin`/клику на кнопку группы (без JS — кнопки ведут на обзорные страницы; все ссылки панелей есть в футере, `link-graph` путей не теряет): каркас ≈ 262 (ym), HTML −1,1 КБ, T07 лота 107 % → ≈ 103 %.
- **№ 12:** U+00A0 после «корпус», «секция», «этаж», «блок» перед числом (lot: «корпус / 4» в `.rest` H1) — 70 §70.17 этого не требует.
- **№ 13:** `ZhkCardProps.dated?: boolean` (complex) — `contracts-v1.N`; вариант «даты стартов в `Base dates` каждой страницы» стоит инлайн-CSS всем.
- **№ 14 (buy):** D85 — предел высоты ≈ 2 400 на 360 (худшее состояние) или `link`-режим условий < 37.5em; колонка 22em в полосе ≥ 37.5em; H1 hero «Text» — токен `--fs-h1-text` или SS4.
- **№ 15 (plans):** 6 ступеней `--plan-k` (норма — итог 11,8–17,5 px), круг 18, hover схемы этажа, генплан блока ТХ (`/plans/genplan-{zhk}-t{n}.svg`, `#t{n}`), шрифт файлов `/plans/*.svg` (30 против 60 §60.9).
- **№ 16 (data):** 10 §10.6 «L17 3,15», `minsToMkad.asOf` в §7.3 А2 и 10 §10.4.1, 10 §10.28 + потолки, 80 §80.10.2 (фиксированные 50 и 120 против квантиля), D93 «end + 1 закончившейся акции».
- **№ 17 (media):** `~win-4x3` в 90 §90.15.3 или `contain` 21:9 во вьюере 4:3; ряды T13 `[720, 1080, 1440]` и пределы; OG «имя → локация → слоган» у y 430.
- **№ 18 (qa-gates):** «Этажи» строки-планировки YML (50 §50.10), `[must-link]` (50 §50.12), T07 → «T05 типа» (50 §50.12 против 20 §20.9).
- **№ 19 (qa):** `[page-length]` 20 §20.25 п. 11 (T01 14 703 > 11 000, T03 до 15 433, T08 ≈ 8 500 > 8 000 на 360) — компактный футер на мобайле или новая норма.
- **№ 20 (D107, L1):** BOOT_MAX 1,2 КБ — L1 1 188; ждут места отклик радио `intent` (buy, ≈ 35 Б) и пробуждение `query` по `history.state.shown` (catalog, ≈ 45 Б): поднять предел до 1,3 КБ или выбрать.
- **№ 21 (§7.3 В):** кит (`.dlg`, `.sheet`, партиалы `kit/`) — в подслое `components.kit`, чтобы CSS страниц зон выигрывал при равной специфичности (convert r2 design).
- **№ 22:** нормы островов (`lead-form` 3,99 + `send` 3,59, `quiz-flow` 5,1 + `result` 5,9; `form` на T07/T08/T18 9,3 КБ; `lot-filter` граф 16,9, `fav-list` 9,8) — двухступенчатая формула §7.3 Ж; «SSR — 24 карточки (23 лота + `QuizCard`)»; группировка T05 по планировке (20 §20.8.4).

### Заглушки и TODO

- `frame/actions.ts`: ключи и формат `fav.v1`/`cmp.v1` = `lib/storage.ts` convert; после синка convert — импорт `fav`, `cmp`, `onStore`.
- `IMG.newsTile`, `galleryFrames()` + `same-as.json` — после синка media.

### Как запускать (ревью r2, 10.11)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH; cd .wt/core/site
npx astro check && npx vitest run && node scripts/zone-guard.mjs core
bash ../../.builds/slot.sh bash scripts/qa/zone.sh build core   # из .wt/core: site/scripts/qa/zone.sh
bash ../../.builds/slot.sh bash scripts/qa/zone.sh accept core
# cookie: OUT_DIR=<tmp> PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 PUBLIC_YM_ID=test npm run build
```

## Фаза 1 · ревью r1 (запуск 10.11) — правки (10.11.2026)

Отчёты — `docs/reviews/zone-core-r1-{spec,design,perf}.md` (10.11). Сначала — незакоммиченная правка прерванного запуска (P0) отдельным коммитом `10619eb`, потом `git merge main` (`6d66a2e`, без конфликтов: data r3, plans, media).

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (351 файл); `tsconfig` — `moduleDetection: force` (заглушки островов без `export` — модули для типизированного `import()`) |
| `vitest run` | ✅ 2 307 тестов, 82 файла (2 skip); новые — `boot.test.ts` 3 (карта островов = `ISLANDS` = файлы), `acts.test.ts` 2 (снимок ♡), `legend` +3 (несуществующая дата, мусор в lock, квартал D7), `published` +2 (`textDate`, `pageText`) |
| stylelint · `lint-styles` · prettier | ✅ · ✅ 0 · ✅ |
| `zone-guard core` | ✅ чисто |
| Сборка зоны | ✅ 3 страницы; L1 **1 113 Б br** (было 1 184) · frame **2 374** (было 2 514) + чанк `acts` 579 (по клику ♡ / ↗ / 🖨) · `site.css` **5 191** (было 5 358; без кита −214, футер планшета и кольцо +47) · инлайн-CSS база **6 877** (+47: кольцо на тёмном, поля номера, cookie планшета) · HTML 404 16,3 / карта 17,8 КБ br |
| accept (`3e31cfa`) | ❌ только чужие гейты шага 4 (строка accept внизу); `--keep-going`: e2e 51 / 0, LH 100 (карта LCP 933, 404 — 946), overflow, transfer ✅ |
| Глазами (Chrome) | ✅ кольцо: футер 390/1440 и `#menu` 390 — целое, 3 px светлое снаружи; футер 360/768/1024/1440; шапка 1440/1600 (номер 48, «Написать» через 32); карта сайта 1440 — вертикали 509/806/1103 у всех 5 ЖК; cookie 768 до и после согласия = ряд бара (144–624); `/dev/core/` в `astro dev` — диалог по центру (440, 374), первый слой — `reset`; `reduce` — 0 анимаций на карте |

### По находкам (ревью r1, 10.11)

| № | Находка | Итог |
|---|---|---|
| 1 | P0 маска крошек при `reduce` | ✅ `10619eb`: обёртка `@media (prefers-reduced-motion: no-preference)`; `document.getAnimations()` при `reduce` на карте — пусто |
| 2 | P2 llms.txt без T18/T16 на домене демо | ✗ без D не закрыть: формат строки ЖК с `feedDescription()` (D92, «побуквенно») и `{s}` в ссылках — норма 50 §50.11; 5 строк ЖК ≈ 3 КБ из 4 096. Вопрос ядру ниже (№ 1) |
| 3 | P2 lastmod без `updatedDate` текстов | ✅ `textDate()` (frontmatter, сдвиг легенды) по правилу 50 §50.11 и копии qa-gates: T03 — + `zhk/{slug}.md`; T04, T05, T05t — + текст ЖК; T15 — `pages/kvartiry/index.md`; T16 — `pages/kvartiry/{facet\|sdacha}.md`; прочие (вне T03–T08t, T11, T15–T20, T22–T24) — только `pages/{путь}.md`; тесты |
| 4 | P2 `fav.v1` без снимка | ◐ снимок `{p, fp}` пишется (как `favSnapshot` catalog): frame пишет `{id, t}` сразу, чанк `acts` по клику дописывает цену из `[data-price]` и планировку из `src` плана карточки (`<article>`, на лоте — `<main>`). `l` не пишу: catalog строит подпись проданного из id и словаря ЖК (`goneRow`) — тот же текст. `lib/storage.ts` в `main` нет (convert не влит) — переход на `fav/cmp` оттуда после синка convert (см. «Заглушки»), метка `TODO(convert)` снята |
| 5 | P2 `TODO(data)` в `nodes.ts` | ✅ `geo(main?.geo)` без приведения типа (data r3 в `main`) |
| 6 | P2 `aria-label` presale «Узнать о старте продаж» | ✗ оставлено по WCAG 2.5.3 (имя начинается с видимого текста); правка таблицы §1.2 А — вопрос ядру (№ 2) |
| 7 | P1 кольцо фокуса в футере и `#menu` | ✅ (а) `.surface--dark :focus-visible` — ink 2 у элемента + `night-text` 3 снаружи (14,75:1 к `pine-950`); (б) `details::details-content { overflow-clip-margin: 8px }` — бока целые в `no-preference`; (в) стадия ЖК — `<span class="ftr__note">` внутри `<a>` (как `.menu__zhk`), отрицательный margin снят; ссылки футера < 64em — `inline-grid` (две строки в зоне 44) |
| 8 | P2 сетка карты сайта ≥ 64em | ✅ `repeat(3, minmax(0, 1fr))`; планировки вторыми — на 2 трека (вторая колонка списка — на третьем, `column-gap: var(--gutter)`), третьими (после «Типов квартир») — свой трек одной колонкой: вертикали 509/806/1103 у всех ЖК |
| 9 | P2 «Новости в Telegram» сиротой | ✅ `.ftr__legal > :not(ul)` — ограничение 100ch только у оговорок; ряд ссылок 1024–1600 одной строкой |
| 10 | P2 номер и «Написать» через 16 | ✅ `.hdr__write { margin-inline-start: 16 }` ≥ 100em — 32 px |
| 11 | P2 `#menu`: почта с пустой колонкой, Telegram не отделён | ✅ до решения ядра (№ 3): почта — текстом без отступа под иконку; «Новости в Telegram» — под линией `chalk-300` через 16 |
| 12 | P2 cookie 37.5–64em во всю ширину | ✅ `padding-inline: calc(50% − 15rem)` ≥ 37.5em: ряд ≤ 30rem по центру, как `.bar__row` (768: 144–624 и до, и после согласия) |
| 13 | P2 футер 37.5–64em | ✅ «Связь» — две группы (`<div>` контакты · CTA и каналы, +2 узла каркаса): < 37.5em столбцом, 37.5–63.99em колонками, 64–79.99em — `display: contents` и прежняя строка в 4 трека; группы — сетка 2 × 2 (`.ftr__cols` — grid на всех ширинах) |
| 14 | P2 `/dev/core/` в dev ≠ prod | ✅ кит импортируется после `Base` (`reset.css` с порядком слоёв — первым); + партиалы `data-table`, `pager` (ушли из `site.css`) |
| 15 | P2 номер в шапке: зона 24 | ✅ `padding: 12px 4px; margin-inline: 12px −4px` — 163 × 48, кольцо не впритык; текст на месте |
| 16 | P2 `site.css` 99,6 % | ✅ импорты `kit/{data-table,pager}.css` сняты: в `main` страниц с ними нет (лента и `/o-kompanii/` — content, `/partneram/` — convert, не влиты), владельцы подключают партиалы сами — просьбы в ящиках. Доля core 5 191 (−167 с учётом +47 правок), прогноз склейки ≈ 12 237 − 126 + 47 ≈ 12 158 из 12 288 |
| 17 | P2 общий L2 3 510 > 3 482 | ✅ print · copy · share и снимок ♡ с тостом «Добавлено» — чанк `acts` по клику: frame 2 514 → **2 374** (−140); склейка ≈ 3 510 − 140 ≈ 3 370 < 3 482 даже до правки convert. Гейт по долям — к qa (переслано ревью) |
| 18 | P2 L1 96,3 % | ✅ карта островов по тегам в исходнике (14 записей, D107 «не растёт»; не правка минифицированного кода): L1 1 184 → **1 113** (−71); равенство с `ISLANDS` и файлами `*/islands/*.ts` — `boot.test.ts`. Согласование с ядром — вопрос № 6 r2 закрывается этим |

### Входящие (ответы, ревью r1 10.11)

- **оркестратор:** незакоммиченная работа прерванного запуска — закоммичена (`10619eb`).
- **data r1 (spec):** `TODO(data)` в `nodes.ts` ✅ (п. 5). **D94 × D7** — ядру (№ 7).
- **data r1 (adversary):** ✅ `toMs()` — круговая проверка (`2026-02-30`, `2026-04-31`, `2026-13-01` → «legend: нет такой даты»), значение `epoch.lock` проверяется с путём в ошибке, пустой lock = ANCHOR (как `epoch.mjs --print`); тесты. `--epoch` в `landings.mjs` — их файл.
- **legend.q():** вернул норму D7 и 10 §10.3 — `round(Δ/91)`: в r1 (04.11) по ревью data r1 (adversary) был «квартал даты d(середины)», а тесты data (`landings.test.ts`, Δ 46 → sdacha-2027 уходит) и спека — на `round(Δ/91)`; с серединой 2 теста data красные в `unit` всех зон. Проблема «квартал впереди дат» — ядру (№ 8).
- **content:** `NEWS_TILE`, `NEWS_LEAD`, `ARTICLE_FRAME` — в `lib/images.ts` с теми же значениями (вне `IMG`: пресет `IMG` без правила `--budget` media красит `budget-presets.test.ts`); `articleCover` — `[540, 720, 768, 1080, 1440]`. Можно реэкспортировать. Партиалы кита — подключать на своих страницах (ящик content).
- **media r1 (design):** `IMG.gallery` — `small: 'auto'` (плитка T13 158 px → «ИИ» по `@container`); вид 4:3 против `~win-21x9`, правило `newsTile` в `--budget` — ядру / media.
- **qa-gates r2:** lastmod ✅ (п. 3); `[forms-no-pii-url]` — правило ваше (гейт), core не против; `<use href="/plans/…#plan">` в §7.3 З — ядру (№ 9). **qa r2:** закрыто в r2.
- **buy r1 (spec):** description T20 «квартиры-участники» у акции на машино-места — строка 50 §50.8 фиксирована, ядру (№ 4) с вариантом.
- **buy r1 (design):** H2/H3 `.page--ui` — веса и кегли заданы 30 §30.4.3, ядру (№ 5).
- **lot:** `chess-grid` · `visible` + `data-media="(pointer: coarse)"` — правка таблицы §7.3 Ж, ядру (№ 10); L1 теперь 1 113 из 1 229 — ранний тап `a[href]` острова снова помещается, если ядро захочет вернуть `intent`.
- **catalog r1 (design, повтор):** H1 T25 — строка 50 §50.8, ядру (№ 4); крошки 320 — маска края (`crumbs-fade`, scroll-driven) работает с шагом 8 postbuild — в сборке catalog 04.11 его не было; Dp над выдачей — ядру (D89 п. 7).
- **plans r2 (spec):** якорь блока ТХ на T10, контур текущего лота — ядру.

### Вопросы к ядру (новые и открытые)

1. llms.txt (50 §50.11): «≤ 4 КБ» против обязательных строк ЖК с `feedDescription()` и абсолютных ссылок — на домене демо 4 046 Б, T18 0/7, T16 0/10. Варианты: лимит 6 КБ (llmstxt.org лимита не задаёт) или строки ЖК без `feedDescription()` в llms (поправка D92).
2. §1.2 А: `aria-label` Primary бара `presale` — «Узнать о старте продаж» (WCAG 2.5.3, видимое «Узнать о старте») вместо «Сообщить о старте продаж».
3. `#menu`: 30 §30.8 «строки 48 с иконкой» против 30 §30.15 «почта — текстом» — иконка `mail` у «Электронной почты» или текст (сейчас текст без отступа).
4. 50 §50.8: description T20 по `appliesTo.kinds` («машино-места-участники» у `parking`, «планировки 1-й очереди» до старта продаж); H1 T25 «Коммерческие помещения в жилых комплексах «Окоёма»» (читается как ЖК «Окоёма»).
5. 30 §30.4.3: H3 `.page--ui` 600 тяжелее H2 500 — H3 500 или H2 600.
6. D107: карта островов по тегам в исходнике L1 (сделано; −71 Б) — подтвердить.
7. D94 × D7: drift посадочных — ошибка только в публикационной сборке (open/prod), в verify и closed — предупреждение (data r1, r3, r4).
8. D7: квартал `round(Δ/91)` при Δ mod 91 ∈ [46; 61] впереди дат (`{{d}}` + `{{q}}` расходятся) — «квартал даты d(середины)» как норма? Код сейчас по D7.
9. §7.3 З: `<svg><use href="/plans/{zhk}-{plan}{-m}.svg#plan">` в миниатюре 1Э (qa-gates).
10. §7.3 Ж: `chess-grid` — `visible` + `data-media="(pointer: coarse)"` (lot).
11. Открытые с r2: `carry {path, q}` против query (20 §20.21), «Избранное» 9 знаков (30 §30.8), `contracts-v1.N` (`Disclaimer queues lines`, `ImgPreset.small: 'auto'`), happy-dom, D116, «Евро-4 · 86 м²», 40 §40.6.4, `PlanCardProps.priority?`, `<Img altSuffix?>`, `[data-hide-bar]`, `DisclosureLine.href?`, `[css-set]` LotCard T18/T20, мега-меню в `<template>` (D77).

### Заглушки и TODO

- `frame/actions.ts`: ключи `fav.v1`/`cmp.v1` и формат — свои `read/write` (= `storedList` convert); после синка convert — импорт `fav`, `cmp`, `onStore` из `lib/storage.ts`, снимок — `acts.ts`.
- Партиалы кита `components/ui/kit/{data-table,pager,slider}.css` подключают страницы владельцев (content, convert); `src/dev/data.astro` (data) — тоже, если витрина нужна в dev.

### Как запускать (ревью r1, 10.11)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH; cd .wt/core/site
npx astro check && npx vitest run && node scripts/zone-guard.mjs core
bash ../../.builds/slot.sh bash scripts/qa/zone.sh build core   # из .wt/core: site/scripts/qa/zone.sh
bash ../../.builds/slot.sh bash scripts/qa/zone.sh accept core
```

## Фаза 1 · ревью r2 — правки (04.11.2026)

Отчёты — `docs/reviews/zone-core-r2-{spec,design,perf}.md` (в `main`, вне git). Перед правками — `git merge main` (`10c3ba1`): у файлов `src/assets/media` в индексе ветки слетел `skip-worktree` (медиа по симлинку на main), merge падал на stash — вернул бит и `sparse.expectFilesOutsideOfPatterns` в конфиг worktree, как у catalog.

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (342 файла) |
| `vitest run` | ✅ 1 786 тестов, 76 файлов (2 skip); новые — `consent.test.ts` 5, `typograf` +3 (20 000 тегов, кавычки ячеек, пробелы блоков), `bar` +2 (`pageLeadForms`), `routes` (url.* = build по всем словарям), `images` +2 (`aiBadgeSize`, `focusClass`), `postbuild` +2 (`fixAnimationTimeline`), `seo` (llms без перескока) |
| prettier · `lint-styles` | ✅ · ✅ 0 (stylelint: 1 ✗ в `zhk/index.css` complex — не наш файл) |
| Сборка зоны | ✅ 3 страницы; L1 **1 184 Б br** (+18: `#prog=`) · frame **2 514** (было 2 502: тост — отдельным чанком 270 Б, +`data-carry`, +`param` ♡ ⇄) · cookie 616 · каркас **412** (с cookie 427) · инлайн-CSS база **6 832** (было 6 818: `.site-list` −68, фокус кадров +50, кольцо вкладки и крошек +17) · `site.css` доля core **5 358** (ползунок −203 → кит; +мега 3 × 2, `.section--cv`, forced-colors, `.img--ai-auto`) · HTML 404 16,3 / карта 17,7 КБ br |
| Браузер (Chrome) | ✅ «Принять» → «Настройки cookie» → «Отклонить»: `_ym*` удалены, перезагрузка (360, 1440) · `a[data-carry]` → `/kvartiry/?korpus=4&rooms=1,2`, Ctrl-клик — новая вкладка с query и `html.q` · Tab с «Проекты» → 5 карточек → 3 ссылки → «Квартиры» (1024, 1440), панель закрывается |
| axe | ✅ 0 на 404 и карте × 390, 1440, 1600, 1920 (и с cookie) |
| LCP с Метрикой (PerformanceObserver) | ✅ карта 1350 и 1440 — `span.main` (было `p.cookie__text`), 1024 — `span.rest`; 404 — `h1` везде |
| Глазами | ✅ мега «Проекты» 1024 (3 × 2 без прокрутки панели, 670 / 670), 1280, 1440, 1600; «Квартиры» 1024; футер 360/1024/1440 (CTA 203 × 48); карта сайта 320/360; 404 360/768/1440; forced-colors шапки; hover «Стройка»/«Написать» 1600; cookie 1440/1600 |

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P0 отказ после согласия | ✅ `commitConsent()` читает прошлое согласие (любой редакции и срока — `hadAnalytics()`) до записи нового → `revokeAnalytics()`; `consent.test.ts` 5; проверено в Chrome |
| 2 | P1 «ИИ» в мега-меню | ✅ кадры меню теперь 211–299 px → полная метка; механизм `small: 'auto'` / `aiBadgeSize()`: место через 160 px — полная метка в разметке, «ИИ» — `@container (width < 160px)` у `.img--ai-auto` (плитка ленты content); замер 164 × 20 в кадре 211 |
| 3 | P1 счётчик меток типографа | ✅ `safeTags.counter = 0` перед каждым прогоном; блок > 4 000 инлайн-тегов режется; тест 6 000 × `tpHtml` + 20 000 тегов в одном вызове |
| 4 | P1 `data-carry` без писателя | ✅ frame: `click`/`auxclick` по `a[data-carry]` → `a.search` из JSON до перехода; L0 ставит `html.q`. 20 §20.21 «`carry` session `{path, q}`» — вопрос ядру |
| 5 | P1 ветка отстала от main | ✅ merge main; build и unit — зелёные |
| 6 | P2 description T14 `built` | ✅ «…разрешения на ввод в эксплуатацию и образец договора купли-продажи по каждой очереди, первоисточник — наш.дом.рф.» |
| 7 | P2 версии документов литералами | ✅ `legalVer()` — `legalRef()` content через `import.meta.glob` (подхватится с вливанием этапа 3), до того «{doc}@1»; `TODO(content)` снят |
| 8 | P2 `tpHtml` и вложенные кавычки | ✅ движок по блокам (p, li, td, th, dt, dd, h1–h6, div…), opaque — script/style/pre/textarea; ячейки = `tp()` каждой |
| 9 | P2 llms.txt T16/T18 | ◐ добор по порядку важности без перескока (тест); состав 50 §50.11 против 4 096 Б — вопрос ядру |
| 10 | P2 юр. строка футера | ✅ по 70 §70.14.5: … Карта сайта · [Настройки cookie] · Новости в Telegram; «О проекте» — в колонке «Компания»; 20 §20.2.8 расходится — вопрос ядру |
| 11 | P2 «© 2011–» литералом | ✅ `company.founded` (сдвиг легенды) |
| 12 | P2 DemoBar при `site.demo = false` | ✅ без демо — только `a.skip-link` первым в `<body>` |
| 13 | P2 форма Primary бара | ✅ `pageBar()` + `pageLeadForms()`: Base добирает шаблон формы Primary, если нет inline `lead--{form}`; тест |
| 14 | P1 порядок фокуса мега-меню | ✅ панель — в `<li>` за кнопкой (`position: absolute` от шапки), фокус на другом пункте закрывает панель; e2e — просьба qa |
| 15 | P1 axe на CTA ≥ 100em | ✅ пробел в DOM у хвоста (`white-space: pre`, `gap: 0`) — без лишней обёртки; axe 0 на 1600/1920 |
| 16 | P2 бейджи мега 64–79.99em | ✅ сетка 3 × 2 (ячейка ≈ 299, бокс кадра 3:2), 6-я — ссылки столбцом; бейдж 24 nowrap |
| 17 | P2 CTA футера 44 | ✅ `a:not(.btn)` — 203 × 48 на 360 |
| 18 | P2 карта сайта 320–360 | ✅ планировки < 24.375em — одна колонка, nowrap; подписи 600 14/20 nowrap («Типы квартир»); `--long` — зазор 8; h3-ссылки ЖК 44 |
| 19 | P2 forced-colors шапки | ✅ линия только у hover и открытой группы (в `site.css`: бюджет инлайна) |
| 20 | P2 «Написать» как пункт меню | ✅ в покое без линии, 2 px по hover |
| 21 | P2 капс и горизонт | ✅ вариант 2: подпись футера обычным регистром nowrap; подписи колонок мега и карты — 600 14/20; «Ошибка 404» — 14/20 без капса; H2 «Разделы сайта» — `--fs-h4`; линии — `chalk-300` |
| 22 | P2 «Связь» футера 64–79.99em | ✅ трек павильонов 1.6fr (≈ 330), павильоны в строку |
| 23 | P2 404 37.5–64em | ✅ указатель 2 × 2 |
| 24 | P1 `site.css` > 12 КБ | ◐ `.slider` (203 Б) — кит `components/ui/kit/slider.css` вне `site.css`; `.pager`, `.data-table` — партиалы кита, переходно ещё в `site.css` до импорта на страницах content/convert (просьбы); `.seg`, `.choice` — в формах `#lead`/`#quiz` на всех страницах, остаются. Доля core 5 358; склейка ≈ 12,97 − 469 (заглушки complex) − 206 (кит) ≈ 12,3 КБ — без D о долях зон не закрыть, вопрос ядру |
| 25 | P2 инлайн лотов 99,4 % | ◐ база 6 832 (+14 к r2 при новых `.img--fx-*`/`.fy-*` и кольцах; лоты ≈ 9 171 из 9 216): `.site-list` снят, forced-colors шапки, `.btn--on-dark`, метка плейсхолдера и `.img--ai-auto` — в `site.css`. ✗ токены без `var()` — канон 30 §30.2 (−60 Б). Бюджет базы в `budget.mjs` — D ядра и qa |
| 26 | P2 LCP cookie на desktop | ✅ текст 70 §70.11 тремя блоками ≤ 2 строк, 14/18, `text-wrap: balance`: карта 1350/1440 — `span.main`, 1024 — `span.rest` |
| 27 | P2 `url` не трясётся | ✅ `url.*` — шаблонные строки без `ROUTES`/`build()`; равенство с `build(route(T))` по всем словарям — тест; строка 19 r1 исправлена этим |
| 28 | P2 слои JS на 95 % | ◐ тост — динамическим импортом (frame 2 514 из 2 662 вместе с новыми `data-carry` и `param`; без тоста было бы 2 784); комментарий frame — D107 (L2 ≤ 3,4, core ≤ 2,6); L1 1 181 (+`#prog=` buy); компактная карта островов — вопрос ядру |
| 29 | P2 мега-меню в `<template>` | ✗ D77 и 20 §20.2.1: «Навигация всегда в DOM» выполняют мега-меню и футер — перенос в шаблон нужен D ядра (−1,05 КБ br HTML, каркас −156) |
| 30 | P2 спрайт каркаса | ✗ осознанно: лоты (≈ 90 % страниц) тянут полный спрайт, он immutable и общий; второй файл — лишний запрос на страницах с контентными иконками |
| 31 | P2 LoAF `#menu` 51 мс | ✗ как r1 п. 42: блокировка прокрутки и бар должны работать до L2 (нативный `command`), клон по idle — +143 узла DOM после load (карта 918 → 1 061 > 1 000); INP 56 ≤ 100 |

### Входящие (ответы, этап «ревью r2»)

- **content (этап 3):** `legalRef` ✅ (`legalVer`), счётчик меток ✅, кавычки `tpHtml` ✅, `.ftr__cookie` — крючок остаётся; «CRM» и «IP» в 70 §70.9 — ядру; кит `pager`/`data-table` и `NEWS_TILE` — просьбы в их ящике.
- **catalog r1:** `data-carry` ✅, forced-colors тёмных поверхностей ✅ (`--color-link: LinkText`, `.btn--on-dark` — `ButtonFace`/`ButtonText`), `.field__select` ✅, DemoBar 24 ✅ (r1, axe 0); подпись ♡ бара (9 знаков > 8) — ядру; лесенка `no-preload-helper` — ✗ плагин не трогаю, предложены параллельные `import()` в оболочке.
- **complex r1:** T14 ✅, `.section--cv` ✅, минификатор и `animation-timeline` ✅ (postbuild шаг 8 — и маска крошек core была сломана тем же); доли `site.css` — ядру.
- **buy:** `#prog=` в L1 ✅; EscrowSteps в `site.css` ✗ (+0,55 КБ) — предложен импорт на странице T14; H1 hero «Text», D85 — ядру.
- **media r2:** `.img--fx-*`/`.fy-*` ✅ (30 §30.9.4); `IMG.newsTile` снят до правила `--budget`; обложка 768w — ядру.
- **qa-gates r1:** `[ai-badge]` ✅, `iptc-dist` ✅ (шаг 7 с r1); D89 п. 6, Dz побуквенно, `numberOfRooms`, «IP» — ядру. **qa r1:** новые гейты — к сведению (кольцо фокуса проходит).
- **Пришло во время r2:** qa-gates r2 — кольцо выбранной вкладки ✅ (полоса и кольцо одной тенью), `.btn--tertiary` 48 ✅, «Акция начнётся» — ядру; buy r2 design — кольцо в крошках ✅ (`padding 6 / margin −6`), `__vitePreload` из встроенного L1 — postbuild роняет сборку ✅; buy r2 perf — `#prog=` ✅; convert — `.rest` записи ✅, `quiz.css` вне `site.css` — их файл (ответ), нормы островов — ядру; catalog r1 — `param` ♡ ⇄ ✅, `url.offer` ✅ (шаблоны), `<Disclaimer queues lines>` — после ратификации `contracts-v1.N`, happy-dom — зависимость в общем `node_modules` (решение ядра); qa r2 — `npm run lint` с stylelint и `lint-content --src` ✅; content r1 — кольцо `Chip radio` у `label` (просьба qa), `data-kind` — ядру; data r3/r4, plans r1/r2, complex r1 (длина), content r1 perf (LCP лент, desktop в accept) — ядру.
- **lot:** ранний тап шахматки — ✗ (L1 1 184 / 1 229). **data r2/r3:** «по 4 этажа» ✅ (r1); D93, D94 × D7 — ядру. **plans r1:** роза, D-номера, генплан T08t — ядру. **convert r1:** закрыто в r1.

### Вопросы к ядру (новые)

1. D77: мега-меню в `<template>` с клоном по idle (−1,05 КБ br HTML каждой страницы, каркас 412 → ≈ 256; без L2 меню и так не открывается, ссылки есть в футере) — п. 29.
2. Доли `site.css` по зонам и бюджет базы инлайна в `budget.mjs` (п. 24, 25): без квот склейка ≈ 12,3–12,9 КБ > 12.
3. 20 §20.2.8 против 70 §70.14.5: «Новости в Telegram» и «О проекте» в футере (сделано по 70).
4. 20 §20.0 п. 5, §20.21: `data-carry` — query в URL при переходе вместо `sessionStorage carry {path, q}` (сделано так; читатель catalog больше не нужен).
5. 30 §30.8 «подпись слота ≤ 8 знаков» против «Избранное» (9) у ♡ бара catalog.
6. Компактная карта островов в L1 (D107) — запас L1 48 Б, ранний тап шахматки lot не влезает.
7. Ратификация `contracts-v1.N`: `<Disclaimer kind="zhk" queues lines>` (catalog), `ImgPreset.small: 'auto'` (core); happy-dom в devDependencies (catalog) — ставит синхронизация.
8. Открытые с r1: llms.txt (50 §50.11 против 4 КБ), D116, «Евро-4 · 86 м²», 40 §40.6.4, LCP cookie (сейчас решено вёрсткой), `PlanCardProps.priority?`, `<Img altSuffix?>`, `[data-hide-bar]`, `DisclosureLine.href?`, `[css-set]` LotCard T18/T20.

### Как запускать (ревью r2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/core
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build core && bash site/scripts/qa/zone.sh serve core &
cd site && node .cache/core-qa/r2.mjs https://localhost:4401 .cache/core-qa/r2   # мега, Tab, axe 390/1440/1600, футер, карта, 404 (вне git)
# cookie: OUT_DIR=<tmp> PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 PUBLIC_YM_ID=test npm run build
node .cache/core-qa/consent.mjs https://localhost:<порт>                        # P0: отказ после согласия
node .cache/core-qa/lcp-po.mjs https://localhost:<порт> 1350 940 /karta-sayta/   # LCP-узел
```

## Фаза 1 · ревью r1 — правки (04.11.2026)

Отчёты — `docs/reviews/zone-core-r1-{spec,design,perf}.md` (в `main`, вне git). Коммиты правок — `641b6d5`, `5c0214f` (LCP-узел).

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (314 файлов) |
| `vitest run` | ✅ 1 529 тестов, 70 файлов (1 skip); новые — `bar.test.ts` 6 (профили бара, `#…`, малый остаток, бронь, `#quiz`, 80 §80.1), `images.test.ts` 3, `postbuild` +5 (формы `__vitePreload`, слои, размер L1), `routes` +1 (`lotPath`), `seo` +2 (title frontmatter 54–60, `h1Rest`), `published` +3 (T21p, 301-цель canonical, T16 меню), `legend` +1 (сетка Δ 0…365), `typograf` +3, `format` +1, `schema` +1 |
| `zone-guard core` | ✅ чисто (62 файла, TODO 3) |
| stylelint `src/styles` + `critical/` | ✅ 0 (дубли слиты) · `lint-styles` ✅ 0 |
| Сборка зоны | ✅ 3 страницы; L1 **1 166 Б br** (меряется после замены путей, точка входа из `dist` удалена) · каркас **414** узлов (было 423) · инлайн-CSS база **6,7 КБ** (/), 404 — 7,1, карта — 7,0 · `site.css` **5,2 КБ** br (−0,03; `.site-map*`, `.site-dest*` ушли в критический CSS своих страниц, печать пришла из инлайна) · HTML 404 15,8 / карта 17,1 КБ br · frame 2,31 КБ br |
| Браузер (Chrome, frame загружен) | ✅ Enter и Space на `[commandfor=lead]` — диалог с первого раза (1440, 390); `#napisat` с бара → Esc и ✕ → фокус на `button.bar__slot` |
| Overflow | ✅ 0 из 18 (`/`, `/404.html`, `/karta-sayta/` × 320–1440) |
| LH 13.6 (verify `--keep-going`) | ✅ `/karta-sayta/` mobile 100 × 4, LCP 929 мс, LCP-узел `span.rest` · `/404.html` 100 × 3, LCP 924, узел `h1`; TBT 0, CLS 0, крит. 54 / 53 КБ. Размерная строка карты одним абзацем 14/20 была крупнее `.rest` (13,8 тыс. px² против 10,1) — теперь пунктами `<li>`; H1 404 — `max(2.25rem, --fs-h2)` (17 тыс. px² против 12,4 у подписи раздела) |
| `accept core` | ❌ только `seo-assert` (20) и `link-graph` (8): «в published(), нет в dist» и `[href]` на чужие T27 (`/o-kompanii/`, `/kontakty/`, `/faq/`…) — `deliveredFn()` qa считает T27 сданным целиком после снятия `pending` у `karta-sayta`; просьба qa — pending по варианту (`url`). С `--keep-going`: check, unit 1 530/1 531, zone-guard, contract, build, html-validate, budget, url-lock, media, overflow, layout (4 предупр. `[dialog]` — по 80 §80.1 ссылка, qa), e2e 46 ✓, transfer, glyphs, LH — ✅ |
| Глазами | ✅ 404 (360, 768, 1024, 1440), карта сайта (320, 360, 1440), мега-меню «Проекты» 1024/1100/1280, `#menu` 390/768, бар 768, `#napisat` 768/1440, футер 1024/1440, hover шапки, печать |

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P0 canonical лота | ✅ `Head`: `canonical(site, pubOf(path)?.canonical ?? path)`, `og:url` — свой; `applyLifecycle()` переводит canonical c с источника 301 на цель; тест |
| 2 | P1 title frontmatter в open | ✅ `fitTitle(…, {entry})`: первый вариант frontmatter — лимит 60, « · демо» только если итог ≤ 60; `PageMeta.titleEntry`; тест 53/54/60 графем |
| 3 | P1 `PageEntry` без `.rest` | ✅ `h1Rest?` → `h1 {main, rest}` в `meta()`/`graph()`; тест |
| 4 | P1 `<Img>` `size="s"` | ✅ по месту вывода: `ImgPreset.small` (`zhkMenu`, `coverRow`, `newsTile`) или px-слот `sizes` < 160 (`isSmall`); тест |
| 5 | P1 клик по svg в острове | ✅ повтор на `closest('button,a,label')`, у SVG без `click()` — no-op |
| 6 | P1 no-preload-helper | ✅ разбор скобок: `__VITE_PRELOAD__`, `__vite__mapDeps([…])`, `[]`, `void 0`; фабрика `import(x)`, `.then(…)`, `async` → `import("x")` или `(фабрика)()`; объявление mapDeps снимается; незнакомая форма — `null`; 2 теста |
| 7 | P1 `popover` без значения | ✅ `popover="auto"` |
| 8 | P1 бар catalog → `#filters` | ✅ `bar.ts` `barModel()`: «Фильтры» только при > 24 в продаже и не T29, иначе «Записаться»; `barTargets()` и тест «якоря бара — только свои» |
| 9 | P1 `[d37]` | ✅ 404 и llms.txt — «обмен квартиры (трейд-ин)» |
| 10 | P2 make-pdf в prebuild | ✅ `prebuild` после `catalog/client.mjs` (29 PDF, кеш), `scripts/docs` в `test:data` |
| 11 | P2 `indexable()` и T21p | ✅ `isIndexable()`: i с группой sitemap (у T21p её нет); тест на страницах ленты |
| 12 | P2 llms.txt | ◐ «по 4 этажа» / «7–9 этажей», D37; строки T18 и T16 добираются по важности, пока ≤ 4 096 байт — на домене демо не влезает ни одна (ЖК с `feedDescription()` — 3,6 КБ). Вопрос ядру |
| 13 | P2 T16 в меню по алфавиту | ✅ `topFacets(6)`: студии и 1–3-комнатные + самые большие по объёму (сдача 2027, семейная), вывод — KV_FACET; тест |
| 14 | P2 «года» в 70 | ✅ `dateLegal()` — Dz В/Г, `price`, демо-футер, `HorizonMeter`; `hoursLegal()` — «… по Москве» в футере и на 404; мета — `dateText()` |
| 15 | P2 prod: `sameAs`, `geo` | ✅ `sameAs()` — внешние https-каналы (в демо пусто), `geo()` у `#office` — по `salesOffices[].geo` (просьба data, `TODO(data)`) |
| 16 | P2 печать | ✅ `.demo-bar` скрыта, строка «Демо-проект: компания и цены вымышлены · {URL}» — `.u-print` в `[data-nosnippet]` |
| 17 | P2 `.sheet__in` | ✅ явная высота (92dvh · 100dvh · `#napisat` 100dvh − 48), шапка sticky |
| 18 | P2 номера разрешений | ✅ `tp()`: номер из 4+ групп — U+2011; мета — обычный дефис |
| 19 | P2 L1 | ✅ `query` будится как `idle`; `ZONES` + `media`; `url.lot` = `lotPath` (91 Б br против 2 116); `@__PURE__` в `routes.ts`, `query.ts` (`parse`+`normalize` 974 Б вместо 1 307); порядок `@layer` — postbuild шаг 0b. ✗ `#prog=` — **не включён** по ревью buy r1 perf (CLS 0,19), строка — комментарием |
| 20 | P2 входящие | ✅ разобраны — «Входящие (ответы)» ниже |
| 21 | P0 Enter/Space на `#lead` | ✅ повтор клика `setTimeout`; проверено в браузере |
| 22 | P1 фокус с бара | ✅ `visibility var(--bar-vis, 0s)`: появляется сразу, прячется с задержкой; страховка `initFocusReturn()` во frame; проверено. CSS 40 §40.6.4 — правка спецификации, вопрос ядру |
| 23 | P1 мега-меню 64–79.99em | ✅ `.mega__card` `minmax(0, 1fr)`, бейдж переносится; метка ИИ «ИИ»; снимки 1024/1100/1280 |
| 24 | P2 hover шапки | ✅ подчёркивание 2 px (offset .35em) по hover и у `aria-expanded`, `--dur-2` в no-preference |
| 25 | P2 имена ЖК рвутся | ✅ `tp()`: U+00A0 внутри «…»/„…“ из 1–2 слов ≤ 24 знаков; подписи меню, футера и `#menu` — через `tp()` |
| 26 | P2 размерная строка карты | ✅ обычный регистр `--fs-sm` stone-700; пункты `<li>` nowrap, «·» — `::after` (не начинает строку; LCP — `.rest`) |
| 27 | P2 `#menu` 37.5–64em | ✅ панель 480 у inline-end, кнопки по содержимому |
| 28 | P2 бар на планшете | ✅ `@container bar (width >= 37.5em)` — ряд ≤ 30rem по центру |
| 29 | P2 футер ≥ 64em | ✅ подписи 600 14/20 night-text (30 §30.8); 64–79.99em — «Связь» строкой, 4 колонки (`Квартиры` 1.25fr); ≥ 80em — 5 равных |
| 30 | P2 404 | ✅ одна линия горизонта во всю ширину, колонки без линий, `--section-y`, ≥ 64em справа «Офис · часы · номер» (7/5) |
| 31 | P2 цели < 24 | ✅ ссылки `.disclaimer` (DemoBar, «наш.дом.рф») — зона `::before` −4/−2; ссылки карты сайта < 64em — 40 px |
| 32 | P2 cookie фокус | ✅ перед скрытием — фокус на `#main` |
| 33 | P2 `<Sheet>` ≥ 37.5em | ✅ поля 24 |
| 34 | P2 шапка 1440 (D116) | ✗ вопрос ядру: порог 100em — D116; `@container` шапки — после решения |
| 35 | P2 «Евро-4 86 м²» | ✗ вопрос ядру: формат 50 §50.12 `{short} {S}` |
| 36 | P1 `site.css` > 12 | ◐ `.site-map*`, `.site-dest*` — критический CSS своих страниц (`components/layout/critical/`): −0,5 КБ br на всех страницах; доли зон и гейт — вопрос ядру и qa |
| 37 | P1 `url.lot()` | ✅ см. 19; `lotSlots()` переводит data (просьба) |
| 38 | P2 инлайн-CSS | ◐ печать — в `site.css` (−177 Б инлайна), иконки 1Э без ≡ и ▶ (каркас −9 узлов); `.subnav`/`.cookie` в инлайне остаются — они в 1Э своих страниц; бюджет базы — D ядра, гейт — qa |
| 39 | P2 LCP cookie на desktop с Метрикой | ✗ вопрос ядру: текст 70 нормативен, площадь ≈ 19–30 тыс. px² при любом кегле; время LCP = FCP. Варианты — D для `ym` в `templates.json.lcp` или короткая форма на desktop |
| 40 | P2 `[chrome-dom]` и span дефисов | ✗ не сейчас: U+2011/U+2060 вместо `span.nowrap` в `<a>` и H1 меняет `textContent` для `[h1-title]`, `[jsonld-visible]` гейтов qa-gates — предложено им; каркас 414 (запас 36) |
| 41 | P2 вордмарк 3,4 КБ | ✅ 1 945 Б raw / 874 br (было 3 375 / 1 332): координаты ×1/4, относительные команды (`wordmark.py --compact`) |
| 42 | P2 `:has()` при открытии диалога | ✗ отклонено пока: блокировка прокрутки и скрытие бара должны работать и до L2 (диалоги открывает нативный `command`); INP 56–80 ≤ 100 — в бюджете |
| 43 | P2 `BOOT_MAX` | ✅ меряет текст после замены путей; точка входа удаляется из `dist` |

### Входящие (ответы, этап «ревью r1»)

- **catalog:** бар малого остатка ✅, `url.lot` ✅ (`lotPath`), `query` по idle ✅, `@layer` ✅ (postbuild), `popover` ✅, `.sheet__in` ✅, ♡ ⇄ в формате 80 §80.12 ✅ (до `lib/storage.ts` — локально), тексты 20 §20.21 ✅, `[data-end]` в предохранителе ✅. **lot:** canonical ✅, бар брони ✅, `<tab-set>` ✅, клик по иконке ✅, `@layer` ✅, иконки вьюера (спрайт media) ✅; ранний тап шахматки — ✗ бюджет L1, предложение `data-load` в их ящике; `PlanCardProps.priority?` — вопрос ядру.
- **convert:** no-preload-helper ✅, `tpl-napisat` ✅, `#quiz` в баре ✅, H1 T27 ✅, правило 80 §80.1 ✅, `actions.ts` — формат до `lib/storage.ts`; `callback` шаблоном — D ядра; `island:load` — не нужен. Ревью convert r1: «бульвар, 12» — U+00A0 перед коротким числом ✅, цель «наш.дом.рф» ✅.
- **media:** prebuild (кропы, OG) ✅, `MediaFrame` ✅, метка ИИ ✅, `ZONES` ✅, JPEG ≤ источника ✅, ширины к источнику ✅, фавиконы ✅, спрайт ✅, IPTC ✅, `play` не инлайн ✅; ратификация 30 §30.16 — ядру; `[icon-size]` — не делал (размер задаёт CSS).
- **complex:** `SectionHeader line` ✅, метка ИИ < 160 ✅, `popover` ✅, подменю под hero T03 ✅, карта сайта без T03 в `[link-graph]` ✅ (`<header>` → `<div>`), PDF ✅; `<Img altSuffix?>`, длина T03 — ядру.
- **content:** `entry` T22/T23a в `pageCtx` ✅, `expand()` подписей ✅, пресеты `newsTile`/`articleCover` ✅, комментарий `heading-ids` ✅; «IP» в `[latin]` — ядру.
- **buy:** `#prog=` — отложен по их ревью perf; крошки на мобайле ✅ (маска по прокрутке); `[hyphen]` ✅; `[css-set]`, D85, `[data-hide-bar]`, `DisclosureLine.href?` — ядру; фокус-кольцо — ответ в ящике.
- **data:** make-pdf ✅, `scripts/docs` в `test:data` ✅, `legend.q()` ✅, `lotPath` — просьба им; ратификация, D66, D32, D93 — ядру.
- **qa / qa-gates:** `[hyphen]` ✅, дубли stylelint ✅, Enter/Space ✅, возврат фокуса ✅, 80 §80.1 на 404 ✅, `[d37]` ✅, `iptc` ✅, печать ✅, «года» ✅, «наш.дом.рф ↗» ✅; `[latin]` «JavaScript», D89 п. 6 и бар, сверка Dz, `numberOfRooms` студии — ядру. **plans:** `genplan --check` — когда скрипт придёт в `main`.

### Вопросы к ядру (новые)

1. llms.txt: состав 50 §50.11 (строки T16, T18) против «≤ 4 КБ» — на домене демо ЖК с `feedDescription()` занимают 3,6 КБ.
2. D116: порог полной шапки — `@container` шапки (≈ 1 312 px) вместо 100em (п. 34).
3. 50 §50.12: подпись планировки «Евро-4 · 86 м²» вместо «Евро-4 86 м²» (п. 35).
4. 40 §40.6.4: CSS скрытия бара — `visibility` с задержкой только при уходе (п. 22).
5. D для долей `site.css` по зонам и бюджета базы инлайна core (п. 36, 38).
6. LCP cookie на desktop с Метрикой (п. 39); бюджет L1 для повтора тапа шахматки (lot); `<Img altSuffix?>` (complex); `PlanCardProps.priority?` (lot); `[data-hide-bar]`, `DisclosureLine.href?`, `[css-set]` LotCard на T18/T20 (buy).

### Как запускать (ревью r1)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/core
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build core && bash site/scripts/qa/zone.sh serve core &
cd site && node .cache/core-qa/interact.mjs https://localhost:4401      # Enter/Space на #lead, фокус с бара (вне git)
node .cache/core-qa/states.mjs https://localhost:4401 <out>             # мега-меню, #menu, шторки, бар, футер, печать
python3 -I src/components/ui/brand/wordmark.py --compact <svg>          # сжатие вордмарка
```

## Фаза 1 · этап 2 — входящие зон и полировка каркаса (03.11.2026)

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений (с `e2e/seo/meta-ctx.ts` qa-gates — см. `MetaCtx` ниже) |
| `vitest run` | ✅ 730 тестов, 49 файлов; новые — `nav.test.ts` 5 (#menu ⊆ футер, колонки мега-меню), `seo` +2 (llms ≤ 4 096 байт, часть проекции в `meta()`), `typograf` +1 (`[nbsp]`) |
| `zone-guard core` | ✅ чисто (29 файлов) |
| Сборка зоны | ✅ 3 страницы; `budget` ✅ — каркас 423 узла (≤ 450), HTML 404 15,7 КБ br, инлайн-CSS 6,7, `site.css` 5,2; L1 1 087 Б br |
| LH 13.6 | ✅ `/404.html` mobile 100/100/100 (LCP 928 мс) · desktop (LCP 253); `/karta-sayta/` mobile 100 × 4 (LCP 943) · desktop 100 × 4 (LCP 251) |
| Overflow | ✅ 0 на 320–1600 (`/`, `/404.html`, `/karta-sayta/`; на стенде `/zhk/tihiy-zaton/` — тоже 0) |
| html-validate (`-c .htmlvalidate.json`) | ✅ 0 |
| `accept core` | ❌ только чужие гейты: `lint-styles` (симлинк медиа, qa), `html-validate` (JSON без конфига, qa), `feeds-assert` (param YML, data ↔ qa-gates), флак `spike-lib` под нагрузкой — строка accept в конце файла |
| Глазами | ✅ 360 и 1440 (+ 320, 1024, 1280, 1600): шапка, 4 мега-меню, `#menu`, подменю ЖК (стенд вне git), футер, бар, cookie (`audit` + `PUBLIC_YM_ID=test`), 404, крошки; фокус Tab; `forced-colors` |

### Что сделано

- **Мега-меню** (20 §20.2.3, 30 §30.8): сетка 12 — слева название группы, обзорная ссылка «→» и CTA («Подобрать квартиру» у «Квартир»), справа колонки с подписью над линией горизонта (`NavLink.sec`, `columns()`: Подборки · В жилом комплексе · Шахматки; Способы оплаты · Сделка; Компания · Новости и журнал · Помощь); «Проекты» — 5 карточек и строка ссылок под линией; панель — сама контейнер; выход `--dur-1` (`display` allow-discrete), `reduce` — fade 150 мс.
- **`#menu`:** фокус при открытии — на скрытый заголовок (`autofocus`, `tabindex=-1`; кольцо не загорается на номере), указатель с волосяными линиями, ЖК со стадией с полями.
- **Футер:** `footerColumns()` и `menuHrefs()` в `nav.ts` (тест: каждая ссылка `#menu` есть в футере); «Все проекты» `/zhk/` (`[menu-footer]` qa-gates), «Подобрать квартиру» в «Квартирах» (20 §20.2.8); «Связь» — номер 600 18/24, адрес и павильоны текстом без зоны 44, CTA `on-dark`, мессенджеры строкой; вордмарк + «Дом с горизонтом» над линией; ≥ 64em — колонки 1,4fr + 4 × 1fr, подписи 12/16 uppercase; на 360 — 1 736 px (было 1 861 у complex), 320 — 1 837.
- **404** (20 §20.22): «Ошибка 404» → H1 → лид → ◀ и номер в строку → указатель 4 разделов (Проекты · Квартиры · Как купить · Контакты) над линией горизонта, ≥ 64em — 4 колонки, стрелка +4 по hover; Главная · Карта сайта.
- **Подменю ЖК:** полоса без обёртки, ‹ ▾ ≡ — псевдоэлементами, у полосы ≥ 64em нет скругления (срезало полосу текущего), hover — полоса `chalk-300`; поповер < 64em — вход/выход M17.
- **Каркас ≤ 450 узлов** (`[chrome-dom]` был 487 после полировки): шевроны, стрелки, ≡ — CSS; подписи колонок — `aria-label` + `::before` (`content: attr() / ""`); мега-меню, подменю и бренд футера без обёрток → 423 (на `/zhk/**` 447). Просьбы convert (`#napisat` в `<template>`) и complex (`ZhkCard menu` легче) — для запаса.
- **Движение (40):** VT M8 в `base.css` (root-fade + `site-header`, только `no-preference`); аккордеон M25 через `::details-content`; M24 pop ♡ ⇄ и бейджа счётчика (`actions.ts`, от клика); тост и мега-меню — вход/выход по таблице 40 §40.6.5; `reduce` — fade 150 мс для `.mega`, `.toast`; печать 40 §40.3 (без движения, reveal видно, футер — тёмным на белом без навигации).
- **a11y:** `forced-colors` — выбранная вкладка, текущий пункт подменю и крошка, чип, счётчики, слои без тени (`border: transparent`); `[tabindex=-1]:focus` без кольца; вордмарк футера — зона 44; cookie ≥ 64em — кнопки в столбик (равные, D42); крошки не распирают hero зон (`contain: inline-size`) и прокручиваются к концу в L1.
- **SEO:** `llms.txt` ≤ 4 096 байт (`LLMS_MAX`, гейт `[llms]`): 5 ЖК — всегда, подборки и способы покупки — словами в строках T15/T17, пояснения — по важности, если влезают (домен демо — 4 067 байт: способы покупки и часы контактов; localhost — 4 062, все пять); `tpMeta()` снимает U+00AD; og:title — после `tpMeta`; `MetaCtx` снова принимает часть проекции (форма contracts-v1: `zhk {name, developerName}`), она ложится поверх `pageCtx(path)` — `astro check` по `e2e/seo/meta-ctx.ts` 4 → 0.
- **Попутно:** `lib/images.ts` — медиа планшета `(width >= 37.5em) and (width < 64em)` (budget `[preload]` не разбирал диапазон); `ZONES` + `qa-gates`.

### Как запускать (этап 2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/core
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build core && bash site/scripts/qa/zone.sh serve core &
cd site && npx vitest run src/components/layout src/lib/seo.test.ts src/lib/typograf.test.ts
node scripts/budget.mjs --dist ../../../.builds/core                     # [chrome-dom] 423
node scripts/qa/lh.mjs https://localhost:4401 dist-report/lh --form both --runs 1 T27:karta-sayta T29e
# cookie: OUT_DIR=<tmp> PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 PUBLIC_YM_ID=test npm run build
```

### Заглушки и TODO

- Без изменений этапа 1: `TODO(media)` (OG и фавиконы), `TODO(content)` (версия cookies в Base), `TODO(convert)` (#quiz в баре `home`, `lib/storage.ts` в `actions.ts`).
- Не сделано: U+221A «√» в Onest — пересборка шрифтов скачивает исходники google/fonts и меняет хеши всем зонам → интеграция; `.fy-*` — ждёт префикс `fy` в `zones.json` (qa); кеш postbuild по sha (data, спайк d) — по желанию, не брал.

### Просьбы (`.builds/inbox/`)

- **convert** — тело `#napisat` в `<template>` (−≈ 20 узлов каркаса). **complex** — `ZhkCard menu` ≤ 9 узлов; ответы на «мелочи» 3–5. **qa** — `[chrome-dom]` 447 на `/zhk/**`, префикс `fy`, `lint-styles` EISDIR, `pending` `T27:karta-sayta`.

### Входящие (ответы)

- **qa-gates · og:title 404** — в сборке уже «Страница не найдена» (снят U+00A0 в этапе 1); порядок снятия теперь после `tpMeta` — не зависит от пробелов.
- **qa-gates · `[nbsp]`** — ✅ + U+00AD, тест. **qa-gates · футер без /zhk/** — ✅ «Все проекты» + тест `nav.test.ts`. **qa-gates · ZONES** — ✅ `qa-gates`.
- **qa-gates · llms.txt 4 КБ** — ✅ ≤ 4 096 байт (домен демо), D не нужно. **qa-gates · lock** — `parseLock()` пропускает `#`-строки (тест этапа 1), читалка — `firstSeen(path)`.
- **complex · мелочи 3–5** — ответ в их ящике; **data · postbuild быстрее** — не брал (24–32 с, рендер отдельно); **data · lock** — `firstSeen()` из `lib/published.ts`.

## Фаза 1 · этап 1 — SEO-слой и карта сайта (03.11.2026)

### Готовность

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений (204 файла) |
| `vitest run` | ✅ 574 теста, 37 файлов; новые — `morph` 6, `seo` 27, `schema` 14, `published` 10, `epoch` 3, postbuild + 2 (sitemap) |
| `zone-guard core` | ✅ чисто |
| Сборка зоны (`audit · open · 2026-11-01`) | ✅ 3 страницы + `robots.txt`, `sitemap.xml` (145 URL, 50 PNG планов), `llms.txt`; `closed` — robots с ИИ-группой, sitemap и llms не создаются («response body was empty») |
| LH 13.6, `/karta-sayta/` | ✅ mobile 100 × 4 (LCP 962 мс, CLS 0, крит. 49 КБ, LCP-узел — H1) · desktop 100 × 4 (LCP 262 мс) |
| LH `/404.html` | ✅ mobile и desktop 100/100/100 (без SEO) |
| `/karta-sayta/` бюджеты | HTML 16,8 КБ br (≤ 25), DOM 906 (≤ 1 000) |
| Overflow | ✅ 0 на 320–1600 (`/`, `/404.html`, `/karta-sayta/`) |
| Скриншоты 360 и 1440 | ✅ проверены глазами (контактный лист — `npm run shot`, см. «Как запускать») |
| `verify --zone core` | ❌ только `lint-styles` (EISDIR на симлинке `src/assets/media` в worktree — qa, просьба отправлена); с `--skip lint-styles` — `unit` по таймаутам чужих тестов при load ≈ 30 (по отдельности зелёные) |

### Что сделано

- **`lib/morph.ts`** — `typeForms(slug, roomsLegal)` (TYPE: nom · gen · short, евро по префиксу слага, D21) и `facetForms(facet, {euro})` (FACET: h1 · h1b · crumb · kw, хвост «… и евродвушки / евротрёшки»).
- **`lib/seo.ts` — `meta(t, ctx)` всех шаблонов §4** (D120 — та же форма `PageMeta`, + `ogTitle`, `ogType`, `published`, `modified`): TITLES/H1S 50 §50.8 дословно, DESCS по формуле «объект + «{count} от {min} млн ₽ на {asOf}.» + [застройщик] + [факты]»; варианты обязательной части подбираются так, чтобы влез «Застройщик — …» (`reqZ`); T18 — H1 08b §2; T27 — title §50.8 + H1 08b §4 по умолчанию, frontmatter `ctx.entry` поверх (T22, T23a, T27, T28, T28d), токены `{{d …}}` раскрываются. `INTENT`, `WAY_INTENT`, `intentOf()`, `INTENT_H1` — для `[intent-kw]`. `crumbs(path)` — цепочка canonical 50 §50.12 (лот → его планировка, FACET.crumb, «Корпус {k}», T18 — H1). `ogImage(t, zhk)` — 10 файлов D62, `og:image:alt` — `alt` кадра манифеста (`{z}-EXT`, `vl-EXT`), у разделов — `OG_ALT`. Файлы: `robotsTxt()`, `sitemapXml()`, `llmsTxt()`.
- **`lib/schema/`** — `graph(t, ctx)` по таблице 50 §50.9: T01 WebPage + полные WebSite/Organization; T03 sale/built — RealEstateListing (`datePosted` = min salesStart, AggregateOffer = `priceFrom`/`priceTo`/`counts.free`, seller → `#sz-{slug}`) + ApartmentComplex + СЗ → `#org`, presale — без offers; FAQPage — только при `ctx.faq` (T03, `/faq/`); T02, T06, T21, T23 — CollectionPage + ItemList (T02 — порядок портфеля); T04, T05, T15, T16 — CollectionPage; T07 — FloorPlan + AggregateOffer по свободным; T08/T08t — Apartment/SingleFamilyResidence без offers + заглушки; T22/T23a — NewsArticle/Article; T27 kontakty — ContactPage + RealEstateAgent#office, o-kompanii/o-proekte — AboutPage; T13 — ImageGallery; BreadcrumbList везде, кроме T01 и 404. `prod` — `contactPoint` RU-MOW/RU-MOS; `taxID` — только без демо (D32). Граф ≤ 3,3 КБ, ItemList ≤ 3 КБ.
- **`lib/published.ts` — полный реестр:** lastmod D93 (ЖК — лоты, стройка, документы; выдачи — `updatedAt` лотов; T11/T24 — стройка; T18 — `asOf` mortgage-programs; T19/T20 — `start`; T22/T23a — `updatedDate ?? date`; будущее — до эпохи); content (`src/content/{news,guides}/*.md`, схемы `NewsItem`/`GuideItem`) → T22, T23a, T21p; лоты по lock (проданные из `published-urls.lock` остаются в 200, D23); `applyLifecycle()` — источники 301 вне реестра, below — 200 с пометкой и вне sitemap; `indexable()` (= sitemap); `pageCtx(path)` — контекст meta/graph (ЖК, факты, планировка, лот, подборка, `stats`/`euro`/`zhkCount`/`townhouses` выдачи, акция + организатор, способ, страница); `siteMap()` — состав `/karta-sayta/`; `parseLock()`/`lockedUrls()`/`firstSeen()`.
- **Head.astro** — пропсы = `PageMeta` (`h1` строкой или частями; `[h1-title]` — только у i и c), OG по `ogImage()`, JSON-LD по умолчанию `graph(t, {path})` (`jsonld={false}` — без разметки).
- **Эндпоинты:** `pages/robots.txt.ts` (closed — 13 ИИ-ботов `Disallow: /`, общий агент открыт, 2 Clean-param; open/prod — Sitemap), `pages/sitemap.xml.ts` (open/prod; T07 — PNG плана), `pages/llms.txt.ts` (open/prod; 5 ЖК с фактами и `feedDescription()`, квартиры, покупка, компания; 4 037 знаков ≤ 4 096). postbuild шаг 6 — `<image:image>` T03/T13/T22/T23a из JPEG `<img src>` собранной страницы (≤ 10).
- **`scripts/seo/epoch.mjs`** — `--check` (ISO, ≥ ANCHOR, ≤ сегодня МСК), `--print`, `--write YYYY-MM-DD [--apply]` (re-anchor: lock + 301 исчезнувших `sdacha-*` в `lifecycle.json`); `seo/lifecycle.json` читает `published()` и `hosting.config.mjs`. Запись эпохи — интегратор фазы 2.
- **`/karta-sayta/`** (`pages/karta-sayta.astro`, CSS `.site-map*` — `ui.css`, hero — `layout.css`): указатель — группа слева (sticky ≥ 64em), ссылки колонками справа; разделы → 5 ЖК (стадия, разделы, «Квартиры по типам», планировки по площади) → подборки → покупка → акции → новости и журнал → компания и правовая; только i, без лотов и T09k, без цен и счётчиков; H1 «Карта сайта · Все разделы, жилые комплексы и их планировки», строка «144 страницы · 5 ЖК · 50 планировок · 27 подборок · 7 способов покупки».
- **Попутно:** `tpMeta()` — U+00A0/U+202F → пробел (`[nbsp]`, просьба data); типограф не рвёт домены («наш.дом.рф») и не склеивает «Евро-4 108 м²» в число; `404.astro` — `meta('T29e')`; `astro.config.mjs` `ZONES` + `data`; `test:data` + `src/pages/feeds`; `.btn--tertiary` — цвет поверхности (на `.surface--dark` — night-text), `.img .badge--ai` переносится в кадре.

### Спайк h (с complex): реальная T01 + SEO-слой core

Стенд — копия сборки complex (`.builds/complex`, этап 1) + title, description и JSON-LD `graph('T01')` core (992 Б), весовой LCP-кадр (`padIsobmff`, 10 кандидатов), `h2.mjs` :4401, load 18–22.

| Метрика | Цель | Итог |
|---|---|---|
| LH mobile × 5 | 100 × 4 в 5 из 5 | ✅ 5/5; LCP 1 351 · 1 351 · 1 352 · 1 353 · 1 360 мс, TBT 0, CLS 0, крит. 111,4–111,9 КБ |
| LH desktop × 1 | 100 × 4 | ✅ LCP 367 мс, крит. 174 КБ |
| HTML T01 | ≤ 30 КБ br | ✅ 23,2 КБ (complex 22,9 + SEO-слой 0,3) |

Вывод: SEO-слой на T01 стоит +0,3 КБ br и не трогает LCP; бюджет HTML T01 — с запасом 6,8 КБ. Остальные цифры complex (DOM 1 121, инлайн-CSS 7,3, `.rest` 16/24 < 37.5em) — `docs/zones/complex.md`.

### Как звать (для зон)

```ts
import { meta, crumbs } from '~/lib/seo';
import { graph } from '~/lib/schema';
const path = Astro.url.pathname;
const m = meta('T07', { path });                       // недостающее (проекции, stats) — по пути, pageCtx()
// <Head slot="head" {...m} jsonld={graph('T07', { path })} />   — без jsonld Head ставит graph(t, {path}) сам
// <Breadcrumbs items={crumbs(path)} />, <h1><span class="main">{m.h1.main}</span> <span class="rest">{m.h1.rest}</span></h1>
// T03: graph('T03', { path, images: [await jpeg('tz-EXT'), …], faq }); /faq/: graph('T27', { path, faq });
// T22/T23a/T27/T28: meta(t, { path, entry: {title, h1, description, date?, updatedDate?} })
```

### Как запускать (этап 1)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/core
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build core      # audit · open · 2026-11-01 → .builds/core
bash site/scripts/qa/zone.sh serve core &                                # https://localhost:4401
cd site
npx vitest run src/lib/seo.test.ts src/lib/morph.test.ts src/lib/schema src/lib/published.test.ts scripts/seo
node scripts/qa/lh.mjs https://localhost:4401 dist-report/lh --form both --runs 1 T27:karta-sayta T29e
node scripts/qa/shot.mjs https://localhost:4401 dist-report/shots --widths 360,1440 /karta-sayta/
node scripts/seo/epoch.mjs --check                                       # seo/epoch.lock (нет — эпоха не прибита)
# closed: OUT_DIR=… PUBLIC_SITE_ENV=audit INDEXING_MODE=closed LEGEND_EPOCH=2026-11-01 npm run build — robots с ИИ-группой, без sitemap и llms
```

### Заглушки и TODO

- `TODO(media)` в `Head.astro`: 10 OG `public/og/*.jpg` (make-og) и фавиконы — пути и alt уже по D62.
- `TODO(content)` снят из `published.ts`: новости и статьи читаются из `src/content/{news,guides}/*.md`, пока каталогов нет — T21p/T22/T23a нет в реестре.
- `TODO(buy)` (data): `familyLimitPrice()` 18,75 млн — до `mortgage-programs.json`; `lastmod` T18 появится с его `asOf`.

### Просьбы (`.builds/inbox/`)

- **complex** — перейти на `meta()`/`graph()` (T01, T02, T03: `images`, `faq`), убрать `components/zhk/meta.ts`.
- **data** — `src/lib/catalog/seo.test.ts` перевести на `meta('T08')` или удалить (те же проверки — в `src/lib/seo.test.ts` по 833 страницам); читалка lock — `firstSeen()`.
- **content** — frontmatter → `ctx.entry`; FAQ `/faq/` → `graph('T27', {faq})`; формат `src/content/{news,guides}`.
- **catalog, lot, buy, convert** — как звать `meta`/`graph`/`crumbs`, «одна правда» с `pageCtx().stats`.
- **qa** — `lint-styles` EISDIR в worktree; префикс `fy` у core в `zones.json`; `testTimeout` для unit под нагрузкой; снять `pending` у `T27:karta-sayta`.
- **qa-gates** — список экспорта SEO-слоя для `seo-assert`. **media** — OG и alt.

### Входящие (ответы)

- **complex · meta()/graph() T01, T02** — сделано (см. выше); ItemList T02 — vl, tz, oy, sl, sg.
- **complex · спайк h** — итог выше; **D на `.rest` T01 16/24 < 37.5em** — решение ядра (правка 30 §30.4.3 или короче `.rest` в 50 §50.8): передаю оркестратору, в `docs/spec` не пишу. До решения у complex — `.hero--home .rest` 16/24.
- **complex · мелочи:** 1 tertiary на dark — ✅ `base.css`; 2 перенос `badge--ai` — ✅ `.img .badge--ai` (`max-inline-size`, `white-space: normal`); 3 U+221A в Onest — этап 2 (пересборка шрифтов меняет хеши всем зонам, нужен venv fontTools); 4 `.fy-*` — после префикса `fy` в `zones.json` (qa); 5 футер на 360 (1 861 px) — этап 2, сверю со схемой 30 §30.8; 6 порядок `@layer` — правило: зональный critical CSS импортировать после `Base` (или начинать файл оператором `@layer reset, tokens, base, layout, components, utilities;`); витрина plans — сообщить plans.
- **data · ZONES, test:data, tpMeta, lock** — ✅ все четыре; postbuild быстрее (кеш по sha) — этап 2.

## Фаза 0

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `npm run build` (dev → closed) и сборка `audit` · `open` | ✅ 2 страницы (`/`, `/404.html`), postbuild без предупреждений |
| `astro check` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 171 тест: routes, query, legend, format, typograf, plural, seo, L0, postbuild, hosting |
| `scripts/qa/h2.mjs` | ✅ HTTP/2 + br q11, заголовки `hosting({mode, local: true})`, 301 на слэш, 404, Range, HEAD, HTTP/1.1 для linkinator |
| Lighthouse 13.6, временная главная, `open`, × 3 | ✅ mobile 100/100/100/100 (LCP 0,90 с, TBT 0, CLS 0) · desktop 100/100/100/100 (LCP 0,24 с) |
| Lighthouse, `closed` (bot-meta), mobile | ✅ SEO 100 — спайк `is-crawlable` на T01-каркасе проходит |
| `/404.html` mobile и desktop | ✅ 100/100/100 (без SEO) |
| Горизонтальный скролл | ✅ 0 на 320, 360, 390, 412, 768, 1024, 1280, 1440, 1600 (`/`, `/404.html`) |
| `[header-fit]` 1024 и 1280 | ✅ `scrollWidth = clientWidth` (944 и 1152) |
| Бюджеты каркаса | L0 357 Б br (≤ 358) · L1 815 Б br, инлайн (≤ 819) · frame 2,1 КБ br (≤ 4) · инлайн-CSS 5,8 КБ br (≤ 9) · `site.css` 2,6 КБ br (≤ 12) · Onest 23,5 КБ, SS4-cyr 12,5, SS4-lat 7,0 |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
npm ci
npm run qa:cert                      # scripts/qa/{key,cert}.pem (вне git)
npm run build                        # prebuild: tokens --check + ph-stub; astro build; postbuild
PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 npm run build   # сборка для LH (D106)
PORT=4401 INDEXING_MODE=open npm run serve                                       # h2.mjs
PORT=4401 npm run test:lh            # scripts/qa/lh.mjs <base> <out> [--form mobile|desktop|both] [--runs 3] [url…]
PORT=4401 npm run test:overflow      # scripts/qa/overflow.mjs <base> /,/404.html 320,360,390
npm run check && npm run test:unit
npm run dev                          # витрина /dev/core/ (только astro dev)
npm run tokens                       # tokens.json → src/styles/tokens.css
PYTHON=/Users/ak/sources/experiments/furniture-site/.venv/bin/python npm run fonts   # google/fonts@2fe1e8c6 → public/fonts, fonts.css, TTF
npm run firebase:config -- --mode open --public dist --out firebase.json
```

## Что сделано

- **Каркас:** `package.json` (версии 60 §60.1; + `lucide-static@1.66.0` для media, `@types/picomatch`), `.nvmrc` 24.21.0, `tsconfig.json` (strict, `erasableSyntaxOnly`, `~/*`), `astro.config.mjs` (60 §60.5: проверки профилей, CSP, env-схема, витрины `src/dev/<zone>.astro` только в dev — подключаются, если файл есть), `.prettierrc.json`, `.env.example`, `.firebaserc`, `../.gitattributes` (LFS), `../.gitignore` (60 §60.2).
- **Хостинг:** `hosting.config.mjs` (код 60 §60.11), `scripts/firebase-config.mjs` → `firebase.json` (вне git), `hosting.test.ts`, `seo/lifecycle.json` `{v: 1, below: [], redirects: []}`.
- **postbuild** (`scripts/postbuild.mjs`): 0 — L1 инлайн; 1 — дефисы; 2 — CSS предохранителя D83 по `data-start`/`data-end`; 3 — CSP-хеши по странице; 4 — `modulepreload`; 5 — удаление неиспользуемых оригиналов кадров (Astro копирует в `_astro/` каждый импортированный мастер и кроп).
- **`scripts/no-preload-helper.mjs`** — Vite-плагин: снимает обёртку `__vitePreload` (≈ 0,9 КБ br и статическая связь frame → boot); без него L1 не встраивается.
- **Токены:** `src/data/tokens.json` (30 §30.2 + `motion` 40 §40.2 + `contrast[]`), `scripts/build-tokens.mjs` → `src/styles/tokens.css` (clamp по 30 §30.4.2, семантика и под-темы 30 §30.3.1, слои §7.3 В).
- **CSS:** `@layer reset, tokens, base, layout, components, utilities`; критический — `reset`, `tokens`, `fonts`, `base`, `layout`, `utilities` (инлайн); `site.css` → `ui.css` (мега-меню, `#menu`, диалоги, шторки, вкладки, чипы, футер, тост, `HorizonMeter`, reveal и переходы 40 §40.6) — `<link>` после слота `hero`. `<style>` в `.astro` и `style=` нет.
- **Шрифты:** `scripts/build-fonts.sh` (D40): `public/fonts/onest-400-600.<sha8>.woff2`, `ss4-48-400-{cyr,lat}.<sha8>.woff2`, `src/styles/fonts.css` (фолбэки 30 §30.4.1), `src/assets/fonts/{onest-500,onest-600,ss4-48-400}.ttf` для resvg и fontkit, `fonts.json` для preload.
- **Слои JS:** L0 — `components/layout/l0.ts`; L1 — `components/layout/boot.ts` (код 60 §60.8.1); L2 — `components/layout/frame/{frame,header,mobilebar,actions,toast,goal,track-focus}.ts`; L3 — `components/ui/motion.ts`; фолбэк диалогов — `components/ui/dialog-fallback.ts`; острова core — `ui/islands/tab-set.ts`, `layout/islands/cookie-banner.ts`.
- **Каркас страницы:** `layouts/Base.astro` (сигнатура §7.3 Г), `components/layout/{DemoBar,Header,MegaMenu,SubNav,MobileMenu,Footer,MobileBar,Breadcrumbs,CookieBanner}.astro`, `consent.ts`, `nav.ts` (состав меню из `published()`), `chrome-data.ts` (фикстура, см. ниже).
- **UI §7.3 Г:** `components/ui/{Disclaimer,Img,Badge,Icon,Dialog,Sheet,Tabs,Button,Chip,HorizonMeter}.astro`, `disclaimer.ts` (тексты 70 §70.2–70.3, §70.15), `horizon.ts`, `icons.ts`, `brand/{wordmark.svg,wordmark.py,mark.svg}`; `components/seo/{Head,JsonLd}.astro`.
- **lib:** `routes.ts` (листинг 50 §50.1 + `url.*`, `match`, `build`), `query.ts` (50 §50.2), `published.ts` (D79), `format.ts`, `typograf.ts` (+ правило номеров документов «50-00-000001-2024»), `plural.ts`, `legend.ts` (10 §10.3 + `expand()` токенов `{{d}} {{m}} {{q}} {{y}}`), `seo.ts` (`fitTitle`, `fitDesc`, `robotsMeta`, `canonical`, `ogFile`), `images.ts` (пресеты 30 §30.9.4 / 90 §90.15.3, манифест, AVIF + JPEG), `phone.ts`, `heading-ids.mjs`.
- **Контракты:** `src/types/contracts.ts` — `FormId`, `Place`, `LeadContext`, `BarProfile`, пропсы `Base`/`Disclaimer`/`Img`/`Badge`/`Dialog`, id и якоря (Д), `data-*` (Е), CSS-переменные (В), 14 островов с бюджетами (Ж).
- **Страницы:** `pages/404.astro`; временная `pages/index.astro` (TODO(complex)); витрина `src/dev/core.astro`.
- **QA (по заданию, владелец — qa):** `scripts/qa/{h2.mjs,lh.mjs,overflow.mjs,cert.sh}`.

## Заглушки и TODO для других зон

С 03.11.2026 (правки по ревью фундамента, D121, D125) межзонные компоненты §7.3 Г и 14 островов лежат **по путям владельцев** с контрактными пропсами (`src/types/contracts.ts`) и меткой `TODO(<зона>)`: зона заполняет свой файл, файлы core не трогает.

| Зона | Заглушка в `main` | Что core уже подключил |
|---|---|---|
| data | — (фикстура каркаса удалена) | `chrome-data.ts` — адаптер над `lib/catalog` (`company`, `zhkView`, `getQueueLegal`/`queuesOf`, `market.fetchedAt`); `horizon.ts` — `LotView['view']`, `viewLine()`/`viewLineKind()`; `disclaimer.ts` — `QueueLegal`; `published()` — T05/T05t/T16 из `seo/landings.json`, T07, T08/T08t, T09k, T20; L0 — preload `~/.generated/catalog.json?url`; prebuild 60 §60.6 шаги 1–4 (D108) |
| plans | `components/{genplan,floor,location}/*.astro` | `<PlanSvg>` с `PlanSvgProps`; входы `catalog.css` → `plans/index.css` |
| catalog | `catalog/LotCard.astro`, `catalog/islands/{lot-filter,fav-list}.ts`, `styles/catalog/{catalog,index}.css` | вход `catalog.css` (`@import` catalog, lot, plans) |
| lot | `lot/PlanCard.astro`, `lot/islands/{plan-viewer,genplan-map}.ts`, `chess/islands/chess-grid.ts`, `styles/lot/index.css` | — |
| complex | `zhk/ZhkCard.astro` (вариант `menu` — разметка мега-меню), `zhk/islands/{hero-video,gallery-view}.ts`, `styles/zhk/index.css` | `MegaMenu` рисует `<ZhkCard variant="menu">`; вход `site.css` → `zhk/index.css` |
| buy | `buy/{Raschet.astro,disclosure.ts}`, `buy/islands/{mortgage-calc,installment-calc,family-check}.ts`, `styles/buy/{buy,index}.css` | `<Disclaimer kind="mortgage·installment·offer">` рисует `Disclosure` (`disclosureFor()` или проп `disclosure`) |
| convert | `forms/{LeadForm.astro,frame.ts}`, `quiz/Quiz.astro`, `forms/islands/lead-form.ts`, `quiz/islands/quiz-flow.ts`, `styles/forms/index.css`; `LeadDialog`, `WriteSheet` — как были | `frame.ts` зовёт `initForms()`; вход `site.css` → `forms/index.css` |
| content | `styles/content/index.css` | вход `site.css` → `content/index.css`; версии согласий в Base — `TODO(content)` |
| media | — | фикстура `lib/media.fixture.json` = весь шот-лист (91 кадр + 265 кропов, D118), `ph-stub.mjs` рисует их в `.cache/media-ph/`; во временном спрайте `horizon` площе, у леса — `trees` (ревью P2-14) — **просьба media:** то же в настоящем спрайте 95 иконок, проверить на 16 px при DPR 1 |
| qa | — | `known.json` очищен: нарушения core исправлены (`[css-owner]`, `[important]`, `#id`, HEX `theme-color`, prettier) |

## Решения и отклонения

1. **Шапка ≥ 80em:** «Стройка» и «Акции» в верхнем уровне — только с 100em, на 80–99.99em они в «О компании ▾» (правило «при нехватке» D88): иначе `[header-fit]` на 1280 не проходит (нужно ≈ 1 330 px при контейнере 1 152).
2. **SS4 без `locl` и `calt`:** с ними `ss4-48-400-cyr` — 15,1 КБ при пороге 13,5; без — 12,5 КБ (болгарские и сербские формы для русского не нужны).
3. **L0 — регулярка разделов по префиксу** (`/zhk/…/kvartiry|shahmatka/`, `/kvartiry/`, `/taunhausy/`) вместо точных паттернов ROUTES: иначе L0 ≈ 0,5 КБ br.
4. **L1:** `touchstart` убран (его покрывает `pointerdown`), без `readyState`-ветки (модуль выполняется до `load`). Ключи `import.meta.glob` — с `base`.
5. **Вордмарк** — символ `#brand-wordmark` в инлайн-спрайте шапки (вместе с 5 символами 1Э), шапка и футер — `<svg><use/></svg>`; 3,4 КБ raw (≈ 1,3 КБ br).
6. **Оговорка `zhk` без `zhk` и `queue`** — все очереди сайта (текст Г: футер, выдача), без нового пропса.
7. **Бар `presale`:** `aria-label` «Узнать о старте продаж» — начинается с видимого «Узнать о старте» (2.5.3); в §1.2 А — «Сообщить о старте продаж» (не содержит видимый текст).
8. **Мобильное меню:** у «Электронная почта» нет иконки (30 §30.15 «текстом»).

## Открытые вопросы к ядру

Закрыты 03.11.2026: 1, 2 → D107 (L0 ≤ 0,55, L1 ≤ 1,2, L2 ≤ 3,4); 3 → D114 (`svg.hm__bar`); 4 → D118; 5 → D117 (`viewport-fit=cover`). Новых нет.

## Просьбы data → core (03.11.2026) — выполнены (D108, D125)

Фаза 0 data сдана (`docs/zones/data.md`). Файлы core data не правила; ниже — что поменять, чтобы фикстуры каркаса стали адаптерами реальных данных. Импорты — относительные с `.ts` (тесты идут без `vitest.config.ts`).

1. **`package.json`:** в `prebuild` после `build-tokens --check` — `node scripts/catalog/check.mjs && node scripts/catalog/client.mjs && node scripts/catalog/landings.mjs --check` (60 §60.6 шаги 3–4; без `client.mjs` импорт `~/.generated/catalog.json?url` на чистом клоне падает). Скрипты: `"catalog": "node scripts/catalog/generate.mjs"`, `"test:data": "vitest run src/lib/catalog src/lib/pricing.test.ts scripts/catalog"`.
2. **`.prettierignore`:** `src/data/catalog/` (лот на строку, 10 §10.10 п. 7 — prettier развернёт 1 984 строки) и `src/.generated/`.
3. **`components/layout/chrome-data.ts` → адаптер:**
   - `company` — `getCatalog().company` (`lib/catalog/load.ts`; схема `Company` §7.3 А3, `founded` — год легенды) или `~/data/company.ts` напрямую; поля совпадают, у `channels` есть ещё `whatsapp`.
   - `ZHK` — `zhkView(id)` (`lib/catalog/indexes.ts`): `id, slug, name, saleState, format, highway, km, keysQuarter, salesStart, queues` — те же имена; `gates` — `{chess, hod}`, `gallery` остаётся за манифестом media. `saleState` ВЛ — `presale`, у очередей concept счётчиков нет (D82).
   - `getQueueLegal(id)`, `queuesOf(zhk)` — `indexes.ts`; поля `QueueLegal` §7.3 А2 + `id, projectId (было zhk), n, saleState (было status)`; номера РВЭ и РНС — из `projects.yaml` (у фикстуры другие).
   - `MARKET_FETCHED_AT` — `getCatalog().market.fetchedAt` = **2026-11-01** (в фикстуре 2026-10-28).
4. **`components/ui/horizon.ts`:** тип вида — `LotView['view']` (`src/types/catalog.ts`): `side` — `ViewId` стороны (`water…street`), а не буква фасада; природу даёт `isNature(side)`. Строка — `viewLine(view)` (`lib/catalog/status.ts`, D66), ветка для иконки — `viewLineKind(view)`: `km` · природа · `sun`. `assertView` — без изменений (note есть всегда при `horizonKm < 1`).
5. **`lib/published.ts`:** T05/T05t/T16 — `seo/landings.json` `pages` (или `landings()`); T07 — `plansOf(zhk)` (`PlanView.url`); T08/T08t — `lotsOf({scope: 'pages'})` → `lotView(l).url`, ix `c`, canonical — `lotView(l).plan.url`; T09k — корпуса n ≥ 2 со свободными (`lotsOf({buildingId})`); T20 — `publishedOffers()`; `lastmod` лота — `updatedAt` (D93).
6. **L0:** preload JSON — `import catalogUrl from '~/.generated/catalog.json?url'` (проверено: в сборке — `/_astro/catalog.<hash>.json`, 6,4 КБ br).
7. **`seo/landings.json`** (владелец — core) пишет `scripts/catalog/landings.mjs` (data) на 2026-11-01 через тот же prettier; 10 §10.1 называет вход `scripts/seo/landings.mjs` — можно обернуть его вызовом `landings()` или перенести скрипт. В `near` — поле `fail`.
8. **`meta()` T08/T08t (фаза 1):** формулы 50 §50.8 и `TYPE` сейчас собраны в `src/lib/catalog/seo.test.ts`; когда появятся `lib/seo.ts:meta()` и `lib/morph.ts`, тест переходит на них (проверки те же: уникальность 670 лотов в `closed` и `open`).

## Спайки фазы 0 (03.11.2026, тех-лид)

Итоги и цифры — журнал SPEC, строка 1.2. Страницы — `src/dev/spike-{t01,t04,t08}.astro` и блоки-заглушки `spike-blocks.astro` (core, маршруты `/_spike/{t}/` только при `SPIKE=1`); прогон — `node scripts/qa/spike.mjs [a fouc b crawl serif] --runs 3` (qa), отчёт — `dist-spike-report/spike.json`.

**Что поменялось в каркасе**

1. **`base.css` ← `ui.css`:** вкладки (`.tabs__*` вместе с `html:not(.js) .tabs__list` и `.js .tabs__panel:not(.is-on)`), чипы (`.chip*`, `.chips`) и `HorizonMeter line` (`.hm--line`) — в критическом слое `base`. Они стоят в 1Э T01 (чипы подборок), T04–T08 (полоса фильтров, вкладки и «Вид» лота); при `<link>` в `<main>` до прихода `site.css` рисовались без стилей: при CSS +1,5 с на t01 — 53 расхождения стиля и геометрии (чипы), на t08 — 66 (вкладки показывали все панели, «Вид» — 16 px вместо 14), CLS 0,0166 mobile. После — 0 расхождений, CLS 0. Инлайн-CSS 5,7 → 5,9 КБ br (t08 с `plan.css` — 6,3 → 6,5; ≤ 9), `site.css` 2,6 → 2,2.
2. **`Base.astro`: слой `[data-nosnippet]` (бар, cookie) — после шапки и подменю, перед `<main>`** (было — в конце `<body>`). `<link>` в `<main>` останавливает парсер, и бар после футера появлялся только с приходом CSS: при троттлинге LH mobile — FCP +114 мс (t01), +316 (t04, `catalog.css`), +467 (t08, `catalog.css` + `buy.css`), а SPEC §6.7 требует бар с первой отрисовки на T04, T08, T09. Сейчас бар — в одном кадре с FCP, LH 100 × 4, CLS 0. Фокус: skip-link → шапка → бар → `<main>` (skip-link ведёт в `#main`). Порядок `<body>` в 60 §60.5 в этом пункте устарел — правка зафиксирована в журнале SPEC 1.2.

**Наблюдения (решать владельцам)**

- `frame/header.ts` ставит `html.cta-in-view` по IO на `[data-hero-cta]` и на профиле `lot`, хотя SSR Base для `lot` его не ставит: после L2 бар T08 прячется, пока ◀ целиком во вьюпорте. Сверить с D88 (на лоте цена — в баре).
- `<Img>` в контейнере «по содержимому» (grid `justify-items: start`, как у `.site-hero`; inline-flex) до загрузки кадра имеет бокс 0 × 0 — первая версия спайка t01 дала CLS 0,28 (mobile) и 0,16–0,46 (desktop) в каждом прогоне, где AVIF приходил после первой отрисовки. `.site-hero` — не для кадров; hero T01/T03 (complex) — кадр блоком на всю ширину. FOUC-проверка спайка теперь задерживает и AVIF (+2 с).
- H1 главной на 360: `.rest` — 3 строки («Новостройки бизнес- / и премиум-класса / в Подмосковье»: типограф держит предлоги), 20 §20.5 ждёт 2 (+26 px; диагностика D98) → complex, content.
- D40 подтверждён: preload SS4-cyr на мобайле (вариант `ss4all`) не меняет ни LCP, ни критические байты — SS4 и без preload скачивается до конца LCP-кадра (H1 в hero); экономии «−13 КБ» в LH нет, вреда тоже. Без preload Onest — CLS 0,023 на T04 desktop (> 0,01): preload Onest обязателен.

## Правки по ревью фундамента (03.11.2026, интегратор)

Итог по каждой находке — `docs/reviews/foundation-fixes.md`, решения — SPEC D107–D125. Для core главное:

- **Бюджеты** (D107): L0 ≤ 0,55 КБ br (448 Б с preload JSON), L1 ≤ 1,2 (1 075 Б с 14 островами), L2 ≤ 3,4 (frame 2,0) — `JS_LAYERS`, `BOOT_MAX`.
- **Каркас:** вордмарк в футере — `fill="currentColor"` на `<symbol>`; skip-link в фокусе — chalk-0 на ink-900 (`:where(.demo-bar) a`); `DemoBar` — многоточие у текста, ссылки вне клипа; бар — пороги container query по content-box (21.5em, хвост — 24em): 3 слота с 360; кнопки — иконки 20/24/16 и `vertical-align: middle`; навигационные списки без подчёркивания (2 px по hover и фокусу); юр. полоса ≤ 100ch, `.disclaimer` ≤ `--measure`; ссылки футера < 64em — цель 44; резерв бара — в футере; тост — рамка pine-800; cookie < 24.375em — кнопки уже; `наш.дом.рф` — без пробелов в `<a>` (`ExtLink.astro`, в `.prettierignore`); `HorizonMeter scale` — засечки только со шкалой; `#menu` — стадия строкой, порядок 20 §20.2.4, Telegram с иконкой, почта на колонке иконок, подпункты 16/24, номер — цель 48; мега-меню — поток по колонкам на сетке карточек, бейдж карточки по низу; шапка — D116; крошки внутри `.container` не отступают дважды; `.chips` держат ширину.
- **Кит** (D115): `field check choice seg slider fold status shead data-table pager empty skel` в `ui.css`, `SectionHeader.astro`, витрина `/dev/core/` — все состояния 30 §30.20 п. 3 (`:autofill` и фокус — интерактивно).
- **SEO:** `meta()` и `graph()` — сигнатуры D120 (заглушки той же формы), нормативные тексты — фаза 1.
- **Фаза 1, этап 1 (сделано — раздел выше):** нормативные `TITLES/DESCS/H1S` 50 §50.8 и `morph.ts`; схемы 50 §50.9; `/karta-sayta/`, robots, sitemap, `llms.txt`, OG-привязка.

- accept 2026-11-03 18:50 · `fabe4e0` · verify --zone core: ❌ красный (dist-report/verify.md) — `lint-styles` EISDIR на симлинке медиа worktree (qa); прочее — см. «Фаза 1 · этап 1»

- accept 2026-11-03 19:41 · `bbf2c51` · verify --zone core: ❌ красный (dist-report/verify.md) — `lint-styles` ENOENT на висячем симлинке `src/assets/media` worktree (qa), `unit` — таймаут `spike-lib.test.ts` под load ≈ 18 (отдельно зелёный); с `--skip lint-styles`: check, unit 730/731, zone-guard, contract, build, budget, seo-assert, link-graph, uniqueness — ✅, красные только чужие `html-validate` (JSON обрезан без `-c`, qa; с конфигом — 0) и `feeds-assert` (88 `[yml]` param по справке — data ↔ qa-gates); LH и overflow — вручную ✅ (раздел «Фаза 1 · этап 2»)

- accept 2026-11-03 23:06 · `641b6d5` · verify --zone core: ❌ красный (dist-report/verify.md) — `seo-assert`, `link-graph` по чужим T27 (pending по шаблону, qa); с `--keep-going` ещё `lh` `[lcp-element]` (исправлено в `5c0214f`)

- accept 2026-11-03 23:34 · `5c0214f` · verify --zone core: ❌ красный (dist-report/verify.md) — только `seo-assert` (20) и `link-graph` (8): T27 других зон нет в `dist`, а `deliveredFn()` qa считает T27 сданным по `karta-sayta` (просьба qa); `--keep-going` — остальное ✅, LH 100

- accept 2026-11-04 01:41 · `6d0a9c8` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 12:21 · `3e31cfa` · verify --zone core: ❌ красный (dist-report/verify.md) — свои гейты зелёные; красные чужие: `seo-assert` 20 и `link-graph` 8 — T27 других зон, `deliveredFn()` считает T27 сданным по `karta-sayta` (исправлено qa-gates `c564946`, не в `main`), `lint-content` 2 — `[latin]` «vl-EXT» в `scripts/media/og.config.mjs` (media ↔ qa-gates). `--keep-going`: e2e ✓ 51 / ✗ 0 (motion.spec — маска крошек), LH 100 × 4 карта (LCP 933, TBT 0, CLS 0) · 100 × 3 404 (LCP 946), overflow, transfer, glyphs ✅

- accept 2026-11-10 15:10 · `56aa9b0` · verify --zone core: ❌ красный (dist-report/verify.md) — `zone-guard`: `src/styles/critical-base.test.ts` без владельца → перенесён в `components/layout/critical/base.test.ts`

- accept 2026-11-10 15:14 · `c6c2b65` · verify --zone core: ❌ красный (dist-report/verify.md) — `lint-content` «MAXВКонтакте» (каналы футера без пробела)

- accept 2026-11-10 15:32 · `35d185b` · verify --zone core: ❌ красный (dist-report/verify.md) — e2e 15: `#lead` на главной (ссылка по 80 §80.1), обрезка кольца в колонках футера и ленте чипов

- accept 2026-11-10 16:05 · `153b704` · verify --zone core: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 18:04 · `f342e01` · verify --zone core: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-26 12:26 · `84ea955` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-11-26 12:53 · `84ea955` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 06:19 · `0a28db9` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 07:09 · `0a28db9` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 07:54 · `cf8802c` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 16:54 · `83ed3cf` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 17:07 · `83ed3cf` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 18:19 · `c6f336c` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 20:04 · `589e6fa` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 20:07 · `589e6fa` · verify --zone core: ❌ красный (dist-report/verify.md)

- accept 2026-12-02 21:25 · `0253b52` · verify --zone core: ❌ красный (dist-report/verify.md)
