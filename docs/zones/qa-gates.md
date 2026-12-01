# Зона qa-gates — фаза 1: SEO-, фид- и юр.-гейты

> Гейты SPEC §6.3–6.5 по `dist`. Этап 1 — `seo-assert`, `link-graph`, `uniqueness`, `feeds-assert`, `seo-lock` (+ `[url-lock]`), образец `seo/fixtures/yml-sample.xml`, `e2e/seo/**`. Этап 2 — `lint-ads`, `lint-content`, `qa/{iptc,pdf,storage}-check`, `e2e/legal/**`. Ядро — SPEC §6.3–6.5, §7.2; модули — `50-seo.md` §50.3–§50.14, `70-legal.md` §70.3–§70.15 (D7, D11, D33, D37, D60, D62, D79–D86, D89, D90, D92–D94, D101, D105, D106). Пути — от `site/`. Порт зоны — 4412, `astro dev` — 4312.

## Интеграция r1 (26.11.2026): красные пункты сортировки `docs/reviews/integration-r1.md` и ящик 25–26.11

### Итог

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ fast-forward до `fbe144c` (конфликтов нет); повтор 26.11 после остановки по лимиту — уже актуально, `main` не двигался |
| `astro check` | ✅ 0 / 0 / 0 (717 файлов) |
| vitest зоны (7 файлов) | ✅ 619 ✓ (seo-assert 152, seo-lock, link-graph, uniqueness 37, lint-ads 230, lint-content, feeds-assert 95) |
| `zone-guard qa-gates` | ✅ 21 файл, меток TODO 0, ждут зону 0 |
| мутанты `integration r1` | ✅ 28 ручных + 3 якоря убиты (2 живых добиты тестами: «0,7 ч солнца» без ветки, «2026 г.»; 2 новых — выход без слива, asOf с « года»). **Круг изменений** (`mutate.mjs` без флагов, как зовёт verify; merge-base `fbe144c`): 43 мутанта — 43 убиты, живых 0, таймаутов 0, 501 с |
| `accept` | см. «Сдача» ниже |
| полный круг `mutate --full` | не прогонялся (826 мутантов; под нагрузкой фазы 2 — часы): база `mutate-base.json` не записана, verify берёт круг от merge-base с `main` — ночной прогон `--full --write-base` |

### Пункты

| # | Пункт сортировки | Сделано |
|---|---|---|
| 1 | `mutate` в полном verify ≈ 715 × 5 мин ≈ 60 ч | ✅ `seo/fixtures/mutate.mjs` без флагов (так зовёт verify) — **круг изменений**: guard-мутанты на строках, изменённых после базы полного круга (`seo/fixtures/mutate-base.json` → `rev`; нет базы — merge-base с `main`), и ручные, чья строка изменена или которых не было на базе. Полный круг (826) — `--full --write-base` ночью: при 0 живых и 0 таймаутов пишет базу (rev, с которого скопирована песочница; грязные `scripts/`, `seo/fixtures/` — не пишет). Тесты фидов (≈ 15 с, каталог data) — второй ступенью, только если быстрые не убили. Таймаут 300 с — не «убит» (в прогоне интегратора таймауты под нагрузкой шли в убитые), а `✗ ТАЙМАУТ`; живой — `✗ ЖИВ` (строки ошибок `scriptMarks`). На ветке (после merge-base с `main`): круг изменений — 43 мутанта (12 guard + 31 ручной) |
| 2 | `uniqueness [text]` ×4 СГ 2-/3-комнатные 0,50–0,54 | ✅ `details[data-faq-ref]` (общие ответы `faq.yaml`) и `.escrow`, `.way-cards` buy — шаблон в `[text]` при любом размере группы (сырые шинглы — копия и доля своих — с ними; в `[words]` — остаются); `section.offer` (корень `OfferCard`) — карточка (`CARD`). `[words]` T07 — без `#raschet`, `.calc-box` (корень `<Raschet>`, обе вкладки в SSR) и `.faq-block`. `.builds/main`: ✗ 4 → 0, пары СГ 0,81–0,87; `.builds/catalog --zone catalog` — 0 ✗. △ 74 остаётся: T07 > 250 — 50 (медиана 453: таблица «Свободные квартиры» ≈ 220 и Dz ≈ 120 — вопрос D ядру, inbox core), T05 > 500 — 14, T16 > 700 — 10 |
| 3 | `[legal-zhk]` строка Dz hero T02 (D134 п. 7) | ✅ строка «Застройщики, декларации и разрешения — у каждого проекта ниже» в hero `/zhk/` — не Dz (шаблоны А–Г не применяются, с `data-disclaimer` или без); сводку hero `[data-count]` при строке покрывают видимые Dz `<main>` вне подвала **вместе** (у карточек и в «Сравнении»). ✗: сводка hero T02 без видимой строки и полная Dz в hero T02. `.builds/main` — 2 ✗ `/zhk/` до переключения complex; копия со строкой — чисто. Complex уведомлён |
| 3 | `feeds-assert` — правила SPEC 1.4 | ✅ своя копия (не `feedDescription()` data): кадры `ai: true` манифеста → «Изображения — визуализация.» (D137 п. 7); солнце < 0,5 — «Без прямого солнца в марте», 0,5–1 — «Меньше 1 ч солнца в марте», «0 ч»/«0,x ч» цифрами — ✗ (D134 п. 12); дата словами — с «года» (D135); hand-over — только при РВЭ (D137 п. 7); даты оффера = `yrlDates()` data, lock читает гейт (D136), T00:05 — только у даты эпохи. Нарушение правила — одна строка на фид с числом офферов. `.builds/main`: 6 ✗ (YRL: ИИ 19, «года» 627, солнце 116 + 20; YML: ИИ 2, «года» 26) — у data (P1-3, P1-4, P1-7 её ревью r1) |
| 4 | e2e `legal/mortgage` ОЯ k1-12 @390 | ✅ лот 13,6 млн: кредит ≤ 10,9 млн < лимита семейной 12 млн — комбо недостижимо ни при каком взносе. На 390, 768, 1280 меряется самое высокое состояние 360 («дети 1») с пометкой в отчёте. Локально по `.builds/main` — ✓ |
| 4 | e2e `param-href` × 4 | ✅ причина — не NBSP: `/404.html` (первая страница по алфавиту) — на 1440 нет видимой кнопки квиза, первая `[commandfor=lead]` — внутри закрытого `#napisat`. Теперь — хелперы qa: `visit`, `need` (первая видимая открывающая кнопка), `isOpen`; квиз — эталон `QUIZ_ON`, `RESULT` из `quiz-walk.ts`; клик — командой кнопки (бар за краем окна, D143); проход квиза без «Шаг N из M» и без вечного клика по «Далее», ставшей неактивной. Локально 18 из 18 (412, 1440 × 3 повтора) |

### Ящик 25–26.11

| Письмо | Сделано |
|---|---|
| core: D126–D143 | ✅ D140 п. 3 — T07 → «T05 типа» ✗ (`WAIT_T07_T05` снят; на `main` 0 нарушений); D134 п. 4 — «Начнётся {start:text}», «Акция начнётся» — ✗, «Акция завершилась {end:text}» — без точки (`main`: 3 ✗ T20 у buy); D135 — `[latin]`: «JavaScript» не исключение, «IP» — только «IP-адрес» (`main`: ✗ у convert — формы 612, квиз 12; buy — расчёт 336; catalog — 2); D136 — `yrlDates()` в гейте, `lastmod` «ЖК» — только T03 (было); `[date-text]` «года» — △, ✗ после влития `dateText()` core |
| data r1 spec: feeds-assert без 1.4 | ✅ п. 3 выше |
| complex: D134 п. 7 (×2), блоки buy на T03 | ✅ п. 2, 3 выше |
| lot r3 P2-7: `[words]` T07 | ✅ без расчёта и FAQ; остаток — вопрос D ядру |
| catalog final: B13 в группе из 3 | ✅ п. 2 выше |
| data 26.11: `building-state`, концовка, «года», солнце | ✅ hand-over — только при РВЭ (своя копия, не `idx.feedBuildingState`: гейт не проверяет код им же; `commissioned` без РВЭ — тоже ✗); концовку сданных с ИИ, «года», строку солнца гейт сверяет своими правилами (п. 3) |
| core 26.11: `[price-sync]` и «года» в `dateText()` | ✅ `asOfText` — `asOfWords()`: хвост « года» снят (мета и `AT_DATE`/`DATE_AT` — без него), тест и ручной мутант |
| qa 26.11: `param-href`, `dates.spec` (core r1 spec), `feeds-assert.test` | ✅ `param-href` — на хелперах qa (п. 4); `dates.spec`: в момент «старт + 1 с» «Старт продаж · {dayMonth(d)}» (d из `salesStarts()`) — только внутри `[data-before]` ≤ сегодня, в `<body>` и в `<template>` (мега-меню D130); `html[data-start]` ⊇ `salesStarts()` (D138); страницы — эталоны [fuse], до 6 прочих, `/zhk/`, `/karta-sayta/`; describe «контракт фида» — `timeout: 120_000` |

- **Отправлено:** complex (строка T02, ✗ до переключения), buy (D134 п. 4, D135), data (правила 1.4 в фидах), convert (D135), catalog (B13, D135), lot (T07), content (СГ без 200 слов), core (D для нормы T07), qa (`mutate` в verify, `param-href` на хелперах, `stepNo` и NBSP). Продолжение 26.11: core (стадия на карте сайта без пары D83), complex (`ZhkCard menu` в мега-меню — `pageDated`), qa (`dates.spec` и `feeds-assert.test` сделаны; `process.exit()` обрезает вывод их гейтов).

### Сдача (26.11, `fc4b301` → `bf0e32d`)

- **Нашёл при сдаче:** `process.exit()` сразу после тысяч строк ✗ в трубу (macOS — запись асинхронная) обрезал вывод гейта: в `verify --keep-going` `lint-ads` дал 1 802 ✗ из 2 642, `lint-content` — 3 723 из 3 771 без итоговой строки (verify считает ✗ по строкам). Все 9 гейтов — `exitFlushed()` (`seo-assert.mjs`): выход после слива stdout и stderr; тест с отстающим читателем (мутант «без слива» убит 4 из 4). Тот же риск у скриптов qa — письмо.
- **`accept qa-gates`** (`fc4b301`): ❌ на шаге 2 — только методика qa, ждёт синка `zone/qa` `83ad285`: `lint-styles [css-import]` × 4 (`lot.css?url`, D129), `unit` × 3 (`ad-area.test` × 2, `first-screen.test` — живой `pending` `templates.json`). Свои: `check` 0/0/0, `zone-guard` ✓; до гейтов сборки accept не доходит. ACCEPT2_LINE
- **`verify --zone qa-gates --keep-going`** (сборка `.builds/qa-gates.kg`, 843 стр., без e2e/LH/раскладки; 735 с) и повтор `lint-ads`/`lint-content` с `exitFlushed`: `seo-assert` ✓ 0, `url-lock` ✓, `link-graph` ✓ 0 (843 стр., глубина ≤ 3), `uniqueness` ✓ 0 ✗ (△ 74 `[words]` — вопрос D ядру), `iptc` ✓ (1 357 кадров), `storage-check` △ 1 (`cookie-banner` удаляет `_ym*` при отзыве — ручная сверка). Красные — **чужие дефекты**, правила гейтов по SPEC 1.4: `lint-ads` 2 642 — convert 2 010 `[price-attr]` (`p.lead__chip`) + 627 `[legal-zhk]` (`tpl-lead-lot` без `data-queue`), complex 2 (`/zhk/` — строка D134 п. 7 не поставлена), buy 3 `[offers]` (T20 «Акция завершилась … года.» — с точкой); `lint-content` 3 771 `[latin]` «JavaScript» (D135) — convert 2 379 (формы, квиз), buy 1 380 (`Mortgage/Installment/FamilyCheck`), catalog 2 (`/izbrannoe/`, `/sravnenie/`); △ 3 638 `[date-text]` ждёт `dateText()` core; `feeds-assert` 6 — data (ИИ 19 + 2, «года» 627 + 26, солнце 116 + 20; исправлено в `zone/data`, ждёт синка).
- **e2e `legal` + `seo`** по `.builds/qa-gates.kg` (735 тестов): ✓ 201 · ✗ 18 · skip 516. `param-href` ✓ все, `mortgage` ОЯ k1-12 ✓. ✗ — чужие: `dates` стадия × 7 (на `main` нет D138 core — `.ftr__note`, `#menu`, `html[data-start]` на 6 стр.; мега-меню `ZhkCard menu` — complex; карта сайта — core; на `.builds/core` остаются только последние два), `mortgage` Г1 × 1 (content — заглушка `GuideRaschet`), `pages-structure` H1 T27/T28 × 10 (core).
- **Открыто:** полный круг `mutate --full --write-base` (ночью); зелёный `accept` — после синка qa (`lint-styles`, `unit`); красные гейты сборки — после синков convert, buy, catalog, data, complex, core.

## Ревью r3 (10.11.2026): правки по `docs/reviews/zone-qa-gates-r3-{spec,adversary}.md`

### Итог

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ уже актуально (`5e8ec6f`) |
| `astro check` | ✅ 0 / 0 / 0 (в accept) |
| vitest | ✅ своих 8 файлов — 612 ✓ (seo-assert 150, lint-ads 229, feeds-assert 92, uniqueness 33, link-graph 35, lint-content 57, seo-lock 9, `qa/known` 7); весь проект — в accept |
| Мутанты | `mutants.json` 302 (было 236): + 53 r3·10.11 — 14 живых ревью (S2, S7, S9, S14–S16, L1, L3, L8, L11, L14, U8, G5, F4) по новому коду и каждая новая ветка; 13 устаревших anchor (код переписан) переведены на новый. Прогон `mutate.mjs --manual --grep 'r3·10.11|…'` (r3 и переведённые): 79 — убито 73, 6 живых добиты тестами (S2 «627 … 625 и 3», граница года Dz, `@ivan`, счётчик T02 ниже hero, `{{ … }}`, `chess-t` вне сетки) — повтор 6 из 6; заглушки r1 — 3 из 3. **Живых 0** |
| Гейты по сборкам зон (`--zone z --root .wt/z/site`, 12 сборок × 6 гейтов, база — `HEAD` 98609aa) | новых ✗ 0; новые △ только `uniqueness` `[words]` «нет рукописного текста … — ждёт content» (T03/T15 теперь по файлу и без страницы в сборке: 5–6 на сборку, кроме content); ушли 2 △ T09 «слов 0 < 80» (lot). content — 0 ✗ (тексты `19d066b` по новому счёту: тела 523–582, посадочные 86–98) |
| e2e по сборкам зон | buy `[ad-disclosure]`: ложных «выше maxLoan» 0 (было 2), на `/kak-kupit/ipoteka/` меряются «дети», «комбо», «комбо + ошибка» (семейная включается радио); ✗ — только известное buy (полосы 4,1–4,9 %, высота 1 414–2 340 > 1 400 на 360, 961 > 900 на 1440). Проба фиксированной цены (клон buy, ipoteka без поля цены, 116,6 млн): «выше maxLoan» и «комбо» — взносом, «комбо + ошибка» и «кредит ниже минимума» — пропуск с причиной (warning), на 390/768/1280 худшее — «комбо». convert `forms` 14 ✓ + самопроверка ✓ (360 и 1440); клон с `leak-probe.js` ревью — ✗ «до согласия — запросы с данными» в 3 из 3 тестов `/kontakty/` (было: только контрольный маяк). content Г1 — skip «заглушка buy (D125, content/GuideRaschet.astro вместо buy/MortgageSection.astro)»; lot T07/T08 — skip «заглушка buy (D125, buy/Raschet.astro)» × 19 |
| Витрина `/dev/qa-gates/` (astro dev 4312; 360 и 1440, глазами) | ✅ 10 гейтов, без ошибок рендера; переполнения нет |
| zone-guard qa-gates | ✅ 31 файл, меток TODO 0, ждут зону 0 |
| Accept | ✅ `ec44828` — verify --zone зелёный за 446 с: check 0/0/0 (361 файл), unit 3 109 из 3 112 (83 файла), e2e 26 спеков ✓ 102 · ✗ 27 известных (known.json, чужие) · skip 4 171, storage-check △ 2 |

### По находкам (нумерация оркестратора, 11)

| № | Находка | Итог |
|---|---|---|
| 1 | P1 `[ad-disclosure]`: семейные состояния на странице с рыночной | ✅ у состояния `prog`: «дети 1/5», «комбо», «выше maxLoan», «комбо + ошибка» — `family`, «рыночная» — `market`; программа включается радио `prog=…` до ввода (`useProg`), нет радио — пропуск состояния с причиной (аннотация `warning` в отчёте, одна на состояние). «выше maxLoan» — только у семейной. Кредит состояния — интервал по программам data (`mortgagePrograms`: лимит на 1 ребёнка 12 млн, `maxLoan` 30 млн, `minLoan`): поле цены — цена под взнос; цена лота фиксирована (`data-json.price`) — подбор взноса 20–90 %, недостижимо — пропуск с причиной; на 390/768/1280 худшее — «комбо + ошибка», при недостижимом — «комбо». ПСК «не меняется» — в той же программе. `.builds/buy` T18: 0 ложных ✗, худшее меряется |
| 2 | P1 `uniqueness`: счёт рукописных слов сменился молча | ✅ счёт — по исходнику, токен — одно слово (правило гейта с r1); буква — вопрос D ядру (inbox core: предложение текста). T03/T15 — по файлу для каждой страницы `published()` (как `[facet-text]`), без шаблона страницы: на `--zone content` нехватка — ✗ в её accept, у прочих — △ до интеграции. Тесты `mdWords` на `{x.y}`, `{x|формы}`, `{{d …}}`, `{{ … }}`; content уведомлена (inbox content) — её ветка уже чиста |
| 3 | P2 `carriesData` пропускает GET своего origin с query | ✅ любой query — данные (у статики сборки его нет); ПДн теста в адресе (путь, кодировка, цифры номера с разделителями) и в заголовках (cookie из JS) — данные; GET fetch/xhr своего origin без query и ПДн — нет (сеть теперь слушается с goto: JSON островов при загрузке — не передача). Окно — до конца теста (см. 6) |
| 4 | P2 заглушка по DOM, а не по источнику | ✅ `STUB_ROOTS` по шаблону страницы: `ts` (<Raschet> — T07/T08/T08t), `for` — файл другой зоны заглушкой компонента зоны `for` (`content/GuideRaschet.astro` с меткой §7.4 зоны buy вместо `buy/MortgageSection.astro`, T23a — при любой зоне прогона, пока метка). `stubOf(node, stubs, t)`, `stubAt` — по `templateOfPath(url)`; lint-ads и «одна правда» — по `p.t`. Причина — по факту |
| 5 | P2 `[must-link]` T16 `pod-semeynuyu-ipoteku` без якоря | ✅ правило «семейная ипотека #raschet» с `hash: '#raschet'`; `pageLinks({hash})` — точное совпадение якоря; в `run()` — все условия правила разом. Тест: без якоря и с `#usloviya` — ✗ |
| 6 | P1 `[forms-consent]`: сеть только после согласия | ✅ наблюдатель `watchNet` с goto до конца теста (`beforeEach`/`afterEach`, финальная сверка после паузы 500 мс); на шаге «без согласия» — тоже `sent = []`; `carriesData` — п. 3. Самопроверка — e2e с фикстурой `e2e/legal/leak-fixture.ts` (page.route): fetch POST на вводе до согласия, пиксель `/px.gif?phone=` и маяк после stub — каждая видна на своём шаге |
| 7 | P1 `mdWords`: токены с кириллицей — слова | ✅ `/\{[a-z][^{}\n]*\}/giu`, `{{…}}` — `/\{\{[^{}\n]*\}\}/gu`; тесты (U8 и соседи) |
| 8 | P1 живы 14 из 40 мутантов | ✅ на каждый — граничный тест: S14 (T16 × фасет), S15 (ячейка без `cat-zk__n`), S9 (`<s>` в карточке), S7 (старая цена в description), S2 (пара не первым счётом), S16 («1 234 свободно»), L1 («8 916 …»), L11, L14, L3, L8, U8, G5 (△ в `run()`), F4 (`sot` 308,6 → 3,09). Все 14 и каждая новая ветка r3 — в `mutants.json` |
| 9 | P2 Dz price: asOf подстрокой | ✅ `priceDates()`: дата — сразу после «Цены [слово] [на]» с границами числа; «Цены на 01.11.2025», «на ноябрь 2025», «Цены 11 ноября 2026» — ✗ с фразой; дата вида в той же Dz и «цена может измениться» — не дата цен. Фикстура — Dz с фразой вида |
| 10 | P2 сверки «по разметке» молча выключаются | ✅ «Сравнение ЖК» T15/T16 — и без класса (строка таблицы со ссылкой на ЖК-уровень T03/T04/T05 и `[data-price]`, не строка лота); на T16 нет ни одной сверенной строки — ✗ (20 §20.8.1 блок 6); строка без числа или цены — ✗. Сводка T01/T02 — `[data-count]` hero (секция с H1) и со всеми очередями; на T02 нет в hero — ✗ (20 §20.6); lint-ads: счётчик hero T01/T02 — все очереди sale/built, счётчик ZhkCard — все очереди ЖК. Карточка без `data-lot` — лот по её единственной ссылке. Факты T08 в description и title — по lotView (`lotFactIssues`: №, площадь, этаж из, корпус/блок, участок, «млн ₽», суммы). ZhkCard presale — квартиры и ТХ очередей и цена со старта (`presaleOf`). Пара «N квартир и M таунхаусов» — по видам (`flats`/`th` выдачи) |
| 11 | P2 хрупкий разбор | ✅ `countOf`: первое счётное выражение (число при «квартир», «таунхаус», «в продаже», «свободн», «лот») или пара; без существительного — единственное число строки; иначе — `undefined` → △ «не разобран». `countFrom`: «, от», «— от», «по цене от», «руб.», «рублей»; счёт и «млн» есть, а не разобрано — △. `PHONE_HINT`: «+7»/«8» и 10 цифр или мест маски 3-3-2-2 либо голое «+7» — номер; «8 950 000», «89000», «+7 000 ₽» — нет. ПДн: «е-mail» кириллицей, «емейл», «Как с вами связаться», «Способ связи», «ник», `@username` / `@ivan`. `mutate.mjs --grep` делит по `|` и `\|` |

### Решения (r3·10.11)

1. **Передача данных (D84) — по содержимому запроса:** тело (не GET), маяк или канал, чужой origin, любой query, ПДн теста в адресе или заголовках. GET своего origin без query и ПДн (в том числе fetch JSON острова) — не передача: сеть слушается с goto.
2. **Источник заглушки — по шаблону страницы** (`ts`, `for` в `STUB_ROOTS`), не по форме узла.
3. **Рукописные — по исходнику, токен — одно слово, минимум — по файлу** (до D ядра; предложение буквы — inbox core).
4. **Обязательные блоки «одной правды»:** «Сравнение ЖК» на T16 и сводка hero на T02 — их нет или не распознаны — ✗; счётчик не разобран — △.
5. **Шахматка в тексте страницы — по контракту lot:** не текст — `<chess-grid>`, `.chess-t`, `li.chess-list__i`; «О корпусе» и hero — текст.

### Входящие (ревью r3·10.11)

- **ревью qa r3 (adversary) — пропуск по имени проекта:** сделано — `onlyIn(info, …)` (`legal-ctx.ts`): сверка имён с `info.config.projects` (опечатка — ошибка) + `only()` qa; 10 спеков `e2e/{legal,seo}`. Ответ и предложение — inbox qa.
- **ревью lot r1 (spec) — `[words]` T09 = 0:** сделано (решение 5); ответ — inbox lot.
- **ревью catalog r2 (spec) — `print.spec` `/izbrannoe/` без фикстуры:** сделано в r1·10.11 (`fav-2`).
- **ревью convert r2 (spec) — шрифт после «спасибо»:** сделано в r2·10.11, в r3 правило переписано (решение 1).
- **Отправлено:** content (счёт рукописных и ✗ в её accept), core (буква D о счёте рукописных), lot (шахматка), qa (`only()` со сверкой имён).

## Ревью r2 (10.11.2026): правки по `docs/reviews/zone-qa-gates-r2-{spec,adversary}.md`

### Итог

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ без конфликтов (синк plans `5e8ec6f`) |
| `astro check` | ✅ 0 / 0 / 0 (360 файлов) |
| vitest | ✅ своих 8 файлов — 590 ✓ (seo-assert 138, lint-ads 224, feeds-assert 91, link-graph 33, uniqueness 30, lint-content 57, seo-lock 9, `qa/known` 8); весь проект (accept) — 83 файла, 3 087 ✓ · 3 skip |
| Мутанты | `mutants.json` 236 (было 178): + 58 r2·10.11 — 14 живых ревью и ветки нового кода; 16 устаревших anchor (код переписан) переведены на новый. Прогон `mutate.mjs --manual --grep 10.11` по гейтам: lint-ads/lint-content 35 из 35, uniqueness/link-graph/feeds-assert 61 из 61, seo-assert/seo-lock 32 из 32 (переписанные oneTruth, countFrom и все r2·10.11; новый `--tests` — по своим тестам гейта) — **живых 0**. Новое в `mutate.mjs`: `--grep 'a\|b'`, `--tests` |
| Витрина `/dev/qa-gates/` (astro dev 4312; 360 и 1440, глазами) | ✅ 10 гейтов, без ошибок рендера; переполнения нет |
| Гейты по сборкам зон (`--zone z --root .wt/z/site`) | новых ложных ✗ 0: seo-assert lot/catalog/complex/buy/content/convert/core/data/main — 0 ✗ кроме canonical lot (core); lint-ads 8 сборок — 0 ✗; link-graph 5 — 0 ✗ (lot: 27 △ «T05 типа» — ждёт D); feeds-assert data — 0 ✗ (627 офферов, голова описания целиком) |
| e2e по сборкам зон | lot (QA_DELIVERED lot): mortgage 11 + installment 8 ✗ → skip «заглушка buy (D125)»; print — 11 ✗ остались только каркаса core (`.demo-bar` и демо-строка в печати), `[data-ad]` заглушки не сверяется. convert: `legal/forms` 14 из 14 ✓ (360 и 1440) (было 4 ✗ на `/zapis-na-prosmotr/` — шрифт после «спасибо»), `legal/dates` ✓ |
| zone-guard qa-gates | ✅ 27 файлов, меток TODO 0, ждут зону 0 |
| Accept | ✅ `03edd98` — verify --zone зелёный за 569 с: check 0/0/0, unit 3 087 из 3 090, e2e 26 спеков ✓ 101 · ✗ 27 известных (known.json, чужие) · skip 4 167, storage-check △ 2 |

### По находкам (нумерация оркестратора, 15)

| № | Находка | Итог |
|---|---|---|
| 1 | P1 e2e mortgage/installment не знают заглушку `<Raschet>` (D125) | ✅ `stubAt(url, pred)` в `e2e/legal/legal-ctx.ts`: `loadStubs(QA_ROOT ‖ эта копия, зона)` + `isIntegrated()`; зона — `QA_ZONE` или по `QA_DELIVERED` (`zoneOfEnv()`, seo-assert). Блок в заглушке чужой зоны — `test.skip` «заглушка buy (D125, buy/Raschet.astro)», на интеграции — проверка. mortgage (и Г1 — тот же спек), installment — skip; print — `[data-ad]` в печати и строка «Расчёт ипотеки — …» не сверяются (аннотация `qa-pending`). Тест (`stubOfHtml`): Raschet с меткой buy — причина; без метки, своя зона, интеграция, свой блок рядом с заглушкой — проверка. `.builds/lot`: 19 ложных ✗ → 0 |
| 2 | P1 forms.spec считает статику | ✅ `carriesData(req, origin)` (lint-ads): метод ≠ GET; fetch, xhr, ping, beacon, eventsource, websocket; другой origin; переход документа с query; `data:`/`blob:` — не сеть. Плюс `page.on('websocket')` и 450 мс после `lead:stub` (отложенный `sendBeacon`). Тест: шрифт, картинка, CSS, `/spasibo/` — нет; fetch, xhr, beacon POST, пиксель чужого origin, ws, eventsource, переход `?phone=` — да |
| 3 | P2 `[must-link]` T07 «T05 типа», T09 «корпуса с ≥ 1 свободной» | ✅ T09/T09k — T09k корпусов, где есть лот в продаже (`lotsOf` data), кроме своего — ✗-правило (проба: снять ссылку на k3 — ✗). T07 → T05 типа по `planTip()` — правило есть, △ «ждёт D ядра» (`WAIT_T07_T05`) до буквы: на `.builds/lot` — 27 △ из 50 T07 (inbox core) |
| 4 | P2 «одна правда»: лот, ZhkCard, asOf, «до» | ✅ каждая `[data-price]` со ссылкой на лот (`data-lot`, строка `<tr>` со ссылкой на страницу лота; на T08 — секция hero и бар `nav.mobile-bar`) — по lotView: цена; `<del>`/`*old` — priceOld; ₽/м² — ppm (`ppmText`: тыс. = round); в шапке лота после первой цены — и суммы опций отделки (20 §20.4). ZhkCard — на любой странице. asOf — Dz price положительно, «на {дата}» у `[data-count]` и его абзаца (70 §70.3.3), «По данным на {дата}» (70 §70.14.6). `countFrom` — «от» и «до», «в N ЖК» — по числу ЖК выдачи. Пробы на клоне `.builds/lot` k1-14: бар 27 799 110 — ✗, ₽/м² 333 — ✗, строка «на других этажах» — ✗, description −1 млн — ✗, Dz «01.11.2026» — ✗, B20 — △ (LotCard — заглушка catalog, D125) |
| 5 | P2 тексты content: `/taunhausy/`, `[facet-text]` | ✅ одна функция `textSource(x, slugOf)` — файл, ключ landings и минимум — для `[words]`, `[text]` и `[facet-text]`: фасет — `row.facet`, иначе последний сегмент пути (`/taunhausy/` → `taunhausy.md`, было `pages/kvartiry/.md`); T05t — `landings.taunhausy`. Ожидание — одно `ownerWait()` (владелец файла по zones.json, интеграция), и у `[facet-text]` (было только `!ready.content`) |
| 6 | P2 заголовки `legal/dates` зависят от сборки | ✅ эталон — «{ключ} · {момент}»; прочие страницы с датами — один тест на момент «прочие страницы с датами (до 6) · {момент}», URL — в тексте ошибки (`expect.soft`). Список тестов от сборки не зависит; записей `[fuse]` в known.json нет |
| 7 | P2 `[ad-disclosure]`: состояния только на 360 и 1440 | ✅ на 390, 768, 1280 — худшее «комбо + ошибка» со всеми проверками замера (кегли, полосы, ПСК, порядок); полная матрица и предел высоты — 360 и 1440 (пределы 70 §70.4.6 заданы только для них); `test.slow()` |
| 8 | P1 uniqueness: копии и уникальность — только △ | ✅ «копия» — `pend(a)` (только шаблон). `[words]`/`[text]` — △, пока текста content (`textSource`) нет или в нём меньше `need` слов и файл чужой зоны до интеграции; причина по факту («нет текста zhk/tihiy-zaton.md landings.studii — ждёт content», «в zhk/… 120 слов < 500 — ждёт content»); текст есть и полон — ✗ и до интеграции; своя зона (content) — ✗. Тест: копия T05 при `ready.content = false` — ✗, несданный шаблон — △. На сборках зон ложных ✗ 0 (тексты content в main ещё нет) |
| 9 | P1 14 живых мутантов из 30 | ✅ все 14 — в `mutants.json` и убиты граничными тестами; «квиз при n ≥ 8» — эквивалентный (min(23, n) = min(24, n) при n ≤ 23): условие убрано — `Math.min(quiz ? 23 : 24, n)`, вместо него мутант «квиз не учитывается». Плюс мутанты каждой новой ветки r2·10.11; 16 устаревших anchor каталога (код переписан) переведены на новый код. Образец фида — по выходу генератора data: `sales-agent/url`, голова описания как `lotDescription()` |
| 10 | P2 «одна правда» — пропуски | ✅ T08: суммы ₽ description = price/priceOld, бар; «Сравнение ЖК» (`cat-table--zhk` T02/T15/T16) — квартиры, «от X», data-price строки ЖК × фасет страницы; сводка портфеля T01/T02 (`[data-count]` со всеми очередями в продаже) — число, пара «квартир и таунхаусов», data-count; Dz price — положительная проверка asOf (5 пропущенных форм — ✗). Пробы: catalog `/kvartiry/1-komnatnye/` «от 10,8» и «47» — ✗; complex `/zhk/` «672 в продаже» — ✗ |
| 11 | P2 хрупкий разбор чисел | ✅ `countOf()`: «N квартир и M таунхаусов» в любом порядке — сумма (одно слово дважды — не пара), иначе первое число с разрядами; `countFrom` — то же + «до» + «в N ЖК». «236 в продаже · 2 очереди» → 236, «1 236» → 1 236, «2 таунхауса и 11 квартир» → 13 |
| 12 | P2 feeds-assert: факты подстрокой | ✅ `wordIn()`: граница у края факта на букве или цифре; участок ТХ «участок S сот.»; при верном хвосте — голова целиком = `descHead()` (формат `lotDescription()` data), сообщение — с первого расхождения; `available` — только `true` или без атрибута. Пробы на клоне `.builds/data`: корпус 7→77, этаж 4→14, блок Т6→Т66, участок 3,08→13,08, «и МКАД», `available="0"` — 6 из 6 ✗; настоящий фид — 0 ✗ |
| 13 | P2 признак формы заявки обходится, три реализации | ✅ один `isLeadForm` lint-ads — и в e2e: формы — по живому DOM (`page.content()` → номера среди `querySelectorAll('form')`), диалог — по его `outerHTML`. «Поиск» снимается только без ПДн; `type=search` — по признакам; подписи + «Ваш номер», WhatsApp/Telegram/Viber/мессенджер; «+7 …» в подсказке; autocomplete — любой токен (`section-x tel`, `billing tel`); имя + whatsapp, telegram, viber, middlename, patronymic. 7 проб ревью — ✗ (тест); сборки зон — новых ✗ 0 |
| 14 | P2 цена в `<template>` вне карточек | ✅ оба пути: lint-ads — цена в шаблоне вне `E2E_CLONES` (tpl-lot-tile, tpl-cmp-h, tpl-flt-sum) — △ до интеграции, на ней ✗; `clones.spec` T15q — все клоны после фильтра, не только карточки (SSR-узлы отмечены на `readyState = interactive` — до module-скриптов) |
| 15 | P2 мелочи | ✅ `XML_DECL` — имя кодировки без учёта регистра (utf-8 — ✓, UTF-16 — ✗); `newsDate` — по frontmatter `slug` (кэш на root), шкала T01 одна: даты content у всех новостей, иначе lastmod у всех; `distFiles()`/`distPages()` — пусто только при `--list`, иначе ошибка «нет сборки …» |

### Решения (r2·10.11)

1. **Поиск с признаком ПДн — форма заявки** (name="name", «Ваш телефон» в `role=search` — тоже): исключение «поиск» — только для форм без ПДн. Тесты r1 на «поиск с name=name — не заявка» переписаны.
2. **Текст content есть и полон — ✗ `[words]`/`[text]` зоне страницы и до интеграции**; нет или короче минимума — △ до интеграции у не-владельца файла. Копия — ✗ всегда (кроме несданного шаблона).
3. **T07 → «T05 типа» — △ до D** (50 §50.12 ↔ 20 §20.9; inbox core).
4. **`[ad-disclosure]`: 5 ширин × худшее состояние**, полная матрица — 360 и 1440 (там же пределы высоты 70 §70.4.6); D не нужен.
5. **e2e без сборки — ошибка**, пусто только при `--list`.

### Входящие (ревью r2·10.11)

- **ревью qa r2 (adversary) — `e2e/seo` без dist, заголовки `legal/dates`:** (1) сделано в r1·10.11, теперь строже (п. 15); (2) сделано (п. 6).
- **data — `[legend-sync]` L17 = 3,15:** к сведению, правок нет: `feeds-assert` сверяет `ceiling-height` с данными.
- **Отправлено:** qa (`QA_ZONE` в env шага e2e verify — точнее `QA_DELIVERED` для зон без эталонов), core (T07 → T05 типа в гейте △ до буквы).

## Ревью r1 (10.11.2026): правки по `docs/reviews/zone-qa-gates-r1-{spec,adversary}.md`

### Итог

| Проверка | Итог |
|---|---|
| Незакоммиченное с 04.11 | ✅ коммит `граничные тесты живых мутантов r2` (тесты feeds-assert и uniqueness); мутант «кухня — из lotView» возвращён в `mutants.json` и убит (тест на заглушке данных, где Unit ≠ lotView: на настоящих 627 лотах значения совпадают — там мутант эквивалентный) |
| `git merge main` | ✅ дважды без конфликтов: plans/core, затем синк qa и qa-gates (`324c289`). Новый `known.test` qa (`playwright test --list`) падал на `e2e/seo/meta-ctx.ts` без сборки — `distFiles()` теперь пуст без dist |
| `astro check` | ✅ 0 / 0 / 0 (359 файлов) |
| vitest | ✅ весь проект — 82 файла, 2 700 ✓ · 3 skip; своих — seo-assert 126, lint-ads 222, feeds-assert 88, lint-content 57, link-graph 28, uniqueness 28, seo-lock 9 — 558 (было 512); `feeds-assert.test.ts` — ≈ 12 с (было 34 с и FAIL на `afterAll` под нагрузкой) |
| Мутанты | `mutants.json` 178 (было 94): + 84 ревью r1·10.11 — все убиты (`mutate.mjs --manual --grep 'r1·10.11'`); живые r2 ревью (23 из 47) — все в каталоге и убиты; эквивалентный «квиз с 8» снят (min(23, n) = min(24, n) при n ≤ 23) |
| Прогон 6 гейтов по сборкам зон (`--zone z --root .wt/z/site`) | новых ложных ✗ нет: complex uniqueness 6 → **0** (△ «content ещё не сдала тексты»), catalog seo-assert «одна правда» PlanCard — 36 △ «заглушка lot (D125)», catalog uniqueness SG T05 3 → △; convert feeds-assert 1 425 ✗ — сборка convert старше её же рабочей копии (YRL старого генератора: «г. о.» в locality-name), lot 670 ✗ canonical — core; lint-content 2 ✗ `[d37]` у всех — core |
| e2e по сборкам зон | convert: `legal/forms` 6 из 6 ✓ (`/kontakty/`, `/partneram/`); catalog: `legal/clones` 3 из 3 ✓ (+ `/kvartiry/?zhk=tz&rooms=2`) |
| zone-guard qa-gates | ✅ 22 файла, меток TODO 0, ждут зону 0 |
| Accept | ✅ `69e43a0` — verify --zone зелёный за 418 с: unit 2 700/2 703, e2e ✓ 101 · ✗ 27 известных (known.json, чужие) |
| Витрина `/dev/qa-gates/` (astro dev 4312; 360 и 1440, глазами) | ✅ 10 гейтов, «одна правда» в подписи seo-assert; переполнения нет |

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P1 uniqueness T03 без текстов content | ✅ `textFileOf()`: T03, T05, T05t (`zhk/{slug}.md`, landings), T15, T16 (`pages/kvartiry/*`, sdacha-YYYY → sdacha.md); `[words]` и `[text]` (и копия) — △ «content ещё не сдала тексты» без `src/content`, «{зона} ещё не сдала {файл}» до интеграции; своя зона (content) и интеграция — ✗. T05 добавлен сверх ревью: тот же класс (landings.{tip} — текст content) — catalog SG T05 0,54–0,59 ушли в △. Тесты: без content — △, `--zone content` — ✗ |
| 2 | P2 «одна правда» частично | ✅ `oneTruth()` в seo-assert: asOf — Dz price «Цены на …», «на {дата}» в description с ценой, строка ЖК llms.txt; «{count} от {min} млн ₽» description — по выдаче (T03–T05t, T15, T16) и планировке (T07); hero T07 — минимум свободных планировки (soldout — нет), T08 — price лота; ZhkCard T01/T02 — «от X», `data-price`, «N в продаже», `data-count`; PlanCard где угодно — «от X» и «{freeCount} свободно» (presale — нет); llms — «{count} … в продаже от {min}». Внутри заглушки чужой зоны — △ (D125). 18 мутантов |
| 3 | P2 `[must-link]` неполон | ✅ каркас — T16 1–6; T01 — 3 последние T22 по `date` content (равные третьей — любые); T03 — все T03 того же класса и ≥ 2 других из `<main>`, выдача или лот ЖК из `<main>` (B07); T05 — T07 типа (≥ 1), все соседние T05 ЖК, T05 типа в других ЖК, 24 лота типа; T08 — 4 похожих того же рода вне таблицы; T15/T16 — 24 ячейки (при > 8 лотах 9-я — квиз: лотов 23, 30 §30.9.1, 80 §80.3); T16 — T05 фасета по ЖК, соседние T16, T15 снят (в таблице его нет). Толкования — inbox core |
| 4 | P2 порядок согласий | ✅ по DOM `consent_pd` → `consent_ad` → `clientConsent`; тесты на перестановку обеих пар |
| 5 | P2 closed — 5 правил | ✅ просьба к qa исправлена (inbox qa): `--only` + h1, len, desc-all, h1-title, intent-kw, nbsp, dup, question, asset-noindex, favicon |
| 6 | P2 входящие без ответа | ✅ floors-total ТХ = `LotView.levels` (сверяется у ТХ и квартир); buy `[words]` eskrou — ответ: весь `<main>` по 50 §50.13 (inbox buy) |
| 7 | P2 нестабильный feeds-assert.test | ✅ образец пишется один раз в `beforeAll`, `gate()` пишет только изменённые файлы и откатывает их (`finally`); хвосты `$TMPDIR/okoem-gates-*` старше 2 дней (192) удалены |
| 8 | P2 незакоммиченная работа | ✅ закоммичено явными путями, мутант возвращён (см. «Итог») |
| 9 | P1 корень LeadForm — любая form | ✅ только `section.form` (то, что рисует заглушка); тест: своя `form.flt-form` зоны при заглушке LeadForm — ✗, нарушение в `section.form` — △ |
| 10 | P1 r2 почти без тестов | ✅ все 23 живых мутанта ревью — граничные тесты и в каталоге: lint-ads (Raschet `#rassrochka`, `collapse`, `[popover]` в hiddenForNow, «ИНН», `*`, `#` в action, регистр method/formmethod), seo-assert (U+3000, каждая буква HOMO, смещение `article:*_time`, modified = published и в день эпохи, `lastmodRule` — тест на каждый шаблон), uniqueness (`COPY_MAX` 0,07 / 0,15, шаблон группы с 4 страниц, комментарий с «>», URL ссылок); тест «комментарий не считается» теперь со «>» и 40 словами |
| 11 | P1 feeds-assert.test нестабилен | ✅ см. 7 |
| 12 | P2 обход isLeadForm/isPdField | ✅ tel/email (type, inputmode, без регистра) — заявка всегда, и в поиске; name — по частям (`user_phone`, `clientEmail`, `contact-tel2`); aria-label и placeholder — как подпись; подписи «Номер для связи», «Как к вам обращаться», «Фамилия», «Мобильный…» — где угодно в подписи; ложных на сборках — 0 (`Номер квартиры`, `Цена от`, `hotel` — не ПДн). e2e: тот же признак, диалог — без условия `consent_pd` |
| 13 | P2 feeds-assert 14 мутаций | ✅ YRL: XML-декларация UTF-8, теги оффера и `location`/`sales-agent` только из контракта (`<mortgage>` — ✗), region, locality-name (Project.feed.locality, без «г. о.»), address, building-section, renovation (словарь и отделка), sales-agent category и phone (`company.phone`), описание — корпус, «этаж из M», `viewLine()`, `finishLabel()`; YML: currencies RUR rate 1, `available="false"`, shop/name и shop/company. Заодно: `YML_FINISH` с ключом `design` (было `turnkey/designer` — сверка молчала) |
| 14 | P2 seo-lock `--dist` | ✅ `resolve()` + `distMissing()`: нет сборки — ✗ и код 1 (как у прочих гейтов), абсолютный путь берётся; тест CLI |
| 15 | P2 владелец заглушки | ✅ заглушка — файл, где стоит метка зоны-владельца по zones.json (≠ своей); TODO третьей зоны в настоящем компоненте — не заглушка. `STUB_ROOTS`/`loadStubs`/`stubOf` переехали в seo-assert (общая библиотека; lint-ads реэкспортирует) — их видит и «одна правда» |
| 16 | P2 цена в `<template>` | ✅ `clones.spec`: + T15q `/kvartiry/?zhk=tz&rooms=2` — клоны `tpl-lot-tile` после фильтра (только карточки лотов: ZhkCard там SSR, их проверяет lint-ads) |
| 17 | P2 consent.spec по позиции | ✅ «Принять»/«Принять все» и «Отклонить»/«Только обязательные» — `getByRole('button', {name})` |
| 18 | P2 checkJson молчит | ✅ нечитаемый `_astro/*.json` — ✗ `[concept]` «клиентский JSON не разобран» |
| 19 | P2 грязная копия | ✅ см. 8 |
| 20 | P2 мелочи | ✅ `lint-content` пишет legal-review.md только своей сборки (`dist-report/`) или по `--review`; 11 `.builds/*.legal-review.md` удалены. «Этажи» ТХ — общая формула генератора data (этаж + уровни − 1), D запрошен у core |

### Решения (r1·10.11)

1. **Тексты content — pending и у T05/T05t** (сверх ревью): landings.{tip} — текст content (D94 п. 3), без него зона страницы `[words]`/`[text]` не исправит (D112, D125).
2. **«24 лота» T15/T16 = 24 ячейки**: 9-я — квиз при > 8 лотах (30 §30.9.1, 80 §80.3) — лотов 23; T04/T05 — 24. **«2–3 T03 того же класса»** — все того же класса + всего ≥ 2 других (у класса в легенде ≤ 1 соседа). **«Соседние»** — все соседи. Ждут D (inbox core).
3. **«Этажи» строки-планировки** — этажи, занятые свободными лотами (общая формула с генератором data), вместо своего «1–{levels}» для ТХ.
4. **seo-lock без сборки** — код 1, как у остальных гейтов (ревью предлагало 2: у гейтов 2 — только опечатки флагов).
5. **[forms-consent] lead** — e2e и lint-ads по одному признаку формы заявки.

### Входящие (ревью r1·10.11)

- **data r3 — floors-total ТХ:** сделано (6), inbox data — новые сверки фида.
- **ревью buy r2 — `[words]` eskrou по `.way-article`:** отклонено: 50 §50.13 — весь `<main>` без перечисленного, выше максимума — △; иначе — D через core (inbox buy).
- **complex — `[ai-badge]` по `kind: build` (× 2):** сделано с r2: «ИИ-изображение…» — у кадров `kind: build`, рендеры меню — «Визуализация · ИИ»; `.builds/complex` T11 × 2, T24 — 0 ✗ (inbox complex).
- **core r2 — метки, футер, DemoBar:** гейты совместимы: полная метка в разметке + «ИИ» CSS проходит; Telegram в колонке «Связь» гейт не ждёт; `[demo-first]` — только при `site.demo`.
- **core — `[latin]` по id кадра в `og.config.mjs`:** не воспроизводится: `lint-content --src` читает только `src/` (286 файлов, 0 ✗).
- **ревью convert r1 — forms.spec `/kontakty/`, `/partneram/`:** сделано в r2 (`fillRequired` по наличным полям, ИНН с контрольной цифрой); по `.builds/convert` 6 из 6 ✓ (inbox convert).
- **оркестратор — прерванный запуск:** незакоммиченное закоммичено, мутант возвращён.
- **Отправлено:** qa (шаг 7 seo-mode, `--grep` мутантов, seo-lock), core (D: «Этажи», толкования `[must-link]`, `[words]` до content), buy, data, complex, convert.

## Ревью r2 (04.11.2026): правки по `docs/reviews/zone-qa-gates-r2-{spec,adversary}.md`

### Итог

| Проверка | Итог |
|---|---|
| `git merge main` | ✅ `9800525`: 15 коммитов main, конфликт `scripts/lint-ads.test.ts` — версия зоны (фикстура `root` без файлов OG). Перед merge — `sparse.expectFilesOutsideOfPatterns` и `core.excludesFile` в `config.worktree` (как у core, qa, data): без них git снимал skip-worktree с симлинка `src/assets/media`, и merge падал «beyond a symbolic link» |
| `astro check` | ✅ 0 / 0 / 0 (339 файлов) |
| vitest | ✅ весь проект — 73 файла, 2 067 ✓ · 3 skip; своих — seo-assert 114, lint-ads 214, feeds-assert 76, lint-content 56, link-graph 20, uniqueness 18, seo-lock 8 — 506 (было 423) |
| zone-guard qa-gates | см. «Accept» ниже |
| Прогон гейтов по сборкам зон (`--zone z --root .wt/z/site`), ✗ было → стало | lot: lint-ads 2 876 → **0** (2 055 `[ad-dom]` Raschet buy и 820 `[legal-zhk]` ZhkCard complex — △ «заглушка z (D125)», ложный `[built]` — 0), seo-assert 1 340 → 670 (одна ✗ на лот, передано lot); catalog: lint-ads 41 → **0** (36 PlanCard lot, 4 ZhkCard complex — △, клон `tpl-cmp-h` — △ + e2e); complex 7 → 1 (своя метка кадра стройки); content 10 → 0; buy, convert, core, main — 0. Новое по спецификации: lot link-graph 4 ✗ (4 похожих T07 у ТХ, передано lot); buy seo-assert 8 `[lastmod]` — сборка buy старше её же данных (published() той копии даёт то же, что гейт) |
| e2e по сборкам зон | convert: forms (3 эталона × реклама да/нет, `#lead viewing`), `param-href` `#lead` и `#napisat`, http (регистр → 404 по ответу h2) — ✓; catalog: clones `/sravnenie/` cmp-2 и `/izbrannoe/` fav-2 — ✓, print `/izbrannoe/` — ✗ верно (в сборке catalog ещё старый каркас core: `.demo-bar` в печати и нет строки «… · {URL}»); buy: dates T19, T20, 4 акции × 4 момента — ✓, installment — ✓, mortgage — ✗ только известное buy (полосы 4,1 % < 5 %, высота «комбо» 2 550 / 1 176), строки ошибки «выше maxLoan», «кредит ниже минимума», «комбо + ошибка» — есть |
| Витрина `/dev/qa-gates/` (360 и 1440, глазами) | ✅ 10 гейтов: + pdf-check (без poppler — пометка, состав documents.json проверяется) и storage-check (статика, `run()`); переполнения на 360 нет |
| Мутанты | `mutants.json` 94 (было 16): 49 мутантов ревью r2 (без эквивалентного «1/300 ключевой ставки» — `AD_WHITELIST[0]` уже затирает «ключевой ставки … %») + 30 новых правил r2; на каждый — граничный тест N/N+1 (`describe('… границы … (мутанты r2)')` в 6 файлах тестов). `mutate.mjs`: `--manual`, `--since <rev>`, `seo-assert.mjs` — против тестов всех гейтов. Полный круг под LA 100–124 не уложился (5 из 5 первых — убиты, ≈ 1,5 мин на мутант общей библиотеки) — остаток гоняет шаг полного прогона verify (просьба qa) |

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P1 ветка отстала от main | ✅ merge main (`9800525`), конфликт — версия зоны; vitest ✓ (icons.test 20/20); `http.spec` — регистр по ответу h2, без `existsSync`; e2e/legal, e2e/seo — `test` из `../fixtures.ts` (noConsole, forceFallbacks); запись r1 «unit — чужое (media)» исправлена: это было отставание ветки |
| 2 | P1 ложный `[built]` | ✅ вне блока built — любые оговорки `[data-disclaimer]` и поддеревья с `data-queue`/`data-queues` не-built очередей (обход вверх ограничен корнем блока); тест: сданный лот СГ с похожими ТЗ и ОЯ и Dz «Б» — 0 ✗, «эскроу» в своём тексте — ✗ |
| 3 | P1 заглушки D125 чужих зон | ✅ `STUB_ROOTS`: `.zhk-card` → ZhkCard, `.plan-card` → PlanCard, `.lot-card` → LotCard, `section#raschet\|#rassrochka` → Raschet, `form`/`section.form` → LeadForm; файл в `--root` с меткой §7.4 зоны z ≠ своей → △ «заглушка z (D125, …)», на интеграции — ✗; узел нарушения передают все правила (`add(rule, msg, node)`). Тест на обе ветки и «своя TODO — не заглушка» |
| 4 | P2 `[canonical]` × 2 | ✅ цель в published() есть — только сверка с ней; нет — «на себя». lot 1 340 → 670 |
| 5 | P2 `[must-link]` | ✅ каркас + T27 (кроме записи на показ — кнопка `#lead`, 20 §20.2.8, — и карты отдельной строкой); T04 сданного ЖК — все лоты; T07 — 1–24 лота планировки и 4 похожих того же рода; T08 — таблица «на других этажах» 1–8 строк (только `<table>`, D90 п. 3 — «≤ 8» это максимум: у lot 6 строк); T09 — лоты корпусов без своей T09k, T09k — своего корпуса; T10 — все T09k. Проданные ссылкой — 404 ([href]): страниц у sold нет (`hasPage`) |
| 6 | P2 `[og]` остальное 50 §50.7 | ✅ og:type (article на T22, T23a), og:locale ru_RU, og:site_name «Окоём», twitter:card summary_large_image; у статьи article:published_time (ISO со смещением), modified ≥ published и ≤ эпохи; article:* вне статьи — ✗ |
| 7 | P2 mortgage.spec | ✅ состояния «ошибка: кредит ниже минимума» и «комбо + ошибка» (худшее 70 §70.4.6), строка ошибки обязана быть видна (`ISSUE`); комбо — два договора или «Лимит программы — … увеличьте взнос до …» (`combos: []`); цифры label/legend/полей — в части с `.ad-psk`; `offsetParent` → `getClientRects()` (fixed не выпадает); `waitForTimeout(250)` → `settled()` — два одинаковых замера подряд |
| 8 | P2 print и dates | ✅ print: видны `[data-price]`, оговорка `price`, Dz, строка «Демо-проект: компания и цены вымышлены · {сайт}{путь}»; `/izbrannoe/` — `test.use({ fixture: 'fav-2' })` и ожидание карточек. dates: эталоны через `pagesFor` + `requireEtalon` (сданный без страницы или дат — ✗), прочие — до 6; эпоха — `epochOf()` |
| 9 | P2 `[data-price]` в `<template>` | ✅ без очереди внутри шаблона — △ «очередь клона — e2e»; `e2e/legal/clones.spec.ts`: после наполнения (cmp-2, fav-2) каждая живая цена — с `data-queue` и под видимой Dz своих очередей |
| 10 | P2 `[lastmod]` core с core | ✅ `lastmodRule()` — своя копия 50 §50.11 по данным и content: ЖК — лоты со страницами, стройка, документы, `updatedDate` текста; T04/T05/T05t/T07/T15/T16 — лоты выдачи + `updatedDate`; T11, T24 — стройка; T18 — asOf программ; T19, T20 — start; T22, T23a — `updatedDate ?? date`; прочие — `updatedDate`; будущее — до эпохи; даты content — со сдвигом легенды. Совпадает с core на main и content; расхождения кода core с 50 §50.11 (нет `updatedDate` текстов) — inbox core |
| 11 | P2 входящие: кадры фида, `[param-href]` | ✅ feeds-assert — кадры YRL и `picture` оффера ЖК только `/_astro/{slug ЖК}-…`; `e2e/seo/param-href.spec.ts` — результат квиза, `#lead`, `#napisat` (квиз — skip, пока в сборках с T15 заглушка convert) |
| 12 | P2 `[forms-no-pii-url]` | ✅ lint-ads (method — post или dialog, без method = GET — ✗; action без `?`/`#`; `formmethod=get` — ✗) и forms.spec (тестовые ПДн в URL после отправки — ✗). Владелец правила — вопрос core (inbox) |
| 13 | P2 рукописные минимумы | ✅ `[words]` T03 ≥ 500 (тело `content/zhk/{slug}.md` без frontmatter, комментариев и разметки, токен — слово), T15 ≥ 150 (`pages/kvartiry/index.md`); файл чужой зоны до интеграции — △ «content ещё не сдала …», своя зона (content) — ✗. Сейчас у content 474–515 слов — на их сборке это ✗ после интеграции |
| 14 | P2 витрина без pdf-check, storage-check | ✅ обе строки; storage-check — экспорт `run()` |
| 15 | P2 мелочи | ✅ `[ad-meta]` — ««%», ₽/мес, ставка, взнос или срок в мете (50 §50.8 п. 3)» и «AD_RE в мете (70 §70.8, 50 §50.14)»; consent.spec — «Настройки cookie» по роли и подписи; forms.spec — проход без рекламы (`ad: false`, `adDoc` нет), формы — на эталонах |
| 16 | P1 lint-content pending по шаблону | ✅ `pendingOf(ctx, p.t, p.path)`; тест «T27 делят convert, core, content»: своя /kontakty/ — 4 ✗, чужая /faq/ — 4 △ |
| 17 | P1 uniqueness не видит дублей | ✅ копия — по сырым шинглам до фильтра: уникальность < 0,1 → ✗ «копия … совпал на N %» (реальные пары сайта — от 0,20); шаблон подгруппы ЖК у T07 — только шингл, общий с T07 другого ЖК; пустое множество своих шинглов в пары не идёт. Тесты «13, 10, 4 из 13» — ✗ у каждой копии. Порог «своих < 30 % — ✗» **отклонён как ошибка, оставлен △**: у настоящих T05 catalog (студии ТЗ и ОЯ) своих шинглов 26–27 % при уникальности ≥ 0,6 по 50 §50.13 — ✗ был бы против спецификации; массовые дубли ловит правило копии |
| 18 | P1 `[ad]` режется тегами | ✅ `INLINE` — все строчные (phrasing) HTML: br, wbr, img, svg, button, input, ins, del, meter, … ; br, img, svg, поля — пробел; внутри `<svg>` всё строчное. Тесты на каждую (`[ad]` и `[price-attr]`) |
| 19 | P1 `hiddenBy()` | ✅ + `.vh`, закрытый `<dialog>`, `[popover]`, `<noscript>`, `visibility:hidden`; предохранитель D83 — на эпоху сборки (`data-after` позже эпохи, `data-before` не позже; `hidden` на том же узле больше не пропускается); покрытие цены — `hiddenBy(dz, {until: общий предок})`: общий закрытый диалог или шаблон не мешает. Сама Dz в диалоге, шаблоне, поповере или с датой — не «скрыта» (`hiddenForNow`). Тесты на 6 из 6 проб |
| 20 | P1 feeds-assert 15 мутаций | ✅ YML: «Число комнат» (roomsLegal, студия 0), «Площадь» (группа — минимум, планировка — номинал), «Этажи» (ТХ `1–{levels}`), name (группа = H1 T05, планировка — «{S} м²» и «в ЖК «Z»»); YRL: organization = developerName очереди, district = округ, кадры своего ЖК, тело описания (площадь, этаж, ЖК), кухня и жилая — из `lotView()` (нет kitchen-space при экспликации — ✗). Часы солнца не сверяю: поля в `lotView()` нет (inbox data) |
| 21 | P1 границы и регулярки | ✅ граничные тесты на все 32 живых мутанта ревью (кроме эквивалентного), мутанты — в `mutants.json`; общая библиотека — против тестов всех гейтов; `--since`/`--manual`. ВК `vk.com` добавлен в мессенджеры D84 — без него мутант «шаринг vk.com/share.php» был эквивалентным |
| 22 | P2 сборка без PDF | ✅ lint-ads зовёт pdf-check, если PDF есть в dist **или** в documents.json; `[pdf-docs]` — и без poppler |
| 23 | P2 опечатки флагов | ✅ `onlyGuard` в `qa/{iptc,pdf,storage}-check` (коды `CODES`/`PDF_CODES`); `--zone` — по `zones.json` в `gateOptions`, иначе exit 2 (тест CLI на 5 гейтах) |
| 24 | P2 «Начн[её]тся» с регистром | ✅ без регистра, «Начнётся» и «Акция начнётся» до D ядра; «неначнётся» — не старт (граница) |
| 25 | P2 `[demo-first]` порядок Tab | ✅ `tabindex > 0` где угодно — ✗ |
| 26 | P2 e2e пропуски | ✅ forms — все формы (и футер), эталоны convert обязательны; dates — `requireEtalon`, без `slice(0, 8)`; mortgage — пересчёт по `settled()`, fixed не выпадает, цифры label в кеглях. Отрицательная проверка «без согласия заявка не ушла» — пауза 700 мс > паузы stub 400 мс (D86 п. 4): «ничего не случилось» иначе не дождаться |
| 27 | P2 http.spec регистр | ✅ см. 1 |
| 28 | P2 кадр вне манифеста | ✅ iptc-check `[iptc-manifest]` и lint-ads `[ai-badge]` (растр `/_astro/` без записи) — △ до интеграции, ✗ на интеграции (`isIntegrated()` в seo-assert — одна функция с `loadContext`) |
| 29 | P2 гомоглифы и полная ширина | ✅ `normalize`: U+FF01–FF5E → ASCII, ﹪ ٪ → %, U+3000 — пробел (не NFKC целиком: «м²» → «м2», «№» → «No»); `foldHomoglyphs` перед AD_RE; `[latin]` — «слово из двух алфавитов» (`MIXED_WORD`) |
| 30 | P2 `[stub]` и T20 без акции | ✅ вырезается только фраза-метка; T20 без записи в `publishedOffers()` — ✗ |
| 31 | P2 эпоха | ✅ `epochOf(root)`: LEGEND_EPOCH → `seo/epoch.lock` → 2026-11-01 — loadContext, `lint-content --src`, dates.spec |
| 32 | P2 входящие, ветка позади | ✅ merge; ответы — «Входящие (ревью r2)» |
| 33 | P2 `isLeadForm`, текст согласий | ✅ ПДн — name (contact, phone_number, …), type, autocomplete, inputmode tel/email, подпись «Телефон»/«Имя»/«E-mail»/«ИНН»; поле ПДн вне `<form>` — ✗; подписи consent_pd, consent_ad, clientConsent (с `company.legal.name`) — побуквенно 70 §70.10.3; storage-check читает инлайн-`<script>` |

### Решения (r2)

1. **Узел нарушения** — третий аргумент `add()`: по нему правило знает, в чьём компоненте ошибка (D125); страница pending — по-прежнему приоритет.
2. **Видимость относительно цены**: Dz покрывает цену, если видна всякий раз, когда видна цена (скрытое выше их общего предка — общее). Это заменило особый случай «Dz того же шаблона».
3. **«≤ N» в 50 §50.12 и D90** — верхняя граница, а не минимум (≥ 1, если есть кому ссылаться).
4. **Порог «своих < 30 %»** — △, не ✗ (см. 17).

### Входящие (ревью r2)

- **ревью qa r1 — e2e мимо фикстур qa:** сделано (1).
- **ревью convert r1 — `[param-href]` квиза и диалогов:** сделано (11), inbox convert.
- **ревью data r2 — кадры своего ЖК, `legendSync?.`:** кадры — сделано (11, 20); `legendSync` без `?.` — с r1. Даты YRL `yrlDates()` — жду D ядра по D93 (просьба data «после решения ядра»), правила гейта не менял.
- **data — даты YRL одной функцией, district, locality:** district — сверяется; `locality-name` не сверяю: в данных `Project.locality` — «г. о. …», населённый пункт фида data берёт из своей таблицы — нет контракта.
- **core r1 — тексты и мета:** с r1 (U+2011, U+00A0 в Dz; H1 T27 частями); печать — print.spec ждёт «… · {URL}».
- **content — CRM, ключи хранилища в `<code>`:** без изменений гейта (вопрос ядру у content).
- **Отправлено:** lot (4 похожих T07 у ТХ, canonical 670), core (`[forms-no-pii-url]` — владелец?, lastmod D93 против кода, флаги, T20), media (кадр вне манифеста на интеграции), data (новые сверки фидов), convert (формы, `[param-href]`), qa (PDF, мутанты, e2e).

## Ревью r1 (04.11.2026): правки по `docs/reviews/zone-qa-gates-r1-{spec,adversary}.md`

### Итог

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 / 0 / 0 |
| vitest своих файлов | ✅ 423 (seo-assert 104, lint-ads 171, feeds-assert 67, lint-content 49, link-graph 15, uniqueness 9, seo-lock 8; было 187); весь проект — 1 813 ✓ |
| мутационный прогон `seo/fixtures/mutate.mjs` | ✅ 415 мутантов (по guard на каждое подправило + 16 ручных границ): первый круг 237 убито / 178 живы → после тестов 412 / 3 (99,3 %; круг на копии site/ + `--from` живых). Живы: `storage-check` main() без реестра (CLI), `pdf-check` без poppler и `[review]` по тексту PDF (нет фикстуры) |
| e2e `e2e/legal/**` на `.builds/buy` (T18 × 2 эталона + матрица 10 состояний) | работают: ловят известное buy (CTA 500 > 400, полосы 3,x %, высота 2 340 / 1 041), ПСК = `pskRange()` совпадает; на `.builds/lot` с `QA_DELIVERED=T07,T08,T08t` эталоны без блока — ✗ (заглушка Raschet) |
| zone-guard qa-gates | ✅ 30 файлов, TODO 0 |
| accept (`slot.sh … zone.sh accept`) | ❌ только чужим: шаг 2 `lint` — 3 новых stylelint `no-duplicate-selectors` в `src/styles/{layout,ui}.css` (core, main) — verify стоит на шаге 2. Диагностика `verify --zone qa-gates --keep-going`: свои гейты ✓/△ (seo-assert, link-graph, uniqueness, lint-ads, url-lock, html-validate, budget, contract, overflow-360, layout, transfer, inp, glyphs, photocontrast, LH △ — `[lcp-element]` временной главной); ✗ чужие: `lint-content` [d37] «трейд-ин» в 404 и llms.txt (core), `feeds-assert` `tz-k1-14` (data, исправлено в их ветке); `iptc` 38 → △ после правки «iptc-dist не в postbuild (core)»; `e2e` `http.spec` регистр на APFS → пропуск с пометкой (h2.mjs, qa). Финальный accept (`0b1b0a5`): ✗ `lint` (core CSS) и `unit` — 3 теста `scripts/media/icons.test.ts` (**исправлено в r2: не чужое** — ветка отстала от main на 15 коммитов: `src/assets/media` — симлинк на main, а тест и манифест в ветке старые; после `git merge main` — 20/20 ✓). Просьбы — inbox core, qa |

Прогон всех гейтов по сборкам зон с `--zone z --root .wt/z/site` (их же код `published()` и каталога), ✗: core — lint-ads 10 (метка «ИИ» на большой карточке меню); catalog — lint-ads 41, uniqueness 3; lot — seo-assert 1 340 (`[canonical]` лота на себя), link-graph 7 (PDF data нет в сборке lot), lint-ads 2 876 (заглушки ZhkCard и Raschet); complex — lint-ads 7, uniqueness 6; buy — lint-ads 10, seo 8 (фавиконы не влиты); content — seo 2 (латиница в мете T28d), lint-ads 17, lint-content 5 (`{{d …}}` в JSON-LD); convert, data, media, plans, main — по 0–2 (общие: «трейд-ин» core, `tz-k1-14` data). Ложные классы ревью (P0 pending, 754 на T07/T08, 574 бара, `[mode]` ИНН, `[ad-meta]` FAQ, `[text]` VL) — 0. Нарушения переданы владельцам (inbox: core, lot, complex, content, buy, media, data, qa).

### По находкам

| № | Находка | Итог |
|---|---|---|
| 1 | P0 pending по шаблону | ✅ `deliveredFn(templates, {zone, zones, ownerOf})(t, path)`: запись `templates.json` по url (T15q не перекрывает T15), без записи — зона-владелец файла страницы по глобам `src/pages/**` (`pageFiles()`, `pageOwnerFn()`); без пути — сданы все записи шаблона. Все гейты передают путь (`pendingOf(ctx, t, path)`, `pendingAt`); `[route-contract]` missing, `[karta]`, `[href]` цели — по странице. Тесты «T27 делят convert, core, content» и `link-graph` «каркас → чужая несданная» |
| 2 | P1 e2e ипотеки, рассрочки, печати | ✅ `legal-ctx.ts`: эталоны 70 §70.4.8 без лимита (T07 sale/presale, T08 tz-k4 и sl, T08t, T18 semeynaya/ipoteka, Г1), лимит 6 — прочим; матрица 10 состояний на 360 и 1440 (кегли, 5 %, части, ПСК неизменна) и высота худшего состояния ≤ 1 400 / 900; installment — T07, T08, T18 rassrochka; print — все T07/T08/T08t + izbrannoe. `combos: []` достигается вводом «комбо», если у программы нет комбинаций (данные) |
| 3 | P1 каркас по тегу | ✅ `areaOf`: `header.site-header`, `footer.ftr` (или ребёнок body), `nav` вне main, `#menu`; `nav.mobile-bar` — «бар» (цена можно, Dz — по странице; D у ядра). header/footer статьи — текст (`uniqueness`), концовка новости — не футер (`[demo-first]`, `[agent]`, `[legal-zhk]`, `[menu-footer]`) |
| 4 | P1 Dz по частям | ✅ своя копия А–Г 70 §70.3.3 (`zhkTextExpected`) и сверка после нормализации (`canonDz`); место D89 п. 7 (`dzPlace`): на /zhk/** первая видимая Dz — под H1 до первого H2, на T07/T08/T08t — после первой цены. По всем сборкам — 0 расхождений с `zhkText()` core |
| 5 | P1 правила §6.5, 70, 50 §50.10 | ✅ новость/гайд с акцией или ценой — offer + Dz в последнем блоке статьи (`[price-attr]`, D105 п. 3); `end − эпоха < 7` (`[offers]` --src); T20 — «Действует до», «Начнётся» до старта, `<dl>`: Размер = value %, срок start и end, организатор; conditions ≤ 600 без организатора (--src); `allowPaymentMethodDiscount === false` (`[one-price]` --src); concept и лоты presale вне `_astro/*.json` (`checkJson`); у presale-очереди и у сданной — без рассрочки (`[presale]`, `[built]` по `published().ctx`); `building-state` с прошедшим `readyQuarter` (`buildingStateOf`) |
| 6 | P1 `[ad-meta]` в JSON-LD | ✅ `\d %` и пр. — title, og:title, og:image:alt, H1; description, og:description, JSON-LD и llms.txt — `AD_RE` + белый список (лексика перенесена в seo-assert — без цикла импортов) |
| 7 | P1 storage-check за обёрткой | ✅ ключ-переменная без `--base` — ✗; зонд: Proxy на local/sessionStorage, ♡ ⇄, фильтр, квиз, согласие, форма; URL — эталоны templates.json. `--base` в verify — просьба qa |
| 8 | P1 e2e cookie и форм | ✅ consent: «Настройки cookie» → «Отклонить» → `_ym*` удалены, `analytics: false`; `reachGoal lead_viewing`; forms: все формы с ПДн и диалог `#lead` по кнопкам `[value]` (с шаблоном tpl-lead-*), payload: pd, ad, `pdDoc`/`adDoc` = `<html data-pd-ver/data-ad-ver>`, `ts` с +03:00, partner.clientConsent |
| 9 | P2 `[ai-badge]` | ✅ «ИИ» — только у кадра < 160 px (по `sizes`, vw от 1 920; иначе `width`); кадр `kind: build` — «ИИ-изображение, не реальная съёмка», прочие — «Визуализация · ИИ»; фраза о стройке на T11/T24; постер `<video>` |
| 10 | P2 `[price-attr]` | ✅ футер и `[data-disclaimer]` — не исключения; «тыс.» × 1 000 |
| 11 | P2 «20 минут» | ✅ `\d\s?мин` без lookahead, как 70 §70.9 |
| 12 | P2 ПСК и 5 % | ✅ `.ad-psk` = `pskRange()` data (`scripts/catalog/calc/ref.ts`, контракт; buy `pskRanges()` не влит), полоса во всю ширину, `padding-block` ≤ 12, строки ≥ 70 %, без `min-block-size` |
| 13 | P2 очереди целиком | ✅ «от X» ЖК (`.zhk-card`, T03/T04 вне карточек лотов) — все продаваемые очереди; `[presale]` — по очереди (лот, бронь), ссылки — по ЖК без продаж |
| 14 | P2 `--root` | ✅ main влит; `--root` — published(), каталог, templates.json, zones.json, lifecycle, landings, манифест, og.config, documents.json |
| 15 | P2 PDF трижды, невидимые символы, `--only offers` | ✅ PDF — только pdf-check внутри lint-ads; символы — `\u`-escape; `[offers]` вынесены из `[ad-dom]` |
| 16 | P2 `{x}` в живом тексте | ✅ `{x}` — только в `<template>`; `[token]` — `{…}`, `{{…}}`, `}}` в тексте, атрибутах, JSON-LD, фидах, llms.txt (нашёл `{{d 14.11.2026}}` у content) |
| 17 | P2 входящие | ✅ раздел «Входящие (ревью r1)» ниже |
| 18 | P1 754 на T07/T08 | ✅ у T08/T08t узла страницы нет; «от X до Y» — нижняя граница; студия — `STUDIO_ROOMS` = 1 (D у ядра); mini-site: `lotFiles()` с T07 (диапазон) и T08 (студия) |
| 19 | P1 `[mode]` ИНН | ✅ `INN_RE` — номер (10–15 цифр), без `form`/`label` |
| 20 | P1 `[ad]` режется разметкой | ✅ `adSegments` — режет только `[data-ad]`; + `input[type=submit/button/reset][value]`, `aria-description`, `aria-valuetext` |
| 21 | P1 скрытая Dz | ✅ `hiddenBy()`: template, `[hidden]`, aria-hidden, inert, display:none, закрытый details — не покрывает; скрытая (кроме template) — сама ошибка |
| 22 | P1 форма без согласий | ✅ `isLeadForm`: поля tel/email/name/phone/inn, кроме поиска; e2e — те же признаки |
| 23 | P1 тесты по коду | ✅ тесты по подправилам с текстом сообщения (lint-ads 169, seo-assert 102, feeds 46 …); `seo/fixtures/mutate.mjs` — мутант на каждый guard + ручные границы (`mutants.json`), в копии site/; шаг verify — просьба qa |
| 24 | P1 значения фидов | ✅ см. 5 и inbox data: YML param против данных (класс без завышения, отделка, этажи, адрес), «N в продаже»/«от X» — `lotStats()`, YRL площади, этажность, потолок, ЖК, `built-year`, даты, телефон; XML 1.0 — `parseXml` |
| 25 | P1 skip при нуле страниц | ✅ `requireEtalon()`: сданный эталон без страницы или блока — ✗, pending — skip; поля — `toHaveCount ≥ 1` перед вводом, без `.catch(() => {})` |
| 26 | P2 `[stub]` навсегда △ | ✅ на интеграции — ✗; фраза-метка вырезается, остаток сегмента линтуется |
| 27 | P2 dates.spec | ✅ `addDays` по календарю МСК; момент «конец первой акции + 1 с»; `ended-*` проверяется |
| 28 | P2 лишний СЗ | ✅ «лишний застройщик» + сверка текста по шаблону (пара СЗ ↔ ЖК) |
| 29 | P2 iptc-check | ✅ все растры dist (JPEG, AVIF, WebP, PNG; кроме фавиконов); XMP — APP1, iTXt, `XMP `, AVIF iinf/iloc mime |
| 30 | P2 storage свойством, первые 40 | ✅ `localStorage.k =`, `['k'] =`, `[k] =`; Proxy в зонде; эталоны templates.json |
| 31 | P2 `--only` опечатка | ✅ `onlyGuard` во всех гейтах — exit 2 |
| 32 | P2 legal-review.md | ✅ своя сборка — `dist-report/`, чужая — `<dist>.legal-review.md`, или `--review f` |
| 33 | P2 `ctx.demo` всегда true | ✅ `siteDemo()`: `--demo`, `SITE_DEMO`, `SITE_DEMO` каркаса core |
| 34 | P2 мелкие обходы | ✅ tg://, telegram.me; `[presale]` — `internalPath()`; `legendSync`, `lawMin` — нет контракта = ✗; `/Lang` — `pdfLang()` по /Root (в т. ч. /ObjStm), не регэксп |
| 35 | P2 `[text]` T07 VL | ✅ шаблон подгруппы ЖК (≥ 75 % страниц ЖК) и без `[data-disclaimer]`: 57 → 3 (две пары ТХ ВЛ с одинаковым списком особенностей — настоящее) |

### Решения (r1)

1. **Бар** — не каркас; цена в нём по D53/D98 п. 4, Dz — по странице. Нужен D ядра (передано).
2. **Форма А с очередью** — «Застройщик (1-я очередь) — …», как `zhkText()`; в 70 §70.3.3 места нет — просьба ядру.
3. **Новость с ценой без акции** — в конце Dz; offer — только при акции (с ценой без `promoId` оговорки акции не бывает).
4. **7 дней** — календарная разность `end − LEGEND_EPOCH`.
5. **`floors-total` ТХ** не сверяется (уровни ТХ ≠ этажам блока) — вопрос data.
6. **Лексика 70 §70.8** живёт в `seo-assert.mjs` (lint-ads её реэкспортирует): seo-assert ↔ lint-ads без цикла, иначе динамический import pdf-check ждал сам себя; CLI всех гейтов — `main()` без top-level await.

### Входящие (ревью r1)

- **lot — бар и D89 п. 6:** сделано (см. решение 1); остальное по lot — inbox/lot.md.
- **ревью data r1 — building-state, `param` против данных, сырые токены:** сделано (5, 16, 24); функцию data `feedBuildingState(state, readyQuarter, asOf)` не беру — у гейта своя копия правила 50 §50.10 (независимость, как INTENT).
- **data r1 — даты YRL, district, чип, PDF:** `last-update-date ≤ generation-date` и `creation-date ≤ last-update-date` — в гейте; `make-pdf --check` не нужен — pdf-check сверяет снаружи.
- **core — feeds в `--zone core`:** 88 `[yml]` были значения `param` data — на main 0; осталось `tz-k1-14` (data, в их ветке исправлено).
- **content — «IP»:** «IP-адрес» в `LATIN_OK` (финальный текст 70 §70.14.3), список 70 §70.9 — вопрос ядру.
- **convert — pending по варианту, `[mode]` ИНН:** сделано (1, 19).
- **catalog — 729 → 40:** остаток — `ZhkCard compact` complex (передано).

## Этап 2: юр.-гейты (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 0 ошибок (после правки типов тестов; 2 hint) |
| vitest | ✅ свои — 106 (lint-ads 59 + iptc-check 3 + storage-check 2, lint-content 38 + pdf-check 4: `scripts/qa/**` по глобам — qa, тесты чек-скриптов живут в своих файлах до исключения в zones.json); всего 774 ✓ · 1 ✗ — `spike-lib.test.ts` (qa, таймаут под LA ≈ 28, просьба этапа 1) |
| Гейты на нарочно сломанном | ✅ эталоны 70 §70.8 (18 «ловит» + 18 «не трогает») и 70 §70.9 — по тесту на строку; образцовая страница (`seo/fixtures/legal-page.mjs`) чиста, одна поломка — ровно её код; PDF — `seo/fixtures/legal/{ok,bad}.pdf` (Chrome `page.pdf`, как `make-pdf` data) |
| e2e `e2e/legal/**` | ✅ на сборке зоны: 11 ✓ (consent «без ID», dates `/`, seo), остальное — skip (страниц с признаком нет); на сборках зон — см. «Прогон по зонам» |
| Сборка зоны (`slot.sh … zone.sh build`) | ✅ 2 страницы за 6 с |
| Юр.-гейты на сборке зоны | lint-ads ✅ 0 (△ 1 — входы OG media); lint-content ✅ 0 (△ 17: date-text, review, stub); iptc ✅ 0 (△ 38 — ждут iptc-dist media); pdf ✅ 0 (△ 29 — PDF data ещё не в main); storage ✅ 0 (△ реестр convert не в main); `lint-content --src` ✅ 0 по 175 файлам |
| Lighthouse mobile (сборка зоны, LA ≈ 28) | T01 100 · 100 · 100 · 100 (LCP 958 мс, CLS 0, крит. 59,7 КБ; `[lcp-element]` — временная главная, pending); T29e 100 · 100 · 100 (без SEO по §6.1), LCP 931 мс |
| Витрина `/dev/qa-gates/` (360, 1440) | ✅ сняты через Read: сводка 10 гейтов (SEO и право), сниппеты, нарушения; маршрут — просьба core (ZONES), снималось временным конфигом в `.cache/` (удалён) |
| zone-guard qa-gates | ✅ |
| `zone.sh accept qa-gates` (через `slot.sh`) | ❌ красный, не по коду зоны: шаг 2 — `lint-styles` EISDIR на симлинке `src/assets/media` (qa; правка есть в worktree qa, в main нет) и `unit` — таймаут `spike-lib.test.ts` (qa) под LA ≈ 28. Диагностика `verify --zone qa-gates --keep-going`: ещё `html-validate` (вывод JSON обрезан — без `--config`, просьба complex к qa), `seo-assert` × 2 и `link-graph` × 1 (дефекты core на 404, этап 1), `feeds-assert` × 88 (YML data в main). Свои гейты зелёные: lint-ads, lint-content (`--src` и dist), iptc, uniqueness, e2e (8 спеков), overflow 320/360, LH △ (только `[lcp-element]` pending T01) |

### Как запускать (этап 2)

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/lint-ads.mjs     --dist dist-audit [--zone <z>] [--root <site/>] [--only ad,legal-zhk] [--json f] [--quiet]
node scripts/lint-content.mjs --dist dist-audit [--zone <z>]      # + dist-report/legal-review.md ([review], review: legal)
node scripts/lint-content.mjs --src [--root <site/ другой копии>]  # [literals] [legend-words] [legend-dates] [offers] [warranty] [legend-sync]
node scripts/qa/iptc-check.mjs    --dist dist-audit [--root <site/>]
node scripts/qa/pdf-check.mjs     --dist dist-audit                # нужны pdftotext, pdfinfo (poppler)
node scripts/qa/storage-check.mjs --dist dist-audit [--root <site/>] [--base https://localhost:4412 --urls /a/,/b/]
npx vitest run scripts/lint-{ads,content}.test.ts   # + тесты qa/{iptc,storage}-check (в lint-ads) и qa/pdf-check (в lint-content)
BASE_URL=https://localhost:4412 OUT_DIR=../.builds/qa-gates npx playwright test e2e/legal --project chromium-1440 --project chromium-360
```

- `--root` — манифест медиа, реестр `STORAGE`, исходники другой рабочей копии (прогон по сборкам зон из своей ветки).
- Вывод — как у гейтов этапа 1: `✗` ошибка, `△` предупреждение (pending D112, файл чужой зоны, `[review]`, `[stub]`, `[date-text]`).

### Что сделано (этап 2)

- **`scripts/lint-ads.mjs`** — `AD_RE`, `AD_WHITELIST` 70 §70.8 дословно (B — левая граница, D105 п. 4), нормализация (NFC, U+2060/U+00AD прочь, U+00A0/U+202F → пробел, U+2011 → дефис); общий разбор текста для lint-content и pdf-check: `textSegments` (блоки и смена флагов `ad·price·code·guide·tpl·vh` режут сегмент — регулярка не склеит абзацы; `<template>`, `[hidden]`, SVG-текст — в области), `attrSegments` (alt, title, aria-label, placeholder, meta, `<title>`), `ldSegments` (значения JSON-LD без ссылок и типов), `xmlSegments` (фиды), `fileSegments` (llms.txt, `/feeds/**`, PDF, входы OG `scripts/media/og.config.mjs`). Правила: `[ad]` `[one-price]` `[ad-dom]` (один `[data-ad="mortgage"]`, `.ad-head`/`.ad-body` по одной в живом DOM, первая цифра — в `.ad-psk`, `.ad-warn`, T03 и T16 «под семейную» — без `[data-ad]`) `[offers]` (T20 без цифр в мете, H1 = title, организатор, условия, «Размер» первой строкой; чип = `a[data-end][href^=/akcii/]`; истёкший `data-end` — только T20) `[legal-zhk]` (S = `closest(section, dialog)`; `data-queue` обязателен; Dz ⊇ очереди; Dz — по частям 70 §70.3.3: застройщики, «Проектная декларация — на наш.дом.рф ↗», демо-хвост, РВЭ у built, ссылка = `declaration.url` с noopener; цены и счётчики в шапке, nav, `#menu` — ошибка) `[price-attr]` (кроме константы закона, `market.reference`, юр. страниц) `[concept]` `[concept-totals]` (числа ЖК вместе с concept, D82) `[presale]` `[built]` `[forms-consent]` (D86: ровно `consent_pd`+`consent_ad`, не отмечены, required по форме, `clientConsent` у partner, ссылки вне `<label>`, три документа, демо-строка; формы и шаблоны `tpl-lead-*`) `[demo-first]` `[ai-badge]` (метка у кадра `ai`, на T11/T24 — «ИИ-изображение, не реальная съёмка») `[ai-alt]` (alt и og:image:alt — «ИИ-») `[demo-links]` `[agent]` (D81).
- **`scripts/lint-content.mjs`** — `[ban]` (основы и точечные 70 §70.9), `[ctx]`, `[d37]` (с формами склонения), `[review]` (предупреждение + `dist-report/legal-review.md`), `[latin]` (белый список 70 §70.9 + URL, почта, домены, токены `{x}` острова, «JavaScript» — см. решения), `[caps]`, `[bang]`, `[yo]`, `[date-text]` (предупреждение: {x:text} без «года»), `[stub]` (заглушка D125 «… появится вместе с зоной X» — предупреждение, текст не линтуется). `«элитн»` — только в p/li `article[data-kind="guide"]`. `--src`: `[literals]` (в `.astro` компонентов, страниц, раскладок — без комментариев; в `src/content/**` ₽ — только 2/3/10/30 млн ₽ и `market.reference`), `[legend-words]`, `[legend-dates]` (вне данных, юр. документов, тестов, `src/dev`), `[offers]` (title/seoTitle без цифр, seoTitle ≤ 40, conditions без дат), `[warranty]` (≥ lawMin), `[legend-sync]` (`legendSync()` data).
- **`scripts/qa/iptc-check.mjs`** — XMP `DigitalSourceType` байтовым поиском (JPEG APP1, AVIF mime; формы exiftool Compact, элемент, rdf:resource); кадр по основе имени `src` манифеста (`{основа}.{hash}_{x}.{ext}`) или id фикстуры; ждёт метку у `ai: true` и `og/{zhk-*,default}.jpg`, запрещает у планов и не-ИИ; до `scripts/media/iptc-dist.*` — предупреждения.
- **`scripts/qa/pdf-check.mjs`** — `pdfPages` (pdftotext, страницы по `\f`), `pdfMeta` (Title из pdfinfo, `/Lang` из каталога), `pdfIssues` (≤ 150 КБ, колонтитул 70 §70.15.4 на каждой странице обычным регистром, издатель из `documents.json`, наш.дом.рф только у ЖК, `{url}`), noindex по `hosting()`, `[pdf-docs]` — каждый `documents.json` → файл; текст — через `AD_RE`, `[one-price]` и `contentHits` (обе области).
- **`scripts/qa/storage-check.mjs`** — `scanJs` (литеральные ключи `setItem`, `document.cookie =`), `compare` с `STORAGE` (convert, `src/lib/storage.ts`): ключ вне реестра и не та область — `[storage-registry]`; `--base` — Chromium с перехватом `Storage.prototype.setItem` и `document.cookie` на страницах + ♡ ⇄ + ввод в форму.
- **`e2e/legal/`** — `mortgage.spec.ts` ([ad-disclosure] 70 §70.4.8: 360/390/768/1280/1440 — один блок, первая цифра в `.ad-psk`, кегль и вес `.ad-psk` ≥ узлов с цифрой вне результата, `.ad-psk-calc` ≥ узлов результата и раньше платежа, ПСК — три знака и не меняется от ввода, кредитор, дата, `.ad-warn` × 2 и ≥ 5 % секции, высота ≤ 1 400 / 900, нет order/grid-строки/*-reverse, вне блока нет AD_RE; `expect.soft` — все нарушения сразу), `installment.spec.ts`, `forms.spec.ts` (не отмечены, required, без ПДн не уходит, с ПДн — `lead:stub` и 0 запросов, `consent.pd`, `pdDoc`), `consent.spec.ts` (без ID — нет баннера, ym, запросов; с баннером — отказ, согласие, init без webvisor), `print.spec.ts`, `dates.spec.ts` (эпоха, старт продаж + 1 с, эпоха + 20 дней: `data-before/after`, `started-*`, истёкшие `data-end`, CLS); `legal-ctx.ts` — страницы сборки по признаку, эталоны первыми.
- **`seo/fixtures/legal-page.mjs`** — образцовая страница, форма, Dz, кадр ИИ и `legalFixture()` (та же форма, что `loadLegal()`); **`seo/fixtures/legal/{ok,bad}.pdf`**.
- **Витрина** `src/dev/qa-gates.astro` — + 4 юр.-гейта (lint-ads, lint-content, iptc-check, pdf-check) теми же функциями, раздел SPEC у каждого.

### Решения и отклонения (этап 2)

1. **Dz сверяется по частям, не побуквенно с `zhkText()`:** «{n}-я очередь» в «А» — неоднозначно в 70 §70.3.3, а сверка с `zhkText()` проверяла бы core им же. Гейт ждёт из `QueueLegal` имена СЗ, «Проектная декларация — на наш.дом.рф ↗» (пробел перед ↗ — необязателен: core клеит), демо-хвост, «№ РВЭ» у built, ссылку `declaration.url`; ИНН/ОГРН — ошибка.
2. **Область линтеров шире «видимого»:** `<template>`, `[hidden]`, `data-after`-тексты и `.vh` проверяются — их покажут клон, дата или скринридер. `[data-ad]`, `[data-price]`, `.vh` — свои сегменты.
3. **«JavaScript» в `[latin]` разрешён:** 80 §80.4 даёт нормативный `<noscript>` «Форма работает с JavaScript»; вопрос — core (нужен D).
4. **`[date-text]` — предупреждение:** `dateText()` core даёт «1 ноября 2026», 70 — «1 ноября 2026 года»; ошибкой красил бы все страницы до решения ядра.
5. **Заглушки D125** («… появится вместе с зоной X») — `[stub]` △: временный текст чужой зоны не роняет `verify` зон, метки заглушек ловит гейт интеграции (§7.4).
6. **ПСК в e2e — формат и неизменность**, точное `pskRange()` — `disclosure.test.ts` buy (у гейта нет независимого источника условий банка, кроме `mortgage-programs.json`).
7. **[legal-zhk] вне футера:** футер несёт Dz «Г» и сам не проверяется; Dz футера не закрывает блок страницы (70 §70.2.2 п. 3).
8. **IPTC без exiftool:** XMP — открытый пакет в байтах; так гейт не зависит от бинарника, который нужен только media для записи.
9. **Регулярки — своими копиями** (как в этапе 1): `scripts/docs/lexicon.ts` data не беру.

### Прогон по main и сборкам зон (03.11.2026, `.builds/*`, `--zone <z>`)

| Сборка | lint-ads | lint-content | e2e legal | Прочее |
|---|---|---|---|---|
| main, core, plans, media, qa, data, content | 0 | 0 (core: ❌ 2 `[d37]` «трейд-ин» в меню и llms.txt) | — | data: 29 PDF — 0 ошибок (△ 7 `[review]`); media: 22 кадра ИИ без IPTC |
| catalog (34 стр.) | ❌ 728: `[price-attr]` ≈ 690 (₽/м² вне `[data-price]`), `[legal-zhk]` 40 (без `data-queue`), `[offers]` 49 (чип — span, не ссылка) | 0 | dates ✓ | — |
| lot (57) | ❌ 1 043: `[legal-zhk]` ≈ 400 (цены и «N свободно» без `data-queue`), `[ad-dom]` 117 (заглушка Raschet buy) | 0; src: `[literals]` LotFaq «5 %» | mortgage/installment ✗ (заглушка), print ✗ (нет строки печати; плашка видна) | — |
| complex (18) | ❌ 16: `[legal-zhk]` T02 таблица без Dz, T03 ВЛ PlanCard | ❌ 5 `[latin]` «undefined» в T03 | dates ✓ | 1 040 кадров ИИ без IPTC |
| buy (5) | 0 | 0 | mortgage ✗: CTA «Покажу квартиры до X» 500 > `.ad-psk-calc` 400, `.ad-warn` 2,5–4,9 %, высота 1 598–2 240 (360) и 928–1 101 (1440) | — |
| convert (4) | 0 | 0 | forms ✓ (stub — 0 запросов), consent ✓ | storage ✓ в браузере: 3 ключа, все в реестре |

Нарушения переданы владельцам (`.builds/inbox/{catalog,lot,complex,buy,core,data,media,qa}.md`, блоки «## от qa-gates: …»).

### Заглушки (этап 2)

Нет: меток «TODO» в файлах зоны — 0. Чужие недостающие части — предупреждения с причиной: входы OG (`scripts/media/og.config.mjs`, media), `iptc-dist` (media), реестр `STORAGE` (convert), PDF (data в main), шаблоны pending (D112).

### Просьбы (этап 2, 03.11.2026)

| Зона | Что |
|---|---|
| core | «трейд-ин» без скобок (меню, llms.txt); `dateText()` без «года» — D или правка; печать: `.demo-bar`, строка «Демо-проект: компания и цены вымышлены»; D на «JavaScript» (80 §80.4 против `[latin]`) |
| catalog | `[price-attr]` ₽/м² в `[data-price]`; `data-queue` у сводок; чип акции — `<a data-end href="/akcii/{slug}/">` |
| lot | `data-queue` у цен T07 и `PlanCard`; литерал «5 %» в `LotFaq.astro`; строка печати вместо `[data-ad]` |
| complex | «undefined» в тексте T03; Dz в секции таблицы T02 |
| buy | вес CTA в `.calc__res`; 5 % полос (с `ad-area` qa); высота блока; без `#rassrochka` у presale |
| media | `iptc-dist` (0 из 22/1 040 кадров с меткой), `og.config.mjs` для линтеров |
| data | формат чипа «до {end:date}» (70 §70.6.2) |
| qa | verify: `pdf-check`, `storage-check` (шаг 4/6), `consent` в шаге 8 на `dist-ym`, `--zone` гейтам; `ad-area.mjs` для 5 %; `zones.json` qa: `!scripts/qa/{iptc,pdf,storage}-check.test.ts` (тесты — к qa-gates) |

### Входящие (этап 2)

- **buy — «части для [ad-disclosure]»:** взято: живой DOM без `<template data-slot>`, результат — общий контейнер `.ad-psk-calc` (= `.calc__res`), кегль `.ad-psk*` — по её узлам с цифрой. Итог прогона и находки — inbox/buy.md.
- **data — «PDF-образцы для pdf-check»:** `pdf-check` сверяет то же снаружи (колонтитул, Title, Lang, размер, наш.дом.рф только у ЖК) + оба линтера и noindex; по `.builds/data` — 29 PDF, 0 ошибок. `lexicon.ts` не беру (гейт не зависит от проверяемого генератора).

## Этап 1: SEO- и фид-гейты

### Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `astro check` | ✅ 208 файлов, 0 ошибок, 0 предупреждений |
| vitest | ✅ 601 тест (свои — 81: seo-assert 42, feeds-assert 14, link-graph 11, uniqueness 7, seo-lock 7); `spike-lib` qa таймаутит под нагрузкой (LA ≈ 25), отдельно — зелёный (просьба qa) |
| Гейты на нарочно сломанном | ✅ каждый код правила — свой тест: образцовый мини-сайт (`seo/fixtures/mini-site.mjs`) чист, одна поломка — ровно её код; фиды — на настоящем каталоге (627 лотов) через `seo/fixtures/feeds-sample.mjs` |
| e2e `e2e/seo/**` | ✅ 6 из 6 на сборке зоны (chromium-360/1440); на нарочно сломанном (сервер open, ожидание closed) — `[asset-noindex]` красный |
| prettier, zone-guard qa-gates | ✅ / ✅ |
| Сборка зоны (`zone.sh build`, через `slot.sh`) | ✅ 2 страницы (каркас фазы 0) за 8 с |
| Гейты на сборке зоны (open) | seo-assert: ❌ 2 (дефекты core на 404: `[nbsp]`, `[og]`), △ 47; link-graph: ❌ 1 (`[menu-footer]` 404, core), △ 95; uniqueness ✅ △ 37; feeds-assert ✅ △ 2 (фидов ещё нет); seo-lock — «эпоха не прибита» |
| feeds-assert на сборке data (`.builds/data`, только чтение) | YRL: 627 офферов — 0 ошибок; YML: 26 строк — 88 ошибок значений `param` (передано data) |
| Lighthouse mobile (сборка зоны, LA ≈ 21) | T01 100 · 100 · 100 · 100 (LCP 951 мс, CLS 0; `[lcp-element]` — временная главная, pending); T29e 100 · 100 · 100 (без SEO по §6.1), LCP 937 мс |
| Витрина `/dev/qa-gates/` (360, 1440) | ✅ снята, overflow 320/360/390/1440 — 0; маршрут — просьба core (ZONES) |

Собственных шаблонов и эталонов у зоны нет (`zones.json`: `templates: []`): LH — на существующих страницах сборки зоны.

### Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
node scripts/seo-assert.mjs --dist dist-audit [--mode open|closed|prod] [--site https://…] [--zone <z>] [--only h1,og] [--json f.json] [--quiet]
node scripts/link-graph.mjs   --dist dist-audit [--zone <z>]
node scripts/uniqueness.mjs   --dist dist-audit [--zone <z>]
node scripts/feeds-assert.mjs --dist dist-audit --profile realty   # realty = YRL + YML; yml · yrl — по одному; direct — P1
node scripts/seo-lock.mjs --check [--dist dist-audit]              # [url-lock]; без seo/epoch.lock — «–», код 0
LEGEND_EPOCH=2026-11-01 node scripts/seo-lock.mjs --write --epoch 2026-11-01 [--dry-run]   # фаза 2, интегратор
npx vitest run scripts/{seo-assert,link-graph,uniqueness,feeds-assert,seo-lock}.test.ts
BASE_URL=https://localhost:4412 OUT_DIR=../.builds/qa-gates npx playwright test e2e/seo --project chromium-1440 --project chromium-360
```

- Вывод: `✗ [код] /путь: суть` — ошибка (verify берёт строки `✗`), `△ [код] …` — предупреждение; итог без `✗`; exit 1 — есть ошибки. `--json` — полный список.
- **pending** (D112): нарушение на странице шаблона, у которого в `templates.json` нет сданной записи, — предупреждение «шаблон T03 не сдан»; `--zone z` — свои эталоны зоны сданы. Файлы чужих зон, у которых нет источника (`src/pages/{robots.txt,sitemap.xml,llms.txt}.ts` — core, `src/pages/feeds/*.xml.ts` — data, `public/og/*.jpg`, `public/favicon*` — media, `src/content/` — content), — предупреждение «… ещё не сдала …». `[orphan]` и `[depth]` — ошибки только после интеграции (все шаблоны сданы).
- Сайт — `--site`, `PUBLIC_SITE_URL` или `https://localhost` (профиль audit); режим — `--mode` или `INDEXING_MODE` (open).

### Что сделано

- **`scripts/seo-assert.mjs`** — гейт и общая библиотека разбора `dist` без зависимостей: дерево HTML с текстом (`parseHtml`, `textOf`), строгий XML (`parseXml`), страница (`parsePage`: мета, H1 `.main`/`.rest`, JSON-LD `@graph`, ссылки с областью header·nav·footer·menu·main и признаком `<template>`), контекст (`loadContext`: `published()`, `lifecycle.json`, `landings.json`, `templates.json`, данные data — `loadData`: сводки выдачи, состояние ЖК, `roomsLegal`). Правила страницы: `[h1]` `[morph]` `[len]` `[desc-all]` `[mode]` («· демо» только в open, bot-meta по ix и режиму, общий robots без noindex, verification, `taxID`/`geo`/`sameAs`/`contactPoint`, ИНН вне `#rekvizity`) `[intent-kw]` (своя таблица 50 §50.8 п. 2) `[h1-title]` (i и c) `[nbsp]` `[repeat]` `[canonical]` `[404]` `[og]` (D62, og:url, og:title, размеры) `[ad-meta]` `[jsonld]` `[schema-ban]` `[schema-req]` (таблица 50 §50.9) `[jsonld-visible]` `[price-sync]` `[count-sync]`. Правила сайта: `[route-contract]` (dist ⊆ ROUTES/FILES/published(), published() ⊆ dist, меню и футер ⊆ published()) `[redirect-chain]` `[canonical-target]` `[og]` (файлы ≤ 120 КБ, 1200 × 630) `[favicon]` (30 §30.16.2) `[asset-noindex]` (заголовки `hosting()` по FILES и режиму) `[robots]` `[clean-param-sync]` `[llms]` `[sitemap]` `[lastmod]` `[imgloc]` `[jsonld-id]` `[dup]` (i + c) `[question]` `[facet-min]` (пороги D94 заново по данным).
- **`scripts/link-graph.mjs`** — `[href]` (404, слэш, 301, nofollow, `#`) `[param-href]` `[link-text]` `[menu-footer]` `[orphan]` `[depth]` (T03 ≤ 1, T05/T09 ≤ 2, лот ≤ 4, прочие ≤ 3; без `<template>`) `[money-links]` `[must-link]` (каркас и шаблоны по 50 §50.12) `[karta]`.
- **`scripts/uniqueness.mjs`** — `[text]` (шинглы 5 слов: ЖК ≥ 0,8, ЖК × тип с T04 ≥ 0,6, T16 с T15 ≥ 0,6, T07 ≥ 0,4, T23a ≥ 0,8; фильтр шаблона — > ½ сайта и ≥ 75 % группы от 4 страниц) `[words]` (50 §50.13; D94 п. 5 — предупреждения) `[kw-stuff]` `[facet-text]` (frontmatter `landings.{tip}` и `pages/kvartiry/{facet}.md`).
- **`scripts/feeds-assert.mjs`** — YRL `realty` и YML «Квартиры в ЖК»: `[xml]` `[yrl]` `[yml]` (категории, сеты, оффер ЖК, группы, планировки; имена и значения `param` по образцу) `[feed-url]` `[feed-desc]` (концовка `feedDescription()` в виде tpMeta, ≤ 1 000) `[feed-geo]` `[price-sync]` `[count-sync]`; ожидания — `feedExpect()` по данным (627 офферов; YML — 4 ЖК, 10 групп ТЗ и ОЯ, 12 планировок СГ и СЛ).
- **`scripts/seo-lock.mjs`** — `parseLock`/`formatLock`/`mergeLock`/`checkLock`/`pinnedEpoch`; `--check` (`[url-lock]`: исчезнувший без 301, 301 в пустоту, дата > эпохи, путь вне ROUTES, нет в dist; новый URL — предупреждение), `--write` только на прибитой эпохе и при `asOf` = эпохе; из lock не удаляет, даты не меняет.
- **`seo/fixtures/yml-sample.xml`** — образец по справке Вебмастера (сверено 03.11.2026): имена всех `param` справки + своё «Этажи», значения и структура (сеты, оффер ЖК, группа, планировка). **`mini-site.mjs`** — образцовый сайт для тестов; **`feeds-sample.mjs`** — образцовые YRL и YML из данных (эталон разметки для data).
- **`e2e/seo/pages-structure.spec.ts`** — один видимый H1 ненулевого размера = `meta().h1` (контекст — `published()` + проекции, `e2e/seo/meta-ctx.ts`); pending — аннотация. **`e2e/seo/http.spec.ts`** — 404 со статусом, слэш одним 301 → 200, регистр — 404, 301 из lifecycle одним шагом, X-Robots-Tag и Content-Type по FILES и `INDEXING_MODE`.
- **`src/dev/qa-gates.astro`** — витрина: сводка гейтов по сборке зоны, сниппеты страниц с длинами (`<meter>`), нарушения: ошибки списком, предупреждения свёрнуты по правилу.

### Решения и отклонения

1. **Независимость гейтов.** Нормативные таблицы (INTENT, FACET.kw, привязка OG D62, схемы 50 §50.9, AI_BOTS) — своими копиями в гейтах, не импорт `lib/seo.ts`: гейт не проверяет код им же. `published()`, `ROUTES`/`FILES`, `cleanParam()`, `hosting()`, проекции data — импорт (это контракты §7.3, а не проверяемая реализация).
2. **«От X» на странице** — текст первого `[data-price]` в `<main>` («от 11,8 млн ₽» сверяется с `ceil(min/1e5)/10`, рубли — точно); «N в продаже» — первый `[data-count]`.
3. **Заглушка JSON-LD** — узел только из `@id`, `@type`, `url`, `name`, чей `url` ведёт на другую страницу; полный узел должен быть на ней.
4. **`[morph]`** — латиница в title/description/H1 запрещена, кроме римских кварталов («IV кв.») и «cookie» (по ответу core).
5. **`[llms]` ≤ 4 КБ — байты UTF-8** (50 §50.11). Core считает 4 096 знаков — вопрос передан core (нужно D, если знаки).
6. **Значения `param` YML** проверяются по справке (не только имена): `Тип предложения` — только «Продажа» (у «Окоёма» нет аренды).
7. **ТХ в YRL** — без `<floor>` (обязателен у квартир), `lot-area` в «сотка».
8. **`[words]` T03** — без текста `<details>` (50 §50.13); H1 входит в объём `<main>`.
9. **Фильтр шаблона в `[text]`** — только в группах от 4 страниц: в паре «≥ 75 % группы» = «любой общий шингл», копия была бы невидима.

### Заглушки

Нет: меток «TODO» в файлах зоны — 0.

### Просьбы другим зонам (`.builds/inbox/<зона>.md`, 03.11.2026)

| Зона | Что |
|---|---|
| core | `Head.astro`: og:title снимает бренд до « · демо» (404 красный `[og]`); `tpMeta()` и U+00A0 (`[nbsp]`, вслед за data); футер без `/zhk/` (`[menu-footer]`); `'qa-gates'` в `ZONES` `astro.config.mjs`; ответы по SEO-слою (llms.txt в байтах, формат lock, `published()` и lock) |
| qa | verify: строки `△` → предупреждения, `--zone` гейтам, команда `seo-mode`, `seo-lock --check --dist`; known.json на 3 дефекта core; `lint-styles` падает на симлинке `src/assets/media`; `zone.sh dev --ignore-lock` (общий lock astro dev через `node_modules`); таймаут `spike-lib.test.ts` |
| data | значения `param` YML (88 ошибок), структура сетов и строк, образец и эталон разметки; YRL — чисто |

### Входящие

- **data — «образец YML и проверщик фидов»:** образец `seo/fixtures/yml-sample.xml` готов — имена и значения по справке; ваши «Звонок», «Новостройка», «Квартира» в «Тип предложения», «студия»/«4 и больше», «7–9», «Предчистовая» — не по справке (подробно — inbox/data.md). `xml.ts` data не беру: у гейта свой строгий разбор (`parseXml` в seo-assert, тест на 7 видах поломок) — гейт не должен зависеть от проверяемого генератора; структурный проверщик `spec.ts` дополняет, не заменяет.
- **core — «SEO-слой для seo-assert»:** `[h1-title]` — только i и c ✅; латиница — исключения «IV кв.» и «cookie» ✅; llms.txt — гейт считает байты (вопрос к ядру — в inbox/core.md); `e2e/seo/meta-ctx.ts` передаёт в `meta()` и `path` (ваш `meta(t, {path})`), и поля проекций (заглушка D120).

- accept 2026-11-03 19:43 · `53fa5ac` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 19:58 · `35f04f7` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 23:14 · `c564946` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-03 23:53 · `0b1b0a5` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-10 12:50 · `69e43a0` · verify --zone qa-gates: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 15:02 · `03edd98` · verify --zone qa-gates: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-10 17:03 · `ec44828` · verify --zone qa-gates: ✅ зелёный (dist-report/verify.md)

- accept 2026-11-26 12:29 · `abe7950` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-26 14:27 · `fc4b301` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)

- accept 2026-11-26 14:59 · `bf0e32d` · verify --zone qa-gates: ❌ красный (dist-report/verify.md)
