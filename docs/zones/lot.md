# Зона lot — фаза 1

> Планировки T06–T07, лот T08/T08t, шахматка T09, генплан-страница T10; `PlanCard`, `<plan-viewer>`, `<chess-grid>` + `#cell-preview`, `<genplan-map>`. Ядро — SPEC §7.2–7.3, D45, D65, D77, D90, D110–D113; модули 20 §20.9–20.12, 30 §30.9.2, §30.13.4, §30.14, 40 §40.7.3. Порт — 4411, `astro dev` — 4311. Пути — от `site/`.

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
node scripts/qa/lh.mjs https://localhost:4411 dist-report/lh/open --form mobile T06 T07   # desktop: --form desktop T07
node scripts/qa/shot.mjs https://localhost:4411 dist-report/shots --widths 360,1440 T06 T07 /zhk/sosnovaya-gryada/planirovki/4k-112m/
node scripts/qa/overflow.mjs https://localhost:4411 /zhk/tihiy-zaton/planirovki/,/zhk/tihiy-zaton/planirovki/3e-72m/ 320,360,390
DEV_PORT=4311 npm run dev                                             # витрина /dev/lot/: PlanCard × 3 состояния × 2 варианта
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

## Заглушки и `TODO`

- `TODO(media)` — `LotPlan.astro`: иконки `maximize-2`, `zoom-in`, `zoom-out`.
- `TODO(content)` — `LotFaq.astro`: вопросы и ответы q3, q20, q22, q23 — из `src/content/faq.yaml`.
- `TODO(complex)` — `LotFinish.astro`: текст секции `finish` из `src/content/zhk/{slug}.md` (B04).
- Чужие заглушки на страницах: `<Raschet>` (buy), `<LeadForm>` (convert), `ZhkCard compact` (complex, B12), `LotCard compact` (catalog, B20 у `soldout`). `meta()`/`graph()` — заглушки core в `main`; боевые (ветка core) — после влития перейти на `meta(t, { path })` и `crumbs(path)`.
- Ссылки T07 → T08 (≤ 24 лота) и → T09 появятся страницами на этапах 2–3.
- `chess-grid`, `genplan-map` — пустые `define` (этап 3).

## Просьбы (написаны в `.builds/inbox/<зона>.md`)

- **core:** (1) порядок `@layer` в инлайн-CSS (п. 1); (2) `boot.ts`: повтор раннего клика — `closest('button, a, label, summary, [tabindex]')`, не `target.click()` по SVG; (3) `SubNav`: `popover="auto"` (html-validate); (4) спрайт-заглушка: `maximize-2`, `zoom-in`, `zoom-out`; (5) контракт `PlanCardProps.priority?` (первая карточка T06: eager + `fetchpriority` + `data-lcp`) — desktop T06 иначе ✗ `[lcp-element]`.
- **qa:** (1) `[contract]` ловит класс `data-table` как атрибут; (2) `lint-styles` `lintAll` падает EISDIR в worktree (симлинк `src/assets/media`); (3) T06 `lcp` — `h1, [data-disclaimer], img[data-lcp]` вместе с п. 5 core; (4) `spike-lib.test.ts` — таймаут под нагрузкой.
- **media:** `maximize-2`, `zoom-in`, `zoom-out` в спрайте 95.
- **content:** `faq.yaml` с id `q{n}` (q3, q20, q22, q23 — T06/T07), чтобы `LotFaq` читал коллекцию.
- **complex:** B04 «Отделка» — источник текста `finish` для T07 (общий компонент или договорённость читать `content/zhk`).

## Входящие

- **data (проекции T06–T10):** взяты `planView.{priceFrom, priceTo, floors, queues, buildings, salesStart}` — цена, этажи, Dz и шахматки T07 теперь из них («одна правда»). `similarPlans()` data не взят (нет добора до 4, таунхаусы смешаны с квартирами) — свои правила в `plans.ts`. `lotView.explication`, `sectionId`, `pos`, `buildingView()` — этап 2–3.
- **core (боевые `meta()`/`graph()`, `crumbs()`):** в `main` их ещё нет (ветка core); страницы зовут `meta(t, ctx)`/`graph(t, ctx)` заглушки, после влития — `meta(t, { path })`, `crumbs(path)`.
- **catalog (`ChessFilter`, `td[data-lot]`, `LotCard compact`):** фильтр шахматки — этап 3; `LotCard compact` стоит в B20 T07 `soldout`; `PlanCard tile` для T05 готов (CSS — в `catalog.css`).
