# Зона buy — фаза 1 (этапы 1–2: «Расчёты и калькуляторы», «Как купить и акции»), 03.11.2026

> Ядро — SPEC §3 п. 11, §6.5, §7.3 Г/Ж, D11, D12, D14, D15, D50, D52, D54, D76, D83, D85, D104, D120; модули — 10 §10.17–10.18,
> 20 §20.15–20.16, 30 §30.9.3, §30.12, §30.13.3, 40 §40.7.6, 50 §50.8, 70 §70.4–70.6, §70.14.1, 80 §80.11.
> Порт — 4406, `astro dev` — 4306. Пути — от `site/`.

## Готовность (этап 2 — последний)

| Проверка                                                        | Итог                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `astro check` · prettier · `lint-styles` · stylelint (CSS зоны) | ✅ 0 · ✓ · 0 · 0                                                                                                                                                                                                                                                                                                                                                                  |
| `vitest` зоны                                                   | ✅ 129 тестов (lib 71: эталоны 10 §10.18.5 из общей таблицы data `scripts/catalog/calc/etalons.ts`; buy 58: программы, раскрытие, hash, тексты T17/T18, акции T19/T20)                                                                                                                                                                                                            |
| `zone-guard buy`                                                | ✅ чисто                                                                                                                                                                                                                                                                                                                                                                          |
| Сборка `.builds/buy`                                            | ✅ 15 страниц: T17, T18 × 7, T19, T20 × 3 (`tz-terrasy-5`, `oy-parking-30`, `vl-pervye-20`)                                                                                                                                                                                                                                                                                       |
| Бюджеты (`budget.mjs`)                                          | ✅ 0 ошибок: `mortgage-calc` 3,31 КБ br (≤ 3,4) · `installment-calc` 1,91 · `family-check` 1,03 · HTML T17–T20 16,8–20,1 КБ, DOM 512–770; `[css-set]` — только `site.css` + `buy.css`                                                                                                                                                                                             |
| Lighthouse mobile, эталоны этапа                                | ✅ 100/100/100/100: T17 · T18 `semeynaya-ipoteka` (LCP 927 мс) · T18 `rassrochka` (926) · T19 (937) · T20 `tz-terrasy-5` (925); TBT 0, CLS 0, LCP-узел — `h1` (T17 — после `way-hero--hub`, см. решение 11); load average 64–72                                                                                                                                                   |
| Глазами (360 и 1440, `shot.mjs` + Read)                         | ✅ T17, T18 × 7, T19, T20 × 3; секция расчёта отдельно (семейная 360/1440)                                                                                                                                                                                                                                                                                                        |
| `ad-area` (D85 п. 3, 70 §70.4.6)                                | ❌ 21 ошибка (было 48): высота на 360 (обе T18), 1 041 > 900 на 1440 и 5 % на 360/390 (семейная) — нужно решение ядра (ниже, «Высота секции»)                                                                                                                                                                                                                                     |
| `verify --zone buy --keep-going`                                | ✅ check, unit 919/920, zone-guard, contract src/dist, build, html-validate, budget, url-lock, overflow-360, transfer, INP, LH; ❌ не buy: `lint` (дубли селекторов `layout.css`/`ui.css` core), `feeds-assert` (88, YML data), `layout` (17 × `[hyphen]` номеров разрешений в Dz футера/`Disclaimer` core), `e2e` (`seo/http.spec.ts` redirect-chain, сервер); ❌ buy: `ad-area` |

## Что сделано

**Этап 1 — расчёты** (подробности — в истории `8b6c936`):

- `src/data/mortgage-programs.json` (10 §10.17), `lib/mortgage.ts` (аннуитет, два договора, бюджет), `lib/psk.ts` (ПСК, диапазоны 08 §2.3), `lib/installment.ts` (график, `maxMonths`);
- `components/buy/`: `programs.ts`, `disclosure.ts` (D125: `disclosureFor`, `mortgageDisclosure`, `installmentDisclosure`, `offerDisclosure`), `calc-view.ts` / `inst-view.ts` (одни тексты SSR и островов), `hash.ts`, `MortgageSection`, `InstallmentSection`, `Raschet` (§7.3 Г), `FamilyCheck`, `EscrowSteps`, `OfferCard`, `Offers` (B15); острова `islands/{mortgage-calc,installment-calc,family-check}.ts`.

**Этап 2 — страницы** (с правками ревью r1 — раздел ниже):

- **T17 `/kak-kupit/`** (`pages/kak-kupit/index.astro`): hero (H1 раздела крупнее, ◀ [Подобрать способ покупки] → `#zayavka`, `purchase: unknown`) → «ДДУ и эскроу» + 5 шагов сделки → «Способы оплаты» (8 карточек без чисел `WayCards`: «100 % оплата» → эскроу, 6 × T18, «Материнский капитал» → `/faq/#q18`) → `EscrowSteps` → B15 «Особые условия» (≤ 3 `OfferCard`, «Все акции») → B13 q1, q14, q15, q17, q39 → B14 `mortgage` «Подберём способ покупки». Фон alt/base по очереди, B14 — tint.
- **T18 `/kak-kupit/{way}/` × 7** (`[way].astro`, тексты — `ways.ts` по 70 §70.14.1): блоки из `WAY_TEXT()[way].blocks` (`text`, `steps` row/grid/terms, `list`, `banks`, `article`, `escrow`, `lots`, `raschet`); `ipoteka` — банки-партнёры (кредитор, эскроу-агент по ЖК), `#raschet` + «Покажу квартиры до X» + [Подобрать программу], шаги, документы; `semeynaya-ipoteka` — FamilyCheck рядом с «Кто может получить», расчёт, «Если дороже лимита», «Что проверить», 6 `LotCard compact` до 18,75 млн ₽ + Dz + → T16; `rassrochka` — `#raschet[data-ad="installment"]`; `trade-in` — 4 шага, документы; `eskrou` — статья 7 разделов с источниками (214-ФЗ) + `EscrowSteps`; `bronirovanie` — «Редакция 1 от …», 10 пунктов, «Это демо: бронь не оформляется»; `distancionno` — 5 шагов. Финал и бар — SPEC §1.2 А, Б.
- **T19 `/akcii/`**: hero с тремя правилами акций под лидом (◀ нет) → «Предложения застройщиков» (идут → скоро), «Завершённые» (≤ 30 дней), пустое состояние по D83 (`data-after` самой поздней даты) + [Подписаться] → `#zayavka` → «Как получить скидку» (4 шага) → B14 `subscribe`.
- **T20 `/akcii/{slug}/`** (`[slug].astro`, `getStaticPaths` — `publishedOffers()`): H1 = `title`, одна строка статуса D83 (`data-before/after`: «Акция начнётся» → «Действует до» → «Акция завершена»), ◀ нет (20 §20.2.1); кадр `{zhk}-EXT` после условий; `section[data-ad="offer"]` «Условия акции» — `<dl>` (размер первой строкой) + Do + Dz; «Какие квартиры участвуют»: `tz` — 8 `LotCard tile` + [Выбрать квартиру] (T05 `s-terrasoy`, если опубликована, иначе T04 + `data-carry`), `oy` — паркинг, `vl` — планировки presale + «Старт продаж» + [Сообщить о старте продаж]; [Перезвоните мне] (`callback`, `context.label` — акция); после конца — блок лотов скрыт.
- **B07** `BuyBlock {zhk?}` — способы покупки очередей без чисел → T18, `EscrowSteps` (не у built), «В сданных домах — ДКП…», «Рассчитать платёж» → `/kak-kupit/ipoteka/#raschet`.
- Общее: `Hero` (компактный «Text»: крошки → H1 → лид → оговорка → ◀, D85 п. 2), `SecHead`, `Steps`, `WayProse`, `WayCards`, `offers.ts` (состояние, порядок, строки `<dl>`, участники, даты D83), `offer-texts.ts`; мета и крошки — **core** `meta(t, {path})` / `crumbs(path)` (свой `meta.ts` снят).
- **Сжатие секции расчёта** (D85 п. 3): сводка ≥ 37.5em — 3 колонки ячеек; полосы `.ad-warn` — текст колонкой 13em (s, m) / 22em (l), `padding-block` 8 (строки 75–82 %); CTA расчёта на мобайле — во всю ширину.
- `FamilyCheck` → событие `param` `{name: 'family_check', value: {result}}` (как `param()` convert, 80 §80.14), не `goal`.

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/buy
(cd site && npx vitest run src/lib/mortgage.test.ts src/lib/psk.test.ts src/lib/installment.test.ts src/components/buy)
bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh build buy    # → .builds/buy
bash site/scripts/qa/zone.sh serve buy                                                                   # https://localhost:4406
bash site/scripts/qa/zone.sh dev buy                                                                     # /dev/buy/ на 4306
cd site && node scripts/qa/lh.mjs https://localhost:4406 dist-report/lh/open --form mobile T17 T18:semeynaya-ipoteka T18:rassrochka T19 T20
node scripts/qa/ad-area.mjs --dist /Users/ak/sources/experiments/realty-site/.builds/buy                  # D85 п. 3
bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh accept buy   # сдача
```

Подключение у других зон: `import buyCss from '~/styles/buy/buy.css?url'` и `<link rel="stylesheet" href={buyCss} />` в начале контента; `<Raschet price zhk queue lotId? programs? />` — T07, T08, T08t; `<MortgageSection price level={2} heading="Расчёт ипотеки" prog="family" />` — Г1; `<BuyBlock zhk? />` — B07 (T01 без `zhk`, T03 с `zhk`); `<Offers zhk? limit? />` — B15; `<EscrowSteps hLevel? id? />`. Даты акций — в Base `dates` (`offerDates()`).

## Решения и отклонения (в рамках модулей; ядро не меняют)

1. **Комбо** — не вкладка: «Семейная» сама делит кредит на два договора, если он выше лимита и `combo` есть; `prog=combo` в hash = «Семейная».
2. **Ставка после субсидии без страхования** — `min(y + 4; КС + 3) + 1` (как data `ref.ts`).
3. **«Покажу квартиры до X»** — X = ⌊цена / 10⁵⌋ / 10 (тест: `budget()` от платежа = цене).
4. **Кегли D85 п. 1:** `.ad-psk-calc`, платёж, «Итого» — `--ad-result` 400; прочие узлы с цифрой в результате — 400 ≤ 16 px; CTA — вне `.calc__res` (`.calc__act`).
5. **Части `[ad-disclosure]`:** head — `.ad-head`, поля — `.calc__in`, результат — `.calc__res` (договор — `.calc__k`), body — `.ad-body`.
6. **Заливка ползунков** — `<progress aria-hidden>` (SVG ниже 1Э и inline style запрещены).
7. **Полосы `.ad-warn`** — во всю ширину секции; текст — колонкой 13em / 22em, чтобы строк было 3 (s, m) и 2 (l) при `padding-block` 8: площадь растёт без `min-block-size`. Сводки «Кредит · Взнос · Переплата · Доход · Страховка» нет (70 §70.4.5 её не требует, ревью r1). ≥ 64em программа и дети — в один ряд.
8. **Hero T17–T20 (ревью r1):** компактный «Text» по 20 §20.15 — крошки → H1 → лид → оговорка → ◀, первый блок в 1Э, «солнца» и горизонта в hero нет; ≥ 64em — 7/5: H1 слева, лид и ◀ — у нижней строки H1. ◀ только T17, T18 (20 §20.2.1); T20 — строка статуса D83.
9. **FamilyCheck:** ранние ответы сразу дают результат; автопереход — только после указателя (`detail > 0`, `pointerdown`; для повтора L1 до загрузки — нет `:focus-visible`), с клавиатуры — «Далее». Кнопки — `famActions()` (`family.ts`).
10. **Порог T18 «Квартиры до 18,75 млн ₽»** — та же запись, что в мете T16 core (`formatNumber(familyLimitPrice() / 1e6)`), раньше было «18,7».
11. **H1 hero — кегли шкалы 30 §30.4.2, не `--fs-h1-ui`** (решение ядра запрошено): < 64em `--fs-h1`, H1 ≤ 28 знаков — `--fs-display`, < 390 — шагом ниже (слово ≥ 11 знаков на 320); ≥ 64em `--fs-h2` / `--fs-h1`. С 24 px в 2 строки LCP-узел — лид или абзац первого блока (замер Chrome: H1 16–25 тыс. px² против 22–53). Сейчас LCP = `h1` на 12 страницах × 8 окнах (320–1440). Абзацы первого блока — по 1–2 фразы (ipoteka, semeynaya, eskrou «Что это»), T17 начинает «ДДУ и эскроу» шагами, лид T19 — одна фраза. H2 и H3 — базовые токены (`--fs-h4`, `--fs-lead`).
12. **T20 без `catalog.css`** и T18 `semeynaya-ipoteka` тоже: D76 `[css-set]` его там не разрешает (`TODO(core)`, просьба ниже); заглушка `LotCard` выглядит одинаково.
13. **B13 до content** — номера ответов ссылками на `/faq/#q{n}` (тексты ответов — только у content, FAQPage нет).
14. **«Военная ипотека» (`draft`, P1) убрана из `mortgage-programs.json`** — эталон data `MORTGAGE_REF` её не содержит, тест data `scripts/catalog/calc/programs.test.ts` требует равенства; вернётся с P1 вместе с эталоном.

## Ревью r1 (`docs/reviews/zone-buy-r1-{design,spec,perf}.md`, 42 находки)

✅ — сделано, ⏳ — ждёт ядро (просьба в `core.md`), ↩ — отклонено с аргументом.

| № | Находка | Итог |
| --- | --- | --- |
| 1 | P0 ad-area: высота и 5 % | ✅ в зоне: сводка `.calc__dl` снята, ≥ 64em программа + дети в ряд, head во всю ширину → 1440 ✓ (`semeynaya` 1 041 → 884), 360: `ipoteka` 1 698 → 1 513, `semeynaya` 2 340 → 2 155, полосы 3,7 → 4,1 %. ⏳ пределы/`link`-режим — D ядра |
| 2 | FamilyCheck: нет [Подобрать программу] в not_fit | ✅ `<FamilyCheck zayavka />`; кнопки — `famActions()` (`family.ts`): not_fit — рыночная, [Подобрать программу], «Другие способы»; у «супруг не созаёмщик» первой — [Подобрать программу]; тест `family.test.ts` |
| 3 | `[price-attr]` «до 18,75 млн ₽» | ✅ `<span data-price data-queue="…очереди квартир">` + одна Dz «Г» выдачи вместо Dz по ЖК (покрывает все очереди) |
| 4 | `[offers]` без `data-end` на T20 | ✅ `section[data-ad="offer"][data-end]` |
| 5, 24 | ◀ T20 не переключается после `salesStart`/`end` | ✅ иначе: ◀ на T20 нет по 20 §20.2.1 («на прочих шаблонах ◀ нет»; в §1.2 Б строк T19/T20 нет). Действия — в «Какие квартиры участвуют»: до `salesStart` — [Сообщить о старте продаж] + Secondary-звонок, после — «Продажи открыты» + [Перезвоните мне] Primary (`data-before`/`data-after`); «Другие акции» + [Все акции] — `data-after={end}`; старт уже прошёл на сборке — только «открыты» |
| 6, 23, 41 | 1Э мобайла: пустота, «солнце», LCP держится на 100svh | ✅ компактный hero, «солнца» и линии нет, первый блок в 1Э; LCP = `h1` 96 / 96 (12 страниц × 320–1440, Chrome). Координаты: ◀ на 360 × 640 — 276–373 при эталоне 276 (H1 крупнее 24 px — см. 22) ⏳ |
| 7 | «{bank} — дом аккредитован {date}» | ↩ отклонение: даты аккредитации нет в данных (`QueueLegal`, `mortgage-programs.json`); просьба у data (ревью). Блок — банк, лицензия, роли; строка появится с полем |
| 8 | URL руками | ✅ `url.kakKupit()`, `url.kvartiry()` |
| 9 | Форматы дат | ✅ статус T20 — `dateLong` («… года»); «Редакция 1 от 01.11.2026» — `dateShort(legend().epoch)` ({updatedDate:date}, дата легенды 08b §2.9), литерала нет |
| 10 | Тесты fmt и FamilyCheck | ✅ `fmt.test.ts` (сверка с `formatNumber`, `rub`, `pct`, `pluralForm`), `family.test.ts` (итог, состав кнопок, одна Primary) |
| 11 | Рассрочка: цена ТЗ при очереди ОЯ-2 | ✅ цена примера — «от» очереди по умолчанию (`queuePriceFrom(defaultQueue())`, `installment-terms.ts`) |
| 12 | `?? 15_000_000`, `downMin ?? 30` | ✅ фолбэков нет: нет цены — ошибка сборки; без очереди — секции нет |
| 13, 40 | hash затирает первый ввод; CLS 0,19 | ✅ тронутые поля не трогаем; без ввода на экране — hash на первом `pointerdown`/`keydown`, вне экрана — сразу. Playwright 412: тап 75 % → 74, CLS 0,0000; двойной `#update` убран. ⏳ L1 `up()` при hash — core может включать |
| 14 | Условия кредита словами в лиде лотов | ✅ формула D85 п. 5: «Ставка и лимит зависят от числа детей — посчитайте в калькуляторе выше.» |
| 15 | T19 320 × 568: LCP — лид | ✅ лид T19 — одна фраза (вторая повторяла правило 3), H1 крупнее; LCP = `h1` на 320–1440 |
| 16 | Без JS поля «мертвые» | ✅ `.calc__nojs` «Расчёт работает с JavaScript — ниже пример для значений по умолчанию»; FamilyCheck без JS — вопросы скрыты, строка + [Подобрать программу] |
| 17 | P0 OfferCard на 320 режет чип и Do | ✅ `.offer` — `grid-template-columns: minmax(0, 1fr)`, чип переносится; проверка детей карточек на 320/360 — 0 вылетов |
| 18 | Калькулятор на 320 за рамкой | ✅ `.calc__grid` — `minmax(0, 1fr)`; кнопки расчёта переносят подпись; 0 вылетов |
| 19 | FamilyCheck: клавиатура в 1-ю секунду | ✅ окна времени нет: указатель — `detail > 0` / `pointerdown`, повтор L1 — по отсутствию `:focus-visible`; Playwright: ↓ на вопросе 1 и → на 2 — без перехода |
| 20 | Двойное кольцо фокуса | ✅ карточка способа — сама `<a class="way-card">` (заголовок внутри): кольцо base.css (2 chalk-0 + 3 ink) — у ссылки = у карточки, двойного нет, e2e `keyboard` видит кольцо у фокуса; у ползунка рамку трека сняли (`box-shadow: none`), кольцо — у бегунка |
| 21 | forced-colors | ✅ трек — рамка `CanvasText`, заливка и `.fam__bar .is-on` — `Highlight` (`forced-color-adjust: none`), прочие сегменты — рамкой |
| 22 | Кегли мимо токенов | ✅ литералов нет: H2/H3 — базовые `--fs-h4`/`--fs-lead`; H1 — шкала (`--fs-h1`, `--fs-display`, `--fs-h2`), не `--fs-h1-ui` ⏳ D ядра (иначе LCP-узел — абзац, см. решение 11) |
| 25 | «Страховка в 1- / й мес.» | ✅ снято вместе со сводкой |
| 26 | «5 и более» сиротой | ✅ «5+» с `aria-label` «5 и более», `repeat(5, minmax(0, 1fr))` |
| 27 | ◀ на 320 шире колонки | ✅ < 37.5em ◀ — во всю колонку, подпись переносится |
| 28 | Сетка акций | ✅ 3 карточки на 37.5–64em — первая во всю ширину (кадр | текст); «Условия акции» — `margin-block-start: auto` (на одной линии) |
| — | e2e по сборке зоны (новые спеки main) | ✅ `[fuse]` vl: «Действует до» — вложенными `span` (`data-after` старта → `data-before` конца), не двумя атрибутами на узле; `[print]`: под `[data-ad]` — `.way-print` «Расчёт ипотеки — на странице {url}#raschet» (70 §70.15.5); остальное в `[print]` (видна `.demo-bar`, нет демо-строки печати) — core (есть в ветке core); `[installment]` «эскроу-сч[её]т» — спека main не приводит U+2011 типографа к дефису (в ветке qa-gates уже приводит) |
| 29 | Срок T20 4 раза | ✅ в hero — одна строка статуса (D83: «Акция начнётся … и продлится до …» / «Действует до …» / «Акция завершена …»); полный срок — «Срок» в `<dl>` |
| 30 | T20 без кадра | ✅ `${zhk}-EXT` (`IMG.heroZhk`, lazy) между «Условиями» и участниками |
| 31 | Два Primary (расчёт и бар) | ✅ [Подобрать программу] в расчёте — Secondary (Primary экрана — у бара и шапки); хук core не нужен. Кнопки расчёта — 400: «до 11,7 млн ₽» в части результата не жирнее `.ad-psk-calc` (D85 п. 1, e2e `[ad-disclosure]`) |
| 32 | Пустое T19 без действия | ✅ рядом [Подписаться] → `#zayavka`; «Как получить скидку» — `data-before` последней даты (пусто — скрыт) |
| 33 | Hover | ✅ `.way-card` — поверхность `pine-50` + рамка; `.offer` — рамка + `chalk-50`, кадр `scale 1.03` (no-preference) |
| 34 | Первый блок с `--section-y` | ✅ `.way-first` — `--section-y-lg` (T17–T20) |
| 35 | ≥ 64em: FamilyCheck и пустота под полями | ✅ FamilyCheck на всю колонку; программа + дети в ряд (поля 340 → 252). ↩ `.ad-body` в левую колонку: без `grid-row: span` не собрать, а `gridRowStart ≠ auto` в `[data-ad]` — ошибка `[ad-disclosure]` (mortgage.spec qa-gates); порядок 70 §70.4.2 «результат → body» тоже |
| 36 | `<select>` рассрочки обрезан | ✅ «Ольховый яр · 2-я очередь», «Ввод — II кв. 2027» — подсказкой под полем (`aria-describedby`, меняет остров) |
| 37 | Однообразие шагов | ✅ шаги сделки (T17, ipoteka) — вариант `table` «№ · этап · что происходит» мелким номером; `row` на мобайле — с вертикальной линией горизонта (соединитель EscrowSteps, 30 §30.1) |
| 38 | eskrou без оглавления | ✅ `nav.way-toc` — якоря 9 разделов (≥ 64em — в липкой колонке заголовка); абзацы ≤ 34em |
| 39 | «Это демо» в конце | ✅ плашка под «Редакция …» (`demo` в `ways.ts`) |
| 42 | Запас бюджетов | ✅ `mortgage-calc` 3 413 Б br (≤ 3 482; было 3 388 → 3 471 до правок): цена и программа SSR — в `data-json`, слоты кешируются, один `#update`. HTML T18 `semeynaya` — 20,0 КБ, DOM 754 (перемерить после content/convert) |

## Заглушки (`TODO(<зона>)`)

| Файл                                                      | Ждёт    | Что                                                                                                                                                              |
| --------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/buy/stub/Faq.astro`                           | content | B13 с сигнатурой `components/content/Faq.astro {refs, items, title, id, surface, more}` (в `.wt/content` уже есть) — после merge content страницы импортируют её |
| `components/buy/stub/LeadFinal.astro`                     | convert | B14 с сигнатурой `forms/LeadFinal.astro {form, zhk?, office?, context?, heading?, segments?, surface?}` — после merge convert                                    |
| `pages/kak-kupit/[way].astro`, `pages/akcii/[slug].astro` | core    | `LotCard` без `catalog.css` (D76)                                                                                                                                |

## Просьбы (`.builds/inbox/<зона>.md`, «## от buy: …»)

| Зона    | Что                                                                                                                                                                                                                                                                                                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| core    | (1) L1: заход с `#prog=…` — `up('mortgage-calc')` (ревью r1: можно включать); (2) **D85 / 70 §70.4.6 — высота секции и 5 % на 360/390** (замер r1); (3) **D76 `[css-set]`** — `catalog.css` на T18 `semeynaya-ipoteka` и T20 (LotCard) или стили карточек в `site.css`; (4) по желанию — `href` в `DisclosureLine`; (5) `lint` в main — дубли селекторов core; (6) `[hyphen]` — U+2011 в номерах разрешений; (7) **H1 hero «Text» по шкале 30 §30.4.2 и координаты 20 §20.15** (r1); (8) `@import './buy/steps.css'` в `site.css` — EscrowSteps на T14 |
| qa      | `templates.json`: снять `pending` у T17, T18 `semeynaya-ipoteka`, `rassrochka`, T19, T20; `ad-area` — как мерить худшее состояние до L1 (фокус в `mortgage-calc input`); известные — по решению core                                                                                                                                                                                         |
| catalog | `LotCard compact`/`tile` на T18/T20 без `catalog.css`                                                                                                                                                                                                                                                                                                                                        |
| lot     | `<Raschet>` на T07/T08/T08t + `buy.css` (этап 1)                                                                                                                                                                                                                                                                                                                                             |
| complex | B07 `BuyBlock {zhk?}` и B15 `Offers {zhk?}` готовы — пути ниже, «Входящие»                                                                                                                                                                                                                                                                                                                   |
| content | Г1: `MortgageSection` в конце статьи + `buy.css` (этап 1)                                                                                                                                                                                                                                                                                                                                    |
| convert | `data-ctx` у [Подобрать программу] и FamilyCheck; `data-carry` у «Покажу квартиры до X»                                                                                                                                                                                                                                                                                                      |

### Высота секции и правило 5 % (вопрос к ядру; замер после ревью r1)

`ad-area.mjs --dist .builds/buy` (SSR; hash-состояния комбо гейт пока не видит — остров по intent):

| Страница            | 360                          | 390     | 768 | 1280 | 1440                 |
| ------------------- | ---------------------------- | ------- | --- | ---- | -------------------- |
| `ipoteka`           | **1 513 px > 1 400**, 5 % ✓  | ✓       | ✓   | ✓    | ✓                    |
| `semeynaya-ipoteka` | **2 155 > 1 400, 4,1 %**     | **4,1 %** | ✓ | ✓    | 884 ✓ (комбо — 1 176) |

Сжать дальше можно только обязательное (head + body 70 §70.4.3–70.4.4). Варианты для ядра: пределы ≈ 2 600 / 1 200 и `--ad-warn-fs-s` 28/36; `link`-режим условий < 37.5em; `known` до решения.

## Входящие

- **от complex (B07, B15):** готово. B07 — `src/components/buy/BuyBlock.astro {zhk?: ZhkId}` (без `zhk` — все очереди, T01; с `zhk` — очереди ЖК, T03; H2 и `section` — у страницы; `buy.css` — у страницы). B15 — `src/components/buy/Offers.astro {zhk?: ZhkId; limit?: number}` + даты в Base `dates` (`offerDates(offersOf(zhk, 3), cat.asOf)` из `components/buy/offers.ts`). Заглушку `zhk/stub/BuyBlock.astro` можно заменять импортом.
- **от data (эталоны, программы):** прочитано и сделано — тесты `lib/{mortgage,psk,installment}` импортируют `scripts/catalog/calc/etalons.ts`; штраф после субсидии — поверх; округление — то же.
- **от core (`meta()`/`graph()`):** сделано — T17–T20 зовут `meta(t, { path })` → `<Head {...m} />` (JSON-LD — `graph()` по умолчанию), H1 — `m.h1`, крошки — `crumbs(path)`; `components/buy/meta.ts` удалён.
- **от qa (ad-area, хук ползунка):** прочитано; `calc-slider` — `mortgage-calc input[type="range"]` есть. `ad-area` — красный по высоте, см. выше.
- **от convert:** `family_check` — теперь событие `param` (`{name, value: {result}}`); `data-ctx` у `#zayavka` меняется на вводе; `<Raschet>` у `built` — как описано.
- **от qa-gates:** CTA «Покажу квартиры…» уже вне `.calc__res`; 5 % на 768–1440 теперь проходят; высота — вопрос ядра; `Raschet` у `presale` — без `#rassrochka` (`installmentQueue` даёт `null`).
- **от lot:** `<Raschet>` у `built` (одна ипотека, без вкладок) на 360 — ≈ 1 700 px, короче 1 000 не выйдет: обязательное раскрытие 70 §70.4 и поля — ≈ 1 000 сами по себе; решение — у ядра (D85, вопрос выше).
- **от lot (спайк «T08 реальный», ревью r1):** сводка расчёта снята — `<Raschet>` на 360 короче на ≈ 165 px (5 строк), ≥ 64em поля плотнее; полный текст раскрытия 70 §70.4 — без сокращений. Остальное — решение ядра по длине T08.
- **от content (Г1):** `<MortgageSection price level={2} heading="Расчёт ипотеки" prog="family" />` — сигнатура прежняя; в `data-json` острова теперь цена и программа SSR (ставит сам компонент).
- **от complex (EscrowSteps на T14):** стили `EscrowSteps`/`Steps` (`.escrow__h`, `.way-steps*`, линия горизонта) вынесены в `src/styles/buy/steps.css`; сейчас его тянет `buy.css` через `index.css`, в `site.css` — просьба к core (`@import './buy/steps.css'`). До неё T14 без `buy.css` рисует шаги без стилей.

- accept 2026-11-03 19:12 · `8b6c936` · verify --zone buy: ❌ красный (dist-report/verify.md)
  - красный — только `[lint-styles]`: скрипт падал `EISDIR` на симлинке `src/assets/media` worktree (qa, исправлено в main).

- accept 2026-11-03 21:17 · `7484742` · verify --zone buy: ❌ красный (dist-report/verify.md)
  - красный: `lint` (core, шаг 2 — дальше accept не идёт). Полный прогон `--keep-going`: красные `lint`, `feeds-assert`, `layout` `[hyphen]`, `e2e` redirect-chain — не код buy (просьбы в `core.md`); `ad-area` — buy, ждёт решения ядра по D85. LH mobile эталонов — 100 × 4 (LCP 925–942 мс, узел `h1`).

- accept 2026-11-03 21:35 · `1c8eb95` · verify --zone buy: ❌ красный (dist-report/verify.md)

- accept 2026-11-04 00:11 · `b5f402a` · verify --zone buy: ❌ красный (dist-report/verify.md)
