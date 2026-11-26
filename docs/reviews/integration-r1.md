# Интеграция, раунд 1 — сортировка красного (фаза 2, SPEC §7.4)

26.11.2026 · `main` @ `64ccaeb` · полный `verify --keep-going` (сборки audit · closed · ym, все гейты §6, LH по `templates.json` mobile и desktop × 3) · 20 239 с (≈ 5 ч 37 мин) · отчёт: `site/dist-report/verify.{json,md}`.

## Сводка

**Не зелёное: красных гейтов 18** · с предупреждениями 11 · пропущен 1 · зелёных 17. До `rc-1` далеко: `TODO(` 28, `known.json` 142, пакет SPEC 1.4 (D126–D143) у core, data, plans, media, buy, convert, content, qa, qa-gates не начат (их ветки — с 10.11).

| | |
|---|---|
| Эталоны | `pending` сняты у 52 из 54 (коммит `64ccaeb`, D112); в сборке 54 из 54, `[templates]` ✓ |
| Зелёные | `check` 0/0/0 (717 файлов), `contrast`, `zone-guard`, `contract` (src и dist), `templates`, `html-validate` (843 HTML, 0), `url-lock`, `feeds-assert`, `media`, `glyphs`, `photocontrast`, `shots`, `lh-closed` 3/3, `seo-mode`, `ym-diag` |
| LH | open 107 из 108 (54 × mobile, desktop; × 3, медиана) — красный только T08:reserved mobile CLS 0,012; ym 1 из 2 — T08:free mobile CLS 0,012; closed 3 из 3 |
| Настоящие дефекты | buy (`.ad-body` шире окна — 2 680 ✗ overflow, 35 layout, LH CLS × 2, transfer `form`), convert (`lead__chip`, `tpl-lead-lot` — 2 637 ✗ lint-ads), core (пакет D126–D143, H1 T27/T28, axe, кольца вкладок), lot (ChessFilter), content (Г1 — заглушка расчёта) |
| Методика | ≈ 120 строк — у qa (NBSP в регулярках e2e, кнопка бара вне окна, кольцо через `:has()`, тесты на живом `pending`, video без V1, `known.json`), у qa-gates — `uniqueness [text]` СГ, `mutate` |

**Что сделал интегратор:** `templates.json` — сняты `pending` (все URL на месте, замен не понадобилось). `mutate` остановлен вручную после 41 мин: ≈ 715 мутантов × ≈ 5 мин ≈ 60 ч (9 убито, 0 живых) — гейт записан ✗, прогон шёл дальше. Перепроверка после прогона (машина в покое): `vitest` 5 упавших файлов отдельно — `feeds-assert`, `overflow`, `ports` ✓ (были таймауты под нагрузкой), `ad-area` × 2 и `first-screen` × 1 ✗ стабильно (тесты держатся за `pending` живого `templates.json`); `linkinator` по `dist-audit` — 2 307 ссылок, битых 0 (в прогоне упал по таймауту без обработки).

## Красные гейты

| Гейт | ✗ | Что | Зона | Вердикт |
|---|---|---|---|---|
| lint-styles | 4 | `[css-import] lot.css?url` — `URL_CSS` не знает D129 | qa | методика |
| unit | 7 | `make-pdf` «детерминизм» (Chrome m156 → m158) | data | дефект |
| | | `ad-area.test` × 2, `first-screen.test` × 1 — ждут `pending` в живом `templates.json` | qa | методика (после `64ccaeb`) |
| | | `feeds-assert`, `overflow`, `ports` — таймауты под нагрузкой, отдельно ✓ | qa | инфраструктура |
| todo | 28 | метки `TODO(` в 28 файлах (ниже) | все | дефект |
| mutate | 1 | остановлен: полный круг ≈ 60 ч не помещается в `verify` | qa-gates | методика |
| lint-ads | 2 637 | `[price-attr]` 2 010 — цена в `p.lead__chip` без `[data-price]` (670 лотов × 3); `[legal-zhk]` 627 — `tpl-lead-lot` `[data-intent="book"]` без `data-queue` | convert | дефект |
| uniqueness | 4 | `[text]` `/zhk/sosnovaya-gryada/kvartiry/{2,3}-komnatnye/` 0,50–0,54 < 0,6 (общие ответы B13 в группе из 3 страниц) | qa-gates (+ content) | методика |
| motion | 1 | `[motion-css]` `.quiz__bar i` — `transition: background-size` (инлайн T01, T15, T16) | convert | дефект |
| ad-area | 10 | Г1 `/zhurnal/semeynaya-ipoteka-s-1-oktyabrya-2026/` — `.ad-warn` 5,0 % < 5 % и текст 55 % < 70 % на 768–1440: стоит заглушка `GuideRaschet` | content | дефект |
| links | 1 | `linkinator` упал (`TimeoutError` без обработчика) → пустой JSON; перепрогон — 0 битых | qa | методика |
| overflow-360 | 2 715 | 2 680 — `p.ad-title` в `.ad-body` до 454 px на 320–412 (T07, T08 ТЗ/ОЯ/СГ, `/kak-kupit/semeynaya-ipoteka/`); 35 — «шторка `#lead`/`#menu` не открылась» (кнопка бара за краем, пауза 400 мс) | buy · qa | дефект · методика |
| layout | 69 | 35 `[overflow]` scrollWidth 454 (те же `.ad-body`) | buy | дефект |
| | | `[page-length]` T01 17 563 (+13 %), T03 ТЗ 18 459 (+12 %), ВЛ 17 899, СЛ 17 121, СГ 17 303, ОЯ 18 307 | complex · buy · core | дефект + нужен D |
| | | `[sep-lead]` `span.lead__doc` × 15 стр.; `[hyphen]` «Машино-место» в `label` T26 × 3 | convert | дефект |
| | | `[hyphen]` «Банк-партнёр» в `p.calc__cr` T07, T08 × 4 | buy | дефект |
| | | `[dialog]` `/zapis-na-prosmotr/` × 2 — форма показа на самой странице | qa | методика |
| e2e | 136 | 134 ✗ + 2 нестабильных: ≈ 93 методика qa, 41 — код (разбор ниже) | разные | |
| transfer | 9 | `form` T08:free — клик по бару 30 с (бар за краем из-за `.ad-body`) | buy | дефект |
| | | `chess-filter` T09, T09k — нет `lot-filter[mode="chess"]` | lot | дефект |
| | | T04:sl × 4 «хук не найден» (малый остаток D139 п. 7); `show-n` 22,2 КБ T05, T16 | qa | методика |
| inp | 1 | `filter-open` T15 LoAF 50 > 50 (кадр с задачами CDP) | qa (+ catalog) | методика |
| lh | 1 | T08:reserved mobile CLS 0,012 (`nav.mobile-bar`, `.ad-body`) | buy | дефект |
| lh-ym | 1 | T08:free mobile CLS 0,012 — то же | buy | дефект |
| consent | 24 | `layers.spec` в сборке ym: баннер cookie — второй слой внизу (D42 vs D88) | qa (или core) | методика, решить |
| integration | 142 | `known.json`: 141 запись больше не воспроизводится, 1 жива (печать лота, plans) | qa · plans | методика · дефект |

## e2e (134 ✗ + 2 ~)

| Причина | ✗ | Зона |
|---|---|---|
| Кольцо фокуса у `a.lot-card__a` — кольцо стоит на `article` через `:has()` | 33 | qa |
| Кнопка бара вне окна — таймаут клика (`a11y-modes` цели касания, `dialogs` 360/412) | 19 | qa |
| NBSP типографа: «Шаг 1 из 6» (`quiz.spec` 15, axe квиза 4), «бронь не оформляется» 3 | 22 | qa |
| `video.spec` — V1 отклонён, нужен skip | 7 | qa |
| `fav.spec` — ⇄ < 600 по 30 §30.9.2; крошки `.first()` | 6 | qa |
| Часы не закреплены — ВЛ стартовал 14.11, waitlist скрыт | 3 | qa |
| `param-href` — `#lead` не открыт; тап мышью по ячейке T09 | 3 | qa-gates · qa |
| H1 T27 (o-kompanii, o-proekte, vladelcam, faq), T28 ≠ `meta().h1` — нет `.rest`, у «О компании» ещё кавычки | 10 | core |
| Кольцо `.tabs__tab` срезано `div.tabs__list` (T08 `#raschet`) | 3 | core |
| axe `label-content-name-mismatch` — `.hdr__icon`, `.bar__slot` «Избранное», `.hdr__cmp` на T29 | 3 | core |
| Бар не возвращается после ухода фокуса из поля (`layers`, 360/412/iPhone) | 3 | core |
| `pageerror` «Transition was aborted… Viewport size changed» (`@view-transition`, calc, catalog) | 2 | core (или белый список qa) |
| Кольцо радио калькулятора 2 px (webkit-1440: `children`, `prog`, `step`, `fam-under7` 1,00 : 1) | 5 | buy |
| ♡ ⇄ 24 × 24 < 44 — `LotCard` без `catalog.css`: T20 (buy), T23a (content) | 2 | buy · content |
| ChessFilter не подключён (`chess.spec` 3, axe 1, iPhone 1) | 5 | lot |
| `.chess-tools__flt` 46 px < 48 (T09, T09k) | 2 | lot |
| Печать лота — `opacity < 1` в `main` (слои плана) | 1 | plans |
| Г1 — полоса Dm 60 % < 70 % (заглушка) | 1 | content |
| Лот ОЯ k1-12 @390 — худшее состояние не измерено | 1 | qa-gates (+ buy) |
| Черновик формы показа не восстановился (1440) | 1 | convert, проверить |
| webkit-iPhone: ♡ на T08 не нажат, `data-store="0"` не ставится | 2 | catalog · convert, проверить |

## Метки `TODO(` — 28

| Кто снимает | Метки | Снимать уже можно |
|---|---|---|
| buy | `buy/stub/Faq.astro` (content влит), `buy/stub/LeadFinal.astro` (convert влит), `pages/akcii/[slug].astro`, `pages/kak-kupit/[way].astro` (D129: `catalog.css` на T18/T20), `styles/buy/steps.css` (D129: `buy.css` остаётся) | все 5 |
| content | `content/GuideRaschet.astro` (buy влит → `MortgageSection`); `content/legal.ts` (D135: роль «система учёта клиентов» у data); `critical/guide.css` (D135: без NBSP после запятой — правка core) | 1 |
| convert | `quiz/card.ts` — `slotsOf()` уже в `catalog/slots.ts` | 1 |
| lot | `lot/optional.ts` — `ChessFilter` уже в `catalog/` | 1 |
| ждут core | `types/contracts.ts:166` (текст комментария — гейт считает), `forms/page-meta.ts`, `catalog/QueueDz.astro`, `catalog/dz.ts`, `catalog/fav-acts.ts`, `lot/HmStatic.astro`, `lot/PlanCard.astro`, `chess/CellPreview.astro`, `zhk/[zhk]/{index,lokaciya,galereya,dokumenty}.astro` (`.surface--dark --color-text-2`) | после D138, D139, D129 у core |
| ждут других | `catalog/critical/quiz.css` (convert: `quiz.css` в `site.css`), `lot/plans.ts:429` (content: номер вопроса `presale`), `lot/lot-page.ts:210` (plans: `genplan-{zhk}-t{n}.svg`), `lot/presets.ts` (media: `~win-4x3`), `content/critical/kit-{data-table,pager}.css` (qa: `[css-import]`) | — |

## По зонам

| Зона | Пункты (гейт · где · что · где править) |
|---|---|
| **core** | 1) SPEC 1.4 не начат: D130 мега-меню в `<template>` (`budget` △ 687 `[html]` и 12 `[dom]` — T01 31,2 КБ · 1 497, T03 ТЗ 1 481, T08 29,7 > 28), D138 `contracts-v1.1` (`Disclaimer queues/lines/variant line`, `PlanCardProps.priority`, `HorizonMeter reveal`, `IslandSpec.media`, `Base dates.start ⊇ salesStarts()`; тега нет), D139 п. 1 `N1` с двумя знаками (`lib/query.ts:60`), D134 H1 T25 (`lib/seo.ts:928`), D135 `tp()`/`nowrapCodes`/`dateText()` «года» (`lint-content [date-text]` △ 3 638), D133 `--fs-h1-text` (нет в `tokens.json`), D129 `.surface--dark --color-text-2`, D126 L1 (`pointerover`, радио). 2) e2e H1 T27/T28 ≠ `meta().h1` — `lib/seo.ts` (rest и кавычки «Окоём»), ×10. 3) e2e кольцо `.tabs__tab` срезано (`ui/tabs`, D143). 4) axe `label-content-name-mismatch` — `.hdr__icon`, `.bar__slot`, `.hdr__cmp`. 5) `layers` — бар не возвращается после blur поля. 6) `pageerror` View Transitions (`styles/base.css:142`) — или белый список qa. 7) Просьбы из ящика 25.11: description T26 без ВЛ `presale` (`lib/seo.ts:936`), T13 СГ «холлы» (`:588–592`), «Фильтры» в баре без JS, тост событием (D126), D131 — норма длины T01/T03 по боевой сборке (+4…13 %), D для HTML T08 ≈ 31 КБ, якорь «Похожие планировки» T07 `soldout` в §7.3 Д |
| **buy** | 1) `overflow-360` 2 680 + `layout` 35 + LH CLS 0,012 (T08:reserved, ym T08:free) + `transfer form` T08:free — `.ad-body{grid-template-columns:minmax(0,1fr)}` и перенос в цепочке «1 ребёнок — 12 %…» (`styles/buy/index.css:24`). 2) `layout [hyphen]` «Банк-партнёр» в `p.calc__cr` (T07, T08). 3) e2e кольцо радио калькулятора 2 px (нужно ≥ 3: `children`, `prog`, `step`, `fam-under7` 1,00 : 1). 4) e2e ♡ ⇄ 24 px на T20 — подключить `catalog.css` (D129), снять `TODO(core)` в `akcii/[slug].astro`, `kak-kupit/[way].astro`. 5) Заглушки `buy/stub/{Faq,LeadFinal}.astro` → компоненты content и convert; `steps.css` — снять метку. 6) Ящик: `<Raschet>` у таунхауса «квартира» (`Raschet.astro:26`), шаг 02 `EscrowSteps` у `presale`, полоса `.way-cards` < 37.5em (D131, −650 px на T01/T03), `.offer-grid--wide`. D132: `known.json ad-area` — снять |
| **convert** | 1) `lint-ads` 2 010 `[price-attr]` — цена в `p.lead__chip` в `[data-price]` (`LeadFormBody.astro:156–163`); 627 `[legal-zhk]` — `data-queue` у `[data-intent="book"]` в `<template id="tpl-lead-lot">` (`LeadDialog.astro:37`). 2) `motion` — `.quiz__bar i` `transform: scaleX()` вместо `background-size` (`styles/forms/quiz.css:354`); D129 — `quiz.css` в `site.css` (`forms/index.css`). 3) `layout [sep-lead]` `span.lead__doc` × 15 стр. (U+00A0 перед «·»), `[hyphen]` «Машино-место» T26. 4) `quiz/card.ts` → `slotsOf()`. 5) Ящик: `<noscript>` без «JavaScript» (D135), чип `waitlist` ВЛ после старта (70 §70.3.5). Проверить: черновик `#lead` на 1440, `data-store` на webkit-iPhone (`lib/storage.ts`) |
| **content** | 1) `ad-area` 10 + e2e `mortgage` Г1 — заменить заглушку `GuideRaschet.astro` на `MortgageSection` buy. 2) e2e ♡ ⇄ 24 px на T23a — `LotCard` без `catalog.css`. 3) Ящик: вопрос FAQ для T07 `presale` и его номер (D134 п. 11, ждёт lot), вариант q23 для `built` (ждёт lot), ≥ 200 своих слов `sosnovaya-gryada` 2-/3-комнатные (`uniqueness`), `nowrapCodes` после core. Проверить вместе с core: H1 T27/T28 (`.rest` есть на странице, нет в `meta().h1`) |
| **lot** | 1) e2e × 5 и `transfer chess-filter` T09, T09k — подключить `ChessFilter` (`lot/optional.ts`, `TODO(catalog)`). 2) e2e цели касания — `.chess-tools__flt` 46 px < 48 (`btn--s`). 3) Ждут: D138 (`PlanCard`, `HmStatic`), D139 п. 8 (`CellPreview`), номер FAQ `presale`, файл генплана ТХ, кроп `~win-4x3` |
| **data** | 1) `unit` `make-pdf` «детерминизм» — версия Chrome в ключе кеша `.cache/pdf` и перерендер на m158 (повтор с 25.11, 5 писем). 2) SPEC 1.4 не начат: `similar()` D137 п. 3 (`indexes.ts:204`), `genplanFile` блока ТХ (`:773`), «CRM» → «система учёта клиентов» (`company.ts:38`), `viewLine` «Без прямого солнца в марте» (D134), `GenplanFile.structures`, `tz-a…c` `L06TR` → `L06BL` (`catalog.config.ts:161–169`), фиды D137 п. 7 и D134 п. 12 (ревью data r1) |
| **plans** | 1) e2e печать лота — `opacity < 1` в `main` (единственная живая запись `known.json`). 2) SPEC 1.4: `.plan-fl*` из `critical/plan.css` (квота 1 400, сейчас ≈ 1 560; T08t с cookie 9 225 > 9 216), `/plans/genplan-{zhk}-t{n}.svg` (0 файлов), флигель СЛ в `structures` |
| **media** | SPEC 1.4 не начат: кроп `~win-4x3` (D142), снять `pending: core` в `--budget` (`img` △ 25), OG `zhk-*` |
| **complex** | `layout [page-length]` T01 17 563, ТЗ 18 459, ВЛ 17 899, СЛ 17 121, СГ 17 303, ОЯ 18 307 — своё сжато, остаток — чужие блоки (B07 buy, B14 convert): ждёт полосу buy и D core (ящик 25.11). Метки `TODO(core)` × 4 (`.lead-final__sub` на dark) — после core. Hero T02 Dz одной строкой — после qa-gates |
| **catalog** | Методика у qa (`inp filter-open`, `transfer show-n`, кольцо `lot-card__a`). Проверить: ♡ на T08 в webkit-iPhone (`fav-acts`). Метки `TODO(core)` × 3 — после D138/D126 |
| **qa** | 1) `lint-styles` `URL_CSS` += `lot/lot` (D129, `lint-styles.mjs:35`). 2) `known.json` — 141 устаревшая запись → `integration` 142 ✗. 3) Тесты на живом `pending`: `ad-area.test.ts:80` и «сданный эталон без страницы», `first-screen.test.ts:279` (фикстура без кнопки показа после сдачи convert). 4) e2e: NBSP — `\s` в регулярках (`quiz.spec`, `quiz-walk.ts`, `dialogs.spec:366`); первая видимая `[commandfor=lead]` — уходящий бар (D143) в `a11y-modes`, `dialogs`, `overflow --dialogs`, ждать `dialog[open]` ≤ 3 с; кольцо `a.lot-card__a` через `:has()`; `video.spec` skip без V1; `page.clock` для ВЛ; ⇄ с 600; крошки `.last()`; тап по ячейке T09 только касанием. 5) `[dialog]` — не проверять на `/zapis-na-prosmotr/`. 6) `[page-length]` — после прокрутки до конца (D131). 7) `transfer` T04:sl — skip по D139 п. 7, `show-n` 22,2. 8) `inp` — касание по координатам. 9) `links` — обработать таймаут `linkinator`. 10) Таймауты браузерных CLI-тестов под нагрузкой (`feeds-assert`, `overflow`, `ports`). 11) `consent`: `layers.spec` при баннере cookie — закрыть баннер или считать его слоем бара (D42); если по D88 баннер обязан уступать — к core. 12) Ящик: `LOCAL_ANCHOR` += `t\d+` (D141), `ym-diag [css-inline]`, `lcp` T11, T13, T24 в `templates.json` (layout △) |
| **qa-gates** | 1) `mutate` в полном `verify` — ≈ 715 мутантов, ≈ 60 ч: только `--since`/`--manual` или отдельный ночной прогон. 2) `uniqueness [text]` — `details[data-faq-ref]` как шаблон при любой группе; `.escrow`, `.way-cards`, `section.offer` — как `CARD`; `[words]` T07 без `#raschet` и `.faq-block` (△ 74). 3) `[legal-zhk]` — строка Dz hero T02 (D134 п. 7). 4) `feeds-assert` — правила SPEC 1.4. 5) e2e `legal/mortgage` — ОЯ k1-12 @390 худшее состояние не измерено; `param-href` × 4 — общие хелперы qa |
