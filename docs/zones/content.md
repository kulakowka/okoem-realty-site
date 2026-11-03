# Зона content

> Тексты ЖК и посадочных, FAQ, юр. документы, новости, гайды, страницы компании (SPEC §7.2; модули 50 §50.13, 70, 20 §20.17–20.20).
> Пути — от `site/`. Порт — 4408, `astro dev` — 4308. Владение — `scripts/zones.json` → `content.own`.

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

**Объём текстов.** ЖК — 5 файлов × 5 секций (82–119 слов) + 2 своих вопроса: 527–599 рукописных слов на ЖК (≥ 500). Посадочные — 37 текстов по `seo/landings.json` (27 `pages` + 10 `near`): T05/T05t 84–108 слов (≥ 80), T16 172–208 (≥ 150), T15 — 198 (≥ 150). FAQ — 39 ответов в 8 темах.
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
cd site && node scripts/qa/lh.mjs https://localhost:4408 dist-report/lh --form mobile T27:faq
node scripts/qa/shot.mjs https://localhost:4408 dist-report/shots --widths 360,1440 /faq/
node scripts/zone-guard.mjs content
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
- `texts.ts` — чистые сборщики (`buildZhkText`, `renderLanding`, `buildFaq`, `faqGroups`, `faqPageNode`); `content.ts` — то же через `astro:content` для страниц; `fs.ts` — записи с диска для тестов.

**Компоненты:** `Prose.astro` (текст ≤ 66ch, `lead` — первый абзац крупнее), `FaqItem.astro` (`<details>` 30 §30.7.2 + аккордеон M25 через `::details-content`), `Faq.astro` — B13, `TrustBlock.astro` — B18 «Проверьте нас сами» (по просьбе complex).
**Страница** `src/pages/faq.astro` — T27 /faq/: крошки → H1 с `.rest` (LCP-узел — h1, D113: лида нет, иначе LCP — абзац; hero — только критический `.site-hero` core, своя геометрия hero из `site.css` давала CLS 0,011 при позднем CSS) → цифра «39 ответов · 8 тем» антиквой (строка фиксированной высоты — смена шрифта не сдвигает) и темы-чипы (≥ 64em — липкая колонка 3/12) → 8 групп H2 → `<details id="q{n}">` × 39 → «Не нашли ответ?» + [Перезвоните мне] ◇ `callback`, номер, «Написать». Чип темы ведёт на `#q{первый}` (якоря тем вне §7.3 Д нельзя), `scroll-margin` первого вопроса оставляет H2 темы на экране; `:target` — полоса слева. FAQPage — 39 вопросов = видимым.
**CSS** — `src/styles/content/index.css` (префиксы `prose`, `faq`, `about`; слой `components`).
**Витрина** — `src/dev/content.astro`: все тексты ЖК и 37 посадочных с числом слов, B13, B18.

## API для зон

| Кто | Что | Как |
|---|---|---|
| complex (T03) | секции B04, свои вопросы | `zhkText(id)` → `sections.{concept…service}.html`, `faq` → `<Prose>`, `<Faq items>`; FAQPage — `faqPageNode()` или `graph('T03', {faq})` |
| complex (T01, T02) | B13, B18 | `<Faq refs={[…]} surface>`, `<TrustBlock surface>` |
| catalog (T04/T05/T15/T16) | B19, B13 | `landingText({t, zhk, facet})`, `catalogText()` → `{html, lead, body}`; `<Faq refs={[3, 12, 20, 23]}>` |
| buy, convert, lot | B13 | `<Faq refs={[1, 14, 15, 17, 39]}>` (T17) и др. по 20 |

## Заглушки и TODO (в своих файлах)

- `dict.ts` · `classOf()` — `TODO(data)`: `classSpec` и `ukTariff` читаются из `getCatalog().projects`, ждут `ZhkView.classSpec`, `ZhkView.ukTariff`.
- `dict.ts` · `SERVICE` — `TODO(data)`: `company.service.warrantyVisitDays` (3 рабочих дня, 01 §5.9) — константа до поля в `company.ts`.
- Порог семейной ипотеки `{cap}` — `familyLimitPrice()` data (там `TODO(buy)` — из `mortgage-programs.json`).

## Просьбы (`.builds/inbox/`)

- **data:** `ZhkView.classSpec`, `ZhkView.ukTariff`; `company.service.warrantyVisitDays`; исключить `src/content/pages/kvartiry/**` из `legal-tokens.test.ts` (словарь посадочной проверяет `content.test.ts`).
- **complex:** пути B13/B18, API текстов T03; B16 — этап 2.
- **catalog:** тексты B19 — через `landingText()`, не из frontmatter; Dz у лида `pod-semeynuyu-ipoteku`; B13 по 20 §20.8.1.
- **core:** FAQPage /faq/ сейчас — `faqPageNode()` поверх `graph()`, после слияния — `meta('T27', {entry})` и `graph('T27', {faq})`; `lib/render-content.ts` не нужен.
- **qa:** `lint-styles.mjs` падает в worktree на симлинке `src/assets/media` (EISDIR); T27:faq — снять `pending`.

## Входящие

- **complex → B13, B16, B18:** B13 — `src/components/content/Faq.astro` (`refs`, `surface`, плюс `items`, `title`, `id`, `more`); B18 — `src/components/content/TrustBlock.astro`; B16 «Новости» — этап 2 (`NewsBlock {surface?, zhk?}`), пока ваша заглушка.
- **data → legalTokens():** имена `company.*`, `facts.*` в моих текстах выровнены под ваш словарь (`company.sales.bookingHours`, `company.warranty.finishYears`, `company.warranty.lawMin.N`, `company.legal.address`, `company.bank.name`, `facts.keys.onTime`); формы `{n|…}` и `:lc` — синтаксис конвейера content, ваш `TOKEN_RE` их не трогает. Конфликт — `lots.*`/`zhk.*` в `pages/kvartiry/**`, просьба выше.
- **core → meta()/graph() из frontmatter:** принято; `/faq/` переведу на `meta('T27', {path, entry})` и `graph('T27', {path, faq})` после слияния core (в ветке зоны `graph()` — заглушка). Новости и статьи — по вашей читалке, этап 2.
- **catalog → B19:** формат D94 п. 3 соблюдён, но читать — через `landingText()` (токены и ссылки-ключи раскрывает конвейер); B13 — `Faq.astro`.
- **lot → B13 на T06, T07:** `<Faq refs={[20, 22, 23]} />` и `<Faq refs={[3, 22, 23]} />` — ответ в `.builds/inbox/lot.md`, `LotFaq.astro` можно удалить.
- **buy → блок расчёта в Г1:** принято на этап 2 (гайды): `<MortgageSection price level={2} heading="Расчёт ипотеки" prog="family" />` в конце статьи + `buy.css`, в тексте — правила без чисел (70 §70.4.9).

## Решения и отклонения

1. **Свой Markdown-рендер вместо Sätteri** для тел и строк коллекций: одна функция и в сборке, и в тестах — слова, уникальность и `[kw-stuff]` считаются по тому HTML, что уходит на страницу; токены подставляются в HTML (цена — `[data-price]`).
2. **Числа в текстах — только токены** (тест: в исходниках ЖК и подборок нет цифр, кроме «N-комнатн…», «евро-N» и условия программы «до 7 лет»); USP легенды — `{zhk.usp.N}` целиком. Числа «Класса в цифрах», минуты до МКАД и тариф УК в секции не повторяю — их рядом рисует complex.
3. **Без цен, счётчиков «в продаже», акций и дат старта** в рукописных текстах: иначе блоку нужен Dz ([legal-zhk]), а дата устаревает без предохранителя D83. Исключение — порог `{cap}` в лиде семейной подборки по 20 §20.8.1.
4. **H1 /faq/ с подзаголовком `.rest`** вместо лида — LCP-узел должен быть h1 (templates.json, D113), а абзац лида на mobile крупнее `.main`.
5. **`/taunhausy/`** — текст `pages/kvartiry/taunhausy.md` (ключ — facet, как `url.facet('taunhausy')`); **T05t** — `landings.taunhausy` в `zhk/sosnovaya-gryada.md`.
