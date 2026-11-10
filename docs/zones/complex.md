# Зона complex — фаза 1

> Главная, портфель, ЖК, локация, галерея, документы, стройка (SPEC §7.2). Порт — 4405, `astro dev` — 4305. Ядро — SPEC §6, §7.3; модули 20 (§20.3–20.7), 30 (§30.9.1, §30.13), 40 (§40.4–40.6, §40.9), 50 §50.8, 70.
> Этап 1 из 3 (03.11.2026): **ZhkCard × 5, T01, T02, спайк h.** Этап 2 из 3 (03.11.2026): **T03 × 3 варианта (sale, built, presale), T12, T13 + `<gallery-view>`, `GalleryStrip`.** Этап 3 из 3 (03.11.2026): **T11, T24 «Ход строительства», T14, `/dokumenty/` «Документы» + финальный accept.**

## Ревью r1 (10.11.2026: spec, design, perf) — сделано и отклонено

Отчёты: `docs/reviews/zone-complex-r1-{spec,design,perf}.md` (ветка `551a582`). Ветка слила `main` (`5e8ec6f`: синк plans, qa, qa-gates) без конфликтов. Коммиты правок — `2410aaa`, `b6c2587` (старты продаж портфеля в `Base dates` T03), `dc64b8d` (кольцо кадров-ссылок, ленты `u-track`, цена presale одной строкой). Нумерация — как в задаче (1–32).

| № | Находка | Итог |
|---|---|---|
| 1 | P1 FAQ сданных обещает рассрочку (D50) | ✅ `priceAnswer`: built — «сразу или в ипотеку» (видимый FAQ = FAQPage); тест — в FAQ СЛ и СГ нет «рассрочк», у ТЗ есть |
| 2 | P1 площади ZhkCard по всем лотам | ✅ `saleArea()` (`data.ts`) — `lotStats` свободных + `areaRange`; лид B03 — та же функция формата (СЛ 92–182,2, не 91,8–318,1); потолки T02 = паспорт — `ceilingText()` («3,0–3,2 м»). Тест: факт площади карточки = `saleArea`, лид B03 содержит её же |
| 3 | P1 длина T01 / T03 на 360 | ◐ своё ужато (№ 14), T01 без изменений: свои блоки 8 662 ≤ 11 000, перебор — футер 1 736 и заглушки 4 351; snap-ряд блока 2 против 30 §30.9.1 не делаю — нужна D ядра (повтор просьбы в `inbox/core.md` 10.11) |
| 4 | P2 D83 у бейджа «Старт продаж» | ✅ `StageBadge.astro`: пара `data-before` brand / `data-after` «Продажи 1-й очереди открыты» ok — ZhkCard feature, grid, list (T01, T02) и compact на T03 «Другие проекты»; столбец «Стадия» T02 — пара текстом; T02 и T03 кладут `salesStarts()` в `Base dates` (`[fuse]`). ⏳ menu (каркас всех страниц) — нужна дата в `Base dates` каждой страницы (core, просьба) |
| 5 | P2 «Время в пути» без даты | ✅ `roadAsOf()` — дата оценки POI (у `minsToMkad` своей нет, data переслано); B06 — «Яндекс Карты, вт–чт… — оценка на 1 ноября 2026, не гарантия», T12 и FAQ — «оценка по Яндекс Картам на {date}» (70 §70.7) |
| 6 | P2 B15 пуст после конца акций | ✅ корень секции `OffersBlock` — `data-end` = `data-before` = max(`end`): после конца последней акции блока нет (концы уже в `Base dates.end`) |
| 7 | P2 ошибки текстов | ✅ `byHighway()` — «по Дмитровскому шоссе» (правило «-ое шоссе», иное — ошибка сборки), `finishWith()` — «с предчистовой отделкой», «6–7 квартир» / «до 3 квартир», «Пешком — детский сад в квартале (4 мин)»; тесты на все ЖК |
| 8 | P2 T13 без JS обещает действие | ✅ подсказка — `span.gal__hint`, видна только при `html.js` |
| 9 | P2 метка кадра стройки в «Новостях» T01 | ✅ заглушка `NewsBlock`: `aiLabel="photo"` у кадров `kind: build` |
| 10 | P2 пропсы ZhkCard сверх §7.3 | ✅ `eager` снят (первая `list` T02 — `lazy`; LCP T02 — текст). `upcoming` → один `dated?: boolean` (страница кладёт старты в `Base dates`) с `TODO(core)`: просьба ратифицировать или класть `salesStarts()` + `chipStarts()` в `Base dates` каркасом — тогда проп уйдёт |
| 11 | P0 axe B10 | ✅ заголовок DocCard tile — ссылка-растяжка на документ T14 (`#{id}` у DocCard full), PDF — вторым действием над растяжкой; нет T14 — `ul` сам `tabindex=0` + `aria-label`. axe (wcag2a/aa, 21, 22, best-practice) — 12 URL × 390/1440: 0 нарушений |
| 12 | P1 «·» в начале строки | ✅ `SEP = U+00A0 + «· »` (правило тире); все « · » строк фактов → `SEP` (B05, B06, B08, T11, T12, ZhkCard, hero, новости); тест на `SEP` и `whereLine`. Замер `typo.mjs` 13 URL × 320/360/390/1024: в своих блоках «·» в начале строки — 0 (было 59/45/36/30); остались чужие — метка ИИ «Визуализация · ИИ» в плитке 96 px заглушки новостей (core, `size s`) и `PlanCard` lot на ВЛ |
| 13 | P1 M2 — пустой кадр 0,8–0,9 с | ❌ в зоне не правится: разметка `data-reveal="frame"` верная, клип и таймер — `motion.ts` / `ui.css` core; просьба уже в `inbox/core.md` (perf r1), complex добавил вариант (а) — `loading = 'eager'` по IO с запасом 1 250 px. Проверено глазами: при обычной прокрутке к «Сервису» 1440 × 900 кадр есть |
| 14 | P1 длина T03 на 360 | ✅ < 37.5em «Архитектура · Отделка · Сервис» — одна полоса: три секции карточками snap-ряда 85 % (`.zhk-trio`, кадр 3:2 сверху — ссылка на T13, при фокусе snap снят); ≥ 37.5em — `display: contents`, три секции по 20 §20.7; схема B06 < 37.5em — на T12 (ссылка «Локация»), B03 — без подстрочника «N квартир». **ТЗ 17 854 → 15 479, ОЯ 17 620 → 15 372, ВЛ 16 729 → 14 422, СЛ 16 108 → 13 950, СГ 15 960 → 14 197**; свои блоки ТЗ — 11 115 ≤ 12 000, остаток — футер 1 736 и заглушки 2 628 (D core) |
| 15 | P2 линий горизонта > 6 | ⏳ проп `line` у `SectionHeader` — только в `zone/core`, в `main` нет (`astro check` упадёт на неизвестном пропе); после синка — `line={false}` всем, кроме 6 названных |
| 16 | P2 «линейка» в боксе схем | ✅ `.zhk-map` — белое поле без градиента, без padding, SVG вписан `object-fit: contain` |
| 17 | P2 snap-ряды и фокус | ✅ `.zhk-snap`, `.build__grid` (B08 T01, T24), `.zhk-trio`: поле 6 px под кольцо, `:has(:focus-visible)` — snap снят, `scroll-margin-inline` у элементов и класс `u-track` — track-focus core прокручивает элемент в фокусе целиком (`focus()` Chrome частично видимый элемент не прокручивает — замер: `scrollLeft` 0; с `u-track` — 276, элемент 76…245 на 412). Кадр-ссылка B04: `data-reveal="frame"` — на ссылке (клип шторки M2 срезал кольцо, e2e `keyboard`) |
| 18 | P2 `.rest` T01 на 320 | ✅ висячий дефис — U+2011 (`бизнес‑ и`), перенос после него невозможен (гейты нормализуют U+2011) |
| 19 | P2 табло T24 | ✅ ≥ 64em строка без готовности — «ввод» в 4-й колонке и тем же цветом, что у ТЗ/ОЯ |
| 20 | P2 панорама из «вида из окна» | ✅ `--d3` ≥ 64em — кроп `~21x9` / `~win-21x9` (рама окна целиком) |
| 21 | P2 T13 на телефоне без кадров | ✅ < 37.5em лид — «16 изображений» (рубрики — в чипах); первая плитка на 360 выше на ≈ 50 px |
| 22 | P2 ↗ сиротой в B10 | ✅ «Проектные декларации — на» + `.nowrap` «наш.дом.рф ↗» |
| 23 | P2 разные кварталы ZhkCard и hero | ⏳ формулировку бейджа `zhkStage()` выбирает data (переслано ревьюером: «ключи — …» или `readyQuarter`); hero T03 — «Ввод — {quarter}» по 20 §20.7 до ответа. Hero уже читает `zhkStage()` (просьба data: brand и 30 дней после старта) |
| 24 | P2 мелкие кадры «Концепции» | ✅ пара B04 ≥ 64em: первый кадр — вся колонка 7/12 3:2 (как «Двор»), второй — под ним на 7/12 колонки справа (так же «Отделка» и T07 lot) |
| 25 | P2 T02 ≥ 64em без кадров в 1Э | ✅ hero T02: H1 во всю ширину, лид и ◀ — 7/12, Dz + Dp — 5/12 справа: первая карточка на 1440 × 900 с y 722 (было 787), кадр в 1Э |
| 26 | P2 мелочи | ✅ чипы `/dokumenty/` ≥ 64em — в две строки (`flex-wrap`); кнопка ВЛ B05 — «Подписаться на новости» (одна строка); имена ЖК в таблице T02 — зона +4 px (`::before`, D102) |
| 27 | P2 `.section--cv` | ✅ класс на секциях ниже 1Э без `id` (B03, B05, B06, B21, B07, B15, B08/B09, B10, B12, B13; T01 — B02, «Где мы строим», подборки, квиз, «Как купить», доверие, стройка, новости, FAQ); hero, первая секция, якоря (`#gorizont`, B04, `#zayavka`) — без. В `main` правила нет — до синка core класс ничего не делает |
| 28 | P2 `sizes` стройки 56vw | ✅ `BUILD_WIDE` / `BUILD_LCP` — `col(7)` + полная ширина < 64em (на 1366 — 708 css → 720w) |
| 29 | P2 пара B04 без 540w | ✅ при `shown.length > 1` ряд ≥ 37.5em — `[540, 720, 1080, 1440]`; `sizes` пары — по новой раскладке (второй — 7/12 колонки) |
| 30 | P2 широкие плитки T13 1440w из 3:2 | ✅ `--d3` — кроп 21:9 (≈ −35…−40 % байт); ряд `[720, 1080, 1440]` у 2 × 2 и `--d2` — просьба о букве 90 §90.15.3 (`inbox/core.md`) |
| 31 | P2 CLS `/dokumenty/` desktop 0,0015 | ✅ хвост H1 хаба (`hero__h1-tail`) — своей строкой на всех ширинах (T24 «Ход / строительства», `/dokumenty/` «Документы / застройщика») |
| 32 | P2 запас склейки `site.css` 52 Б | ✅ новые правила — в критический CSS шаблонов; стили B03 (`.zhk-apt*`, только T03) перенесены в `critical/t03.css`: `zhk/index.css` **4 126 → 3 933 Б br** (−193); стили заглушек уйдут вместе с заглушками |

**Ящик (10.11, новое с финала этапа 3):**

| От | Что | Ответ |
|---|---|---|
| ревью media r1 (perf) | широкие плитки T13 1440w; скрытый второй кадр B04 | ✅ № 30; второй кадр B04 — снято ревью perf (запрос был от ленты B21) |
| ревью media r1 (design) | P1 hero 37.5–64em режет кровлю | ✅ `Hero.astro`: фокус по записи кропа брейкпоинта — `fy` (< 37.5em, `~m115`), `ty` (37.5–64em, `~3x2`, округление вниз), `fx`/`dy` (≥ 64em, `~21x9` у ЖК, мастер у главной); ТЗ 900 px — кровля в кадре (снимок) |
| ревью media r1 (design) | лента B21 повторяет кадры страницы | ✅ `stripFrames(…, pageFrames())` — кадры B04 и B02 в конец ленты |
| ревью media r1 (design) | T01: hero и feature — один кадр `vl-EXT` | ❌ 30 §30.9.1: кадр `ZhkCard` — `{zhk}-EXT`; разные кропы (`~m115` / `~4x5`) |
| ревью media r1 (design) | две плиты вида ВЛ почти одинаковы | ⏳ `same-as.json` media в `main` нет; счётчик `galleryCount()` — каркас: просьба core делать то же (иначе «Все N изображений» ≠ сетке) |
| ревью qa-gates r1 | метка кадра стройки в «Новостях» T01 | ✅ № 9 |
| ревью plans r1 | демонстрационный зал ВЛ на схеме, но не в списке | ✅ T12 «Район на карте» — строки офисов из пинов `office` (`locationPins`) с адресом |
| data | `salesStart` 30 дней после старта, бейдж — `zhkStage()` | ✅ `heroStage()` решает по `zhkStage()`; `nav.ts stage()` — core (уже на `zhkStage`) |
| media | фокус кропа брейкпоинта, пары видов, стройка, `sl-EXT` 3:2 | ✅ фокус (выше); пары — ⏳ после синка media; стройка и `sl-EXT` — правок не нужно |
| qa-gates | `[ai-badge]` по `kind: build`, `[words]`/`[text]` T03 | ✅ к сведению (у complex — № 9) |
| buy | B07, B15 — сигнатуры прежние | ✅ к сведению: заглушки той же формы, переключение — с влитием buy |

**Ещё по ходу (accept):** `[price-line]` 320 T01 — «Цена со старта продаж» вне `[data-price]` (`CardFact.lead`), цена — одной строкой; старты продаж портфеля — в `Base dates` T03 явно (пара «Старт продаж» в «Других проектах» не держится на совпадении с датой чипа).

**Просьбы (10.11):** core — `dated` / старты в `Base dates` (и пара в мега-меню), M2 вариант (а), буква ряда крупных плиток T13, D длины (повтор), `galleryCount` и `same-as.json`; qa — `scrollIdle` ждёт и прокрутку лент (плавный track-focus ≈ 300 мс), сценарий `gallery` без T03, снять запись `known.json` `place-self`.

**Проверено (10.11, нагрузка машины 30–35):**
- `astro check` 0 / 0 / 0 (414 файлов); vitest зоны 98 / 98 (5 файлов; новые: площади карточки, `SEP`, падежи, потолки, `focusY` вниз, FAQ без рассрочки, дата дороги, лента без кадров страницы, панорама 21:9, лид и подсказка T13, офисы T12); zone-guard — чисто; lint-styles — 0; prettier — чисто.
- axe 12 URL × 390/1440 — 0; `typo.mjs` — «·» в начале строки в своих блоках 0; горизонтального скролла — 0.
- verify `--keep-going` (`b6c2587`, 2 091 с): **LH 16/16 ✅**; `budget` ✅ — T03 HTML 25,0–26,4 КБ br, DOM 1 096–1 240, инлайн-CSS 8,4 КБ (≤ 9; +0,4 — B03 из `site.css`), T01 24,3 / 1 160 / 8,0; `first-screen` 143 проверки — 0 ошибок (T02 с Dz справа); `cells`, `crumbs`, `glyphs`, `photocontrast` ✅. e2e `keyboard` + `motion` по эталонам зоны после `dc64b8d` (412, 1440): кольцо кадров B04 — чисто; «весь `[data-reveal]` раскрыт» — ✅; остаток — «срез» в лентах до конца плавной прокрутки (qa).
- Глазами: T03 ТЗ 360 (полная), 1440 (полная, «Концепция», «Сервис» при прокрутке), 900 (hero); T02 1440; T13 360; T24 1440; `/dokumenty/` 1024; T01 360.

## Финал этапа 3 (10.11.2026) — продолжение после прерывания, accept

Ветка слила `main` (`30c1a0f`: синк data `dc08b67`). Коммиты: `b76e85e` (чип D83, `ZhkView`, hero T03, перенос ссылки СГ), `2671dbb` + `ed1fa1a` (H1 хабов).

| Что | Итог |
|---|---|
| Незакоммиченная работа прерванного запуска (hero T03) | ✅ доведена и закоммичена: ◀ L + M — сразу за фактами, Dz + Dp — под кнопками в DOM и на экране (порядок фокуса = видимому); ≥ 64em кадр уходит под шапку и подменю (`−(header-h + subnav-h)`), картинка `absolute` — бокс не растягивается мастером 16:9. `first-screen` 7 страниц × 13 окон (91 проверка) — 0 ошибок (было: ◀ 1366 × 657, H1 1920 × 1080, ◀ 320 × 568). Временные `scripts/_*.mjs` убраны из ветки |
| Чип акции до старта (ревью data r2, D83, 70 §70.6.4 п. 2) | ✅ `zhkChip()` (`data.ts`) + `PromoChip.astro`: идущая — «−5 % · до 01.03.2027», не начавшаяся — пара «−3 % · с 14.11.2026» (`data-before=start`) / «· до 15.12.2026» (`data-after=start`), ссылка прячется после `end`. ZhkCard (кроме `compact`, на T03 «Другие проекты» — `upcoming`) и hero T03; даты — `chipStarts()` / `offerEnds()` в `Base dates` T01, T02, T03 (`[fuse]` ✅). Тесты: 2 новых в `data.test.ts` |
| `TODO(data)` × 2 (ревью data r1/r3) | ✅ `finishAnswer` — `z.finishUpgrades`, метод дороги (B06, T12) — `z.minsToMkad.method`; `roadMethod` удалён. В зоне `TODO(data)` — 0 |
| Переполнение 320 (`first-screen [overflow]`) | ✅ СГ: «Все 11 квартир и 2 таунхауса в продаже» (335 px в колонке 288) — ссылка переносится (`.zhk-apt__more a`) |
| LH `[cls]` T24 0,038 | ✅ «Ход строительства» на 390–412 запасным шрифтом — 1 строка, SS4 — 2: подмена шрифта двигала табло на 50 px. `HubTitle.astro`: первое слово своей строкой < 37.5em (T24, `/dokumenty/`), текст H1 = `meta().h1`. Замер с шрифтами и без — одинаковые высоты на 360–1440 |

**Проверено (10.11, нагрузка машины 12–65):**
- `astro check` 0 / 0 / 0 (393 файла); vitest 2006 / 2008 (2 skip), 81 файл, зоны — 86 (`data.test.ts` 22); `zone-guard complex` — чисто (66 файлов, меток TODO 15, ждут зону 0); stylelint и `lint-styles` — 0; prettier — чисто. Сборка зоны — 28 страниц.
- **LH mobile, все 11 эталонов зоны — 100 / 100 / 100 / 100**, TBT 0: T01 1 203 мс · T02 924 · T03 tz/sl/vl 1 204–1 353 · T12 932 · T13 1 360 · **T11 1 205 · T14 929 · T24 940 · T27:dokumenty 940** (этап 3 — перезамер после фикса H1, CLS 0 у всех); desktop T01, T03 × 3, T13 — 100 × 4, LCP 322–326. `[lcp-element]` ✓.
- verify `--keep-going` (`b76e85e`, 1 515 с): ✅ check, lint-styles, contrast, zone-guard, contract src/dist, build, url-lock, media, overflow-360 (11 URL), transfer (11 эталонов), inp, glyphs; e2e — только известные (13, `dialogs.spec` — `#lead` convert / core).
- Глазами (360 и 1440, полные страницы через Read): T11 ТЗ, T24, T14 ТЗ и СГ, `/dokumenty/`; первый экран T03 ВЛ/ТЗ/СГ на 360 и ВЛ на 1440 (пара чипа «с 14.11.2026» рядом с «Старт продаж 14 ноября»), T01, T02, T24, `/dokumenty/` на 412.

**accept — ❌, красные гейты только чужие** (свои ошибки — 0; `zone.sh accept` останавливается после шага 4):

| Гейт | Ошибок | Причина | Чьё |
|---|---|---|---|
| `html-validate` | 1 | вывод JSON обрезается при разборе (`Unterminated string`); по сути — 22 × `popover` без значения у `SubNav` (в `zone/core` уже `popover="auto"`) | qa, core |
| `seo-assert` | 18 | `deliveredFn()` считает весь T27 сданным по `T27:dokumenty` — `/o-kompanii/`, `/faq/`… (content, convert) нет в `main` | qa (просьба 04.11) |
| `lint-ads` | 21 | 15 `[ai-badge]` — 5 `ZhkCard menu` мега-меню (рендеры `{zhk}-EXT`, «Визуализация · ИИ») на T11 × 2, T24: правило требует метку стройки у всех кадров ИИ страницы, core r2 оставляет в меню полную метку; 6 `[legal-zhk]` — `<p data-price>` без `data-queue` в заглушке `lot/PlanCard` (B03 ВЛ), у lot в `zone/lot` уже с `data-queue` | qa-gates (просьба 10.11), lot (синк) |
| `lint-content` | 4 | «трейд-ин» в `/404.html`, `llms.txt` (core, D37); `vl-EXT` в `og.config.mjs` (media) | core, media |
| `link-graph` | 8 | ссылки каркаса на несданные T27; `[karta]` без T03 (core: шапки групп карты) | qa, core |
| `uniqueness` | 9 | T03 `[words]` 691–859 < 900, `[text]` 0,73–0,79 < 0,8 — без текстов B04 и FAQ content (`zhkText`, `Faq` в `zone/content`) | content (просьба этапа 2) |
| `iptc` | 976 | кропы без XMP `trainedAlgorithmicMedia` | media |
| `layout` (шаг 6) | 49 | `[hyphen]` номеров разрешений в `<Disclaimer>` (футер, Dz) | core |
| `photocontrast` (шаг 6) | 1 | 360 × 740 T11: метка ИИ кадра стройки под `MobileBar` (683–740) — гейт берёт фоном кнопку бара; текст перекрыт, не «на фото» | qa (просьба 10.11) |

## Ревью r1 (04.11.2026: spec, design, perf) — сделано и отклонено

Отчёты: `docs/reviews/zone-complex-r1-{spec,design,perf}.md`. Ветка слила `main` (`606fbe4`: media, plans, qa, qa-gates) — настоящие кадры media, LCP-узел desktop — `img[data-lcp]`. Сводная нумерация — как в задаче (1–40).

| № | Находка | Итог |
|---|---|---|
| 1 | P1 D83: будущее время ВЛ без версий | ✅ FAQ (и FAQPage) без будущего времени: «Бронь — со старта продаж, 14 ноября 2026»; пары `data-before`/`data-after` — лид B03 «Планировки», H2 и форма B14 (до — «Узнать о старте продаж первым» + `waitlist`, после — «Продажи 1-й очереди открыты — узнайте о квартирах в офисе продаж» + [Перезвоните мне]), подпись зала (D9, с `{salesStart:text}`); бейдж hero T03 и T01 после старта — «Продажи 1-й очереди открыты». Тексты — `presaleCopy()` (`overview.ts`), тест: в FAQ и after нет «начнём/сообщим/объявим», after содержит фразу 70 §70.6.4 п. 2 дословно. T12–T14 ВЛ передают `salesStart` в `Base dates` (`[fuse]`). Та же пара — просьбой в `LeadFinal` (convert) |
| 2, 19 | P1 длина на 360 | ◐ сжато без отступа от 30: B08 на T01 — snap-рядом (1 470 → 925), B03 — callback строкой, B05 — 2 колонки и строка-ссылка, B06 — шапка первой; T01 15 293 → 14 7xx, T03 `tz` 17 9xx (кадры B04 теперь во всю ширину 4:5 по 30 §30.9.4, +130 на кадр). До 11 000 / 12 000 не достать: футер 1 736, заглушки соседей (T01 4 351, T03 2 628), каркас секций и `SectionHeader` (≈ 4 100 на T03) — арифметика и просьба о D (лимиты без футера или snap-ряд блока 2 T01 вместо «мобайл — стопка» 30 §30.9.1) — `inbox/core.md` |
| 3 | P2 «квартир» с ТХ | ✅ `lotsWhat()`/`freeWhat()`: «11 квартир и 2 таунхауса» (FAQ, лид B03, «Все … в продаже»); T02 hero — «627 в продаже: 625 квартир и 2 таунхауса» (`[data-count]` — первым числом всего); тест на СГ |
| 4 | P2 B05 число ТХ блока | ✅ ключ группы без числа ТХ, у диапазона — сумма по блокам («Блоки Т1–Т6 · 3 этажа · 36 таунхаусов · сданы в 2024»), у диапазона «сданы»; тест — сумма = `counts.townhouses` |
| 5 | P2 D55 не дословно | ✅ «5 лет на дом, 3 года на оборудование, 2 года на отделку по договору (по закону — не менее 3, 3 и 1 года)»: родительный после «не менее» — своей функцией, не `plural()` |
| 6 | P2 D82 в ленте B21 | ✅ кадр `ext`/`aer` с подписью манифеста в ленте → подпись под лентой (ВЛ: `vl-AER`) |
| 7 | P2 сырой `Project` | ✅ `classRows(ZhkView)` — `classSpec` проекции; `finishAnswer` — `z.finishUpgrades`, метод замера дороги (B06, T12) — `z.minsToMkad.method` (после синка data → main 10.11, `roadMethod` удалён); `TODO(data)` в зоне — 0 |
| 8 | P2 T12 утверждения без данных | ✅ «Окна многих квартир…» → «Что видно из окон — в паспорте вида каждой квартиры»; «электричкой до Москвы» снято (вид транспорта в данных POI нет); пустой «Транспорт» — короткая фраза + «Маршрут в Яндекс Картах ↗». 8 точек «Времени в пути» — ждут D core (новые данные) |
| 9 | P2 порядок фокуса hero T03 | ✅ DOM = экран на всех стадиях и ширинах: ◀ L + M сразу за фактами, Dz + Dp — под ними (как T01; `[dz]` — после H1 в блоке). Вариант «`order` только у built» first-screen отверг: sale на 320 × 568 — ◀ 508–564 при низе 552 |
| 10 | P2 мелочи | ✅ T24 «Сдан · ввод — 2025»; наш.дом.рф — `eisgsHref()`: `getQueueLegal().declaration.url`, у сданных — `eisgsUrl` документа, литерала нет (× 4); `namePrep(name)` — предложный падеж правилами из имени данных (тест на 5 ЖК, иной шаблон — ошибка сборки); двойной JSDoc снят; финал `/dokumenty/` — `data-place="final"` |
| 11 | P0 axe B09 | ✅ кадры B09 — ссылки на T13 с якорем (как B21); кадр вне галереи — лента сама `tabindex=0` + `aria-label` |
| 12 | P1 H1 T03 рвётся | ✅ плита ЖК — `container-type: inline-size`, `.main` — `min(var(--fs-h1), 14.5cqi)`, `overflow-wrap: normal`; плита 6/12 на 64–80em, 5/12 шире (специфичность `:not(.hero--text)` больше не перебивает 5/12 — ревью media r2); чип акции переносится (`flex-flow: row wrap`). Глазами: 1024 × 768, 1280 × 800 — «ЖК «Ольховый / яр»» |
| 13 | P1 T01 1024 × 768 | ✅ кадр `align-self: stretch` + `min-block-size: max(640px, 88svh)`, картинка — `position: absolute` (мастер 16:9 иначе растягивал бокс до 1 072 на 1920 × 1080), `.hero__wrap` — `padding-top: header-h + 48`, плита `z-index: 2`; 64–80em — плита 7/12, `.rest` 20/28, ◀ L и M в ряд (снимок 1024 × 768: верх плиты 245 при низе шапки 101) |
| 14 | P1 скрим T01 | ✅ `::after` снят; photocontrast на настоящем `vl-EXT` — 0 ошибок (390 × 844, 360 × 740, 1024 × 768, 1112 × 834, 1280 × 720, 1366 × 768, 1440 × 900, 1600 × 900; T01, T03 tz/sl/vl, 156 участков) |
| 15 | P1 полоска кадра над подменю | ✅ кадр уходит под шапку и подменю целиком (`margin-block-start: −(header-h + subnav-h)`), подменю непрозрачное — полоски нет; плита — на 24 px ниже подменю. Вариант ревью (`margin: 0` + 48) first-screen отверг: H1 1920 × 1080 — 554 при середине 540, ◀ 1366 × 657 — 611–667 при низе 641. Когда подменю переедет под hero (core) — поле вернётся к −header-h |
| 16 | P1 B04 без кадра | ✅ поле flip — только < 37.5em (и снято вовсе: кадр во всю ширину); в `--wide` кадр/схема — `order: -1`, поле — у текста явно (`:not(.zhk-map, .zhk-txt__media)`), не через `:last-child`. Глазами 1440: «Двор» и «Отделка» — кадры 7/12 слева |
| 17 | P1 M3 в сборке | ✅ шорткат `animation` и `animation-timeline`/`animation-range` — в разных `@supports` (lightningcss склеивал и одинаковые селекторы подряд — проверено); `hero.test.ts`: минификация как Vite — timeline отдельной декларацией, в шорткате `scroll()` нет |
| 18 | P1 T11 H2 месяца | ✅ `--fs-h4` Onest 500; акцент — `<time>` и проценты `--zhk-fg` |
| 20 | P2 переносы | ✅ `SEP` = « ·␣» (U+00A0 после «·»: точка не висит в конце строки) — где-строка `ZhkCard`, hero T03, B05, адрес T12, группы T14 и `/dokumenty/`, мета PDF, очереди; «${NBSP}— площадью»; «наш.дом.рф ↗:» — `.nowrap` |
| 21 | P2 `.rest` T01 | ✅ U+00A0 после висячего дефиса («бизнес-␣и␣премиум-класса»), `text-wrap: pretty` |
| 22 | P2 сетка | ✅ `ZhkCard` — 4 ряда (кадр · `__body` · CTA · Dz), на T01 ≥ 37.5em — `subgrid` ряда (CTA и Dz соседей на одной высоте); строки `/dokumenty/` — общие треки + `subgrid`; T14 — нечётная последняя карточка во всю ширину; T13 — `gridSpan()`: без дыр при 10/15/16/18 кадрах (последний — на 2 колонки или панорамой 3 : 1, тест); «Паспорт» 3 × 2 до 80em |
| 23 | P2 ритм | ✅ `:is(.hero--home, .hero--zhk) + link + section` и после dark — `.zhk-hz--dark + section` (`.surface--*` — класс core, `[css-owner]`; dark-блок complex перед секцией есть только B02 на T01) — `--section-y-lg` (между hero и контентом в `<main>` — `<link>` site.css); `.zhk-sec--lg` и `.zhk-hz + section` (давал lg после tint B02 на T03) сняты |
| 24 | P2 кадры B04 64 % | ✅ во всю ширину контейнера (4:5 по 30 §30.9.4); ❌ второй кадр snap-рядом — нет: прокручиваемый ряд без фокусируемого — снова axe `scrollable-region-focusable` (P0-11), и +350 px длины; второй кадр < 37.5em скрыт (lazy, не грузится) |
| 25 | P2 B06 | ✅ DOM: шапка и «Минуты» первыми, схема — последней; ≥ 64em схема слева (`order`) |
| 26 | P2 T11 | ✅ чипы-якоря месяцев 44 px под Dz; шапка очереди — `grid 1fr auto` |
| 27 | P2 хабы | ✅ H1 SS4 `--fs-h1` (< 37.5em — `--fs-display`, иначе LCP — лид; замер), лид — `--fs-lead`; LCP-узлы (Chrome 360/412/1440): T24, `/dokumenty/` — `span.main` |
| 28 | P2 M1 | ✅ каскад `up…up-3` — 4 `grid` T01 и подборки (по 3 в ряд); у snap-рядов B12 и B10 — `up` на ряду целиком (карточки за правым краем < 64em окно не пересекают — каскад по `li` их не раскрыл бы, e2e `motion` «к концу прокрутки всё раскрыто»); M2 у `grid` снят (вложение `frame` в `up` запрещено 40 `[motion-scope]`) |
| 29 | P2 sticky T02 | ✅ скроллер без поля 6 px (кольцо фокуса — внутрь), фон `surface-alt`, край — линия `chalk-300` |
| 30 | P2 цели | ✅ «Скачать PDF» — Secondary S (40, зона 48); строка корпуса B05 — ссылка-растяжка |
| 31 | P2 счётчик лайтбокса | ✅ «3 / 16» — под кадром (третий ряд `<dialog>`), между ‹ › на мобайле |
| 32 | P1 доля `site.css` | ✅ страничное ниже 1Э — в критический CSS своих шаблонов (просьба core r2 perf): `build.css` T11/T24, `docs.css` T14/`dokumenty`, `gallery.css` T13, `lokaciya.css` T12; `zhk` маржинально 4 314 → 3 160 Б br, склейка с ветками core/convert/content — 12 000 ≤ 12 288 (`merge.mjs`). Стили заглушек (432 Б) — уйдут с переключением на блоки соседей; квоты — core |
| 33 | P1 LIGHTBOX q42 | ✅ `q: 42` (+ тест); 2560w по сборке — см. «Проверено» |
| 34 | P1 desktop `[lcp-element]` | ✅ `git merge main` (манифест media, prebuild с кропами), пересборка — LCP desktop = `img[data-lcp]` (accept ниже) |
| 35 | P2 `sizes` | ✅ `presets.ts`: `VIEW` (7/12 · контейнер), `textSizes()` B04 (один кадр 7/12, пара 3fr + 2fr), `ZHK_LIST` T02 (5/12) |
| 36 | P2 q45 у LCP T11 | ✅ `BUILD_LCP = {…BUILD_WIDE, q: 45}`; T02 — `priority` снят, q50 верно |
| 37 | P2 T02 priority вне 1Э | ✅ первая `list` — `eager` без `fetchpriority` (проп `eager` у `ZhkCard` — сверх §7.3, только T02); `lcp` T02 в `templates.json` — альтернативы `h1, [data-disclaimer]` и так покрывают |
| 38 | P2 `content-visibility` | ⏳ `.section--cv` в каркасе нет — поставлю, когда core заведёт (`inbox/core.md`) |
| 39 | P2 критический CSS текстовых | ✅ `hero.css` — только T01, T03; текстовые — `text.css`; общее — `hero-base.css` (`@import`) |
| 40 | P2 T13 соседи LCP | ✅ кадры 2–4 — `eager` |

## Сделано (этап 3)

| Что | Файлы | Итог |
|---|---|---|
| T11 `/zhk/{zhk}/hod-stroitelstva/` × 2 (ТЗ, ОЯ) | `pages/zhk/[zhk]/hod-stroitelstva/index.astro`, `construction.ts` | Text hero: крошки → H1 → «Обновлено {date}» + «Ввод по декларации: 1-я очередь — II кв. 2027, 2-я — IV кв. 2027» → Dz · 1 «Готовность корпусов» — кадр последнего месяца 7/12 (LCP, priority) + очереди 5/12: «1-я очередь · корпуса 1–3», крупный «74 %», ввод, полосы «Корпус 1 · инженерные системы · 74 %» (M22 `draw`) · 2–5 месяцы (новые сверху): H2 «Октябрь 2026», дата, `ConstructionUpdate.text`, «корпус · этап · %» (одинаковые подряд — «Корпуса 1–3»), кадр 7/12 (последнего месяца — в блоке 1; нет записи манифеста — секция без кадра) · 6 «Фото стройки — на наш.дом.рф ↗» · 7 B14 `subscribe` на dark |
| T24 `/hod-stroitelstva/` | `pages/hod-stroitelstva/index.astro`, `construction.ts` (`hubRow`) | хаб: H1 40→80 (`.hero--hub`, LCP — h1) → лид → табло ЖК (строятся → готовятся → сданы: «готовность 53–74 %», «ввод — IV кв. 2028 по декларации», «сдан в 2022 и 2024» → T11 · T03 · T13) · «Строятся» — B08 × ТЗ, ОЯ (без eyebrow и «Вся стройка») · ВЛ — ввод по декларации без фото + vl-2 фразой D10 · «Сданы» — СГ, СЛ → T13 · «План и факт ввода» — «9 из 9» `companyFacts()` → `/o-kompanii/#sdannye` · B14 `subscribe` |
| T14 `/zhk/{zhk}/dokumenty/` × 5 | `pages/zhk/[zhk]/dokumenty.astro`, `docs.ts`, `DocCard.astro`, `DocsSource.astro`, `stub/EscrowSteps.astro` | Text hero: H1 → «Первоисточник — наш.дом.рф ↗…» (70 §70.14.5) → Dz · группы по набору очередей (ТЗ — «1-я и 2-я очереди · корпуса 1–6 · строятся», СГ — по очереди «сдана в 2022» + «Общие для обеих очередей», ВЛ — vl-1 «ввод — IV кв. 2028») → DocCard full: заголовок, «№ … от …», «PDF · 75 КБ · 3 стр.» + «Образец · демо», сводка 3–5 строк (`docView().summary` без ИНН/ОГРН), [Скачать PDF (75 КБ)], «На наш.дом.рф ↗»; группа из одного документа ≥ 64em — заголовок 5/12 + карточка 7/12 · EscrowSteps (не built, банк очереди) · ВЛ — `section[data-queue-status=concept]` «2-я очередь» · B13 q2, q38 · B14 на dark; сданные группы — `[data-queue-status=built]` (гейт [built]) |
| T27 `/dokumenty/` | `pages/dokumenty.astro` | хаб: H1 «Документы застройщика» 40→80 (LCP — h1) → «Первоисточник…» → чипы-якоря ЖК, «Типовые договоры», «Гарантии» · по ЖК (порядок портфеля) H2 → очереди H3 → DocCard row (строка: документ · номер · файл · действия) → «Документы «…» со сводкой →» T14 · «Типовые договоры» — 4 образца компании · «Гарантии» (D55: ДДУ с минимумом закона, ДКП — без него; числа `company.warranty`) · B13 q2, q38 · [Перезвоните мне] на dark |
| B10, B08, B05 | `DocsBlock.astro`, `BuildBlock.astro`, `ConceptNote.astro`, `GenplanBlock.astro` | B10 — `keyDocs()` + DocCard tile (модель `docView()` data, свой `docRows` удалён); B08 — `lastBuild(zhk, has)`, этап строкой под «К1 · 74 %», пропсы `title`, `id`, `hub`, кадр — только при записи манифеста; концепт-очередь — общий `ConceptNote` (B05, T14, T24) |
| Модели и тесты | `construction.ts`, `docs.ts`, `presets.ts`; `construction.test.ts` (9), `docs.test.ts` (9) | стройка: месяцы из `constructionOf()`, `STAGE_TEXT` data, этажи каркаса, группы корпусов, очереди и ввод, табло; документы: «№ … от …» = хвост `line`, сводка без ИНН, группы (каждый документ — ровно в одной), [built]-тексты, банк эскроу, B10, образцы компании |
| Доводка T01–T03 по гейтам verify | `critical/hero.css`, `HorizonBlock.astro`, `Apartments.astro`, `overview.ts` (`featureLinks`), `pages/zhk/[zhk]/index.astro` | T03 ≥ 64em: кадр не ниже 21:9 тянется за плитой, плита — от низа подменю (бейдж стадии на 1280 × 720 был под подменю; ◀ в 1Э на 1366 × 657 — y 584–640); T01: светлая дымка под прозрачной шапкой (photocontrast 3,73 → ✅); B02 «√» — системным шрифтом (glyphs); `[fuse]`: концы всех акций портфеля в `Base dates` T03; `[must-link]`: B03 ведёт на T05 «с террасой», «с патио» |


## Сделано (этап 2)

| Что | Файлы | Итог |
|---|---|---|
| T03 `/zhk/{zhk}/` × 5 | `pages/zhk/[zhk]/index.astro`, `overview.ts` (модель), `Apartments`, `TextBlock`, `ZhkSection`, `GenplanBlock`, `GalleryStrip`, `Minutes`, `PhotoBlock`, `DocsBlock`, `Others`, `Parts`, `stub/OffersBlock` | 19 блоков 20 §20.7 по порядку; фоны — `surfaces()` (выпавший блок — base/alt заново, tint B01/B02 и dark B14 на месте); hero по стадии: бейдж «Ввод — {q}» / «Сдан · ключи сразу» / «Старт продаж {d}» → «Продажи открыты» (D83), чип акции, «{округ} · у воды · {km} км от МКАД», факты с `[data-price]`/`[data-count]`, Dz + Dp short, ◀ по §1.2 Б (presale — `waitlist`, после старта — `callback`), подпись D82 у ВЛ |
| B03 · B05 · B06 · B10 · B12 · B15 | те же | B03: лид цифрами, строки типов → T05 (нет посадочной — T04), «Все N», шахматка, генплан, [Прислать планировки и цены] ◇ callback; presale — 6 `PlanCard`. B05: корпуса → шахматки, одинаковые подряд — диапазоном (СГ 20 строк → 3: «Дома 1–8 · 4 этажа · сдан в 2022 · 3 в продаже»), ВЛ — `section[data-queue-status=concept]` vl-2. B06: «35 мин до МКАД утром» + POI. B10: 4 документа очередей сайта. B12: 3 × `ZhkCard compact`. B15: идут → скоро |
| B13 FAQ ЖК | `overview.ts` (`zhkFaq`), `stub/FaqBlock` | 6 вопросов 50 §50.13 (сдача, цены, отделка, МКАД, школы и сады, как купить) + ≤ 2 своих content; видимый текст = `FAQPage` (`graph('T03', {faq})`), цены — `[data-price]` + Dz в секции |
| T12 `/zhk/{zhk}/lokaciya/` × 5 | `pages/zhk/[zhk]/lokaciya.astro`, `location.ts` | Text hero (крошки core → H1 → адрес → Dz) · «Район на карте» (схема во всю ширину, 4:3 / 21:9, «Открыть в Яндекс Картах ↗» + «демо, точного адреса нет», D64) · «Время в пути» · «Транспорт» · «Рядом» (POI с источником) · B13 q27 · B14 dark; ≥ 200 слов шаблоном из данных |
| T13 `/zhk/{zhk}/galereya/` × 5 | `pages/zhk/[zhk]/galereya.astro`, `gallery.ts` | Text hero + лид → чипы рубрик (радио + `:has()`, 0 JS) → сетка: < 37.5em × 2 (4:5), шире × 2 / × 3 (3:2), первый кадр — LCP на 2 колонки ≥ 37.5em; кадр — `<button>` + метка ИИ + `caption`; Dr `render` под сеткой; `built` — B09; B14 dark |
| `<gallery-view>` | `islands/gallery-view.ts` | 758 Б br (≤ 1,5 КБ), `intent`: клон `<dialog>` из `<template>` внутрь острова, `showModal`, лента мастеров 1440/2560 (snap, без автопрокрутки), ‹ › 48, ← →, «3 / 20» (IO, порог 0,6), рубрика чипов → только её кадры, Esc / backdrop (`closedby="any"`), фокус возвращается на кнопку кадра; smooth — только `no-preference` |
| `ZhkSection` (B04 для чужих страниц) | `ZhkSection.astro` | `<ZhkSection zhk section="concept·yard·architecture·finish·service" hLevel? surface? flip? id?>` — текст секции + кадры 90 §90.8.2 + «Класс в цифрах»; T03 зовёт его 5 раз, lot — на T07 «Отделка» |
| Входящие этапа 1–2 | `media.ts`, `ZhkCard`, `Compare`, `data.ts`, `index.css` | `focusY` — и `[x, y]` media, и строка фикстуры; `ZhkCard menu` — 9 узлов (бейдж без иконки, было 11); таблица T02 — `figure` в `section` с Dz ([legal-zhk] × 10); стройка — проекция `constructionOf` + `buildingsOf`; stylelint зоны — 0; мета T01–T03, T12, T13 — `meta(t, {path})` + `graph(t, {path, images, faq})` core, `components/zhk/meta.ts` удалён, крошки — `crumbs(path)` core |

## Сделано (этап 1)

| Что | Файлы | Итог |
|---|---|---|
| `ZhkCard` feature · grid · list · compact · menu | `components/zhk/ZhkCard.astro`, `data.ts` (`cardModel`) | факты по `saleState` (presale — «Цена со старта продаж от …» + «{n} квартир и {m} таунхаусов со старта продаж»; sale/built — площади, «от …», «N в продаже»), `[data-price]`/`[data-count]` с `data-queue`, Dz + Dp short, CTA → T04 / «Планировки и цены» → T06, стадия → акция (ссылка-чип на T20 с `data-end`), растяжка на T03, M2 (кроме LCP и compact/menu), M6 |
| T01 `/` | `pages/index.astro`, `Hero.astro`, `HorizonBlock.astro`, `GeoBlock.astro`, `Collections.astro`, `BuildBlock.astro` | 12 блоков 20 §20.5 по порядку и фонам (base · dark · base · alt · tint · base · alt · base · alt · base · alt); hero ВЛ с кадром-блоком, бейдж-ссылка ВЛ до/после старта (D83), ◀ + [Подобрать] ≥ 64em, Dz vl-1, чипы T16, подпись D82; док-поиск ≥ 64em (только `html.js`); `<hero-video>` при записи V1 |
| T02 `/zhk/` | `pages/zhk/index.astro`, `Compare.astro` | текстовый hero (крошки → H1 → «627 квартир в продаже» → ◀ → Dz Г + Dp), чипы стадий (радио + `:has()`, 0 JS), 5 × `list`, «Сравнение проектов», «Где мы строим», FAQ, B14 на dark |
| «Паспорт» B01 · «Горизонт» B02 | `Passport.astro`, `HorizonBlock.astro`, `data.ts` (`passportOf`, `zhkHorizon`) | паспорт — 6 фактов + `<dl>` по `zhkFacts()`; горизонт — главная природная сторона, полосы low · mid · high · roof по лотам (ВЛ: 8 · 12 · 14 км), шкалы `svg.hm__bar` (D114) с M26 |
| `<hero-video>` | `islands/hero-video.ts` | автомат 40 §40.9.2–40.9.3 (idle → playing → ended, 3 цикла, кроссфейд, reduce/saveData/2g-3g, `video_play`); без записи V1 остров не рендерится — постер-кадр |
| CSS | `styles/zhk/critical/hero.css` (инлайн, ≈ 1,4 КБ br), `styles/zhk/index.css` (в `site.css`) | префиксы `zhk`, `hero`, `pass`, `build`; классы core — только в разметке |
| Витрина | `src/dev/complex.astro` | все 5 вариантов по 5 ЖК, паспорта, горизонт на tint (ТЗ, СГ), стройка |
| Тесты | `components/zhk/data.test.ts` | 20 тестов: порядок портфеля, паспорт вида и полосы, факты карточки, стройка, подборки, D64, D83, «Паспорт», focus, V1 |

Порядок портфеля вычисляется (`portfolioOrder`): presale → sale (класс ↓) → built (новее первым) = vl, tz, oy, sl, sg.

## Спайк h (реальная T01, с core) — итог

Стенд — сборка зоны (`audit · open · 2026-11-01`), кадр hero добит до весового бюджета (D76: AVIF 768w 42 КБ, 1920w 150 — `padIsobmff` из `scripts/qa/spike-lib.mjs`, копия сборки), `scripts/qa/h2.mjs`, LH 13.6, нагрузка машины 20–25.

| Метрика | Цель | Итог |
|---|---|---|
| LH mobile × 5 | 100 × 4 в 5 из 5 | ✅ 5/5: perf · a11y · BP · SEO = 100; LCP 1 351 · 1 354 · 1 354 · 1 358 · 1 364 мс, TBT 0, CLS 0, FCP 948 |
| LH desktop × 1 | 100 × 4 | ✅ LCP 361 мс, CLS 0, крит. 174 КБ (≤ 300) |
| Критические байты mobile | ≤ 130 КБ | ✅ 111–112 (HTML 23 + AVIF 43 + Onest 24 + SS4 13 + site.css 6 + спрайт 3) |
| HTML T01 | ≤ 30 КБ br | ✅ 22,9 КБ (128,5 КБ raw); T02 — 19,6 |
| DOM | ≤ 1 400 | ✅ T01 1 121 (LH) / 1 152 (`*` после load), T02 866 |
| Инлайн-CSS · `site.css` | ≤ 9 · ≤ 12 КБ br | 7,3 · 6,0 |
| H1 на 360 | `.rest` — 2 строки (20 §20.5) | ✅ при `.rest` 16/24 < 37.5em: H1 312–403, `h1-lines` 360/390/412 — 3/3/3 (SS4 = фолбэк), 1440 — 4 (2 + 2) |

- **`.rest` T01** (73 знака, D97) при `--fs-h4` 20/26 на 328 px — 4 строки в любом `text-wrap` (типограф держит «бизнес- и», «и премиум-класса», «в Подмосковье —»), 18 px — 3, 16 px — 2. Сделано `.hero--home .rest` < 37.5em — `--fs-body`/24; нужна санкция ядра (просьба core) или короче `.rest` в 50 §50.8.
- **Лёгкие плейсхолдеры** (1–8 КБ, `ph-stub`) дают ложный зелёный: крит. байты 68–73 КБ, а на desktop LCP уходит на H1 (кадр низкой энтропии не кандидат). Мерить T01/T03 — только с весовым кадром, до прихода кадров media.
- Чего не мерили: INP/LoAF (`qa/inp.mjs`) и `first-screen.mjs` — гейтов в зоне ещё нет. Координаты 1Э на 360 × 640 по 20 §20.5: кадр 28–296, H1 312–351, `.rest` 355–403, ◀ 423–479, Dz 487–547, чипы 555–599 — всё в 1Э.

## Как запускать

```bash
cd /Users/ak/sources/experiments/realty-site/.wt/complex
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build complex     # → .builds/complex
bash site/scripts/qa/zone.sh serve complex &                              # https://localhost:4405
bash site/scripts/qa/zone.sh dev complex                                  # astro dev :4305, витрина /dev/complex/
cd site && export PATH=/opt/homebrew/opt/node@24/bin:$PATH
npx astro check && npx vitest run src/components/zhk
npx stylelint "src/styles/zhk/**/*.css"
node scripts/qa/shot.mjs https://localhost:4405 <out> --widths 360,1440 / /zhk/ /zhk/tihiy-zaton/ /zhk/sosnovaya-gryada/ /zhk/vysokiy-lug/ /zhk/tihiy-zaton/lokaciya/ /zhk/tihiy-zaton/galereya/
node scripts/qa/overflow.mjs https://localhost:4405 /,/zhk/,/zhk/tihiy-zaton/,/zhk/vysokiy-lug/lokaciya/,/zhk/starye-lipy/galereya/ 320,360,390,768,1024,1280,1440,1600
node scripts/qa/first-screen.mjs https://localhost:4405 /zhk/tihiy-zaton/ /zhk/sosnovaya-gryada/ /zhk/vysokiy-lug/ /zhk/tihiy-zaton/lokaciya/ /zhk/tihiy-zaton/galereya/
WIDTHS="360 390 412 1440" node scripts/qa/h1-lines.mjs https://localhost:4405 / /zhk/
node scripts/qa/lh.mjs https://localhost:4405 <out> --form mobile T01 T02 T03:tz T03:sl T03:vl T12 T13
node scripts/qa/lh.mjs https://localhost:4405 <out> --form desktop T01 T03:tz T13   # [lcp-element] — только с весовым кадром (ниже)
npx html-validate --config .htmlvalidate.json ../../../.builds/complex/zhk/*/{,lokaciya/,galereya/}index.html
node scripts/qa/lh.mjs https://localhost:4405 <out> --form mobile T11 T14 T24 T27:dokumenty
node scripts/qa/overflow.mjs https://localhost:4405 /zhk/tihiy-zaton/hod-stroitelstva/,/hod-stroitelstva/,/zhk/sosnovaya-gryada/dokumenty/,/dokumenty/ 320,360,390,1440
node scripts/docs/make-pdf.mjs                                          # PDF-образцы в public/files (gitignore) — до сборки
node scripts/zone-guard.mjs complex
```

## Проверено — этап 3 (03.11.2026, нагрузка машины 40–110)

- `astro check` — 0 / 0 / 0; vitest — 1461 из 1462 (+1 skip), 64 файла, зоны — 69 (`construction.test.ts` 9, `docs.test.ts` 9, `overview.test.ts` 33, `data.test.ts` 18); `zone-guard complex` — чисто; stylelint и `lint-styles` по файлам зоны — 0; prettier — чисто.
- Сборка зоны — ✅ 28 страниц (+ 2 × T11, 5 × T14, T24, `/dokumenty/`); PDF-образцы — `make-pdf.mjs` локально (29 PDF, Σ 2,1 МБ, max 127 КБ), в `main` без prebuild карточки показывают «{pages} стр.» без ссылки.
- **LH mobile (обычная сборка, плейсхолдеры), эталоны этапа — 100 × 4:** T11 `tz` LCP 1 051 мс (`img[data-lcp]`, крит. 61,6 КБ) · T14 `tz` 926 (`[data-disclaimer]`, 58,0) · T24 927 (`h1`, 70,0) · T27 `dokumenty` 928 (`h1`, 70,4); TBT 0, CLS 0, `[lcp-element]` ✓ у всех.
- LCP-узлы (Playwright, 412 × 823 и 360 × 640): T11 — кадр месяца 77 / 42 тыс. px² (ОЯ на 360 — сначала Dz, затем кадр); T24 — H1 19,4 / 25,3; `/dokumenty/` — H1 24,7 / 23,0; T14 — Dz (ТЗ 19,1, СГ 29,0).
- html-validate (`.htmlvalidate.json`) по 23 страницам зоны — 0 своих (id групп `tz-1_tz-2`, было «+»); чужое — `popover` без значения у подменю ЖК (core).
- Горизонтальный скролл 320/360 — 0 на T11, T14, T24, `/dokumenty/` (было 365 px на `/dokumenty/` из-за `nowrap`-ссылки в `SectionHeader all` — ссылка «Документы «…» со сводкой» перенесена вниз секции с переносом).
- Глазами (360 и 1440 через Read): T11 ТЗ — hero (2 строки мета), блок 1 (кадр 7/12 + очереди с крупным «74 %», полосы «Корпус 1 · инженерные системы · 74 %»), 4 месяца (без кадра — текст справа от заголовка), наш.дом.рф, B14; T24 — H1 80 px, табло, B08 × 2, ВЛ + vl-2, «Сданы», «9 из 9», B14; T14 ТЗ, СГ, ВЛ — группы, DocCard со сводкой (≥ 24.375em поле 2/5 · значение 3/5), одиночная группа 5/12 + 7/12, эскроу, concept; `/dokumenty/` — чипы, строки документов, типовые договоры, гарантии, B13, CTA; T03 ТЗ и T01 — B08 и B10 после перехода на `docView()`. Найдено и исправлено: «Первоисточник — наш.дом.рф ↗ : …» (пробел перед двоеточием и иконка 24 px блоком), тёмный лид на dark в B14 subscribe, лид хаба крупнее H1 (LCP), «К1 · 74 % · инженерные системы» в 2 строки рваными — этап своей строкой.

- **`zone.sh accept complex`** (`d703066`) — ❌ на шаге 2 только из-за `lint`: stylelint-дубли core `.subnav__list` (`layout.css:415`), `.ftr__in`, `.ftr__idea` (`ui.css:439, 458`) из `main` — не в `known.json`; без `--keep-going` дальше шаг 2 verify не идёт. Своих ошибок шага 2 нет: check 0, unit 1461/1462, zone-guard, contract, contrast, lint-styles — ✅.
- **`verify --zone complex --keep-going`** (1 190 с, `0078ef5`, затем доводка `d703066` и перепроверка `--only build,glyphs,photocontrast,overflow-360,budget` — ✅): ✅ check, unit, zone-guard, contract, build (28 стр.), budget (12 предупр.; `[fuse]` T03 исправлен), url-lock, serve, overflow-360, transfer (11 эталонов), inp, glyphs (после «√» системным шрифтом), photocontrast (после дымки T01 и плиты T03: 16 окон, 200 участков, 0). **LH mobile × 11 эталонов зоны — 100 × 4:** T01 1 201 мс, T02 938, T03 tz/sl/vl 1 200–1 203, T11 1 051, T12 926, T13 1 051, T14 928, T24 928, T27:dokumenty 928; CLS 0, TBT 0. Desktop T01, T03 × 3, T13 — 100 × 4, CLS 0, но `[lcp-element]` ✗: плейсхолдеры низкой энтропии не кандидаты LCP (как в спайке h и на этапе 2; с весовым кадром — ✅, этап 2).
- **Красное не из зоны:** `lint` (core, выше); `html-validate` — падает разбором JSON (qa; локально — только `popover` core); `seo-assert` 18 и `link-graph` 7 — страницы T27 content/convert (`/o-kompanii/`, `/faq/`, …) нет в `main`, а `deliveredFn` считает весь T27 сданным из-за `T27:dokumenty` (qa) + `[karta]` без T03 (core); `uniqueness` 7 — T03 без текстов content (`[words]` СГ 788, СЛ 721, ВЛ 786 < 900; ТЗ/ОЯ — ≥ 900 после ссылок на T05; `[text]` 0,73–0,80 < 0,8); `layout` 48 — `[hyphen]` номеров разрешений в Dz core; `e2e` 1 — `[redirect-chain]` регистр на APFS (`h2.mjs`, qa). Просьбы — в ящиках qa, core, content.

## Проверено — этап 2 (03.11.2026, нагрузка машины 40–130)

- `astro check` — 0 / 0 / 0; vitest — 843 из 843 (+1 skip), 60 файлов, зоны — 53 (`data.test.ts` 20 + `overview.test.ts` 33); `zone-guard complex` — чисто; `stylelint src/styles/zhk/**` — 0; `lint-styles` по файлам зоны — 0 (`[css-owner]`: классы core `.btn`, `.img`, `.num` убраны из селекторов зоны, `[no-hex]` — `color-mix` от `--pine-950`); prettier — чисто.
- Сборка зоны — ✅ 19 страниц (`/`, `/zhk/`, 5 × T03, 5 × T12, 5 × T13, `/karta-sayta/`, 404); `<gallery-view>` — 758 Б br.
- html-validate (`.htmlvalidate.json`) по 17 страницам зоны — 0 своих; чужое — `popover` без значения у подменю ЖК (core, просьба).
- Горизонтальный скролл — 0 из 104 (13 страниц × 320, 360, 390, 768, 1024, 1280, 1440, 1600).
- `first-screen` (11 вьюпортов + 1024, 1280 × 800; 7 страниц, 91 проверка) — 0 ошибок после фикса `[cta]` (◀ СГ на 390 × 664 и ТЗ на 320 × 568); предупреждения — `[dialog]` (convert не влит) и `[lcp]` на лёгких плейсхолдерах.
- LH mobile (обычная сборка, плейсхолдеры): T03:tz 100 × 4 (LCP 1 201), T03:sl 100 × 4 (1 051), T03:vl 100 × 4 (1 051), T12 100 × 4 (950), T13 100 × 4 (1 051); TBT 0, CLS 0, крит. 61–73 КБ. Desktop T03:tz и T13 — 100 × 4 (LCP 250 / 285), но `[lcp-element]` ✗: H1 и второй кадр — у кадра-плейсхолдера низкая энтропия, он не кандидат (как в спайке h). **С весовым кадром** (копия сборки, LCP-кадры добиты до бюджета D76 `padIsobmff`, как в спайке h): desktop T03:tz ✅ 100 × 4, LCP 366 мс, крит. 177 КБ, `[lcp-element]` = `img[data-lcp]`; desktop T13 ✅ 100 × 4, LCP 321, крит. 139; mobile T03:tz ✅ LCP 1 351, крит. 114 КБ (≤ 130); mobile T13 ✅ LCP 1 052.
- Лайтбокс (Playwright, 412 × 823): клик по 3-му кадру → `gallery-view dialog[open]`, «3 / 20» → → «4 / 20» → ‹ «3 / 20», Esc закрывает, фокус — на кнопке кадра; рубрика «Квартиры» → «1 / 3»; консоль пустая.
- Глазами (360 и 1440 через Read): T03 tz, vl, sg — hero (бейдж стадии, чип акции, факты, Dz), паспорт, квартиры и планировки, горизонт, B04 × 5, генплан (СГ — диапазоны), галерея-лента, время в пути, как купить, акции, стройка / фото, документы, другие проекты, FAQ, офис; T12 — схема во всю ширину, дорога, транспорт, рядом; T13 — чипы, сетка 2 / 3 колонки, LCP на 2 колонки, лайтбокс. Найдено и исправлено: ◀ вне 1Э у сданных ЖК (длинный Dz), 20 строк корпусов СГ, абзац-LCP на T12, дубль метки POI («Школа · Школа»), eyebrow на `.page--ui`, двойной пробел у цены после U+00A0 (`set:text`).
- Длина на 360: T03 tz 17 128, vl 15 973, sg 15 444 px при нормативе ≤ 12 000 (20 §20.7) — просьба core (D), см. «Просьбы».

## Проверено — этап 1 (03.11.2026)

- `astro check` — 0 / 0 / 0; vitest — 540 из 540, 34 файла (под нагрузкой машины 20+ `scripts/qa/spike-lib.test.ts` qa ловит таймаут 5 с — с `--testTimeout 30000` зелёный); `zone-guard complex` — чисто; lint-styles по файлам зоны (`lintCss`, `classOwner`, `lintAstroTemplate`, `lintSinks`, `lintCssImports`) — 0 (сам `lint-styles.mjs` в worktree падает, просьба qa); html-validate с `.htmlvalidate.json` — 0 на `/`, `/zhk/`.
- `verify --zone complex --skip lint-styles --keep-going` (226 с): ✅ check, unit, zone-guard, contract, build, serve, overflow-360; ❌ только внешнее — `html-validate` (конфиг не находится вне `site/`), `budget [preload]` (разбор `(37.5em <= width < 64em)`), `links` (свои T03, T11, T24, `/dokumenty/` — этапы 2–3), `lh [lcp-element]` (T02 — `templates.json`, T01 desktop — лёгкий плейсхолдер). Просьбы — qa. Официальный `zone.sh accept` красный на шаге 2 из-за `lint-styles` (EISDIR).
- Сборка зоны — ✅ (3 страницы: `/`, `/zhk/`, `/404.html`).
- Горизонтальный скролл — 0 на 320, 360, 390, 768, 1024, 1280, 1440, 1600 (`/`, `/zhk/`).
- LH mobile (обычная сборка): T01 100 × 4 (LCP 1 057), T02 100 × 4 (LCP 958; `[lcp-element]` — Dz, просьба qa по `templates.json`); desktop T01 и T02 — 100 × 4.
- Глазами (скриншоты 360 и 1440 через Read): hero, «1 + 4», горизонт на dark, место, подборки, квиз, покупка, доверие, стройка, новости, FAQ, офис; T02 — hero, фильтр, list, сравнение. Найдено и исправлено: порядок `@layer` (импорт критического CSS до `Base`), переполнение карточек 386 px (nowrap-факты и `min-width: auto` у грида), `fieldset` min-content, метка ИИ шире кадра на 320, ссылка tertiary и тексты на dark (a11y 97 → 100).

## Заглушки (`TODO(<зона>)`)

Готовые блоки соседей (content B13/B18 и `zhkText`, buy `Offers`, convert `LeadFinal`/`QuizBlock`) лежат в их ветках, в `main` их нет — до влития зовём свои заглушки с той же формой пропсов; замена — одна строка импорта на страницу.

| Где | Чего ждём | Зона |
|---|---|---|
| `components/zhk/stub/content.ts` (`zhkText`) | тексты B04 `src/content/zhk/*.md` (секции 82–119 слов, ≤ 2 своих вопроса) — `~/components/content/content`; до них абзацы из данных | content |
| `components/zhk/stub/FaqBlock.astro`, `NewsBlock.astro`, `TrustBlock.astro` | B13 `Faq` (T03 — `items` 6 шаблонов + `t.faq`, FAQPage ставит страница), B16, B18 | content |
| `components/zhk/stub/QuizBlock.astro`, `OfficeBlock.astro` | B17 `QuizBlock`, B14 `LeadFinal` (T03 sale/built — `viewing` на dark, ВЛ — `waitlist`) | convert |
| `components/zhk/stub/BuyBlock.astro`, `OffersBlock.astro` | B07 `BuyBlock {zhk?}` (этап 2 buy), B15 `Offers {zhk, limit: 3}` | buy |
| `<LocationScheme>` в `GeoBlock`, `Minutes`, T12; `<GenplanSvg preview>` в `GenplanBlock` | файлы `/plans/lokaciya-{zhk·portfolio}.svg`, `/plans/genplan-{zhk}.svg`; инлайн `full` на T12 | plans |
| — | 8 точек «Времени в пути» (`Project.travel[]`) — D core (новые данные легенды); `TODO(data)` в зоне — 0 (`finishUpgrades`, `minsToMkad.method` — из `ZhkView` после синка data, 10.11) | data |
| `components/zhk/stub/EscrowSteps.astro` | `EscrowSteps {bank?, hLevel?, heading?, id?}` на T14 (стили — не в `buy.css`, просьба) | buy |
| `components/zhk/stub/OfficeBlock.astro` (`subscribe`, одна форма) | B14 `LeadFinal form="subscribe"` на T11, T24 | convert |
| `components/zhk/stub/FaqBlock.astro` (T14, `/dokumenty/` — q2, q38) | `<Faq refs={[2, 38]} />` | content |
| `components/zhk/Compare.astro` | гейт `[contract]` ловит класс `data-table` — таблица на своих классах | qa |

## Просьбы (`.builds/inbox/*.md`, 03.11.2026)

- **core:** `meta()`/`graph()` T01, T02; D на `.rest` T01 16/24 < 37.5em (спайк h); tertiary на `.surface--dark`; перенос `badge--ai`; U+221A в Onest; `.fy-*`; длина T01 на 360 (футер 1 861 px); ловушка порядка `@layer`.
- **qa:** `templates.json` T02 `lcp` → `img[data-lcp], h1, [data-disclaimer]`; `[contract]` и класс `data-table`; `lint-styles` в worktree (симлинк `src/assets/media` → `EISDIR`); гейт порядка `@layer`.
- **convert:** блоки B14, B17. **buy:** B07 + B15. **content:** B13, B16, B18. **plans:** `LocationScheme portfolio` файлом.
- **Этап 2 → core:** проп `line` у `SectionHeader` (линия горизонта ≤ 6 на странице — на T03 их 17); метка ИИ < 160 px по ширине отрисовки (контейнерный запрос; на T13 360 плитка 156 px); `popover="auto"` у подменю ЖК (html-validate); подменю на T03 ≥ 64em — под hero (сейчас над кадром); D на длину T03 на 360 (15,4–17,1 тыс. px при ≤ 12 000). **→ data:** `classSpec`, `finishUpgrades`, `minsToMkad.method` в `ZhkView`, 8 точек «Времени в пути». **→ plans:** `LocationScheme full` — инлайн на T12, файлом в B06; `GenplanSvg preview`. **→ qa:** снять `pending` T03 × 3, T12, T13; хук `gallery` — `gallery-view .gal__btn` → `gallery-view dialog[open]` (на T03 острова нет); `known.json` lint complex. **→ lot:** `ZhkSection` для T07 «Отделка».

- **Этап 3 → qa:** снять `pending` T11, T14, T24, T27:dokumenty (LCP-узлы — как в `templates.json`); `deliveredFn` в `seo-assert` считает сданными все T27, раз один вариант мой (`[route-contract]`, `[sitemap]`, `[llms]`, `[link-graph] [href]` по `/o-kompanii/` и др.); `html-validate` в verify падает разбором JSON. **→ core:** stylelint-дубли `.subnav__list`, `.ftr__in`, `.ftr__idea` (красный `lint` у всех зон); `/karta-sayta/` без T03; `popover`; `altSuffix` у `<Img>` для кадров стройки; `make-pdf.mjs` в prebuild (+1 к data); пресеты стройки по месту (`presets.ts`). **→ buy:** стили `EscrowSteps` в `site.css`. **→ data:** сводка без ИНН (фильтр в зоне), заглавная «Корпуса» после двоеточия в `rns`. **→ content:** T03 `[words]` < 900 и `[text]` < 0,8 до `zhkText()`.

- **Финал (10.11) → qa-gates:** `[ai-badge]` — метку стройки требовать у кадров `kind: build`, а не у всех кадров ИИ на T11/T24 (мега-меню каркаса). **→ qa:** `photocontrast` — пропускать текст, перекрытый `fixed`/`sticky` (`elementFromPoint`), метка ИИ T11 под `MobileBar` на 360 × 740; прежние — `deliveredFn` T27, разбор JSON `html-validate`.

## Решения и отклонения

1. **Бейдж стадии `presale` без версий D83** («Старт продаж · 14 ноября» — 30 дней после старта он верен, 30 §30.10): `ZhkCard` стоит и на чужих страницах, а CSS версий строит только дата из `Base dates`. Версии до/после — у бейдж-ссылки hero T01 («…» · продажи открыты»), страница передаёт `salesStarts()`.
2. **Акция на карточке и в hero T03** — ссылка-чип на T20 (ст. 9: срок и правила), одна: идущая, иначе ближайшая не начавшаяся — парой «−3 % · с 14.11.2026» / «−3 % · до 15.12.2026» (`zhkChip()` + `PromoChip`, `promoChips()` data; D83, 70 §70.6.4 п. 2); прячется после `end` (`data-before = end`). Страница передаёт `offerEnds()` в `dates.end` и `chipStarts()` в `dates.start`. `compact` по умолчанию — только идущие: он стоит на страницах content, lot, catalog, где стартов акций в `Base dates` нет (`[fuse]`); на T03 «Другие проекты» — `upcoming` (проп сверх §7.3, как `eager`).
3. **Бейдж-ссылка ВЛ** — справа под шапкой на кадре (и на 360, и на 1440): у нижнего края кадра 360 рядом с меткой ИИ ↙ не помещается (≈ 290 + 150 px).
4. **Факты карточки** — площади своей строкой, «от … · N в продаже» второй; разделитель — текстовый узел (перенос между фактами), не `::before`.
5. **«Паспорт вида» ЖК** — из лотов сайта (`lotView`), главная сторона — природная с наибольшим горизонтом полосы high; у СГ, СЛ < 2 км — «Окна на лес/парк», B02 — «Что за окном» и `note` при < 1 км.
6. **Стройка B08** — проекция `constructionOf()` + этажность из `buildingsOf()` (корпуса без concept); подписи стадий (`STAGE_LABEL`) — здесь до `STAGE_TEXT` data в `main`.
7. **Док-поиск** — `<select>` без числа в кнопке; «Цена до» — «до 20 млн» без «₽» в опции (`[price-attr]`), ключ `price=-N`; пустые поля уходят пустыми — разбор `?` у catalog.
8. **Блоки соседей** на T01/T02 — заглушки с данными (`companyFacts()`, `activeOffers()`, `WAYS`, стройка), чтобы спайк h мерил страницу в полный рост; заменяю на компоненты владельцев по их ответу.
9. **Hero T03: ◀ L + M — сразу за фактами, Dz + Dp — под кнопками, в DOM и на экране** (как T01): порядок фокуса = видимому (WCAG 2.4.3, ревью r1 P2-9), Dz — после H1 в том же блоке (D89 п. 7, гейт `[dz]`). 20 §20.7 рисует Dz до ◀ — это координаты-диагностика; с Dz первым ◀ уходил из 1Э на 320 × 568 (sale, 508–564) и 390 × 664 (built: Dz — 5 строк), а `order` только на экране ломал порядок фокуса.
10. **Фоны T03** — `surfaces(present)`: B15 без акций и B08/B09 у presale выпадают, base/alt чередуются заново, tint (B01, B02) и dark (B14) на месте; две `alt` подряд не бывает (тест на всех стадиях).
11. **B05 у СГ** — одинаковые подряд корпуса без шахматки одной строкой-диапазоном со суммой «в продаже» (20 строк → 3); корпус с опубликованной шахматкой — всегда своей строкой-ссылкой.
12. **T12** — схема во всю ширину (4:3 / 21:9) без абзаца рядом: длинный абзац «Района на карте» становился LCP на 402+ и 1440 (`templates.json` — `h1, [data-disclaimer]`); текст дороги — в «Времени в пути». Метка вида POI («Школа», «Детский сад») не дублирует имя.
13. **`<gallery-view>`** — диалог клонируется внутрь острова (верхний слой), а не в `body`: клики и ← → всплывают к одному обработчику, хук qa `gallery-view dialog[open]` совпадает. Без JS кнопки кадров ничего не делают — кадры и подписи видны в сетке.
14. **Eyebrow** — только `.page--show`: заглушки B13/B14 на T12, T13 (`.page--ui`) без него (`eyebrow={false}`).

15. **T11: кадр последнего месяца — в блоке 1** «Готовность корпусов» (`templates.json` — `img[data-lcp]`: текстовый hero без кадра давал LCP = Dz), секция этого месяца — без повтора кадра; кадра нет в манифесте (`tz-BUILD-1` у media) — месяц только с текстом и процентами. Метки — только `photo` («ИИ-изображение, не реальная съёмка», гейт `[ai-badge]` T11/T24); «Визуализация · ИИ» на стройке не ставим.
16. **Хабы T24 и `/dokumenty/` — H1 SS4 `--fs-h1`** (шкала 30 §30.4, как T02; ревью r1 P2-27), < 37.5em — `--fs-display`: «Ход строительства» в 36 px — одна строка, площадью меньше лида `--fs-lead`, и LCP уходил на абзац (замер 360 × 640: лид 23,5 тыс. px² против H1 ≈ 12). Лид T24 — одна короткая фраза (≤ 2 строк). Низ hero — линия горизонта (30 §30.1 п. 1).
17. **Группы документов T14** — по набору очередей документа (ТЗ, ОЯ — одна группа двух очередей; СГ — по очереди + «Общие для обеих очередей»); стадия словами: «строятся», «ввод — IV кв. 2028» (presale, без дат старта — D83 не нужен), «сдана в 2022». Сданные группы — `[data-queue-status=built]`, в них нет «эскроу», «проектной декларации», «срока ввода».
18. **Сводка DocCard** — `docView().summary` без строк с ИНН/ОГРН (ревью data r1, D32): ИНН — только `#rekvizity` и сами PDF.
19. **T03 → все T05 ЖК** (`[must-link]`): к строкам комнатности B03 добавлены ссылки-кнопки «Квартиры с террасой», «Квартиры с патио» (опубликованные T05 по признакам, без чисел). Даты `[fuse]` на T03 — концы всех акций портфеля (чипы `ZhkCard compact` в «Других проектах»).

## Входящие

`.builds/inbox/complex.md` на старте этапа 1 — нет файла (просьб нет).

**Этап 2** (03.11.2026, 13 блоков):

| От | Что | Ответ |
|---|---|---|
| data | `constructionOf`, `documentsOf`, `poiOf`, `buildingsOf`, `companyFacts().ceilingsMin` | ✅ стройка B08 — `constructionOf` + `buildingsOf`; B05, B10, B13, T12 — `buildingsOf`, `documentsOf`, `poiOf`; `ceilingsMin` complex не нужен (паспорт — `zhkFacts().ceiling` по ЖК) |
| core | `meta()`/`graph()` боевые T01–T03 | ✅ T01, T02, T03, T12, T13 — `meta(t, {path})`, `<Head {...m} jsonld={graph(t, {path, images, faq})}>`; T03 — `images` 1–3 JPEG `jpeg(EXT·AER·YARD)`, `faq` = видимым `<details>`; `components/zhk/meta.ts` удалён; крошки — `crumbs(path)` |
| media | `focus` — `[x, y]`; кадров без записи | ✅ `focusY(string · [x, y])` + тест; кадры без записи не рисуются (`manifest[id]` до `<Img>` в B04, B09, B21, T13, стройке) |
| content | B13, B18, `zhkText` готовы в `zone/content` | ⏳ в `main` нет — заглушки той же формы (`stub/content.ts` = `ZhkText`); переключу после влития (T03 — `<Faq items={[...six, ...t.faq]} refs={[]} />`, `<Prose>`) |
| buy | B15 `Offers`, B07 — этап 2 buy | ⏳ в `main` нет — `stub/OffersBlock` (≤ 3, идут → скоро, `data-before/after`), `stub/BuyBlock` |
| lot | общий B04 «Отделка» для T07? | ✅ `ZhkSection {zhk, section, hLevel?, surface?, flip?, id?}` — ответ в `.builds/inbox/lot.md` |
| qa | stylelint `place-self`; хуки `gallery`, `quiz`; `photocontrast` | ✅ stylelint зоны — 0 (ещё 4 дубля селекторов); `gallery` — ответ в `qa.md` (`.gal__btn` на T13, на T03 острова нет); `photocontrast` — кадры media не влиты, меряю после |
| convert | B14 `LeadFinal`, B17 `QuizBlock` | ⏳ в `main` нет — заглушки `OfficeBlock`, `QuizBlock` |
| data | `docView()`, `STAGE_TEXT` | ⏳ в `main` нет; сводку `summary` (с ИНН) не выводим — ревью data r1 |
| qa-gates | `[latin] undefined` × 5 на T03 | ✅ «в 7–9 этажей» (`pluralForm`) |
| qa-gates | `[legal-zhk]` × 10 T02 | ✅ скролл-обёртка таблицы — `figure`, Dz всех ЖК в той же `section` |
| core | `ZhkCard menu` ≤ 9 узлов | ✅ 11 → 9 (бейдж стадии без `<svg><use>`) |
| оркестратор | прерванный этап | ✅ продолжено из рабочей копии, ничего не переписано с нуля |



**Этап 3** (03.11.2026):

| От | Что | Ответ |
|---|---|---|
| data | `docView()`, `STAGE_TEXT` | ✅ B10, T14, `/dokumenty/` — `docViews()` (`line`, `size`, `pages`, `summary`); B08, T11, T24 — `STAGE_TEXT` |
| ревью data r1 | ИНН в `summary` | ✅ строки с ИНН/ОГРН не выводим (тест по 29 документам) |
| ревью core r1 (design) | `ZhkCard menu` шире ячейки на 64–79.99em, «· N км» рвётся | ✅ `.zhk-card--menu` — `grid-template-columns: minmax(0, 1fr)`; `whereLine` — «·␣14␣км» на U+00A0 |
| ревью media r1 (perf) | `sizes` стройки 1080w при 372 css | ✅ B08, T11 — `presets.ts` (`calc(100vw - 32px)`, 1/2 и 7/12 на десктопе); прочие места (`~win-3x2`, `INT1`, `FIN-pre`, `coverRow` в заглушке новостей) — после влития манифеста media, вместе с `[img-crop]` |
| content | B16 `NewsBlock` готов | ⏳ в `main` нет — заглушка `stub/NewsBlock` (той же формы) |
| convert | B17 `QuizBlock` и `#quiz` готовы | ⏳ в `main` нет — заглушка `stub/QuizBlock` |
| media | `tz-BUILD-1` без записи | ✅ месяц без кадра — секция с текстом и процентами (`monthsOf(zhk, has)`) |

- accept 2026-11-03 22:22 · `0078ef5` · verify --zone complex: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 22:58 · `d703066` · verify --zone complex: ❌ красный (dist-report/verify.md)

**Ревью r1** (04.11.2026, ящик — 31 блок; новое с этапа 3):

| От | Что | Ответ |
|---|---|---|
| ревью media r1 (perf) | `sizes` 1,7–4,3× крупнее места | ✅ вид, B04 (один кадр и пара), T02 list — `presets.ts` по месту; стройка — с этапа 3 |
| media | лайтбокс `LIGHTBOX` q42 | ✅ `q: 42` + тест; кропы со сдвигом — без действий |
| ревью media r2 (design) | плита T03 шире 5/12 (специфичность), бокс 64–80em не 21:9, H1 рвётся, чип акции за плитой | ✅ 5/12 ≥ 80em, 6/12 на 64–80em (H1 по ширине плиты, `cqi`); горизонталь фокуса кадра ≥ 64em — `.hero__img--fx*` из `focus` манифеста (`focusX`, у ТЗ, ОЯ, ВЛ — 75 %: корпус справа не под плитой и не обрезан по центру); чип акции переносится |
| ревью data r2, data | чип акции до старта (`promoChips`, `chipOffers`) | ⏳ в `main` нет (`zone/data`); после синхронизации — пара «−3 % · с …» / «· до …» в `ZhkCard` и hero T03 |
| ревью data r3 | три `TODO(data)` в `overview.ts` | ✅ `classSpec` — `ZhkView`; ⏳ `finishUpgrades`, `minsToMkad.method` — после синхронизации data |
| plans | `LocationScheme`, файлы схем, `GenplanSvg preview`; T12 — `location.css` | ✅ T12 импортирует `plans/critical/location.css`; B06, B05, T01/T02 — файлами; номера пинов в списке «Где мы строим» — не делал (необязательно, P2) |
| core | `SectionHeader line`, подменю под hero, `popover`, метка ИИ `small` | ⏳ в `main` нет (`zone/core`); до синхронизации hero T03 без поля под шапку |
| ревью core r1/r2 (perf) | доля complex в `site.css` | ✅ страничное — в критический CSS шаблонов, −1,15 КБ br маржинально (см. № 32) |
| ревью core r1 (design) | `ZhkCard menu` шире ячейки, «· N км» | ✅ с этапа 3 |
| qa-gates | `ZhkCard compact` без `data-queue`, метки стройки | ✅ у всех вариантов факты с `data-queue` (`cardModel`); стройка — `photo` |
| qa | `[layer-order]`, хук `gallery` | ✅ критические файлы зоны — только `@layer components`, импорт после `Base` |
| content, convert, buy | B13/B16/B18, B14/B17, B07/B15 готовы в своих ветках | ⏳ в `main` нет — заглушки той же формы; convert — просьба о паре D83 в `LeadFinal` (`inbox/convert.md`) |
| media | V1 отклонён | ✅ без записи V1 — hero T01 без видео |

- accept 2026-11-04 01:18 · `5033226` · verify --zone complex: ❌ красный (dist-report/verify.md)

- accept 2026-11-04 01:21 · `5033226` · verify --zone complex: ❌ красный (dist-report/verify.md)

**Финал** (10.11.2026, ящик — 36 блоков; новое с ревью r1):

| От | Что | Ответ |
|---|---|---|
| оркестратор | прерванный запуск, 11 путей в `git status` | ✅ продолжено: hero T03 доведён и закоммичен (`b76e85e`), временные `scripts/_*.mjs` убраны, `merge main` без конфликтов |
| ревью data r1, r3 | две `TODO(data)` в `overview.ts` | ✅ `ZhkView.finishUpgrades`, `ZhkView.minsToMkad.method` (синк data `dc08b67`); `TODO(data)` — 0 |
| ревью data r2, data | пара чипа до старта (`chipOffers`, `promoChips`) | ✅ `zhkChip()` + `PromoChip` — ZhkCard и hero T03; `compact` у соседей — только идущие (их `Base dates` без стартов) |
| data | POI «Демонстрационный зал» у ВЛ убран | ✅ без правок: T12 и B06 читают `poiOf()`; зал — в B14 (`ZhkView.office`) |
| core (r2, «ваш r1») | `hero-out` (M3) только в `no-preference`; `.section--cv`, `SectionHeader line`, подменю под hero, `EscrowSteps` CSS | ✅ M3 уже под `(prefers-reduced-motion: no-preference)` в обоих `@supports`; ⏳ остальное в `main` нет (`zone/core`) — после синка: `.section--cv` на секции T01/T03 ниже 1Э, `line={false}` сверх 6, поле hero ≥ 64em → −header-h |
| convert | `LeadFinal` presale после старта, подпись зала | ⏳ в `main` нет — заглушка `OfficeBlock` той же формы (пара D83 уже есть) |
| plans | T12 21:9, пины, файлы схем | ✅ без правок: бокс `.zhk-map--wide` 21:9 и контейнер `size` — как просили |

- accept 2026-11-10 11:07 · `b76e85e` · verify --zone complex: ❌ красный (dist-report/verify.md) — шаг 4: только чужие (`html-validate`, `seo-assert`, `lint-ads`, `lint-content`, `link-graph`, `uniqueness`, `iptc` — таблица «Финал этапа 3»); `--keep-going` — LH 100 × 4 на 16 прогонах, свой `[cls]` T24 0,038 → исправлен в `2671dbb`

- accept 2026-11-10 11:42 · `2671dbb` · verify --zone complex: ❌ красный (dist-report/verify.md) — `lint-styles [css-owner]`: класс `hub-h1__tail` без префикса зоны → `hero__h1-tail` (`ed1fa1a`)

- accept 2026-11-10 11:43 · `ed1fa1a` · verify --zone complex: ❌ красный (dist-report/verify.md) — шаги 1–3 ✅ (check, lint-styles, unit 2006/2008, zone-guard, contract, build); шаг 4 — те же 7 чужих гейтов, своих ошибок 0

- accept 2026-11-10 13:43 · `2410aaa` · verify --zone complex: ❌ красный (dist-report/verify.md) — шаг 2: `unit` — `scripts/feeds-assert.test.ts` «Hook timed out in 30000ms» (`afterAll` `rmSync`, нагрузка машины 65–72; отдельным прогоном 78/78 тестов проходят, падает только хук)

- accept 2026-11-10 13:50 · `b6c2587` · verify --zone complex: ❌ красный (dist-report/verify.md) — шаги 1–3 ✅ (check 0/0/0, unit 3115/3117, zone-guard, contract, build 28 стр.), шаг 4 — только чужое: `html-validate` 22 × `popover` без значения (core), `uniqueness` 6 (T03 `[words]`/`[text]` до текстов content); `budget` ✅. `--keep-going`: LH 16/16 ✅; `overflow-360` — только `#lead` не открылся (convert/core, под нагрузкой); `layout` — только `[hyphen]` номеров в Dz (core) и `[price-line]` presale ZhkCard (исправлено в `dc64b8d`); `e2e` — свои: кольцо кадра B04 срезала шторка M2 (исправлено в `dc64b8d`), «срез» в лентах — замер `scrollIdle` до конца плавного track-focus (qa, просьба); `transfer` — сценарий `gallery` на T03 (qa); `inp` LoAF T03 55 мс под нагрузкой — перемер 0 мс

- accept 2026-11-10 15:09 · `dc64b8d` · verify --zone complex: ❌ красный (dist-report/verify.md) — шаг 2: `unit` — тот же хук `feeds-assert.test.ts` (нагрузка 72)

- accept 2026-11-10 15:11 · `dc64b8d` · verify --zone complex: ❌ красный (dist-report/verify.md) — повтор: тот же хук (нагрузка 129); verify `--keep-going --skip unit,e2e,lh,storage-check` на `dc64b8d` (808 с): шаги 2–4 — как у `b6c2587` (красные только `html-validate` core и `uniqueness` content), `budget` ✅, `inp` ✅ (LoAF 0), `layout` — только `[hyphen]` Dz (core), `[price-line]` 0, `first-screen` 0 ошибок; `overflow-360` — только `#lead` не открылся (convert/core), `transfer` — `gallery` на T03 (qa)
