# Зона buy — фаза 1, этап 1 «Расчёты и калькуляторы» (03.11.2026)

> Ядро — SPEC §3 п. 11, §6.5, §7.3 Г/Ж, D11, D14, D15, D50, D52, D85, D104; модули — 10 §10.17–10.18, 70 §70.4–70.6,
> 80 §80.11, 30 §30.9.3, §30.12, §30.13.3, 40 §40.7.6. Порт — 4406, `astro dev` — 4306. Пути — от `site/`.

## Готовность этапа 1

| Проверка | Итог |
|---|---|
| Эталоны 10 §10.18.5 | ✅ все 20 (кроме P1 № 6 IT): аннуитет, два платежа семейной, комбо, страхование, доход, рассрочка, ПСК 4,500–13,366 и 19,240–19,740, расчётные 12,881 / 19,240, бюджет № 20, проверки ввода |
| `vitest` | ✅ 69 тестов зоны (lib 43, buy 26); весь набор — 589 из 589 (под нагрузкой `plan/scaffold.test.ts` зоны plans иногда падает по таймауту) |
| `astro check` · `[contract]` · `lint-styles` · prettier | ✅ 0 · ✓ · 0 новых (см. qa: падение на симлинке) · ✓ |
| Бюджеты (`budget.mjs`) | ✅ `mortgage-calc` 3,31 КБ br (≤ 3,4, граф с `fmt`) · `installment-calc` 1,91 (≤ 2,5) · `family-check` 1,01 (≤ 1,5) · `buy.css` 1,9 (≤ 5) · T18 HTML 16,4–18,0 КБ, DOM 561–677 |
| Lighthouse mobile | ✅ 100 / 100 / 100 / 100: T18 `semeynaya-ipoteka` (LCP 935 мс, TBT 14, CLS 0), T18 `rassrochka` (945, 0, 0), `/kak-kupit/ipoteka/` (927, 0, 0); LCP-узел — `h1`; load average машины 18–24 |
| Вёрстка | ✅ `overflow.mjs` 320 · 360 · 390 · 768 · 1024 · 1280 · 1440 · 1600 — 0 из 24; `html-validate` — замечаний к разметке зоны нет (каркас core: `tel-non-breaking`, `no-redundant-role`) |
| Глазами | ✅ 360 и 1440: три T18, витрина `/dev/buy/` (Raschet sale/built с вкладками, комбо, без комбо, ошибка, рассрочка по ЖК, FamilyCheck, EscrowSteps, OfferCard) |
| Браузер (Playwright, Chrome) | ✅ FamilyCheck → «Рассчитать платёж» ставит `#prog=family&children=2`, остров калькулятора грузится фокусом; смена программы меняет head/body (по одному `.ad-head`/`.ad-body`); hash пишется; заход с hash применяется; рассрочка меняет лицо и срок по ЖК; консоль пустая |

## Что сделано

- **Данные:** `src/data/mortgage-programs.json` — 10 §10.17 (рынок, семейная, IT и военная `draft`, комбо `family+market` two-contracts, страхование 0,5 % / +1 п. п., кредитор демо-банк, `conditionsUrl: null` → inline).
- **`lib/mortgage.ts`** — `annuity`, `balance`, `pv`, ставки (`marketRateOf`, `familyRateOf`, `rateAfterOf`), `partOf` (договор, второй платёж после 180 мес.), `calcMortgage` (взнос, кредит, 1–2 договора, итог, переплата, доход, страхование, ошибки `min-down · min-loan · max-loan · limit`), `budget` / `budgetMln` (10 §10.18.4). Остаток после субсидии — по точному аннуитету, показ — `Math.round` (так сходятся № 4, 5, 9, 12–14, 17, 19); бюджет — `Math.floor`.
- **`lib/psk.ts`** — `psk(part, n, insPct)` (поток со страховкой от остатка, бисекция 200 итераций, три знака), `pskOfPart`, `pskRange(t, prog)` по сетке 08 §2.3.
- **`lib/installment.ts`** — `addMonths`, `quarterStart`, `maxMonths` (эталоны tz-1 4, tz-2 10, oy-1 10, oy-2 19), `schedule` (Σ = цене, последний — остаток).
- **`components/buy/`:**
  - `programs.ts` — zod-разбор JSON и `market.json` → `mortgageTerms()`, `creditorOf()`, `pskRanges()` (мемо), `familyLimitPrice()` (порог T16, 18 750 000);
  - `disclosure.ts` — `disclosureFor(kind)` (контракт D125), `mortgageDisclosure(prog)` (head `.ad-psk` + `.ad-rates`, body: `.ad-title` → условия → кредитор → дата `programs.asOf` → `.ad-warn` × 2; эталон family 70 §70.4.4 — побуквенно), `installmentDisclosure(queue)` (`.ad-who`, эскроу-банк очереди, дата легенды), `offerDisclosure(promo)`, `formatPsk`, `dateLong`;
  - `calc-view.ts` / `inst-view.ts` — тексты результата одной картой `data-slot` для SSR и островов (CLS 0), `fmt.ts` — числа без typograf; `hash.ts` — `#prog=…&children=…&down=…&term=…` (грамматика = `GRAMMAR`, тест); `installment-terms.ts` — очереди с рассрочкой (`sale`, срок ≥ 3);
  - `MortgageSection.astro` — `section#raschet[data-ad="mortgage"]`: H (без чисел) → head → `<mortgage-calc>` (программа, дети, цена, взнос, срок, страхование → результат `.calc__res`: `.ad-psk-calc` раньше платежа, комбо — по договору + «Итого», ошибки, сводка, пример) → body; раскрытие другой программы — `<template data-slot>`; пропсы `price, fixed, label, programs, prog, children, downPct, termYears, level, heading, budgetLink, zayavka, uid`;
  - `InstallmentSection.astro` — `section#rassrochka|#raschet[data-ad="installment"]`: выбор ЖК (по умолчанию — самый долгий срок), цена, взнос, срок, ежемесячно/ежеквартально → платёж, сводка, пример 70 §70.5;
  - `Raschet.astro` (§7.3 Г) — H2 + `<Tabs>` «Ипотека · Рассрочка» над соседними секциями; `built` — только ипотека + «Условия рассрочки по ДКП — у менеджера» [Перезвоните мне]; подпись примера — «кв. {n}, корп. {k}» / «таунхаус № …»;
  - `FamilyCheck.astro` — 4 вопроса (80 §80.11), результаты 70 §70.4.7 из `<template>`, без JS — все вопросы подряд;
  - `EscrowSteps.astro` (5 шагов, 08 §1.4 [юрист]), `OfferCard.astro` (`section[data-ad="offer"][data-end]`, чип и срок с `data-before/after` D83, Do + Dz, «Условия акции»), `Offers.astro` (B15: ≤ 3 карточки, идут → скоро);
  - `ways.ts` — тексты T18 этапа 1; `islands/{mortgage-calc,installment-calc,family-check}.ts`.
- **Страницы:** `src/pages/kak-kupit/[way].astro` — T18 `ipoteka`, `semeynaya-ipoteka`, `rassrochka` (носители калькуляторов и эталоны LH этапа): hero без чисел (крошки, H1, лид, «Условия на …», ◀ → `#raschet`), тексты 70 §70.14.1, FamilyCheck, расчёт, EscrowSteps у ипотеки.
- **CSS:** `styles/buy/index.css` (калькуляторы, `.ad-*`, FamilyCheck, эскроу, акции), `styles/buy/critical/hero.css` — hero T17/T18 инлайном: из `buy.css` (после hero) H1 менял размер после первой отрисовки (CLS 0,039).
- **Витрина** `src/dev/buy.astro` — `/dev/buy/` (только `astro dev`).

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd /Users/ak/sources/experiments/realty-site/.wt/buy
(cd site && npx vitest run src/lib/mortgage.test.ts src/lib/psk.test.ts src/lib/installment.test.ts src/components/buy)
bash /Users/ak/sources/experiments/realty-site/.builds/slot.sh bash site/scripts/qa/zone.sh build buy   # → .builds/buy
bash site/scripts/qa/zone.sh serve buy                                                                  # https://localhost:4406
bash site/scripts/qa/zone.sh dev buy                                                                    # /dev/buy/ на 4306
cd site && node scripts/qa/lh.mjs https://localhost:4406 dist-report/lh/open --form mobile T18:semeynaya-ipoteka T18:rassrochka /kak-kupit/ipoteka/
node scripts/budget.mjs --dist /Users/ak/sources/experiments/realty-site/.builds/buy
```

Подключение у других зон: `import buyCss from '~/styles/buy/buy.css?url'` и `<link rel="stylesheet" href={buyCss} />` в начале контента страницы; `<Raschet price zhk queue lotId? programs? />` — T07, T08, T08t (lot); `<MortgageSection price level={2} heading="Расчёт ипотеки" prog="family" />` — Г1 в конце статьи (content); `<EscrowSteps />`, `<Offers zhk? />` — T01/T03 B07, B15, T14 (complex).

## Решения и отклонения (в рамках модулей; ядро не меняют)

1. **Комбо** — не отдельная вкладка: «Семейная» сама делит кредит на два договора, если он выше лимита и в программах есть `combo`; без `combo` (или остаток < 300 000) — «Лимит программы — … Увеличьте взнос до …». `prog=combo` в hash = «Семейная»; `data-ctx.calc.program = 'combo'` при двух договорах.
2. **Ставка после субсидии без страхования** — `min(y + 4; КС + 3) + 1` (штраф поверх, как у data `ref.ts`); при КС 14 совпадает с прочтением 70 (9–17 %), расходится только при КС < y − 1.
3. **«Покажу квартиры до X»** — `budget()` от платежа расчёта возвращает его же цену с точностью до округления платежа (тест), поэтому X = ⌊цена / 10⁵⌋ / 10 без формулы в острове (−0,1 КБ); `budget()` с тестом № 20 — для P1 «Мой бюджет» (`pay` в hash).
4. **Кегли (D85 п. 1):** `.ad-psk-calc` и платёж — `--ad-result` 400; подпись «Полная стоимость кредита этого расчёта» — 14/20 400 внутри `.ad-psk-calc` (тире — в `.vh`); все прочие узлы с цифрой в результате — 400 ≤ 16 px; в комбо платёж договора — строкой 16 px, крупно — ПСК и «Итого».
5. **Части для `[ad-disclosure]`:** head — `.ad-head`, поля — `.calc__in`, результат — `.calc__res` (договор — `.calc__k`), body — `.ad-body`; содержимое `<template data-slot>` в DOM не считается.
6. **Заливка ползунков** — `<progress aria-hidden>` под `range` (SVG ниже 1Э запрещён `[svg-inline]`, inline style — `lint-styles`).
7. **Полосы `.ad-warn`** — во всю ширину секции, текст — колонкой 16em (2–4 строки), `padding-block` 4 px (строки ≥ 70 % высоты). Кегль — токены `--ad-warn-fs-*` (сейчас 18 px).
8. **T18 hero:** H1 — гротеск 40→60 px (LCP-узел `h1`), лид 16 px шириной 22em; на мобайле hero — на первый экран, «Условия на …» и ◀ — внизу у линии горизонта (подмена шрифта не двигает кнопку, текст ниже не перебивает LCP).
9. **FamilyCheck:** ранний ответ «Нет» на вопрос 1 и «Да» на 3 сразу дают результат; первый клик, повторённый L1 (`detail 0`, < 1 с после загрузки), тоже автопереходит; цель — событие `goal` `{name: 'family_check', params: {result: fit|not_fit}}`.

## Заглушки и просьбы (`.builds/inbox/<зона>.md`, «## от buy: …»)

| Зона | Что |
|---|---|
| core | (1) L1: заход с `#prog=…` — `up('mortgage-calc')` (сейчас hash применяется при первом вводе в калькулятор); (2) **D85 / 70 §70.4.6 — высота секции недостижима** (см. ниже); (3) по желанию — `href` в `DisclosureLine` для «Правила — на странице акции ↗» |
| data | `familyLimitPrice()` в `lib/catalog/indexes.ts` — из `~/components/buy/programs` (если `mortgagePrograms()` в ветке data уже читает файл — снять дубль); `etalons.ts` — после merge data переведу тесты зоны на общую таблицу |
| qa | `templates.json`: снять `pending` у T18 `semeynaya-ipoteka`, `rassrochka` после сдачи; `lint-styles.mjs` падает `EISDIR` на симлинке `src/assets/media` в worktree; `[contract]` по dist — разрешить hash-якоря `#prog=…` (FamilyCheck) |
| qa-gates | части `[ad-disclosure]` — п. 5; `.ad-psk-calc` содержит подпись 14 px (цифр в ней нет, кроме «Договор 1/2») |
| lot | `<Raschet>` на T07/T08/T08t + `buy.css`; вкладки — `<Tabs>` (`tab-set`) |
| complex | `Offers` (B15) готов; `BuyBlock` (B07) — этап 2, путь `src/components/buy/BuyBlock.astro {zhk?: ZhkId}` |
| content | Г1: `MortgageSection` в конце статьи + `buy.css` |
| convert | `family_check` — событие `goal`; `data-ctx` у [Подобрать программу] (`#zayavka`) и FamilyCheck; `data-carry` у «Покажу квартиры до X» — кто переносит в `?price=` |

### Высота секции и правило 5 % (вопрос к ядру)

Замер (Chrome, полный inline-текст 70 §70.4.4, кегль полос 18 px): T18 `semeynaya-ipoteka` по умолчанию — **2 240 px на 360** (полосы 3,55 / 2,48 %), **1 077 на 1440** (5,19 / 5,19 %); худшее — комбо 25 млн: **2 636 на 360** (3,02 / 2,11 %), **1 393 на 1440** (5,73 / 4,01 %). Предел D85 — ≤ 1 400 / ≤ 900. Только head + body по 70 на 360 занимают ≈ 1 050 px, поля ≈ 450, результат комбо ≈ 650. На десктопе при 24/32 полосы проходят 5 % и в комбо; на мобайле вторая полоса (2–3 строки) не набирает 5 % ни при каком кегле токенов {18, 20, 24}. Нужно решение ядра: поднять пределы (≈ 2 700 / 1 400) и добавить ступень `--ad-warn-fs-s` 28/36 — или `link`-режим условий (`conditionsUrl`) для мобайла.

## Этап 2 (не сделано)

T17 `/kak-kupit/`, остальные T18 (`trade-in`, `eskrou`, `bronirovanie`, `distancionno`), T19 `/akcii/`, T20 `/akcii/{slug}/`; на T18 — `LotCard compact` до X млн + Dz + → T16, B13 FAQ, B14 `LeadForm` (`#zayavka`, `zayavka` у расчёта), `meta()`/`crumbs()` core после merge; `BuyBlock` (B07).

## Входящие

- **от complex (B07, B15):** B15 — `src/components/buy/Offers.astro {zhk?: ZhkId; limit?: number}` (≤ 3, идут → скоро, `offer-grid`, `buy.css`; даты акций — в Base `dates`). B07 — этап 2, `src/components/buy/BuyBlock.astro {zhk?: ZhkId}` (способы без чисел → T18, `EscrowSteps` не у built, «Рассчитать платёж» → `/kak-kupit/ipoteka/#raschet`).
- **от data (эталоны, программы):** прочитано. Штраф после субсидии — поверх (`min(y + 4; КС + 3) + 1`), принято (решение 2, тест при КС 8). Округление — то же (точный аннуитет в `balance()`, бюджет `floor`). `etalons.ts` и `programs.test.ts` в `main` пока нет — тесты зоны держат таблицу 10 §10.18.5 сами; после merge data — общая таблица.
- **от core (`meta()`/`graph()`):** в `main` пока заглушка; тексты T18 — в `ways.ts` по 50 §50.8. После merge core — `meta(t, {path})`, `crumbs(path)` (этап 2).

- accept 2026-11-03 19:12 · `8b6c936` · verify --zone buy: ❌ красный (dist-report/verify.md)
  - красный — только `[lint-styles]`: скрипт падает `EISDIR` на симлинке `src/assets/media` worktree (инфраструктура qa, просьба в `.builds/inbox/qa.md`); тот же линтер с обходом симлинка по коду зоны — 0 нарушений. Остальные гейты verify --zone: check ✓, unit 589/589 ✓, zone-guard ✓, contract ✓; lint — предупреждение «stylelint — нет конфига» (qa).
