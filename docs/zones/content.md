# Зона content

> Тексты ЖК и посадочных, FAQ, юр. документы, новости, гайды, страницы компании (SPEC §7.2; модули 50 §50.13, 70, 20 §20.17–20.20).
> Пути — от `site/`. Порт — 4408, `astro dev` — 4308. Владение — `scripts/zones.json` → `content.own`.

## Ревью сайта r1 (02.12.2026; фаза 3 SPEC §7.4, `docs/reviews/round-1-*.md`; merge `main` `711f937` (rc-1) — fast-forward)

Мои находки — 10 × P2 (P0 и P1 у content нет); плюс бизнес P1-1 (часть content — текст `/o-proekte/`) и functional P2-6 (lot — текст q40 мой). Сделано 12 из 12, отклонено 0; чужие части — письмами.

| # | Находка (линза) | Что сделано | Итог |
|---|---|---|---|
| 1 | Dz дважды: T22 «По теме», `/o-kompanii/` «Что строим» (desktop P2-14, business P2-14) | ZhkCard (complex) сам рисует Dz + Dp short в `.zhk-card__legal`; мои блоки под карточками удалены — `NewsAside` (`.news-aside__legal`) и `/o-kompanii/` (`.about-now__legal`), CSS тоже | один Dz на карточку; T22 и `/o-kompanii/` — без повтора 3 Dz + «Цены на…» |
| 2 | Кадры со скруглением 8 (desktop P2-15) | 30 §30.5.2 «0 кадры»: без `border-radius` — обложка T22/T23a (`.news-hero__img`), плитки ленты и B16 (`.news-card__media`, `--nc-r` снят), кадр в статье (`.prose__frame-img`), «Кто строит». Кадр «Отделка» T08 — `inbox/lot.md` | `index.css` (доля `site.css`) — минус 2 правила |
| 3 | `/o-kompanii/` без кадра в 1Э (desktop P2-24) | hero: H1 7/12 + G-MAKET 5/12 (48–64em — 6/6, < 48em — под H1), `<Img priority>` → `img[data-lcp]`, пресет `ABOUT_HERO` (`aboutHero`, q45, `~3x2` 540/720/1080); «Кто строит» — G-OFFICE (кадр не повторяется). `templates.json` `lcp` эталона → `img[data-lcp]` — `inbox/qa.md`; правило `--budget` — `inbox/media.md` | LCP 1350 × 940 — кадр ≈ 497 × 331 (было `span.main` 72 870 px²) |
| 4 | «1 121» и «1121» (desktop P2-24, business P2-15) | `TrustBlock` — `formatNumber(n)` с разрядом, как `/o-kompanii/`; других 4-значных количеств без разряда в текстах нет (обход rc-1) | «1 121» на T01, T02, `/o-kompanii/` |
| 5 | «1 121 квартир…» (functional P2-13) | «столько квартир и таунхаусов передано владельцам по актам, без броней» — как B18 на T01, не зависит от последней цифры | — |
| 6 | «Расположение» ≠ «Локация» (business P2-14) | `pages/o-kompanii.md` — «на странице «Локация» каждого ЖК» (вкладка подменю) | — |
| 7 | legalacts.ru 404 (functional P2-12) | НК РФ ст. 220 → consultant.ru (`cons_doc_LAW_28165/62f6…`, 200) | тест: legalacts.ru в источниках нет |
| 8 | E-E-A-T статей (seo P2-12) | ссылки у внешних источников: СП 54.13330.2022 и СП 51.13330.2011 (приказы Минстроя на consultant.ru), 214-ФЗ ст. 7; без ссылки — только свои «(демо)»; `updatedDate: 2026-11-01` у 3 статей → «обновлено 1 ноября 2026» в hero (= `dateModified` core); «проверено: ипотечный отдел и юрист / служба технического надзора (и юрист)» — `GUIDE_CHECKED` (роль, без `Person`, D56) | тест E-E-A-T: роль, `updatedDate > date`, ссылка у каждого не-демо |
| 9 | Журнал и новости не перелинкованы (seo P2-3) | T03 × 5: B04 «Архитектура» → Г4 (класс токеном `{zhk.class}`), B04 «Отделка» → Г5 — формулировки разные; T16 `pod-semeynuyu-ipoteku` → Г1 (текст и вопрос B13), `s-otdelkoy` → Г5; T23a — «Читайте также» (2 другие статьи, строками). T18 → Г1 — `inbox/buy.md`; T02 → Г4 и T11 → `NewsBlock zhk` — `inbox/complex.md`; T04 → Г5 — `inbox/catalog.md` | входящих у Г4 и Г5 — 2 → 9, у Г1 — 2 → 5 (+ T18 после buy) |
| 10 | Один FAQ на 721 странице (seo P2-9) | `pages/kvartiry/{facet}.md` → `faq` (1 вопрос × 11 опубликованных фасетов: евродвушка, евротрёшка, евро-4, евро-5, сад (коэфф. 0), терраса (0,3), пентхаус, готовые, сдача, семейная ипотека, студия); `<Faq facet>` ставит его первым, `facetFaq()` в `content.ts`. Подключение (2 общих + фасет) — одна строка `CatalogBlocks.astro` — `inbox/catalog.md`; для T07 по типу — `inbox/lot.md` | тест: у каждой строки `landings.json` `pages` вопрос есть, правила 70, ссылки, уникальность с `/faq/` |
| + | `/o-proekte/` «сайт не стареет» (business P1-1, часть content) | «даты … отсчитаны от дня публикации демо и сдвигаются, когда демо публикуют заново» — без обещания, неверного в `open` | страж эпохи в деплое — core |
| + | q40 после старта продаж ВЛ (functional P2-6, lot) | ответ верен до и после `salesStart`: «До неё … нельзя забронировать… Когда продажи открыты, свободные квартиры очереди и бронь — у менеджера офиса продаж» | lot: правка не нужна (письмо) |

**Ящик 02.12 (ревью r1):** buy — q15 «сразу в несколько банков» при одном банке в данных (business P2-7): «С банком, который аккредитовал наши дома, — он же кредитор и эскроу-агент…» (`899a9c6`); q19 — верно и так; T18 → Г1 у buy сделано. core — `/o-proekte/` (мой текст — то же по смыслу, страж эпохи `seo/epoch.mjs --deploy` у core); `.rest` длинными предложениями (`o-proekte`, `vladelcam`) в лид **не выношу**: лид абзацем крупнее `.rest` становится LCP-узлом, `[lcp-element]` по D113 краснеет (замер r1 — п. 22 «Решений»); знак между `.main` и `.rest` ставит postbuild core. lot — кадр «Отделка» T07/T08 без скругления (`6b5ffe6`), q40 принят, `<Faq facet>` на T07 — не в этом раунде (HTML ВЛ 29,9 > 28). data — к сведению.

**Отложено (своих 0; ждут чужие зоны):** catalog — `<Faq facet>` в `CatalogBlocks.astro` (T05/T16: 2 общих + вопрос фасета), T16 `pod-semeynuyu-ipoteku` → Г1 и T04 → Г5; complex — T02 → Г4, T11 → `NewsBlock zhk`; lot — `<Faq facet>` на T07 (после похудения HTML ВЛ, perf P2-5). Компоненты и тексты в ветке есть — у владельцев по одной строке.

**Бюджеты (сборка зоны, КБ br HTML):** Г4 24,73 → 25,16 и Г5 24,81 → 25,22 после «Читайте также» и источников со ссылками — выше 25: B13 у Г4/Г5 — 2 ответа вместо 3 (q25 о тарифе УК — не о классе, q20 «Какая отделка» пересказывал Г5), «Читайте также» без подписей и без новости; Г1 — 3 ответа (бюджет 28). `/o-kompanii/` 23,00 → 23,28 ≤ 25; T03 ТЗ 31,48 → 31,70 (предупреждение > 30 было — complex). Инлайн CSS ≤ 7,7. `/faq/` 25,13 → 25,17 (предупреждение было в r3: рост чужого каркаса; q40 +0,04).

**Проверки:** `astro check` 0/0/0 (717) · vitest зоны 133 ✓ (было 131: вопросы фасетов, E-E-A-T) · lint-content `--src` 0/0 (672) · prettier ✓ · скриншоты dev (`scratchpad/r1/dev/`): `/o-kompanii/` 1Э 1440 и 390, «Что строим» 1440, T22 «По теме», T23a hero 1440/390, «Читайте также», «Источники».

**Доделка 02.12 (после остановки по лимиту):** accept по `c43607a` нашёл в hero `/o-kompanii/` (`261d262`) три своих: `lint-styles` `[css-owner]` × 2 (`.company-hero` без префикса зоны) и `[media]` `48em` (нет в 30 §30.2) — `.about-hero`, 6/6 с 37.5em, слот `ABOUT_HERO` `(min-width:37.5em) calc(50vw - 42px)`, кадр без растяжки на высоту ряда (`c43607a`); `layout` `[h1]` — верх H1 363 > 329 на 1366 × 657 (H1 по нижнему краю кадра) — H1 и кадр по середине ряда (`d517c8e`): first-screen по dev — 17 проверок, ошибок 0 (верх H1: 1366 × 657 — 274, 1280 × 720 — 225, 1440 × 900 — 282, 1920 × 1080 — 314). Скриншоты (`scratchpad/r1b/`, `r1c/`): 1Э 390, 600, 768, 1024, 1366, 1440.

| accept `c43607a` (61 мин) | Итог |
|---|---|
| шаг 2 | ✅ check 0/0/0 (717), lint, contrast 36, lint-styles 0, lint-content, unit 4 871 из 4 879 (8 skip), zone-guard (44 файла, ждут зону 0), contract |
| сборка и гейты dist | ✅ build 843, templates 54/54, html-validate 843, budget 0 ошибок (△ 693: у content — `/faq/` 25,16 > 25, было), seo-assert, url-lock, lint-ads 0, feeds, link-graph, iptc, media, motion, ad-area, contract, links 2 314 / 0, overflow 84 / 0, e2e 2 039 ✓ / 0 ✗, storage △ 1 |
| ❌ `layout` 1 | `[h1]` `/o-kompanii/` 1366 × 657 — своё, закрыто `d517c8e` (замер dev выше; повтор accept — после очереди слотов) |
| ❌ `lh` 2 | `[lcp-element]` `T27:o-kompanii` mobile/desktop: узел — кадр `img[data-lcp]`, эталон в `main` — `h1`. Строка `lcp: "img[data-lcp]"` — в `zone/qa` (`templates.json:53`), уйдёт с merge qa; LH 20 из 20 замеров, остальное ✓ |

HTML (КБ br): `/o-kompanii/` 23,29 ≤ 25; Г1 26,50 ≤ 28; Г4 24,87, Г5 25,01 (было 25,16 и 25,22; у `budget` предупреждений по Г4/Г5 нет); `/faq/` 25,16. Доля content в `site.css` — 1 031 Б br (было 1 047).

## Интеграция r1 (26.11.2026; `docs/reviews/integration-r1.md`, фаза 2 SPEC §7.4; merge `main` `fbe144c` — fast-forward, `4de6fd5`; доделка после остановки по лимиту — `6bcdbea`, `22d51f4`, merge `main` — already up to date: `main` с `fbe144c` не двигался)

| Пункт сортировки | Что сделано | Итог |
|---|---|---|
| 1. `ad-area` 10 + e2e `legal/mortgage` Г1 | Заглушка `GuideRaschet.astro` удалена; `#raschet` — `MortgageSection` buy (`price` — медиана подходящих квартир, `prog="family"`, H2 «Расчёт ипотеки»). Секция — во всю ширину контейнера сразу после статьи, не в колонке 8/12: там на 1280–1440 она была 1 018 (SSR) – 1 429 (комбо) px > 900 и полосы Dm 4,0–4,5 % < 5 % (замер `ad-area` по сборке зоны). Обёртка `.guide-raschet` — `overflow-wrap: anywhere` (цепочка ставок Dm на 320) | `ad-area` Г1 — ✓ 1 стр. × 5 ширин × 3 состояния; overflow 320/360/412 — 0; HTML Г1 25,9 КБ ≤ 28 (D130) |
| 2. e2e ♡ ⇄ 24 px на T23a | `<link>` `catalog.css` на T23a при «Подходящих квартирах» (как T18/T20 по D129): `LotCard` со своими стилями, ♡ ⇄ — 44 | CSS T23a 20,1 КБ ≤ 25; `budget` — `[css-set] лишний catalog.css` × 3 до `CATALOG_OK += 'T23a'` (qa) и строки D129 (core) |
| 3. Ящик | **q40** «Когда начнутся продажи и как узнать о старте?» (T07 `presale` вместо q3, D134 п. 11) и **q41** «Может измениться площадь квартиры в сданном доме?» (ДКП, цена окончательная; ревью lot final spec); q23 — «…в строящемся доме?». Номера не перенумерованы, новые — в конце своих тем, FAQPage /faq/ — в порядке страницы; /faq/ — 41 ответ. `sosnovaya-gryada` 2-/3-комнатные — **210 / 206** рукописных слов (было ≈ 95). `legal.ts` `ROLE_RU` — без метки (D135: роль по-русски в данных, data) | /faq/ HTML 24,6 КБ ≤ 25 (D130) |
| 4. H1 T27/T28 ≠ `meta().h1` | Страницы передают `entry {h1, h1Rest}` (`PageEntry.h1Rest` core) — `meta().h1 = {main, rest}`. Хаб T28 — лид абзацем `p.lede` (D133, 70 §70.12.1: обе фразы, ссылка ↗), H1 = «Правовая информация» = значению по умолчанию core. e2e зовёт `meta()` без `entry` — для T27 нужны значения по умолчанию core = видимому H1: точные строки — `inbox/core.md` | T28 — ✓; T27 × 4 — ждут core |
| 5. Ящик qa 26.11: `[css-import]` пускает кит core | `pager.css` (T21, T21p) и `data-table.css` (`/o-kompanii/`) — `import '~/components/ui/kit/…'` прямо в странице; обёртки `styles/content/critical/kit-{pager,data-table}.css` удалены (`6bcdbea`) | `TODO(` зоны в `site/` — **0** (было 2). `lint-styles` `main` — `[css-import]` × 3 до синка qa `83ad285`; `lint-styles` `zone/qa` по дереву content — 0 |
| 6. Ящик data 26.11: «CRM» | `rules.ts` — `latinWords()` без опции `pending` (вызовов с ней не было, `22d51f4`). `ROLE_RU` — страховка без метки, пока в `main` `company.ts:38` «CRM» | vitest зоны 131 ✓; lint-content `--src` 0 |
| 7. Ящик buy, core, qa-gates, media, lot 26.11 | buy: `overflow-wrap: anywhere` у `.guide-raschet` держим — в `main` цепочка Dm ещё неразрывна, снять одной строкой после синка buy `d54ca3a`. core: frontmatter `pages/*.md` — токен только `{company.founded}` (есть у core); `nowrapCodes` из `lib/typograf.ts` — после синка core (копию `content/typo.ts` берёт и complex), postbuild пропускает уже обёрнутые номера; `dateLegal()` уже. qa-gates: `[text]` СГ — шаблон B13 снят гейтом, свои 210 / 206 слов остаются. media `~1x1`, lot (номер q40) — ответов не требуют | письма: `inbox/{qa,data,buy,core}.md` |

**Ящик 25–26.11:** D133 — хаб T28 `p.lede` (`lcp: h1, .lede` уже в `templates.json`); D130 — Г1 25,9 ≤ 28, `/faq/` 24,6 ≤ 25; D129 — доля content в склейке `site.css` **1 047 Б br** ≤ 1,05 КБ (маржинальный br: склейка 11 587 − без `content/index.css` 10 540); D134 п. 11 — q40; D135 — видимые даты зоны только через `dateText()` core («года» придёт с ним), `{{verified}}` — `dateLegal()`, «CRM» — у data; D138 — `data-kind="guide"`, `<Disclaimer kind="offer" offer>` — как было; complex — `line` у `TrustBlock`/`NewsBlock` и слот `legal` у `<Faq>`; lot — номера q40, q41; catalog — тексты `sg`, q41 для T04/T05 сданных.

**Метки `TODO(`** своих в `site/` — **0** (было 5): `styles/content/critical/kit-{pager,data-table}.css` — удалены (п. 5). `zone-guard` пишет «в своих 23» — это упоминания в прозе `docs/zones/content.md` (в `todo` полного прогона не входят). Чужие `TODO(content)` — 2: `lot/plans.ts:429` (q40 дан, снимает lot) и `buy/stub/Faq.astro` (у buy снята в `zone/buy`). Сняты: `GuideRaschet.astro` (удалён), `legal.ts` (D135), `critical/guide.css` (обёртка — постоянная защита колонки).

**Письма:** lot (q40, q41), catalog (тексты `sg`, q41), complex (`line`, слот `legal`), core (H1 T27 по умолчанию, D129 T23a, FAQ 41 в журнал, D135 даты и NBSP), qa (`CATALOG_OK`, Г1 без заглушки, `[css-import]`), data (D135 «CRM»), buy (Г1 — их `MortgageSection`). Доделка: qa (кит прямо в страницах), data (`pending` снят, `ROLE_RU` — страховка), buy (`overflow-wrap` — после их синка), core (токены frontmatter, `nowrapCodes`, даты).

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 (716 файлов) |
| vitest зоны (`src/components/content`) | ✅ 131 (было 130): q40/q41 и порядок тем, хаб T28 без `.rest` и с лидом 70 §70.12.1; после `22d51f4` — 131 ✓ |
| `zone-guard content` · lint-content `--src` · prettier | ✅ 26 файлов (`main...HEAD`), `TODO(` в `site/` своих 0 (23 — проза заметок), ждут зону 2 (`lot/plans.ts:429` — q40 дан, `buy/stub/Faq.astro` — `Faq` в `main`) · ✅ 0 / 0 (672 файла) · ✅ |
| lint-styles | ✗ 7 чужих до синка qa `83ad285`: `lot.css?url` × 4 (`URL_CSS`) и кит core из страниц content × 3 (`KIT_CSS`); `lint-styles.mjs` из `zone/qa` по дереву content — 0 |
| overflow 320/360/390/412 — 21 URL зоны (verify) | ✅ ошибок 0; △ 20 — `/o-kompanii/` `[clip] th` в `thead` таблицы «Сданные дома»: `thead` нарочно `.vh` в карточном виде < 37.5em (подписи — в ячейках), HTML до и после `6bcdbea` побайтно равен |
| `budget` по сборке зоны | ✗ только `[css-set] лишний catalog.css` × 3 (T23a, ждёт `CATALOG_OK` qa и строку D129 core); HTML `/o-kompanii/` и `/novosti/` после переноса кита — побайтно те же |
| accept `22d51f4` (`zone.sh accept content`) | ❌ стоп на шаге 2 чужим: `lint-styles` 7 (qa), `unit` 4 из 4 790 (`make-pdf` data, `ad-area.test` × 2 и `first-screen.test` qa); свои шага 2 — ✓ (check 0/0/0 716, lint, contrast, lint-content, zone-guard, contract) |
| `verify --zone content --keep-going` `22d51f4` (65 мин) | ❌ 6 красных — все чужие: `lint-styles` 7, `unit` 4, `budget` 3 (`CATALOG_OK` T23a, qa), `lint-ads` 2 637 (`tpl-lead-lot`, convert), `motion` 1 (`.quiz__bar i`, convert), `e2e` 136 из 2 042 (у content 11: H1 T27 × 8 — `meta()` без `entry`, ждёт core `84ea955`, frontmatter `h1`/`h1Rest` у всех 4 есть; T23a «фокус виден» × 3 — `a.lot-card__a`, методика qa). ✓ build 843, templates 54/54, html-validate, url-lock, feeds-assert, iptc, media, **ad-area** (Г1), links 2 307 / 0, overflow (ошибок 0), layout 10 эталонов, transfer 10, glyphs, photocontrast, **LH 11 из 11** |
| Скриншоты (`scratchpad/cnt-int1/`) | Г1 `#raschet` 360/1440, «Подходящие квартиры» T23a 412/1440 (♡ в кружке 44), хаб T28 360/1440 |

## Готовность — правки ревью r3 (10.11.2026, после merge main `5519f36` и синка core `59d3a69`; `c5e22d1`, `4487fa9`, `c07284b`, `3b44a9a`; после accept — merge main `c32790d` с синком convert и buy, `81de80f`)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений, 0 подсказок (440 файлов) |
| vitest зоны (`src/components/content`) | ✅ 130 (было 117). Новое: `nowrapCodes` (номер с буквой, U+2011 → дефис, не-номера); номера документов в `.nowrap` в новостях и статьях; `mdWords` без директив и T23a ≥ 1200; готовность очереди и этажи — во всех новостях; лиды, H1, title, description новостей без чисел; B04 «Архитектура» без чисел «Класса в цифрах»; `|---:|` → `prose__num`; «Содержание ↑»; `cardCellErrors` (документы × 4 ветки, статьи); таблицы не в `site.css` |
| vitest всего сайта (`unit` accept) | ✅ 4 044 из 4 056 (12 skip), 102 файла — после синка core красных файлов нет |
| `zone-guard content` · `contract` src · lint-styles (src и `--dist`) · lint-content src · prettier | ✅ чисто (110 файлов, `TODO(` своих 22, ждут зону 0) · ✅ · 0 и `[motion-css]` 0 · 0 · 0 |
| `hyphen.mjs` — все 21 URL зоны × 320/360/390/412/600/768/1024/1440 | ✅ 0 из 168 (было 7 своих + 85 core) |
| overflow — 21 URL × 320/360 | ✅ 0 из 42 (Cookie 330 > 320 после синка core — исправлено, см. «Ревью r3») |
| LCP-узел, Chrome (`lcpw.mjs`, 10 окон 320…1920) | ✅ 50 из 50: T28d — `p.legal-demo__text[data-disclaimer]` на всех окнах; T28 — `h1`; T21, T23, T23a — `img[data-lcp]` |
| Кадр первой карточки ≥ 64em (`cover.mjs`, 10 окон @1/@2) | срез ≤ 5 % (было 24–29 %), up 0,70–0,91; 1440@2 — 1,20 (было 1,58, предел мастера) |
| budget (сборка зоны) | ✅ 0 ошибок. `site.css` зоны 6,6 КБ br; инлайн: T23a с таблицей 7,5 КБ, Г1 7,2; T28d 7,2–7,5; HTML: T23a 22,9–23,1 КБ, Политика 21,2, /o-kompanii/ 20,0, /novosti/ 18,2 |
| Склейка `site.css` (`ctp-r3/merge/all2` + `content/index.css` зоны) | ✅ 12 114 Б br из 12 288 (было 12 350) |
| accept (`3b44a9a`, 4 338 с) | ❌ только `e2e` — 2 чужих из 439: `dialogs.spec` T27:o-kompanii «◇ только при форме viewing» — `#lead` без формы, пока `LeadForm` — заглушка convert; `legal/dates.spec` `[fuse]` Н5 — локатор `[data-end]` ловит `<html data-end>` Base (qa-gates, письмо в `inbox/qa-gates.md`). Остальное зелёное: check, unit 4 044/4 056, zone-guard, contract, build, budget, html-validate, url-lock, uniqueness, media, motion, ad-area, overflow 0/84, layout (first-screen × 11, hyphen, crumbs), e2e 437 ✓, transfer, glyphs, photocontrast, **LH 11 из 11** |
| Lighthouse 13.6 (accept, × 1) | ✅ mobile 10/10 — 100 × 4, LCP 926–1 208 мс, TBT 0, CLS 0, крит. 52,7–78,4 КБ; desktop T22 — LCP 281 мс |
| Своё, найденное accept-ами по ходу | Cookie 330 > 320 (тире в ячейке, `c07284b`); кольцо фокуса на `::after` не видит `keyboard.spec` — e2e T28/T28d (кольцо base у ссылки, `3b44a9a`; прогон keyboard и a11y T21, T23a, faq, T28, T28d — 40 ✓) |
| После accept: merge main `c32790d` (синк convert, buy) → `81de80f` | Полный accept не перезапускал (≈ 70 мин под нагрузкой). Прогнал: `astro check` 0/0/0 (546 файлов), vitest всего сайта 4 396 ✓ / 12 skip (128 файлов), зоны 130, lint-styles 0, lint-content src 0, contract ✓, zone-guard ✓, сборка; overflow 21 URL × 320–412 — 0 из 84 (Г1 было 424 > 320: Dm ипотеки buy — цепочка 405 px, `overflow-wrap: anywhere` на `.guide-raschet`, письма buy и core); hyphen 0 из 84; e2e `dialogs` + `keyboard` + `a11y` по T21, T22, T23, T23a, T27 × 4, T28, T28d — 90 ✓ (правило «◇ viewing» на /o-kompanii/ с настоящим `LeadForm` convert — зелёное). `budget`: ✗ `[island] quiz-flow` 10,11 КБ > 6 — остров convert (их просьба D в `inbox/core.md`), не зоны |
| Скриншоты и состояния (`scratchpad/cnt-r3/`) | T28d 360/1440 (H1 + лид + врезка), T21 «Продажи» 768 и «Компания» 1440 (без сирот), Г4 таблица 360/768/1440, Г1 «Содержание ↑» 390, /faq/ темы мышью 768, «Что строим сейчас» 768, фокус строки хаба 390/1440, «Другие документы» 390, «Сданные дома» 390, Н4 390 |

## Готовность — правки ревью r2 (10.11.2026, после merge main `5e8ec6f`; `19d066b`, `9924ed5`, `b852010`)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений, 0 подсказок (415 файлов) |
| vitest зоны (`src/components/content`) | ✅ 117. Новое: `mdWords` по счёту гейта (тела ЖК ≥ 500, T05 ≥ 80, T16/T15 ≥ 150, просьба catalog ≥ 200); лид и description акций без «действует»; самоссылка FAQ; пары Г4; имя-ссылка и юрлицо в `glueNames`; одна цитата в анкоре; таблица-карточка 2 × 8.5rem и `--long` |
| vitest всего сайта | ⚠️ 3091 из 3094. Красные — core `lib/seo.test.ts`, `lib/schema/index.test.ts` (`[desc-all]`: `meta('T22', {path})` без `entry`, правки core в `main` нет) |
| `zone-guard content` · `contract` src · lint-styles · lint-content src · prettier | ✅ чисто (107 файлов, `TODO(` своих 25, ждут зону 2) · ✅ · 0 · 0 · 0 |
| accept (`b852010`) | ❌ только `unit` — те же 2 файла core; остальное в шаге 2 зелёное |
| verify `--zone content --keep-going` (1 630 с, `9924ed5`) | Зелёные: build, html-validate, budget, url-lock, `uniqueness` (с текстами r2), media, ad-area, contract dist, transfer, glyphs, photocontrast, **LH 11 из 11**. Красное своё — только overflow Политики 324 на 320, исправлено в `b852010` (0 из 66 после правки, 11 URL × 320–1024). Красное чужое: `unit` (core); `lint-content [token]` `{{d}}` в крошках Н5 и на /karta-sayta/ (core); `layout [hyphen]` 73 — номер РВЭ в `p.disclaimer` (core); e2e 21: `btn--tertiary` 44 < 48 (core), «◇ только при viewing» (convert), H1 = `meta()` T22/T23a (core), Г1 `[ad-disclosure]` (заглушка buy), `[fuse]` Н5 — локатор `[data-end]` ловит `<html>` (просьба в `inbox/qa.md`). Шторка `#napisat` на Г4 390 под нагрузкой (load avg 90) — 3 из 3 повторов ✓ |
| Lighthouse 13.6 (verify, × 1) | ✅ mobile 10/10 — 100 × 4, LCP 925–1 202 мс, TBT 0, CLS 0; desktop T22 — LCP 283 мс |
| budget | ✅ 0 ошибок. `site.css` зоны 6 738 Б br (+288: таблицы текстов из инлайна, 36em, M6). HTML: Г1 23,4 КБ (было 23,6), T23a 23,1–23,4, /faq/ 23,8 (+8 ссылок «Все темы»), Политика 21,5, T22 18,9–19,2 |
| Замеры Chrome (зонды `scratchpad/c-r2/probe*.mjs`) | LCP `/zhurnal/` и `/novosti/` × 600/768/1023 × 3 — `img[data-lcp]` 18/18. Рубрика «Продажи»: все карточки 22,5/14,6 px (1024) и 24/15 (1440). Чипы /faq/ по Tab — все в окне. Врезка T28d — по колонке документа. Г4 на 320 — 2 столбца, 1 119 px. «По теме» — «Документы ЖК «Высокий луг»». Мета T23a без двойного пробела. Разрывов имён в текстах зоны на 320 — 0 |
| Скриншоты | ✅ /zhurnal/ и /novosti/ 768 (первая карточка во всю ширину, кадр 3/5, последняя строкой), /o-kompanii/ 768 «Что строим сейчас» (лента), Политика 1280 (врезка, строка 36em) и 320 (таблица в один столбец), «По теме» 768, Г4 таблица 320, /faq/ 390 (группа со ссылкой «Все темы») |

## Готовность — правки ревью r1, повтор (10.11.2026, после merge main `0971d7a`)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений, 0 подсказок (410 файлов) |
| vitest зоны (`src/components/content`) | ✅ 112 тестов (+7): гарантия ДКП в трёх местах, мета страниц с `{company.founded}`, даты вне H1 новостей, источник НК РФ у Г1, расчёт по списку `GUIDE_RASCHET`, имена в «…» без обычного пробела (`nameErrors`), `glueNames`; новый `styles.test.ts` — кегль цифр /o-kompanii/ ≤ 31cqi, скрытый кадр плитки рубрики T21, таблицы текстов без области прокрутки |
| vitest всего сайта | ⚠️ 2398 зелёных; красные не зоны: core `lib/seo.test.ts`, `lib/schema/index.test.ts` (`[desc-all]` T22/T23a без `entry` — правка core не в `main`), qa `known.test.ts` (нужен `dist-audit`) |
| `zone-guard content` · `lint-styles` · stylelint · prettier | ✅ чисто · 0 · 0 · 0 |
| Сборка зоны | ✅ 24 страницы, 0 предупреждений сборки |
| Переполнение | ✅ 0 из 115 (23 URL × 320/360/390/768/1024) |
| budget | ✅ 0 ошибок. `site.css` 6 450 Б br (было 6 513: таблицы текстов ушли в инлайн T23a/T28d). /faq/ 24 259 Б (−65, DOM 861 → 783: шеврон FAQ — псевдоэлементом). T23a 23 897–24 193 (+217…+372, 93,4–94,5 %: кадр в Г1, источник НК, таблицы-карточки по контейнеру, имена без разрыва — просьбы ревью; вычтено B13 4 → 3, номера оглавления — счётчиком CSS, «По теме» — `critical/news.css`). politika +165 (86,8 %), T22 +93…+140, T27 +44…+85 |
| lint-content · lint-ads (qa-gates по `.builds/content`) | ✅ своих ошибок 0. Чужие: `[token]` `{{d}}` в крошках Н5 (`crumbs()` core), `[d37]` 404 и `llms.txt` (core); `[legal-zhk]` △ — заглушка `ZhkCard` complex |
| Lighthouse 13.6 (`lh.mjs`, × 1, load avg 24) | ✅ mobile 10/10 — 100 × 4, LCP 932–1 203, CLS 0, `[lcp-element]` 10/10. Desktop 9/10 ✅ (LCP 249–324); ✗ T28d — `[lcp-element]` `p[data-disclaimer="demo"]` ≠ `h1`: ждёт `templates.json` T28d `h1, [data-disclaimer]` (просьба qa). T21 mobile `image-delivery-insight` — 1 (было 0,5); T23a desktop — 0,5 только из-за обложки 1440w на 1222 css (ширины 90 §90.15.3 — у ядра) |
| verify `--zone content --keep-going` (1 390 с, `d7c2441`) | своих ошибок — 0 после правок ниже. Красные не зоны: `unit` (core, `[desc-all]` T22/T23a), `seo-assert` 2 и `link-graph` 4 (`/dokumenty/` complex — в `known.json` записан на content, просьба qa; `/kontakty/`, `/partneram/`, `/zapis-na-prosmotr/` convert), `lint-ads [legal-zhk]` 19 (заглушка `ZhkCard` complex), `lint-content` «IP» × 8 (гейт main), `iptc` 163 (media), `layout [hyphen]` 73 — номер РВЭ в Dz футера (`p.disclaimer`, core). e2e 27: новые спеки qa нашли 4 моих — исправлены и перепроверены (forced-colors контур ссылок хаба, зум 200 % T23a — таблица по контейнеру, поля 6 px у прокрутки чипов /faq/ и липкой колонки T28d); остальное — `btn--tertiary` 44 < 48 (в `zone/core` уже 48), «◇ только при viewing» (convert), H1 = meta() T22/T23a (core `pageCtx`), Г1 `[ad-disclosure]`/`[print]` (заглушка buy), чипы /faq/ за краем прокрутки при `preventScroll` (просьба qa) |
| LCP-узел по окнам (Chrome, 13 окон) | T21/T23 ≥ 64em — `img[data-lcp]`, заголовок первой карточки ≤ 452 px (1440 × 900, 1280 × 800); T22/T23a 320 × 568, 375 × 553 — обложка `img[data-lcp]`; T27 o-proekte, vladelcam — `h1 .rest` на 1920 × 1080, 768 × 1024, 430 × 932; T28d ≥ 37.5em — врезка `[data-disclaimer]`, мобайл — `h1 .rest` |

## Готовность — этап 3 «Юридические страницы» + правки ревью r1 (10.11.2026, `da5fbc0`)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений, 0 подсказок (393 файла) |
| vitest зоны (`src/components/content`) | ✅ 105 тестов (+10 к этапу 3): раскладка первой карточки лент, версии D83 у акций, готовность очереди по корпусам, «Коротко» и кадры статей, баланс кавычек и висячие предлоги видимых строк, «Что строим сейчас» из очередей, гарантия ДКП на /vladelcam/, `:::before`/`:::after`, ссылка `@author`, таблица-карточка без `tabindex`; `qa/contract.test.ts` ✅ |
| vitest всего сайта (после merge main 10.11 11:50) | ⚠️ 1979 из 1982, красные 2 файла core — `lib/seo.test.ts`, `lib/schema/index.test.ts` (`meta('T22', {path})` без `entry`; правка core `641b6d5` не в `main`) |
| `zone-guard content` | ✅ чисто (104 файла, TODO своих 18, ждут зону 2) |
| Сборка зоны | ✅ 24 страницы, 0 предупреждений сборки |
| Скриншоты 360 и 1440 | ✅ T28 и 5 T28d (врезка демо, оглавление, таблицы-карточки, «Агент и застройщики» без разрыва слов), /novosti/, /zhurnal/ (первая карточка на 2 колонки), /faq/ 390 (первый вопрос в 1Э), /o-proekte/, /vladelcam/ (строка фактов), Н3 1440 |
| Переполнение 320/360/390 | ✅ 0 на всех 23 URL зоны (69 проверок; было: Н3 348 px, Н4 354 px; /faq/ — найдено и исправлено после новой строки тем) |
| html-validate · budget · lint · lint-styles · lint-content `--src` · prettier | ✅ 0 на 24 HTML · 0 ошибок (HTML ≤ 23,8 КБ br — /faq/, DOM ≤ 861) · известные core 6 · 0 · 0 · 0 |
| Lighthouse 13.6 mobile (verify, × 1) | ✅ 100/100/100/100 у всех 10 эталонов зоны · LCP 925–1 054 мс (T23a 1 203) · TBT 0 · CLS 0 · `[lcp-element]` ✅ 10/10 |
| Lighthouse desktop (`lh.mjs`, × 1) | ✅ 100 × 4 и `[lcp-element]` ✅: T21, T23 (`img[data-lcp]`, было ✗), T27 o-proekte, vladelcam (`h1 .rest`, было `p`), T23a, T28, T28d · LCP 248–322 мс |
| `verify --zone content --keep-going` (977 с) | красные не по зоне: `unit` (core), `seo-assert`/`link-graph` (страницы других зон вне сборки), `lint-ads [legal-zhk]` 19 (заглушки `ZhkCard`/`LotCard`), `lint-content` («IP» — версия гейта в main; 404/`llms.txt` core, `og.config` media), `iptc` 199 (media), `contract` dist 3 (`VALUES.kind = ['article']` qa), `layout [hyphen]` 32 (Dz футера core), `e2e` 6 (Г1 — заглушка buy; «H1 = meta()» T22/T23a — `pageCtx` core). Зелёные: check, lint-styles, lint-content src, zone-guard, contract src, build, html-validate, url-lock, uniqueness, media, ad-area, overflow-360, transfer, glyphs, photocontrast, **LH 10 эталонов**. Предупреждения `layout [lcp]`: T23a 320×568 и 375×553 (лид в 1Э выше обложки), /vladelcam/ 430×932, T27 o-proekte/vladelcam 1920×1080 |
| accept | ❌ только `unit` (core) — после синхронизации core в `main` повторить |

## Готовность — этап 2 «Новости, журнал, компания» (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений (312 файлов) |
| vitest зоны (`src/components/content`) | ✅ 68 тестов (+23): коллекции новостей и статей, лента и пагинация, «Ещё новости», источники и ≥ 2 коммерческие ссылки, оглавление, «Подходящие квартиры», B13 статей, цены с очередями и Dz, язык и даты, таблицы с подписью, «Сданные дома», застройщики, тарифы УК, FAQPage через `graph()` core |
| vitest всего сайта (после merge main 03.11 22:37) | ⚠️ 1520 зелёных, 2 файла красные — core: `lib/seo.test.ts`, `lib/schema/index.test.ts` (`meta('T22', {path})` без `entry` при новостях в content — просьба 1 в `inbox/core.md`); `legal-tokens.test.ts` data — ✅ |
| `zone-guard content` | ✅ чисто (79 файлов, TODO своих 10, ждут зону 2) |
| Сборка зоны | ✅ 18 страниц: `/novosti/` + 6 новостей, `/zhurnal/` + 3 статьи, `/o-kompanii/`, `/o-proekte/`, `/vladelcam/`, `/faq/` |
| Скриншоты 360 и 1440 | ✅ все страницы этапа (с кадрами media и на плейсхолдерах фикстуры) |
| html-validate · budget · lint-styles · prettier | ✅ 0 ошибок на 15 страницах этапа · HTML 16,7–22,4 КБ br, DOM 508–860 · 0 · 0 |
| Гейты qa-gates на сборке зоны (их скрипты из `.wt/qa-gates`, только чтение) | `lint-ads`: свои 0, чужие 19 — `[data-price]` без `data-queue` в заглушках `ZhkCard compact` (complex) и `LotCard compact` (catalog) из main; `lint-content`: 1 — «IP» на /o-proekte/ (вопрос ядру), прочее — 404 и llms.txt core |
| Lighthouse 13.6 mobile × 1 (сборка зоны после merge main — кадры media; load avg 110–140) | ✅ 100/100/100/100 у всех 8: T21, T22, T23, T23a, T27:o-kompanii, o-proekte, vladelcam, faq · LCP 928–1 203 мс · TBT 0 · CLS 0 · крит. 55–88 КБ. `[lcp-element]`: ✅ T22, T23a (`img[data-lcp]`), T27 × 4 (`h1`); ❌ T21, T23 — LCP первая `NewsCard` 4:3 (30 §30.9.3), в `templates.json` — `h1` (просьба qa: `img[data-lcp]`, D113). На фикстуре плейсхолдеров до merge — те же баллы |
| Lighthouse desktop T22 | ✅ 100 × 4 · LCP 281 мс · `[lcp-element]` = `img[data-lcp]` (на кадрах media; на фикстуре плейсхолдеров обложка низкой энтропии — не кандидат, LCP — `h1`) |

## Готовность — этап 1 «Тексты ЖК, посадочных и FAQ» (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок, 0 предупреждений |
| vitest зоны (`src/components/content`) | ✅ 45 тестов: конвейер, токены, ссылки, покрытие `landings.json`, объём, уникальность, запрет-лист, FAQ |
| `zone-guard content` | ✅ чисто |
| Сборка зоны (`zone.sh build content`) | ✅ `/faq/`, `/`, `/404.html` |
| `/faq/` (T27:faq), Lighthouse 13.6, × 3 медиана | ✅ mobile 100/100/100/100 · LCP 941 мс · TBT 0 · CLS 0 во всех прогонах · крит. 52 КБ; desktop 100 × 4 · LCP 250 мс; LCP-узел — `h1 .rest` / `h1 .main` |
| `/faq/`: бюджет · html-validate · overflow | ✅ HTML 21,4 КБ br (≤ 25), DOM 874 (≤ 1 000) · 0 ошибок · 0 на 320–1600 |
| Скриншоты 360 и 1440 | ✅ `/faq/` (закрыто и с открытыми ответами), витрина `/dev/content/` (тексты, B13, B18) |

**Объём текстов.** ЖК — 5 файлов × 5 секций (82–119 слов) + 2 своих вопроса: 527–599 слов на ЖК (≥ 500). Посадочные — 37 текстов по `seo/landings.json` (27 `pages` + 10 `near`): T05/T05t 84–108 слов (≥ 80), T16 172–208 (≥ 150), T15 — 198 (≥ 150).
> **Поправка (ревью r2, 10.11):** эти цифры — по отрисованному тексту, с ответами `faq` и раскрытыми токенами. Гейт `uniqueness` считает исходник: тело `.md` без `faq`, токен — одно слово. По нему было: тела ЖК 441–478 (< 500), T05 от 74 (< 80). После правок r2 — тела 523–582, T05/T05t 86–98, T16 164–229, T15 200; тест зоны считает так же (`mdWords`). FAQ — 39 ответов в 8 темах.
**Уникальность** (шинглы по 5 слов, как `uniqueness` «Сажени»): ЖК друг против друга 0,90–0,94 (порог страницы 0,8); T05 против всех T05 — 0,81–1,00; T16 против всех T16 — 0,91–0,97 (порог 0,6). Исключение — `sdacha-{yyyy}`: один текст `sdacha.md` с `{year}` на все годы (50 §50.4); на эталонной эпохе публикуется только `sdacha-2027`, `sdacha-2028` — у порога и по структуре очередей (одна ЖК) порог не пройдёт.

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd .wt/content/site
npm run prebuild                         # src/.generated/catalog.json для dev (иначе Base не соберётся)
npx astro check && npx vitest run src/components/content
cd .. && bash site/scripts/qa/zone.sh dev content           # витрина http://localhost:4308/dev/content/, /faq/
bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh build content
bash site/scripts/qa/zone.sh serve content                   # h2 https://localhost:4408
cd site && node scripts/qa/lh.mjs https://localhost:4408 dist-report/lh --form both T21 T22 T23 T23a T27:o-kompanii T27:o-proekte T27:vladelcam T27:faq T28 T28d
node scripts/qa/shot.mjs https://localhost:4408 dist-report/shots --widths 360,1440 /novosti/ /zhurnal/ /o-kompanii/ /o-proekte/ /vladelcam/ /faq/ /pravovaya-informaciya/ /pravovaya-informaciya/politika/
node scripts/qa/overflow.mjs https://localhost:4408 "$(cd ../../../.builds/content && find . -name index.html | sed 's#^\.##; s#index.html$##' | grep -v ^/dev | paste -sd, -)" 320,360,390
node scripts/zone-guard.mjs content
# гейты qa-gates по сборке зоны (их скрипты — только чтение)
(cd ../../qa-gates/site && node scripts/lint-content.mjs --dist ../../../.builds/content --root ../../content/site --zone content)
(cd ../../qa-gates/site && node scripts/lint-ads.mjs --dist ../../../.builds/content --root ../../content/site --zone content --mode open)
bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh accept content   # из .wt/content
```

## Что сделано

**Коллекции** — `src/content.config.ts`: `zhk` (glob `src/content/zhk/*.md`), `pages` (glob `src/content/pages/**/*.md`), `faq` (file `src/content/faq.yaml`). Схемы — `src/components/content/schema.ts` (их же читают тесты): `ZhkEntry {zhk, landings: Partial<Record<Tip | 'taunhausy', string>>, faq ≤ 2}`, `PageEntry {title ≤ 60, h1, h1Rest, description 107–147 без «Демо-проект.», lead}` с `h1 ≠ title`, `FaqEntry {id: q{n}, group, q, a, review?}`, `LegalEntry` (70 §70.12.1, на этап 3). `news`, `guides`, `legal` подключу вместе с текстами (этапы 2–3): пустая папка glob-лоадера даёт предупреждение сборки.

**Тексты:**
- `src/content/zhk/{slug}.md` × 5 — тело: секции `## concept`, `## architecture`, `## yard`, `## finish`, `## service` (D94 п. 3; заголовки H2 рисует complex); frontmatter `landings` — строго строки T05/T05t своего ЖК в `landings.json` (тест), `faq` — по 2 своих вопроса (не пересекаются с /faq/ и 6 шаблонами 50 §50.13). ВЛ — только vl-1 (D82), о vl-2 ни цифр, ни дат; посадочных нет (presale).
- `src/content/pages/kvartiry/{facet}.md` — 14 текстов T16 (вкл. `taunhausy.md` для `/taunhausy/`, `sdacha.md` для `sdacha-{yyyy}`), `index.md` — T15 (id в коллекции — `kvartiry`: Astro отбрасывает `/index`).
- `src/content/pages/faq.md` — мета и H1 /faq/; `src/content/faq.yaml` — 39 ответов 08b §5 с правками 70 §70.14.4 (№ 11, 17, 19, 34–36; «показ», «стойка консьержа», «электронная почта»; без [юрист] и правок в тексте, флаг — `review: legal`).

**Конвейер** — `src/components/content/`:
- `render.ts` — `renderMd(src, dict, source)`: даты легенды `{{d}} {{m}} {{q}}` (`lib/legend.ts`, D7) → Markdown-подмножество (`md.ts`: абзацы, `- `, `### `, `**`, ссылки) → токены (`tokens.ts`) → `tpHtml` один раз. Ссылки в текстах — **ключами** `[текст](@tip:tz:studii)`, `@catalog:sg`, `@facet:s-terrasoy`, `@way:eskrou#raschet`, `@company:o-kompanii#sdannye`, `@faq:16`… — URL строит `url.*` (руками не собираем, `grep /zhk/` в текстах пуст); неопубликованная цель — ближайший опубликованный родитель по ROUTES (T05 у порога → T04, T16 → T15), якоря — только §7.3 Д.
- `tokens.ts` — `{key}`, `{key:lc}`, `{key|форма,формы,форм}` (число + plural); HTML-значение — только цена в `[data-price]` (D105). Неизвестный ключ — ошибка сборки.
- `dict.ts` — словари из проекций data: `companyTokens()` (имена как у `legalTokens()` data, 10 §10.26), `zhkTokens(id)` (`zhkView`, `zhkFacts`, `queuesOf`: `zhk.q1.ready`, `zhk.q2.houses`…), `landingTokens(row)` (`lotsOf` → `lotView`: `lots.area`, `lots.floor`, `lots.kitchen`, `lots.terrace`, `lots.horizon`…, по ЖК — `lots.{zhk}.*`; `{year}` у `sdacha-*`, `{cap}` у семейной).
- `texts.ts` — чистые сборщики (`buildZhkText`, `renderLanding`, `buildFaq`, `faqGroups`, `buildPageSections`); `content.ts` — то же через `astro:content` для страниц; `fs.ts` — записи с диска для тестов.

**Компоненты:** `Prose.astro` (текст ≤ 66ch, `lead` — первый абзац крупнее), `FaqItem.astro` (`<details>` 30 §30.7.2 + аккордеон M25 через `::details-content`), `Faq.astro` — B13, `TrustBlock.astro` — B18 «Проверьте нас сами» (по просьбе complex).
**Страница** `src/pages/faq.astro` — T27 /faq/: крошки → H1 с `.rest` (LCP-узел — h1, D113: лида нет, иначе LCP — абзац; hero — только критический `.site-hero` core, своя геометрия hero из `site.css` давала CLS 0,011 при позднем CSS) → цифра «39 ответов · 8 тем» антиквой (строка фиксированной высоты — смена шрифта не сдвигает) и темы-чипы (≥ 64em — липкая колонка 3/12) → 8 групп H2 → `<details id="q{n}">` × 39 → «Не нашли ответ?» + [Перезвоните мне] ◇ `callback`, номер, «Написать». Чип темы ведёт на `#q{первый}` (якоря тем вне §7.3 Д нельзя), `scroll-margin` первого вопроса оставляет H2 темы на экране; `:target` — полоса слева. FAQPage — 39 вопросов = видимым.
**CSS** — `src/styles/content/index.css` (префиксы `prose`, `faq`, `about`, `news`, `guide`; слой `components`), страничный — инлайном из `styles/content/critical/`: `article` (T22, T23a), `guide` (T23a), `faq`, `company` (/o-kompanii/), `about` (/o-proekte/, /vladelcam/); в `site.css` — только общее (≈ 1,9 КБ br вместо 3,5 после этапа 2).
**Витрина** — `src/dev/content.astro`: все тексты ЖК и 37 посадочных с числом слов, B13, B18.

### Этап 2 — новости, журнал, страницы компании

**Коллекции** `news`, `guides` (`content.config.ts`): frontmatter — схемы data `NewsItem`/`GuideItem` (§7.3 А1), в коллекции даты от anchor (`schema.ts` → `anchored()`: кеш content layer переживает смену `LEGEND_EPOCH`), сдвиг — при чтении в `articles.ts`; те же файлы читает `published()` core. Тексты: 6 новостей Н1–Н6 (50 §50.13; обложки 90 §90.15 — `vl-AER`, `sg-YARD`, `tz-BUILD-4`, `oy-BUILD-4`, `vl-EXT`, `tz-INT1`), 3 статьи Г1 (семейная ипотека, `market: true`), Г4 (классы), Г5 (отделка) — 7 мин чтения, ≥ 5 разделов, источники, 4–9 коммерческих ссылок. Страницы компании — `pages/{o-kompanii,o-proekte,vladelcam}.md`: мета + секции `## key` (`buildPageSections`), числа — токены (`{asOf}`, `{facts.*}`, `{company.warranty.*}`), состав услуг УК — frontmatter `uk`.

**Модули** `components/content/`: `articles.ts` — запись → `Article` (мета `tpMeta(expand())`, тело `renderMd(…, {sections})` с оглавлением `headings`, рубрика, минуты чтения 180 сл/мин), `publishedArticles` (дата ≤ asOf, свежие первыми), `newsPage`/`newsPages` (по `NEWS_PAGE` core), `related` (общий ЖК → рубрика → свежие), `GUIDE_FAQ` (B13 статей); `links.ts` — `moneyLink` (подпись с объектом, цель — опубликованная или родитель), `suitableLots` (3 свободные по цене снизу из выдачи первой ссылки, разные ЖК); `company.ts` — `deliveredRows` (9 очередей #sdannye), `developers` (D81), `ukRows` (тарифы УК: данные + `uk`); `images.ts` — `NEWS_TILE`, `articleCover(id)` (16:9 «мастер или `~16x9`»), `coverJpegs` для `Article.image`.

**Право на страницах статей:** цены в текстах — токены `[data-price][data-queue]` (очереди ЖК; `priced` статьи) → Dz этих ЖК в конце статьи (D105 п. 3); у T22 — Do акции; «По теме» — Dz карточек ЖК сразу после них и Dp (D89 п. 7); Г1 — `buy.css` на странице и Dm `.ad-head` + `.ad-body` в `#raschet`. Таблицы текстов — `div[role=group]` с фокусом (не `section`: lint-ads считает его карточкой).

**Компоненты:** `TextHero` (крошки `crumbs(path)` + H1 `.main` `.rest`), `NewsPage`/`NewsList`/`NewsCard` (T21/T21p: чипы рубрик — радио + `:has()` без JS, ≥ 64em 3 колонки, мобайл — первая 4:3, прочие строкой 96 × 72; у статьи журнала — «дата · N мин чтения» без бейджа), `ArticleHero` (рубрика · дата · «Редакция «Окоёма»» · минуты → H1 → лид → обложка-LCP, критический `critical/article.css`), `NewsAside` («По теме»: `ZhkCard compact`, CTA по рубрике, [Перезвоните мне]), `ArticleToc` (≥ 4 H2: мобайл — `<details>`, ≥ 64em — липкая колонка), `ArticleSources`, `MoneyLinks`, `SuitableLots` (3 `LotCard compact` + Dz + Dp), `GuideRaschet` (заглушка buy), `NewsBlock` — B16 для complex.

**Страницы:** `/novosti/` (T21: H1 → чипы → 6 карточек → B14 `subscribe`), `/novosti/stranica-{n}/` (T21p, при > 12), `/novosti/{slug}/` (T22: крошки → hero → текст ≤ 66ch и «По теме» справа ≥ 64em → у акции Do + Dz в конце → «Ещё новости»), `/zhurnal/` (T23), `/zhurnal/{slug}/` (T23a: hero → оглавление → текст → расчёт Г1 → источники → «Подходящие квартиры» → B13 → «Подобрать квартиру» `/kvartiry/#podbor` · [Перезвоните мне]), `/o-kompanii/` (`.page--show`: факты `companyFacts()` → «Что для нас важно» → «Сданные дома» #sdannye → «Что строим сейчас» `ZhkCard compact` × 3 + vl-2 + Dz → устройство и СЗ → «Документы и гарантии» → «Кто строит» (роли без имён, D56) → «Реквизиты» #rekvizity → CTA), `/o-proekte/` (что вымышлено → зачем → даты легенды и рынка → данные посетителей → #messendzhery → автор демо при `PUBLIC_DEMO_AUTHOR_URL`), `/vladelcam/` (УК: тарифы из данных, < 37.5em — карточками с ролями таблицы; отчёт, приёмка, гарантия D55, ремонт → B13 q24, q25, q31–q33 → CTA). Все — `meta(t, {path, entry})`, `graph(t, ctx)`, `crumbs(path)` core; /faq/ переведён туда же (FAQPage — `graph('T27', {faq})`).

### Этап 3 — правовая информация (T28, T28d)

**Коллекция** `legal` (`content.config.ts`) — `src/content/legal/{politika,soglasie-pd,soglasie-reklama,cookies,dostupnost}.md`, схема `LegalEntry` (70 §70.12.1: `title` = H1 ≤ 60, `description` 107–147 без «Демо-проект.», `version: 1`, `updatedDate: 2026-11-01` — литерал, не легенда; YAML-дата и строка — обе), `review: legal`, `order`, `summary` — подзаголовок H1 и строка хаба). Хаб — `pages/pravovaya-informaciya.md` (мета 50 §50.8 и секции `agent`, `oferta`, `vopros`).

**Тексты** по 70 §70.12 (08b §6 + правки): Политика (12 разделов, таблица целей · данных · оснований · сроков, обработчики и застройщики из данных, D87 о метках и Метрике дословно, права, отзыв до 30 дней, утечки 24/72 ч), согласие на ПДн (п. 1–9 с правками 1–7: цели агентов, подбора и источника заявки, «Рекламные рассылки в цели этого согласия не входят», без «формой на сайте», «Редакция согласия сохраняется вместе с заявкой»), согласие на рекламу (под заголовком — про чекбокс, каналы = подпись `consent_ad`), cookie («Коротко» без ID / с ID, необходимые и источник перехода — из `STORAGE`, `_ym_*` ООО «Яндекс», как отключить, изменения), доступность (финал 70 §70.12.6, «360 px» и «HTML-сводка» — по-русски: [latin]).

**Конвейер** `components/content/legal.ts` — `renderLegal(src, ctx)`: ветки `:::if demo|ym` (`!` — отрицание) `:::else` `:::end` по строкам (абзац вокруг сохраняется — ветка может быть частью предложения) → таблицы из данных `:::table processors|developers|storage|attr` → значения сборки `{{verified}}` → Markdown (`md.ts`: разделы «## » с якорями, таблицы `stack`, `` `код` ``) → типограф → токены 70 и значения данных. Токены — грамматика data (`TOKEN_RE`, `tokenText()`, `legalTokens()`; `{asOf:date}`), неизвестный и опечатка — ошибка сборки. Значения подставляются **после** типографа местами `{raw.N}`, каждое через `tp()`: tpHtml ломает вложенные кавычки в конце элемента и сам токен (`{asOf: date}`) — просьба core. `LegalCtx = {demo: site.demo, ym: PUBLIC_YM_ID, verified: verifiedAt(), author: PUBLIC_DEMO_AUTHOR_URL, extIcon}` — `legalCtx()` в `content.ts`; `verifiedAt()` — дата только полного зелёного `dist-report/verify.json` по Москве. Ссылки — ключи `render.ts` + `@author` (↗ в новой вкладке; нет URL — «О проекте»), `@mail:privacy|sales`, `@tel` (теперь у всех текстов). `legal-ref.ts` — `legalRef(doc)` → `soglasie-pd@1` синхронно (eager glob) для Base и форм. `agentRows()`, `domRfUrl()` — хаб.

**Страницы:** `/pravovaya-informaciya/` (T28: крошки → H1 «Правовая информация» с `.rest` — лид → «Раскрытие … — на наш.дом.рф ↗» → указатель 5 документов (номер, название, о чём, «Редакция 1 от 01.11.2026 · прошлых редакций нет»; строка — ссылка) → «Агент и застройщики» (строка футера D81, по ЖК — СЗ, ИНН и ОГРН нулями «(демо)», очереди с ДДУ/ДКП, декларация ↗ / разрешение на ввод, «Документы ЖК») → «Условия покупки» (не оферта, «Условия бронирования», «Реквизиты компании», «Вопросы и ответы», Dp short) → «Вопросы о персональных данных» + [Перезвоните мне] + [Настройки cookie] при `PUBLIC_YM_ID`), `/pravovaya-informaciya/{doc}/` (T28d: крошки → H1 + `.rest` → «Редакция…» → врезка демо 70 §70.12.1 короткими абзацами → оглавление при ≥ 4 разделах (мобайл — `<details>`, ≥ 64em — липкая колонка) → текст ≤ 68ch → «Прошлых редакций нет» + почта → «Другие документы»). Мета — `meta('T28'|'T28d', {path, entry})`, JSON-LD — `graph()` core, крошки — `crumbs(path)`.

**Компоненты:** `LegalDemo` (врезка), `LegalToc`, `LegalDocList` (`hub` · `compact`). **CSS** — инлайн `critical/legal.css` (общий hero), `legal-doc.css`, `legal-hub.css`; таблицы-карточки < 37.5em — роли таблицы и `.prose__lbl` с `aria-hidden` (у таблиц из 2 столбцов подписей нет). Призыв хаба — `.about-cta` (site.css).

**Прочее этапа:** `rules.ts` — правила 70 §70.8–70.9 для тестов вынесены из `content.test.ts` (список [latin] — как 70 §70.9); `NewsCard`, `ArticleHero` — метка ИИ по `kind` кадра (`aiLabelOf()`: стройка — «ИИ-изображение, не реальная съёмка», `[ai-badge]`); витрина `/dev/content/` — документы, слова, разделы, `legalRef()`; `company.email.privacy` в словаре страниц.

### Правки по ревью r1 (spec, design, perf — `docs/reviews/zone-content-r1-*.md`; 10.11.2026)

- **LCP desktop (P0):** лента T21 и журнал T23 — первая карточка ≥ 64em на 2 колонки и строго крупнее прочих: `leadLayout(n)` (`articles.ts`: `wide` 2 × 1 при n % 3 = 2 и n = 1, `block` 2 × 2 при n % 3 = 0, `row` во всю ширину при n % 3 = 1 — ряды без сирот), пресет `NEWS_LEAD` (q45), первый ряд `eager`; CSS — инлайн `critical/feed.css` (первой строкой — порядок `@layer`: на /novosti/ Base внутри NewsPage). /o-proekte/ и /vladelcam/ — строка фактов под H1 (`HeroFacts`: «Легенда · Рыночные ставки · Изображения и видео», «выезд инженера · гарантия · отчёт УК» из данных) — абзац второй секции ушёл из 1Э, LCP-узел — `h1 .rest`.
- **Переполнение 320 (P0):** `.news-art` — дорожка `minmax(0, 1fr)`, подпись кнопки «По теме» переносится; /faq/ < 64em — темы одной прокручиваемой строкой (`position: relative` у прокрутки — иначе `.vh` в чипах раздвигали страницу до 1 139 px). Все 23 URL зоны × 320/360/390 — 0.
- **Типографика видимых строк (P1):** `titleText`, `h1Text`, `leadText` статей и `qText` FAQ — через `tp()` (U+00A0 после предлогов и перед тире), `title`/`h1`/`lead`/`q` — `tpMeta` для `meta()` и JSON-LD; тесты `hangErrors()` и `quoteErrors()` (баланс ёлочек и лапок) по видимому тексту новостей, статей, страниц компании и FAQ. Ссылки «[«Ход строительства «…»]» переписаны без внешних кавычек.
- **Право (P2):** новости с акцией — версии `:::before {offer.endIso}` / `:::after {offer.endIso}` (md.ts → `data-before`/`data-after`, D83; `Article.guards` → Base `dates.end`; тест: «действует» только в версии «до»); «Что строим сейчас» на /o-kompanii/ — из очередей `unfinished` (`buildingNow()`), vl-2 — фраза D10 в `[data-queue-status="concept"]`, «в трёх жилых комплексах» — `inZhk(n)`; /vladelcam/ «Гарантия» — и вариант ДКП (70 §70.13); /o-proekte/ — «Изображения и видео», «[Автор демо](@author)» (ссылка-ключ: `PUBLIC_DEMO_AUTHOR_URL`, без адреса — текст); Н3 — готовность очереди `{zhk.build.q{n}.pct}` (одно число или диапазон по корпусам); B14 T21 — «Новости «Окоёма»».
- **Документы и хаб (design P1):** H2 хаба — `--fs-h4` (шкала `.page--ui`), H1 хаба — `--fs-h1-ui`; имя ЖК в «Агент и застройщики» без разрыва слова (одна сетка 3/12 + 4/12 с прочими блоками хаба), строка документа 64–80em — редакция под описанием; редакция T28d — строкой мета, не чипом; таблица-карточка без `role=group tabindex=0` (не прокручивается — лишняя остановка Tab и 2.4.11); конец документа — `div`, не `footer`.
- **Дизайн (P1–P2):** `/o-kompanii/` — числа фактов `min(--fs-stat, 38cqi)`, строка «более/около» зарезервирована; «Сданные дома» — числа вправо, < 37.5em карточками; 5 принципов — 2 + 3, «Что вымышлено» — 4 + 3; CTA хаба и «О компании» — `surface--tint` (dark — только T01 B02 и `/zhk/**` B14); капс заголовков колонок — обычным регистром `--fs-sm`; рубрика — `Badge neutral`; минуты чтения — только у T23a, мета-строка без «·» в начале; липкое в колонке статьи — только оглавление; `:where(.prose) ul`; B13 /vladelcam/ — `cols={3}` (один левый край); B18 — `subgrid`; цели ≥ 24 px у ЖК в карточках тарифов и у источников, «↗» с последним словом в `nowrap`; фокус `NewsCard` — кольцо у ссылки + рамка карточки.
- **Журнал (design P2-17):** «Коротко» после вступления (`:::kratko`, Г1, Г4), кадры media в тексте (`:::frame {id} Подпись` → `ArticleProse.astro`, пресет `ARTICLE_FRAME` `~3x2`, lazy; Г4 — `vl-DET` у раздела о фасадах, Г5 — `tz-FIN-pre`, `vl-FIN-final`), /zhurnal/ — призыв «Подобрать квартиру · Перезвоните мне».
- **Скорость (perf):** обложка T22/T23a — `[540, 720, 768, 1080, 1440]` (T23a LCP-ресурс 30,7 → 17,1 КБ); LCP-плитка — q45; `G-MAKET` — свой `sizes` 45vw; `legal-ref.ts` — без `yaml` (регэксп `version`), «только сервер» в шапке.
- **Канон:** `data-kind` у новостей снят (только `article[data-kind="guide"]`, D105); место кадра в HTML — `<figure id="kadr-{id}">`, не `data-*` (`[contract]`).

## Ревью r3 (10.11; `docs/reviews/zone-content-r3-{spec,design,perf}.md`)

Итог: сделано 20 из 20 (П. 2 и п. 9 — один дефект из двух отчётов). Частично по-другому: п. 11 («Что строим сейчас» — полоса прокрутки, а не 3 колонки), п. 5 (хаб T28 оставлен, D — у ядра). Нумерация — по списку оркестратора: spec 1–8, design 9–17, perf 18–20. Ветка дважды влила `main`: перед правками (data r3, qa r3, media, qa-gates r3, plans) и после синка core `b58d5f5`.

1. **[P1] `[motion-css]` в CSS правовых страниц** — сделано. `transition` сдвига стрелки хаба, стрелки «Условий покупки» и поворота шеврона оглавления — внутри `@media (prefers-reduced-motion: no-preference)`, ветки `reduce` убраны (`critical/legal-hub.css`, `legal-doc.css`). `lint-styles --dist .builds/content`: `[motion-css]` 0 (было 3 своих + 2 core; core закрыл свои синком). Письмо qa — во «Входящих».
2. **[P1] `[hyphen]`: номера документов рвутся после дефиса** — сделано.
   - `nowrapCodes()` (`typo.ts`) — после типографа в `renderWith()` (новости, статьи, юр. документы) и в «Источниках» (название и «что взято»): номер `\d+(?:-\d+){2,}(?:-\p{Lu}+)?` — в `.nowrap` с обычным дефисом. После синка core типограф ставит в номерах из 4+ групп U+2011: функция возвращает обычный дефис (номер копируется в поиск наш.дом.рф), как postbuild в H1–H6 и ссылках. Номер из 3 групп с буквой («№ 25-67381-01850-Р») типограф не трогает — его ловит тоже.
   - Тесты: `render.test.ts` — 3 (номер с буквой, U+2011 → дефис, не-номера как есть); `content.test.ts` — в HTML новостей и статей нет номера вне `.nowrap` и нет `\d‑\d+‑\d`, у Н1 и Н5 номер РНС в `.nowrap`.
   - `hyphen.mjs` по **всем 21 URL зоны × 320/360/390/412/600/768/1024/1440** — **0** (было 7 своих и 85 в `p.disclaimer` core). Запись заметок «весь `[hyphen]` — core» была неверной — исправлено здесь.
3. **[P2] T23a короче 1200 рукописных** — сделано. `mdWords()` не считает имена директив (`:::kratko`, `:::before {…}`, `:::frame id` — подпись кадра остаётся словами). Г4 1193 → **1230** (абзац «Как читать таблицу»), Г5 1198 → **1234** (оценки сроков с источником, п. 6, и абзац о спецификации), Г1 1304. Тесты: `mdWords(body) ≥ 1200` для `guides/*`, счёт директив.
4. **[P2] Н4: готовность и этажи по одному корпусу, числа в лидах** — сделано. Н4: `{zhk.build.q1.pct}` (56 %), `{zhk.build.q2.pct}` (26 %), этажи — у каждого корпуса («корпус 4 — на 3-й, 5 — на 3-й, 6 — на 2-й»), «на трёх корпусах» убрано. Лиды Н1 («три клубных дома»), Н3 («Три корпуса»), Н4 («до третьего этажа») — без чисел. Тесты на все новости: готовность очереди не процентом одного корпуса, «корпуса N и M» без общего `floors`; лид, H1, title и description — без цифр, числительных и «N-го этажа».
5. **[P2] H1 T28d = title** — сделано для T28d; хаб T28 — D у ядра.
   - T28d: H1 = `title` (70 §70.12.1, 50 §50.8), `summary` — абзац `.legal-hero__lead` под H1 (`--fs-body` 400, `--color-text-2`); `entry.h1` = title.
   - LCP: с коротким H1 на 320–430 узлом стал лид (19,8–25,5 тыс. px² против H1 15,9–21,2) — `[lcp-element]` красный. Врезка демо теперь — один текстовый узел на всех ширинах: на мобайле предложения строками через `::before { content: '\A' }`, отбивка 12 px — высотой строки переноса (`vertical-align: top`). Chrome, 10 окон 320…1920: LCP — `p.legal-demo__text[data-disclaimer]` 10 из 10 (38,7–116 тыс. px²). Решение № 11 пересмотрено.
   - Хаб T28: H1 «Правовая информация» + лид в `.rest` оставлен — лид абзацем стал бы LCP-узлом (≈ 30 тыс. px² против ≈ 10 тыс. у однострочного H1), `templates.json` T28 — `lcp: "h1"`. Вопрос D — в `inbox/core.md` (п. 1).
6. **[P2] Г5: числа без источника** — сделано. «от полугода до года», «три–четыре месяца», «ближе к году» — оценка с источником в тексте («по графикам наших подрядчиков в сданных домах… — это оценка, не обещание») и новый источник в `sources`: «Графики отделочных работ подрядчиков «Окоёма» по сданным домам (оценка, демо)». Без чисел: «несколько цветовых гамм» (было «две–три»), «перепады сверх допусков из спецификации» (было «пары миллиметров»), «список в несколько строк» (было «из пяти строк»).
7. **[P2] «Условия акции» без объекта** — сделано: `.vh` « «Скидка на квартиры с террасой»» (Н6) и « «Скидка на первые квартиры»» (Н5) — `offer.seoTitle`; label-in-name сохранён.
8. **[P2] Код и процесс** — сделано. JSDoc и литерал `mdWords` — кириллицей; `splitSections()` — `keys` обязателен, без `as unknown as`; `git merge main` дважды (`5519f36`, затем синк core `b58d5f5`), `media_fresh` и `icons.test.ts` зелёные.
9. **[P1] Номера документов (design)** — = п. 2. Своя проверка `hyphen.mjs` по всем URL зоны — выше; просьба qa гонять её в `verify --zone` по всем страницам зоны — `inbox/qa.md` п. 2.
10. **[P2] Сироты при выбранной рубрике T21** — сделано (`critical/feed.css`). 37.5–64em: последняя видимая рубрики на нечётном месте — строкой во всю ширину, кадр в своей колонке (= плитке, `sizes` `NEWS_TILE` верны), текст рядом. ≥ 64em: одна в последнем ряду (3n + 1, «Компания · 1») — строкой, кадр 1/3, текст 2/3. Замер: «Продажи» 768 — 342 / 342 / 704 px, «Компания» 768 — 704, 1440 — 1 312; «Стройка» — 2 плитки.
11. **[P2] Ленты < 64em не крутятся колесом** — сделано, «Что строим сейчас» — по-своему.
    - `/faq/`: `(width < 64em) and (pointer: fine)` — строка тем переносом (768: scrollWidth 768 = окну, 2 строки, 108 px); касание — лентой, как было (1 204).
    - «Что строим сейчас»: при `pointer: fine` — видимая тонкая полоса (`scrollbar-width: thin`, цвет `--color-border-strong`), лента и snap остаются, край третьей карточки — подсказка. «3 колонки с ≈ 56em» отклонено: на 56em карточка 264 px (< 280), а `sizes` `ZhkCard compact` (complex) на 37.5–64em считают 2 колонки — кадр шёл бы с перебором; сетка при `pointer: fine` на 600–768 — 165–221 px, против которых было ревью r2.
12. **[P2] Фокус строки хаба — два кольца** — сделано по-своему: второе кольцо (`::after` строки) снято, кольцо — base у самой ссылки (chalk 2 + ink 5, 30 §30.6), а ссылка-название — блоком: ровный прямоугольник вокруг названия, а не рваный по строкам текста; строка целиком — по-прежнему цель (`::after` без рамки). Кольцо на `::after`, как предлагал ревьюер, `keyboard.spec` не видит («нет кольца фокуса» — e2e T28 и T28d на 412, 1440, webkit-1440 в accept `c07284b`): гейт меряет стили самого элемента в фокусе. Forced-colors — base. Тот же приём — у «Других документов» (п. 16).
13. **[P2] Г1: линия расчёта stone-600** — сделано: `.guide-raschet` — `border-block-start: 1px solid var(--color-border)`.
14. **[P2] Числа в таблицах влево** — сделано. `md.ts`: `|---:|` → `class="prose__num"` у `th` и `td` (первый столбец — заголовок строки, числовым быть не может: ошибка сборки); в режиме таблицы (`@container ≥ 42rem`) — `text-align: end`, в карточке — от начала; tnum — у `table` в base. Г4: «Потолки», «Квартир на этаже», «Стены, дБ», «Перекрытия, дБ» — `---:`. Замер: 768 и 1440 — `end`, 360 — `start`.
15. **[P2] Длинное чтение: к оглавлению только прокруткой** — сделано: `ArticleProse toc` → `upLinks()` (`md.ts`): перед разделами 2…N — «Содержание ↑» на `#main`, 44 px, вправо, только < 64em (≥ 64em оглавление липкое); отступ H2 после ссылки 24 px вместо 64. Г1 — 10 ссылок; клик на 390 → `#main`. `TOC_MIN = 4` — одна константа для оглавлений статьи и документа.
16. **[P2] Цель ссылки — только текст** — сделано. «Другие документы» T28d: строка целиком — цель (`::after` по `li`, ≥ 44 px; строки 68–93 px), кольцо — base у ссылки-названия блоком. Хаб < 64em: ссылки деклараций очередей — 44 px. «Документы ЖК →» < 64em — уже 48 (`--control-tap`), 24 — только ≥ 64em мышью (D102). «Реквизиты →» — строчная ссылка внутри абзаца (27 px), оставлена.
17. **[P2] Мелочи** — сделано: «11 разделов» (`pluralForm`, без tnum — как у документа), в «Сданных домах» «от» + U+00A0 (`NBSP` из `lib/format`).
18. **[P1] Склейка `site.css` 12 350 > 12 288** — сделано.
    - Блок «Таблицы текстов» вместе с `.prose__fig`, `.prose__cap` — в `styles/content/opt/prose__table.css`: после синка core postbuild (`OPT_CSS`) кладёт его инлайном только страницам с `class="prose__table"` — Г4, Г5, Политика, Cookie, Согласие на ПДн; Г1, «Доступность», Согласие на рекламу — без него. Подпись кадра `.prose__frame > .prose__cap` — в `critical/guide.css`. Тест: в `index.css` нет `.prose__table|fig|cap|lbl|num`.
    - Склейка ревьюера (`ctp-r3/merge/all2`, lightningcss + br q11): **12 350 → 12 114 Б (98,6 %)**, запас 174. Сверх того сняты правила метки «ИИ» строки ленты (`index.css`, `feed.css`) — их делает `.img--ai-auto` core.
    - Сборка зоны: `site.css` 6,6 КБ, инлайн T23a 7,2–7,5 КБ из 9, T28d 7,2–7,5.
19. **[P2] Первая карточка ленты ≥ 64em: недобор и срез кадра** — сделано. `NEWS_LEAD_BLOCK` (`components/content/images.ts`, имя `newsLead`): раскладка `block` — `(width >= 64em)` кроп `~1x1` [720, 1080, 1440], уже — `~4x3` как `NEWS_LEAD`; `NewsCard layout`. Зонд `cover.mjs` (10 окон, @1 и @2): срез ≤ 5 % (было 24–29 %), up 0,70–0,91, кроме 1440@2 — 1,20 (было 1,58: мастер 2560 × 1429 — кроп 1:1 не шире 1 429). Вес: 1080w 25–33 КБ, 1440w 40–57 КБ (≤ 150). Правило `--budget` для `~1x1` — просьба media.
20. **[P2] «Команда»: sizes без 37.5–64em** — сделано: `(min-width:64em) 45vw, (min-width:37.5em) calc(100vw - 64px), calc(100vw - 32px)`.

Сверх ревью (нашёл accept после синка core): Cookie на 320 — `FULL-PAGE 330 > 320`. Типограф core склеивает «, 12» неразрывным пробелом, и поле «в браузере, 12 месяцев» одной строкой шире столбца карточки 8.5rem. Ячейка «Где и сколько хранится» — через тире: «в браузере — 12 месяцев», «во вкладке — до её закрытия» (перенос после тире). Правило `cardCellErrors()` (`rules.ts`): неразрывный кусок значения поля ≤ 18 знаков — тесты на все документы (4 ветки демо/прод × Метрика) и статьи.

## Ревью r2 (10.11; `docs/reviews/zone-content-r2-{spec,design,perf}.md`)

Итог: сделано 22 из 23. П. 10 закрыт другим способом — предложенный `scroll-padding` в Chrome не работает (замер ниже). Отклонённых нет. Нумерация — по списку оркестратора: spec 1–9, design 10–20, perf 21–23.

1. **[P1] T05 < 80 рукописных по счёту гейта** — сделано.
   - Дописано 6–17 своих слов в 12 текстов: всё, что по строгому счёту было < 86, включая tz `1-komnatnye` (79, письмо r3 adversary). Теперь минимум 86, было 74.
   - Тест `content.test.ts` перешёл на `mdWords()` (`render.ts`) по исходнику. Токен `{…}` и `{{…}}` — одно слово, и с формами числа `{n|год,года,лет}`. Подпись ссылки — слова, комментарии и адреса — нет. Пороги 80 / 150 / 150. Этот счёт строже гейта r2 и совпадает с правкой, которую ждёт r3 adversary.
   - Цифры этапа 1 («84–108», «527–599») поправлены выше.
2. **[P1] Тела ЖК < 500** — сделано.
   - В секции `concept`…`service` добавлено по 45–133 слова. Строгий счёт: oy 552, sg 540, sl 582, tz 523, vl 539. Было 463 / 441 / 449 / 478 / 457 — при верном счёте ниже порога были и tz, и vl.
   - Отрисованных слов в секциях — 99–137 (≤ 200).
   - Тест: `mdWords` тела без `faq` ≥ 500.
   - T03 к 900 слов: у sg ≈ +100, у sl ≈ +130 слов B04 (письмо `inbox/complex.md`).
3. **[P2] Просьба catalog** — сделано: подробности во «Входящих», тест держит ≥ 200 у пары.
4. **[P2] Лид и description Н6** — сделано.
   - Лид: «Как устроена акция на квартиры с открытой террасой: размер скидки, срок, договор и где увидеть итоговую цену квартиры».
   - Description: «… размер скидки и срок, договор, при котором она применяется, и какие квартиры в неё входят».
   - Тест: у новостей с `promoId` в лиде и description нет «действует», «уже в / стоит», «сейчас», «успе…».
5. **[P2] Самоссылка q25** — сделано.
   - `unlinkSelf(html, Astro.url.pathname)` (`md.ts`) в `FaqItem`: ссылка на текущий путь выводится текстом. Якорь этой же страницы и прочие ссылки остаются.
   - На /vladelcam/ ссылок `a[href="/vladelcam/"]` в `main` — 0. Есть тест.
6. **[P2] Анкоры «По теме» без объекта** — сделано.
   - У одной карточки после видимой подписи — `<span class="vh"> ЖК «…»</span>`. Имя кнопки — «Документы ЖК «Высокий луг»» (label-in-name). У двух карточек имя ЖК, как и раньше, видно.
   - Так же сделаны «Выбрать квартиру в ЖК «…»» и «Планировки ЖК «…»».
7. **[P2] Г4: пара ЖК одним токеном** — сделано: тест.
   - Предложения с «A» и «B» берут у первого ЖК только поля из списка пары.
   - В данных равны: tz = sg (`rw`, `lnw`, `soundClass`, `ventilation`, `conditioning`) и sl = vl (то же + `lobby`).
   - Заодно: лифтов у tz ≥ 2 («второй продолжает работать»).
8. **[P2] Г1: «Высокий луг» в presale** — сделано: «в «Высоком луге» — тоже по договору участия, со старта продаж».
9. **[P2] Двойной пробел в мете T23a** — сделано.
   - Минуты чтения теперь в той же HTML-строке, что дата и редакция: пробел шаблона перед «⍽·» ушёл. Замер: «…Окоёма»⍽· 8⍽мин чтения».
   - U+00A0 задан константой: `lint-content [literals]` читал `\u00a0мин` как «0мин».
10. **[P2] Фокус чипа /faq/ < 64em** — сделано иначе.
    - `scroll-padding-inline` у строки уже был и не помогает. Chrome при фокусе не докручивает элемент, который виден хотя бы на 32 px (порог Blink). Замер: «Способы оплаты» 244–409 при окне 390, `scrollLeft` = 0.
    - Решение: при фокусе с клавиатуры (`.faq__topics:has(:focus-visible)`) строка тем переносится и не прокручивается. Высота 56 → 212 px на 390. Сдвиг вызван вводом, в CLS не идёт.
    - Tab × 8 на 390 и 768: каждый чип с кольцом целиком в окне.
11. **[P2] Рубрика выбрана — первая карточка остаётся «лидером»** — сделано.
    - Тем же `:has()` у `.news-card--feature` ≥ 64em: заголовок `--fs-h4`, лид `--fs-sm`, клэмп 2.
    - «Продажи»: на 1024 — 22,5 / 14,6 px у всех трёх карточек, на 1440 — 24 / 15.
12. **[P2] Имена ЖК рвутся** — сделано.
    - `NAME` в `glueNames` теперь берёт имя-ссылку «<a …>Имя</a>» (ссылка целиком внутри ёлочек) и имя юрлица с лапками («СЗ „Окоём Луг“»).
    - Все `tp()` в `.astro` зоны заменены на `tpv()` (23 файла: реквизиты /o-kompanii/, источники Г4 и др.).
    - Н1 и Н5: «на странице [документов «Высокого луга»](@docs:vl)» — в анкоре одна цитата. Тест: в анкорах статей нет »…«, имена из 2–3 слов в телах статей — без обычного пробела.
    - Замер на 320 по 11 страницам: в текстах зоны разрывов 0. Остались чужие: `p.disclaimer` (core, `QUOTED_NAME` в ветке core), заглушки `ZhkCard` (complex) и `LotCard` (catalog), крошки (core).
13. **[P2] Врезка демо T28d ≥ 64em** — сделано.
    - Ширина — 8 из 12 колонок, как колонка документа: 1024 — 40–661, 1280 — 64–824 (боковая с 842), 1440 — 64–931 (боковая с 949).
    - Текст врезки ≤ 40em. Кегль и площадь прежние: врезка остаётся LCP-узлом.
14. **[P2] Строка ≈ 83 знака** — сделано.
    - Правило `:where(.prose) > :is(p, ul, ol, h2, h3, [data-before], [data-after])` — 36em, около 68 знаков: 620 / 637 / 648 px на 1024 / 1280 / 1440.
    - `.faq-item__a` — `min(66ch, 36em)`, конец документа T28d — 36 кеглей текста.
    - Кадры и таблицы идут по колонке `.prose` (66ch). Поэтому `sizes` у `ARTICLE_FRAME` не менялись.
15. **[P2] «По теме» < 64em** — сделано: H2 `--fs-h4` 500 цветом текста; подпись 14 px — только в колонке ≥ 64em.
16. **[P2] Таблицы-карточки на 320** — сделано.
    - `minmax(min(8.5rem, 100%), 1fr)`: в 288 px помещаются 2 столбца полей.
    - Г4 «Класс в цифрах» на 320 — 1 119 px (было 1 788), как на 360. Тест на коэффициент.
    - Если в ячейке больше 60 знаков (`LONG_CELL` в `md.ts`, например цели и основания в Политике), таблица получает `prose__table--long`: поля идут одним столбцом. В столбце 136 px цепочка с U+00A0 «1 ст. 18 Федерального» давала 324 px на 320. Overflow 320/360/390: 0 из 15 по 5 страницам с таблицами.
17. **[P2] Хаб: две толщины линий** — сделано: строки «Агент и застройщики» — `--color-border`, так же — конец документа T28d.
18. **[P2] «Что строим сейчас» на 37.5–64em** — сделано.
    - При трёх и более карточках — лента: две карточки и край третьей. Карточка 218 px на 600 и 302 px на 768, «Дмитровское шоссе · 26 км» в одну строку.
    - При фокусе с клавиатуры — сетка в 2 колонки без прокрутки (то же ограничение Chrome, что в п. 10).
    - Три колонки — с 64em.
19. **[P2] /faq/ < 64em: к темам только прокруткой** — сделано.
    - В шапке групп 2–8 — ссылка «Все темы ⌃» (44 px) на `#main`. Свой якорь `#faq-nav` не пропускает `[contract]`: его нет в каноне §7.3 Д.
    - По `#main` открывается начало страницы, строка тем — в первом экране.
    - ≥ 64em ссылки нет: темы и так в липкой колонке.
20. **[P2] Мелочи** — сделано.
    - Количества — через `formatNumber` («1 121»), без разряда остались только годы.
    - M6: зум кадра по `:focus-within` (под `no-preference`, вне hover-медиа).
    - Двойной пробел — п. 9.
21. **[P2] LCP 37.5–64em** — сделано.
    - Первая карточка T21 и T23 — во всю ширину, кадр 3/5: 410 × 308 против 342 × 257 у соседей на 768, 310 против 258 на 600.
    - `NEWS_LEAD` `sizes` для 37.5–64em — `(100vw − 84px) × 0,6`.
    - При чётном числе карточек последняя идёт строкой во всю ширину — без сироты. При выбранной рубрике все плитки равные.
    - Chrome, по 3 прогона на `/zhurnal/` и `/novosti/` × 600 / 768 / 1023: LCP — `img[data-lcp]`, 18 из 18.
22. **[P2] Запас HTML** — сделано.
    - Таблицы текстов перенесены в `content/index.css` → `site.css`. `site.css` сборки зоны — 6 738 Б br (было 6 450, +288 вместе с правилами 36em и M6).
    - Г1 — 23,4 КБ br (было 23,6), на страницах без таблиц −230…330 Б.
    - Предложил core вариант «инлайн только при таблице» через `OPT_CSS` postbuild — минус ≈ 220 Б в склейке.
    - Остаток после влития buy и convert (Г1 ≈ 105 %) — решение ядра о бюджете (переслано ревью).
23. **[P2] `sizes` «Что строим сейчас»** — сделано (п. 18). 600@2: 218 css → 540w. 768@2: 302 css → 720w (нужно 604). Ширина плитки совпадает с пресетом compact (2 колонки).

## Ревью r1 (повтор 10.11; `docs/reviews/zone-content-r1-{spec,design,perf}.md`)

Сделано полностью — 22 из 26; частично, с аргументом — 3 (п. 11, 21, 26); передано core — 1 (п. 7: нужна строка в L1).

1. **[P2] Гарантия ДКП везде (D55, 70 §70.13)** — сделано: FAQ № 32 и /o-kompanii/ `#garantii` — «Гарантия застройщика по договору купли-продажи в сданных домах: 5 лет на дом, 3 года…» без закона о долевом (q32 — «те же сроки»: ответ ≤ 520 знаков схемы); тест на все три места.
2. **[P2] Дата в H1 Н5** — сделано: H1 «Первая очередь «Высокого луга»: старт продаж», дата — в title и description (50 §50.13); тест «{{d}} нет в H1 новостей и статей».
3. **[P2] Источник вычета Г1** — сделано: «Налоговый кодекс РФ, статья 220» (legalacts.ru, сверено 01.11.2026, как в 08 research); тест.
4. **[P2] Расчёт по подстроке** — сделано: явный `GUIDE_RASCHET` (только Г1), тест. `<link>` buy.css — **оставлен в начале контента после hero** (как на страницах buy и `site.css` каркаса): в `slot="head"` он стал бы блокирующим для hero/LCP-обложки.
5. **[P2] `{{y 2011}}` в `.rest`** — сделано: `h1Rest` — `{company.founded}`; `pageMetaOf()` (texts.ts, чистая) раскрывает в мете {{d}}/{{y}} и токены словаря компании (`fill(…, {text: true})`), неизвестный токен — ошибка; тест.
6. **[P2] `[lcp]` first-screen** — сделано: T22/T23a < 37.5em — обложка сразу под H1 (лид под ней): на 320 × 568 и 375 × 553 LCP — `img[data-lcp]`; /vladelcam/ 430 × 932 — состав услуг УК строкой ≤ 28em (ячейка меньше `.rest`); /o-proekte/, /vladelcam/ 1920 × 1080 и 768 × 1024 — на высоком окне строка фактов у нижнего края 1Э (`clamp(…, 100svh − 50rem, 14rem)`), примечание «Что вымышлено» — 14/20. Замер — 13 окон, `h1` везде; T28d ≥ 37.5em — врезка `[data-disclaimer]` (п. 11).
7. **[P2] `<details>` по hash** — передано core: одна строка в L1 (`boot.ts`, рядом с `#prog=`), код — в `inbox/core.md`. Страничных скриптов у зоны нет (D46), остров — лишняя запись glob в L1 на всех страницах. Без JS — полоса `:target`.
8. **[P2] Канон и микрокопи** — сделано: плашка Н5 — микрокопи `waitlist` 70 §70.14.6 («Узнать о старте продаж первым» · «Позвоним или напишем, когда откроются продажи — 14 ноября 2026 года» · [Сообщить о старте продаж]); `role=group tabindex` — сняты: `#sdannye` без прокрутки на всех ширинах, таблицы статей — карточками (п. 13). `#razdel-{n}` в §7.3 Д — у core (передано ревью).
9. **[P1] «100 000» на 1024–1112** — сделано: `min(var(--fs-stat), 31cqi)` на всех ширинах; замер — запас справа 15/17/19 px на 1024/1112/1280 (360 — 14, 768 — 144); тест коэффициента (`styles.test.ts`).
10. **[P1] Заголовок первой карточки лент** — сделано: `block` ≥ 64em — текст над кадром, кадр тянется до низа ячейки (≥ 60cqi). Низ заголовка: /novosti/ 427 (1440 × 900), 423 (1280 × 800); /zhurnal/ 344 / 378. LCP — `img[data-lcp]` (видимая площадь кадра 2,2–3,1 × соседней плитки).
11. **[P1] Кегли `.page--ui`** — частично: H1 T28d — `--fs-h1-ui` (на 320 — 2 строки), врезка демо — `p[data-disclaimer="demo"]`: ≥ 37.5em сплошным абзацем кеглем текста, LCP-узел (105–114 тыс. px² против 75 тыс. у абзаца 1.3), мобайл — предложениями 14/20; `templates.json` T28d `h1, [data-disclaimer]` — просьба qa. **`.rest` оставлен кеглем лида** (вес 400 → 500 по шкале) у хаба, T28d, /o-proekte/, /vladelcam/: с `--fs-body` LCP-узел уходит в абзац на окне LH 412 × 823 (хаб — `p.legal-docs__sum`, T28d — предложение врезки) и `[lcp-element]` краснеет; вопрос ядру — в `inbox/core.md`.
12. **[P1] Имена ЖК рвутся** — сделано: `typo.ts` — `tpv()` = tp() + U+00A0 внутри имён в ёлочках из 2–3 слов (`glueNames`; падежей в данных нет — правило по форме): `view()` статей, `qText` FAQ, H1/`.rest` (`TextHero`), H2 и таблицы /vladelcam/, /o-kompanii/, хаба, подписи «По теме». Кнопка — «Ход строительства →» (имя ЖК — только при двух карточках). Тест `nameErrors()` по titleText/h1Text/leadText, qText, H1 страниц.
13. **[P2] «Сданные дома»** — сделано (и таблицы статей и документов — карточками, когда колонка уже 42rem: container query, поля карточки — столбцами по 9rem; см. решение 24): карточки до 64em (37.5–64em — 4 столбца в карточке), числа в карточке от левого края; ≥ 64em — таблица без прокрутки (64–80em даты переносятся, номер РВЭ — `nowrap`, `[hyphen]`); `scrollWidth = clientWidth` на 360…1920; обёртка без `role`/`tabindex`.
14. **[P2] Сироты 37.5–64em** — сделано: `.news-list` — нечётное число → первая во всю ширину, кадр и текст рядом (index.css: /zhurnal/, «Ещё новости», B16); «Что для нас важно», «Что вымышлено» — последний нечётный на 2 колонки.
15. **[P2] «По теме» во всю ширину** — сделано: 37.5–64em — карточка ЖК слева, плашка, оговорки и действия справа (`critical/news.css`).
16. **[P2] Кольцо NewsCard** — сделано: клэмп (`-webkit-line-clamp`, `overflow`) перенесён с заголовка на саму ссылку — свой overflow не режет её кольцо, у предков overflow нет; рамка карточки — как была.
17. **[P2] KPI < 64em** — сделано (п. 9): `--fs-stat` с тем же ограничением на всех ширинах (360 — 48 px, 768 — 66).
18. **[P2] Цели < 24** — сделано: «Декларация ↗», «Реквизиты →» — `padding-block: 3px` (27–28 px), «Документы ЖК» ≥ 64em — 24; ЖК в тарифах /vladelcam/ — inline-block на всех ширинах (26–27 px, строка не сдвигается).
19. **[P2] Висячие предлоги в H2 и th** — сделано: H2 хаба, /vladelcam/, /o-proekte/ и подписи столбцов «Сданных домов» — через tp()/tpv().
20. **[P2] Мелочи статей** — сделано: у статьи журнала бейджа нет (рубрику дают крошки); минуты чтения < 37.5em — своей строкой без «·».
21. **[P2] Опоры длинного чтения** — частично: Г1 — кадр `tz-YARD` («Двор без машин…») в разделе о выборе квартиры; коммерческие ссылки — сразу под оглавлением (видны с первого экрана, при прокрутке уходят под липкое оглавление). Вариант «ссылки липкие вместе с оглавлением при (min-height: 56em)» — нельзя: lint-styles `[media]` разрешает по высоте только `(max-height: 30em)`. Текущий раздел — нет (решение 21: `:target-current` lightningcss не знает).
22. **[P2] «Что вымышлено» ≥ 64em** — сделано: 2 колонки на всех ширинах ≥ 37.5em (пункт ≈ 380 px, 2–3 строки), седьмой — во всю ширину.
23. **[P1] T21 mobile — 720w на строку** — сделано: строке — всегда `NEWS_TILE` (240w); плитке режима «рубрика выбрана» — второй lazy-кадр `IMG.cover` (`kindTile`), `display: none` вне режима (critical/feed.css, инлайн — до разбора кадров). Проверено: в «Все» второй кадр не грузится, в рубрике — грузится; LH T21 mobile `image-delivery-insight` 1.
24. **[P2] LCP-узел вне окон LH** — сделано (п. 6, 11): 13 окон, расхождение осталось только T28d ≥ 37.5em (`[data-disclaimer]`, ждёт `templates.json`).
25. **[P2] `sizes` кадров T23a** — сделано: `(min-width:80em) 790px, (min-width:64em) calc(66.67vw − 61px), (min-width:37.5em) calc(100vw − 64px), calc(100vw − 32px)` по замеру (621/760/790 css); ряд [360, 800, 1080, 1320] — на 1440 берётся 800w, LH desktop T23a: кадров в `image-delivery` больше нет.
26. **[P2] Запас HTML** — частично: /faq/ −109 Б (шеврон псевдоэлементом, DOM −78; вычет покрыл рост q32), T23a +126…+310 Б br (93,1–94,3 %) — из просьб ревью (кадр Г1 ≈ 200, источник НК ≈ 60, таблицы-карточки в инлайне ≈ 150) за вычетом B13 4 → 3 (≈ 150), номеров оглавления счётчиком, «По теме» в свой файл; `site.css` −63 Б. Бюджет текстовых шаблонов после convert/buy — у ядра (переслано ревью, цифры — в `inbox/core.md`).

## API для зон

| Кто | Что | Как |
|---|---|---|
| complex (T03) | секции B04, свои вопросы | `zhkText(id)` → `sections.{concept…service}.html`, `faq` → `<Prose>`, `<Faq items>`; FAQPage — `graph('T03', {faq})` core |
| complex (T01, T02, T03) | B13, B16, B18 | `<Faq refs={[…]} surface>`, `<NewsBlock surface zhk? eyebrow?>`, `<TrustBlock surface>` |
| catalog (T04/T05/T15/T16) | B19, B13 | `landingText({t, zhk, facet})`, `catalogText()` → `{html, lead, body}`; `<Faq refs={[3, 12, 20, 23]}>` |
| buy, convert, lot | B13 | `<Faq refs={[1, 14, 15, 17, 39]}>` (T17) и др. по 20 |
| core (Base), convert (формы) | версии документов (D59) | `legalRef('soglasie-pd' \| 'soglasie-reklama' \| 'cookies')` → `soglasie-pd@1` — `components/content/legal-ref.ts` |
| convert, buy | ссылки форм и брони | `url.legalDoc('soglasie-pd')` и т. д. — опубликованы (5 документов + хаб `url.legal()`) |
| lot, catalog (B13 по стадии) | вопросы SPEC 1.4 | q40 — старт продаж (T07 `presale` вместо q3, D134 п. 11); q41 — площадь в сданном доме (`built` вместо q23); q23 — «…в строящемся доме?» |
| complex (T01, T03) | линия B16/B18, оговорки B13 | `<TrustBlock line={false}>`, `<NewsBlock line={false}>`; `<Faq>` + `<Fragment slot="legal">…Disclaimer…</Fragment>` — `div.faq-block__legal` под списком |

## Заглушки и TODO (в своих файлах)

- ~~`dict.ts` · `classOf()`, `SERVICE` — `TODO(data)`~~: сняты на этапе 2 — `ZhkView.classSpec`, `ZhkView.ukTariff`, `company.service` data.
- Порог семейной ипотеки `{cap}` — `familyLimitPrice()` data (там `TODO(buy)` — из `mortgage-programs.json`).
- ~~`GuideRaschet.astro` — `TODO(buy)`: блок расчёта Г1 с сигнатурой `MortgageSection`~~: удалён на интеграции r1 — `MortgageSection` buy во всю ширину контейнера после статьи.
- ~~`images.ts` — `TODO(core)` (пресеты ленты и статьи), `index.css` — метка «ИИ» строки ленты~~: сняты после синка core — реэкспорт `~/lib/images`, `.img--ai-auto` core.
- ~~`pages/{novosti,zhurnal}/[slug].astro` — `TODO(core)`: крошки раскрывают `{{d}}` сами~~: снято — `published()` core раскрывает `title`.
- ~~Чужие заглушки на моих страницах: `LotCard`, `LeadForm`~~: настоящие после синков catalog и convert; `LotCard` на T23a — с `catalog.css` (интеграция r1, `CATALOG_OK` — у qa).
- ~~`storage-registry.ts` — `TODO(convert)`: копия `STORAGE`~~: после синка convert — переэкспорт `~/lib/storage`.
- ~~`critical/guide.css` `.guide-raschet` — `TODO(buy)`~~: обёртка расчёта Г1 с `overflow-wrap: anywhere` — постоянная защита контейнера 288 на 320 от чужих неразрывных цепочек (до D135 core — ставки в Dm), без метки.
- ~~`Base.astro` (core) — версии документов литералами~~: `legalVer()` core берёт `legalRef()` зоны (в `main` с синком core).
- ~~`legal.ts` · `ROLE_RU` — `TODO(core)`~~: D135 решил — роль по-русски в данных (data, `company.ts:38`); словарь остаётся страховкой и после правки data ничего не меняет, метки нет.
- ~~`styles/content/critical/kit-{pager,data-table}.css` — `TODO(qa)`~~: удалены на интеграции r1 (`6bcdbea`) — `[css-import]` qa пускает кит core (`KIT_CSS`), страницы T21/T21p и `/o-kompanii/` импортируют партиал сами.

## Просьбы (`.builds/inbox/`)

- **data:** `ZhkView.classSpec`, `ZhkView.ukTariff`; `company.service.warrantyVisitDays`; исключить `src/content/pages/kvartiry/**` из `legal-tokens.test.ts` (словарь посадочной проверяет `content.test.ts`).
- **complex:** пути B13/B18, API текстов T03; B16 — этап 2.
- **catalog:** тексты B19 — через `landingText()`, не из frontmatter; Dz у лида `pod-semeynuyu-ipoteku`; B13 по 20 §20.8.1.
- **core:** FAQPage /faq/ сейчас — `faqPageNode()` поверх `graph()`, после слияния — `meta('T27', {entry})` и `graph('T27', {faq})`; `lib/render-content.ts` не нужен.
- **qa:** `lint-styles.mjs` падает в worktree на симлинке `src/assets/media` (EISDIR); T27:faq — снять `pending`.
- **core (этап 2):** 1) `pageCtx(path)` для T22/T23a — `entry` из `newsItems()`/`guideItems()` (иначе `seo.test.ts`, `schema/index.test.ts` красные при новостях в content); 2) подпись `Pub` статьи — `expand(title)` (сейчас `{{d …}}` в BreadcrumbList и /karta-sayta/); 3) `NEWS_TILE` и обложка статьи — в `IMG`; 4) `PageEntry.h1Rest` не нужен; 5) «IP» в списке `[latin]` 70 §70.9 (текст 70 §70.14.3 — «IP-адрес»).
- **data (этап 2):** закрыто слиянием data в main — legal-tokens зелёный, `ZhkView.classSpec`/`ukTariff`, `company.service` используются.
- **qa (этап 2):** `templates.json` — `lcp: "img[data-lcp]"` у T21 и T23 (первая `NewsCard` 4:3 — элемент 1Э, D113); снять `pending` у T21, T22, T23, T23a, T27:o-kompanii, o-proekte, vladelcam.
- **complex:** B16 — `NewsBlock.astro` готов. **buy:** Г1 ждёт `MortgageSection` в main. **convert:** `/o-proekte/#messendzhery` готов. **qa-gates:** «IP» в `LATIN_OK` после решения ядра.
- **core (этап 3):** 1) Base — `legalRef()` для `data-pd-ver`, `data-ad-ver`, `consentVersion`; 2) **баг типографа**: счётчик меток safeTags не сбрасывается, с 10 000-й метки `digitGrouping` портит метку («tf21 021» в тексте; vitest с многократным рендером и долгий `astro dev` переходят порог) — сбрасывать `safeTags.counter` в `tp()`/`tpHtml()`; 3) tpHtml: вложенные кавычки в конце элемента (`<td>ООО «ГК „Окоём“»</td>` → «…““») — в content обход; 4) крючок «Настройки cookie» хаба — `.ftr__cookie`; 5) `[latin]` «CRM» (70 §70.12.2 против 70 §70.9).
- **qa (этап 3):** `contract.mjs` `VALUES.kind` → `['guide', 'news']` (`article` — элемент, 70 §70.9, D105); снять `pending` у T28, T28d.
- **core (ревью r1):** `NEWS_LEAD`, `ARTICLE_FRAME`, 768w обложки — в `IMG`; `leadLayout()` как ответ на 20 §20.17 × 30 §30.9.3; `unit` зоны красный только из-за `seo.test.ts`/`schema/index.test.ts` до синхронизации core (`641b6d5`); кит `pager.css`/`data-table.css` — импорт после синхронизации. **qa (ревью r1):** `VALUES.kind = ['guide']`; снять `pending` T21–T28d.
- **core (ревью r1, повтор 10.11):** 1) L1 `boot.ts` — `<details id>` открыть по hash (load и `hashchange`), код в просьбе; 2) вопрос: `.rest` текстовых T27/T28/T28d кеглем лида или `--fs-body` + строка D113 о `lcp`; 3) для сведения — T23a после правок ревью и вычеты. **qa:** 1) `templates.json` T28d — `lcp: "h1, [data-disclaimer]"` (врезка демо — LCP ≥ 37.5em); 2) `known.json` — `/dokumenty/` у complex, не у content; 3) `keyboard.spec` — элемент за краем горизонтальной прокрутки прокручивать в вид перед замером кольца.
- **data (этап 3):** роль «CRM» в `company.processors` — по-русски после решения ядра. **convert:** документы и `legalRef()` готовы, `STORAGE` — копия до слияния. **qa:** снять `pending` у T28, T28d (и этапа 2). **qa-gates:** T28/T28d — 2 ✗ «CRM» (data), ключи хранилища — в `<code>`.
- **(ревью r2):**
  - **core** — `NEWS_LEAD` `sizes` на 37.5–64em (кадр 3/5) для копии в `IMG`; таблицы текстов в `site.css` (+≈ 290 Б br) с предложением вернуть «инлайн только при таблице» через `OPT_CSS` postbuild; для сведения — `glueNames` и имена юрлиц.
  - **qa** — `legal/dates.spec` `[fuse]`: локатор `[data-end]` ловит `<html>` (нужен `body [data-end]`).
  - **complex** — тела T03 дописаны (523–582 рукописных), для `[words]` ≥ 900.
  - **catalog** — ответ с цифрами (229 / 214).
  - **qa-gates** — тексты проходят и строгий счёт «токен — одно слово».
- **(ревью r3):**
  - **core** — D по лиду хаба T28 (`.rest` против абзаца, `lcp: "h1"`); к сведению — H1 T28d = title и врезка одним узлом; `nowrapCodes()` вместо U+2011 в номерах.
  - **qa** — `[css-import]`: разрешить `components/ui/kit/*.css` из страниц; `hyphen.mjs` в `verify --zone` — по всем страницам зоны; к сведению — LCP T28d.
  - **media** — правило `--budget` для `newsLead` `~1x1` (≥ 64em, раскладка `block`) и `NEWS_LEAD_BLOCK` в выборке `budget-presets.test.ts`.
  - **complex** — ответ: B04 «Архитектура» без чисел «Класса в цифрах».
  - **qa-gates** — `legal/dates.spec` `[fuse]`: локатор `[data-end]` ловит `<html>` (повтор письма qa 10.11: `e2e/legal/**` — их).
  - **buy, core** — Dm ипотеки: «1 ребёнок — 12 %, 2 — 10 %, …» типограф склеивает «, N» в цепочку 405 px (Г1 на 320–412); core — не ставить U+00A0 между запятой и числом (Cookie — то же).

- **(интеграция r1)** core — H1 T27 по умолчанию = видимому, D129 T23a, FAQ 41 в журнал, D135; qa — `CATALOG_OK += 'T23a'`, `[css-import]`; data — «CRM» (D135); buy — Г1 на `MortgageSection`; lot — q40/q41; catalog — q41, тексты `sg`; complex — `line`, слот `legal`.

## Входящие

- **complex → B13, B16, B18:** B13 — `src/components/content/Faq.astro` (`refs`, `surface`, плюс `items`, `title`, `id`, `more`); B18 — `src/components/content/TrustBlock.astro`; B16 «Новости» — этап 2 (`NewsBlock {surface?, zhk?}`), пока ваша заглушка.
- **data → legalTokens():** имена `company.*`, `facts.*` в моих текстах выровнены под ваш словарь (`company.sales.bookingHours`, `company.warranty.finishYears`, `company.warranty.lawMin.N`, `company.legal.address`, `company.bank.name`, `facts.keys.onTime`); формы `{n|…}` и `:lc` — синтаксис конвейера content, ваш `TOKEN_RE` их не трогает. Конфликт — `lots.*`/`zhk.*` в `pages/kvartiry/**`, просьба выше.
- **core → meta()/graph() из frontmatter:** принято; `/faq/` переведу на `meta('T27', {path, entry})` и `graph('T27', {path, faq})` после слияния core (в ветке зоны `graph()` — заглушка). Новости и статьи — по вашей читалке, этап 2.
- **catalog → B19:** формат D94 п. 3 соблюдён, но читать — через `landingText()` (токены и ссылки-ключи раскрывает конвейер); B13 — `Faq.astro`.
- **lot → B13 на T06, T07:** `<Faq refs={[20, 22, 23]} />` и `<Faq refs={[3, 22, 23]} />` — ответ в `.builds/inbox/lot.md`, `LotFaq.astro` можно удалить.
- **buy → блок расчёта в Г1:** принято на этап 2 (гайды): `<MortgageSection price level={2} heading="Расчёт ипотеки" prog="family" />` в конце статьи + `buy.css`, в тексте — правила без чисел (70 §70.4.9).
- **(этап 2) complex → B16:** готов — `NewsBlock {surface?, zhk?, eyebrow?, id?}` (ответ в `inbox/complex.md`).
- **(этап 2) core → published() и meta()/graph() из frontmatter:** новости и статьи — `src/content/{news,guides}/*.md` по вашей читалке, страницы передают `entry` (`meta(t, {path, entry})`, `graph(t, {path, entry, images})`); обложка `[16:9, ~4x3, ~1x1]` — `coverJpegs()`. Найдено два бага — просьбы 1–2 в `inbox/core.md`.
- **(этап 2) ревью core r1 → T27 мимо meta()/graph():** исправлено на всех T27 зоны без `h1Rest` в `PageEntry` — в `entry.h1` видимый H1 целиком, JSON-LD `name` = H1 (проверено по сборке), крошки — `crumbs(path)`.
- **(этап 2) buy → Г1:** заглушка `GuideRaschet` с вашей сигнатурой, `#raschet[data-ad="mortgage"]` в конце статьи; замена — после слияния buy.
- **(этап 2) convert → #messendzhery:** якорь-секция на `/o-proekte/`; ссылки форм на документы и версии согласий — этап 3 (T28).
- **(этап 2) catalog → B13 на T25, T26:** `components/content/Faq.astro` — `<Faq refs={[35]} />` и `<Faq refs={[34]} />`, `surface="alt"`; придёт в main со слиянием content.
- **(этап 2) ревью qa-gates r1 → Г1 без раскрытия:** исправлено — в `#raschet` Dm `.ad-head` под H2 и `.ad-body` в конце, заглушка — `TODO(buy)` (D125), `buy.css` на странице; `lint-ads [ad-dom]` — 0.
- **(этап 2) ревью core r1 (perf) → доля content в `site.css`:** страничное вынесено в инлайн `critical/{article,guide,faq,company,about}.css`; в `site.css` content — ≈ 1,9 КБ br (было 3,5 после этапа 2 и 2,5 у ревью), `site.css` сборки зоны — 6,4 КБ br; инлайн страниц — 6,7–7,4 КБ br (≤ 9).
- **(этап 2) оркестратор → прерванный запуск:** работа продолжена, не переписана; ветка пересобрана на main (см. решения, п. 9).
- **(этап 3) convert → ссылки форм и реестр:** `/pravovaya-informaciya/{soglasie-pd,soglasie-reklama,politika}/` опубликованы; версии — `legalRef()` (frontmatter `version`); cookie-документ строит таблицы из `STORAGE` (до слияния — копия, `TODO(convert)`). Ответ — `inbox/convert.md`.
- **(этап 3) data → legal-tokens ловит опечатки:** в `src/content/legal/*.md` и `pages/**` — только грамматика 70 (`{x}`, `{x:fmt}`) и формы content `{n|а,б,в}`; значения сборки — `{{verified}}` (двойные скобки, не похожи на токен), места таблиц `{raw.N}` — только во время рендера. Тест data с документами — ✅.
- **(ревью r1) core r2 → типограф, версии, кит, метка ИИ:** приняты; обход `legal.ts` (значения после типографа), правило метки «ИИ» строки ленты и импорт кита `pager.css`/`data-table.css` — после синхронизации core в `main` (сейчас в `main` их нет). Крючок «Настройки cookie» хаба — `.ftr__cookie`.
- **(ревью r1) data → «CRM»:** метка переведена в `TODO(core)` (`legal.ts`), карта `ROLE_RU` уйдёт после решения ядра.
- **(ревью r1) qa-gates r1 → `[token]`, `[ai-badge]`, `[morph]`:** `[ai-badge]` и `[morph]` (H1 и description «Доступности» без латиницы) — исправлено; `[token]` в JSON-LD `name` Н5 — `pageCtx`/`crumbs()` core (`TODO(core)` в `[slug].astro`). Концовка статьи и документа — `div`, не `footer`.
- **(ревью r1) qa r1 → Г1 в `ad-area`:** `#raschet` на месте (заглушка `GuideRaschet`, `TODO(buy)`), `ad-area` зелёный.
- **(10.11) core → партиалы кита и пресеты IMG:** импорт `pager.css` (T21/T21p) и `data-table.css` (/o-kompanii/) — после синхронизации core в `main` (в ветке зоны `components/ui/kit/` нет; метки `TODO(core)` у импортов); `NEWS_TILE`, `NEWS_LEAD`, `ARTICLE_FRAME`, `articleCover()` — переключу `images.ts` на реэкспорт тогда же. Значения изменены ревью r1: `ARTICLE_FRAME` — `sizes` по замеру и ряд [360, 800, 1080, 1320] (прошу перенести с ними).
- **(10.11) media → правила `--budget` пресетов content:** имена (`newsTile`, `newsLead`, `articleCover`, `articleFrame`) не менялись; `ARTICLE_FRAME` теперь [360, 800, 1080, 1320] — 1320w по-прежнему верх ряда (≤ 120).
- **(10.11) оркестратор → прерванный запуск:** незакоммиченная работа (54 пути — правки ревью r1) продолжена и доведена, не переписана; `merge main` прошёл без stash (пути не пересекались).
- **(ревью r2) qa-gates r3 spec → 4 текста T05 < 80 и 3 тела ЖК < 500 по `mdWords`:** исправлено (= ревью r2 п. 1–2). Минимумы — T05/T05t 86, тела 523. Ответ — `inbox/qa-gates.md`.
- **(ревью r2) qa-gates r3 adversary → токен с кириллицей в аргументах — одно слово (tz `1-komnatnye` 79, тела tz 478 и vl 457):** запас взят и под строгий счёт. Тест зоны (`mdWords`, `render.ts`) считает строже r2-гейта: `{n|год,года,лет}` — одно слово.
- **(ревью r2) catalog → ≥ 200 своих слов в `1-komnatnye` и `pod-semeynuyu-ipoteku`:** сделано, 229 и 214 (было 171 и 170). Тексты свои: евродвушка и кому подходит; ступенчатые условия и «одна на семью» — словами, без чисел (70 §70.4.9). Пара по расчёту ревьюера даже с прежними текстами — 0,77 / 0,79 при пороге 0,6. Ответ с цифрами — `inbox/catalog.md`.
- **(ревью r2) core → `<details id>` по hash в L1, `.site-hero` по месту, имена юрлиц в `<Disclaimer>`:** принято, с нашей стороны правок нет. «СЗ „Окоём Луг“» в текстах зоны склеивает `glueNames()`, в `p.disclaimer` — `QUOTED_NAME` core (придёт с синком).
- **(ревью r2) core → партиалы кита `pager.css` / `data-table.css`:** в `main` их по-прежнему нет. Метки `TODO(core)` у импортов остаются.
- **(ревью r2) core и media → пресеты `IMG`:** `NEWS_LEAD` `sizes` для 37.5–64em изменён (кадр 3/5, ревью perf r2 P2-1). Новое значение — в `inbox/core.md`; имя пресета и ряд ширин — прежние.
- **(ревью r3) qa → `[motion-css]` по сборке content:** исправлено (= ревью r3 п. 1), `lint-styles --dist` — 0.
- **(ревью r3) complex r2 design → B04 «Архитектура» повторяет числа «Класса в цифрах»:** исправлено — в `architecture` пяти ЖК материал, фасад, свет, приватность; `{zhk.spec.*}` и `{zhk.ceiling*}` там нет (тест). Тела ЖК: oy 567, sg 545, sl 585, tz 544, vl 551. Ответ — `inbox/complex.md`.
- **(ревью r3) qa-gates → счёт рукописных слов гейта:** принято; `mdWords()` зоны строже гейта (не считает имена директив). T23a: Г4 1230, Г5 1234, Г1 1304.
- **(ревью r3) core r3 и core r3 perf → CSS по месту, пресеты ленты и статьи:** сделано после синка core — `styles/content/opt/prose__table.css`, реэкспорт `NEWS_TILE`, `NEWS_LEAD`, `ARTICLE_FRAME`, `articleCover` из `~/lib/images`; `TODO(core)` сняты. Склейка `site.css` — 12 114 из 12 288.
- **(ревью r3) синхронизация core → main (`b58d5f5`):** влито; кит `pager`/`data-table` — через обёртки `critical/kit-*.css` (`TODO(qa)`), крошки без своего `expand`, метка «ИИ» строки ленты — `.img--ai-auto` core; `unit` с новостями зоны зелёный (`seo.test.ts`, `schema/index.test.ts`).

- **(интеграция r1, 25–26.11) ядро D126–D143, complex, lot, ревью lot final, catalog:** разобраны — раздел «Интеграция r1» выше (q40, q41, `p.lede` хаба, `line`, слот `legal`, тексты `sg`); ответы — `inbox/{lot,catalog,complex}.md`.

## Решения и отклонения

1. **Свой Markdown-рендер вместо Sätteri** для тел и строк коллекций: одна функция и в сборке, и в тестах — слова, уникальность и `[kw-stuff]` считаются по тому HTML, что уходит на страницу; токены подставляются в HTML (цена — `[data-price]`).
2. **Числа в текстах — только токены** (тест: в исходниках ЖК и подборок нет цифр, кроме «N-комнатн…», «евро-N» и условия программы «до 7 лет»); USP легенды — `{zhk.usp.N}` целиком. Числа «Класса в цифрах», минуты до МКАД и тариф УК в секции не повторяю — их рядом рисует complex.
3. **Без цен, счётчиков «в продаже», акций и дат старта** в рукописных текстах: иначе блоку нужен Dz ([legal-zhk]), а дата устаревает без предохранителя D83. Исключение — порог `{cap}` в лиде семейной подборки по 20 §20.8.1.
4. **H1 /faq/ с подзаголовком `.rest`** вместо лида — LCP-узел должен быть h1 (templates.json, D113), а абзац лида на mobile крупнее `.main`.
5. **`/taunhausy/`** — текст `pages/kvartiry/taunhausy.md` (ключ — facet, как `url.facet('taunhausy')`); **T05t** — `landings.taunhausy` в `zhk/sosnovaya-gryada.md`.
6. **Тарифы УК /vladelcam/ — из данных, не токенами в .md:** `ukRows()` (тариф `ukTariff`, состав — frontmatter `uk`), порядок — по тарифу снизу. Так `legal-tokens.test.ts` data не видит в `pages/` чужих имён, а на 360 таблица — карточками (роли `row`/`cell` сохраняют семантику при `display: grid`).
7. **/o-kompanii/ — 6 горизонтов (M27):** «Документы» и «Гарантии» — одна шапка с H3 в колонках, «Кто строит» — H2 без `SectionHeader`; шапки — во всю ширину контейнера. Разделители блоков и фактов — `chalk-300` (`--color-border`), горизонт `stone-600` — только у `SectionHeader` (30 §30.1 п. 1).
8. **T23 без блока коммерческих ссылок:** 20 §20.17 для списка — только H1 и статьи; ≥ 2 ссылки — в каждой статье (`MoneyLinks` в колонке, тест).
9. **Ветка `zone/content` пересобрана на `main`:** в ней был merge `7ce9095` «Sync zone/media into main», который main тогда откатил (reset) — `zone-guard` видел 264 файла media как наши, а слияние content протащило бы media в main. Ветка — `main` + свои коммиты (`cherry-pick` этапов 1–2, деревья своих файлов те же; старая вершина — `48f2fb2`), затем merge main с media (22:37). Обложка статьи — `articleCover()` «мастер или `~16x9`»: собирается и на фикстуре плейсхолдеров, и на манифесте media. Симлинк `site/src/assets/media` — снова стандартный (`$ROOT/site/src/assets/media`). Оговорка для каркаса: после влития media у worktree зон `git status` показывает 179 ` D` (файлы media за симлинком — git снимает skip-worktree у «присутствующих» путей), а `git merge` со stash спотыкается «beyond a symbolic link»; обход — снять симлинк на время merge.
10. **«IP-адрес» на /o-проекте/** — по финальному тексту 70 §70.14.3; в списке `[latin]` его нет — вопрос ядру (тест зоны «IP» пропускает).
11. ~~**H1 документа — название + `.rest` (`summary`):** у длинного документа первый экран — текст; чтобы LCP-узел был `h1` (templates.json, D113), H1 крупный (`--fs-h2`) с подзаголовком, а врезка демо — абзацами 14/20. Видимый H1 целиком — `entry.h1` (JSON-LD `name`), title — «{название}{B}».~~ — **пересмотрено ревью spec r3 P2-5:** H1 T28d = `title`, `summary` — абзацем под H1; LCP-узел — врезка демо `[data-disclaimer]` одним текстовым узлом на всех ширинах (см. «Ревью r3», п. 5).
12. **Ветки демо/прода и Метрики — в тексте документа, не в странице:** документы описывают фактическую обработку (D84, D87): без `PUBLIC_YM_ID` Метрики нет ни в целях, ни в обработчиках, ни в «Как отключить»; при `site.demo = false` уходят «В рабочем проекте…» и пометка реквизитов. Директивы внутри таблиц нельзя (prettier делает из них строки таблицы) — строки-варианты вынесены из таблиц.
13. **Значения данных — после типографа** (см. конвейер): иначе имена юрлиц «ООО «СЗ „Окоём Затон“»» в конце ячейки ломаются и сбивают кавычки дальше по документу.
14. **Хранилище и срок — одной колонкой** «Где и сколько хранится» («в браузере, 30 дней», «во вкладке, до её закрытия»): на 360 карточка ключа — 3 строки вместо 4.
15. **Правки этапов 1–2 по гейтам main (qa-gates):** в ответах FAQ «13–22 %», «5 %» → «процентов» (`[ad-meta]`: «N %» в JSON-LD FAQPage — как условия кредита), на /o-proekte/ «ИНН, ОГРН» → «Регистрационные номера» (`[mode]` main ловит слово вне #rekvizity), токен `{company.phone}` — в `span.nowrap` (`[hyphen]`), /faq/ — колонки `minmax(0, 1fr)` и поля кнопок на 320, Г1 — секция расчёта по ширине оговорки (66ch кеглем 14/20; `ad-area`), иконка «↗» источников — в строке.
16. **Не в этапе:** «Условия бронирования» `/kak-kupit/bronirovanie/` и правила акций T20 — страницы buy (20 §20.16, 70 §70.13); хаб на них ссылается.
17. **Первая карточка лент — `leadLayout()`** вместо «первая на 2 колонки» буквально: при 3n карточках 2 × 1 даёт сироту во втором ряду (30 §30.9.3), поэтому 2 × 2 со стопкой соседей или во всю ширину; первая всегда строго крупнее — `img[data-lcp]` на desktop без субпиксельных ничьих.
18. **Плитка рубрики на мобайле T21 (пересмотрено ревью perf r1 P1-1):** строке — `NEWS_TILE` (240w), плитке режима рубрики — второй кадр `IMG.cover` в той же карточке (`kindTile`), lazy и `display: none` вне режима (инлайн feed.css — до разбора кадров): скрытый lazy-кадр Chrome не грузит. srcset по `:has()` не перевыбирается, поэтому кадра два, а не один.
19. **H1 документа T28d — `--fs-h1-ui` (пересмотрено ревью design r1 P1-3), LCP — врезка демо `[data-disclaimer]`:** с UI-кеглем H1 первый абзац текста на ≥ 37.5em крупнее H1 при любом подзаголовке, поэтому LCP-узлом по замыслу стала врезка демо (D84 — первое, что читают в документе): ≥ 37.5em — один абзац кеглем текста (105–114 тыс. px²), мобайл — предложения строками 14/20 (каждое — свой узел, меньше `h1 .rest`). `templates.json` T28d — `h1, [data-disclaimer]` (просьба qa, D113). `.rest` текстовых шаблонов — кеглем лида (решение 22).
20. **Версии текста по дате — в Markdown (`:::before`/`:::after` + токен ISO):** блок целиком меняется предохранителем L0/postbuild, как плашка старта; дата — только конец акции статьи (`guardsOf()` бросает на чужой дате), иначе неизвестно, что переключать.
21. **Отметка текущего раздела** оглавления статьи и темы /faq/ по прокрутке (`:target-current`) — не делаем: lightningcss его не знает (предупреждение сборки). На /faq/ ≥ 64em — тема последнего перехода `:has(:target)`. Коммерческие ссылки статьи — сразу под оглавлением, липкое — только оглавление (медиазапросы по высоте, кроме `(max-height: 30em)`, запрещены lint-styles `[media]`).
22. **`.rest` H1 текстовых шаблонов (хаб, T28d, /o-proekte/, /vladelcam/) — кеглем лида 500** (ревью design r1 P1-3 просил `--fs-body`): это лид страницы, ступень шкалы `--fs-lead`; с `--fs-body` LCP-узел на окне LH 412 × 823 уходит в абзац (хаб — описание документа 15,3 тыс. px², T28d — предложение врезки 21,4 тыс.) — `[lcp-element]` красный. Вопрос ядру — `inbox/core.md`; решат иначе — одна правка CSS.
23. **Имена в ёлочках — склейка по форме** (`typo.ts`, `glueNames`): падежных форм имён ЖК в данных нет, а заголовки строятся из текстов («Тихого затона», «Старых лип»); правило — 2–3 слова в «…» без вложенных кавычек → U+00A0. Длинные цитаты не трогаем (заголовок рвётся между словами как обычно).
24. **Таблицы текстов — карточки, когда колонка уже 42rem** (md.ts; с ревью r3 — `opt/prose__table.css`, CSS по месту core только у страниц с таблицей, раньше `critical/table.css` и `site.css`; `@container`, не `@media`: семь столбцов Г4 не влезают ни в 608 px при зуме 200 %, ни в 621 px колонки 8/12 на 1024): у статей и документов нет областей прокрутки и `tabindex`; поля карточки — столбцами по 9rem; базовые правила таблиц ушли из `site.css` (доля content −63 Б br). Имена в «…» склеиваются и в готовом HTML текстов (`renderWith` → `glueNames`, ссылки-имена не трогает).
25. **Высокое окно T27 (o-proekte, vladelcam):** строка фактов — у нижнего края первого экрана (`margin-block-start: clamp(…, 100svh − 50rem, 14rem)` ≥ 64em, `100svh − 58rem` на 37.5–64em) — абзац первой секции не попадает в 1Э 1920 × 1080 и 768 × 1024 (LCP — `h1 .rest`, D113). На 1440 × 900 и ниже раскладка прежняя.
26. **Номер документа — `.nowrap` с обычным дефисом, а не U+2011** (ревью r3 п. 2, 9): U+2011 не рвётся, но в поиск реестра копируется не тем знаком. `nowrapCodes()` после типографа меняет U+2011 core в номере на `-` и кладёт номер в `.nowrap` — так же, как postbuild в H1–H6 и ссылках.
27. **«Что строим сейчас» < 64em мышью — видимая тонкая полоса, а не сетка** (ревью r3 п. 11): 3 колонки на 37.5–64em — карточка 165–264 px и `sizes` `ZhkCard compact` complex не по месту; полоса даёт и колесо с Shift, и перетаскивание, касание остаётся без полосы.
28. **Первая карточка раскладки `block` ≥ 64em — кроп `~1x1`** (`NEWS_LEAD_BLOCK`, ревью r3 п. 19): бокс 2 × 2 почти квадратный; `wide` и `row` остаются 4:3 (`NEWS_LEAD`), выбор — по `leadLayout()` в `NewsCard layout`.
29. **Партиалы кита — обёрткой `critical/kit-*.css`** до правки `[css-import]` qa: прямой импорт партиала во frontmatter (как велит шапка кита) гейт считает нарушением; обёртка даёт тот же инлайн маршрута, `TODO(qa)` снимет её.
30. **Расчёт Г1 — во всю ширину контейнера сразу после статьи, не в колонке 8/12** (интеграция r1): `MortgageSection` buy в колонке статьи на 1280–1440 выше 900 и с полосами Dm < 5 % (D132, `ad-area`), а во всю ширину он — как на T18. «В конце статьи» (D85 п. 6) — сразу за источниками и оговорками статьи, до «Подходящих квартир»; липкое оглавление кончается вместе со статьёй и расчёт не перекрывает.
31. **Новые вопросы FAQ — новыми номерами в конце своих тем** (q40 «Покупка», q41 «Квартира»): `q{n}` — якорь /faq/ и `data-faq-ref` в B13 чужих зон, перенумерация сломала бы их ссылки; FAQPage /faq/ — в порядке страницы.
32. **`catalog.css` на T23a** — ради `LotCard` «Подходящих квартир» (20 §20.17), как T18/T20 в D129; без него карточки без стилей и ♡ ⇄ < 44. Список D129 и `CATALOG_OK` — у core и qa.

- accept 2026-11-03 23:16 · `df74b27` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-04 00:10 · `40e06c8` · verify --zone content: ❌ красный (dist-report/verify.md)
  (красный только `unit`: core `lib/seo.test.ts`, `lib/schema/index.test.ts` — `[desc-all]` у T22/T23a без `entry`; исправлено в ветке core `641b6d5`, после синхронизации core → повтор accept. Остальные гейты — прогон `--keep-going` выше: LH 10 эталонов зоны ✅)

- accept 2026-11-04 00:15 · `07a924d` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 11:19 · `d0cb550` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 11:37 · `da5fbc0` · verify --zone content: ❌ красный (dist-report/verify.md)
  (красный только `unit` — core `lib/seo.test.ts`, `lib/schema/index.test.ts`; прочие гейты — прогон `--keep-going` в таблице «Готовность — этап 3»: LH 10 эталонов ✅, свои ошибки — 0)

- accept 2026-11-10 11:53 · `af3a3c5` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 13:43 · `d7c2441` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 14:31 · `75a913e` · verify --zone content: ❌ красный (dist-report/verify.md)
  (красный только `unit` — core `lib/seo.test.ts`, `lib/schema/index.test.ts`, `[desc-all]` T22/T23a без `entry`: правка core не в `main`; прочие гейты — `--keep-going` в таблице «правки ревью r1, повтор»)

- accept 2026-11-10 14:52 · `18bf6c5` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 16:39 · `19d066b` · verify --zone content: ❌ красный (dist-report/verify.md)
  (`lint-content [literals]` «\u00a0мин» в ArticleHero — исправлено `9924ed5`; `unit` — core)

- accept 2026-11-10 16:41 · `9924ed5` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 17:24 · `b852010` · verify --zone content: ❌ красный (dist-report/verify.md)
  (красный только `unit` — core `lib/seo.test.ts`, `lib/schema/index.test.ts`, `[desc-all]` T22/T23a без `entry`; правки core в `main` нет)

- accept 2026-11-10 18:58 · `4487fa9` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 19:32 · `c07284b` · verify --zone content: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 20:47 · `3b44a9a` · verify --zone content: ❌ красный (dist-report/verify.md)
  (красный только `e2e` — чужие: «◇ viewing» на /o-kompanii/ — заглушка `LeadForm` convert; `[fuse]` Н5 — `[data-end]` ловит `<html>`, спека qa-gates; LH 11 из 11)

- accept 2026-11-26 12:12 · `4de6fd5` · verify --zone content: ❌ красный (dist-report/verify.md)
  (остановлен на шаге 2 чужим красным из сортировки интеграции r1: `lint-styles` 4 — `lot.css?url` (`URL_CSS`, qa); `unit` 4 из 4 790 — `make-pdf` «детерминизм» (data, Chrome m158), `ad-area.test` × 2 и `first-screen.test` × 1 (qa, тесты на живом `pending`). Свои гейты шага 2 зелёные: check 0/0/0 (716), lint, contrast, lint-content, zone-guard (19 файлов, TODO 0), contract. Дальше — `verify --zone content --keep-going`, строка ниже)

- accept 2026-11-26 13:04 · `22d51f4` · verify --zone content: ❌ красный (dist-report/verify.md)
  (стоп на шаге 2 чужим: `lint-styles` 7 — `lot.css?url` × 4 и `KIT_CSS` × 3, оба ждут синка qa `83ad285`; `unit` 4 из 4 790 — `make-pdf` data, `ad-area.test` × 2 и `first-screen.test` qa. Свои шага 2 ✓. Дальше `verify --zone content --keep-going` по `22d51f4`: красные только чужие — `budget` 3 (`CATALOG_OK` qa), `lint-ads` 2 637 и `motion` 1 (convert), `e2e` 136 (у content — H1 T27 × 8 до core `84ea955`, T23a `lot-card__a` × 3 — методика qa); `ad-area`, overflow, layout, transfer, LH 11/11 — ✓; сборка — в `.builds/content`)

- accept 2026-12-02 17:55 · `d517c8e` · verify --zone content: ❌ красный (dist-report/verify.md)
  (сборка — дерево `c43607a`, `d517c8e` закоммичен во время прогона. Красные: `layout` `[h1]` `/o-kompanii/` — своё, закрыто `d517c8e`; `lh` `[lcp-element]` T27:o-kompanii × 2 — эталон `lcp` в `zone/qa`. Подробно — «Ревью сайта r1», «Доделка 02.12»)
