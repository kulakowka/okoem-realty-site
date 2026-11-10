# Зона content

> Тексты ЖК и посадочных, FAQ, юр. документы, новости, гайды, страницы компании (SPEC §7.2; модули 50 §50.13, 70, 20 §20.17–20.20).
> Пути — от `site/`. Порт — 4408, `astro dev` — 4308. Владение — `scripts/zones.json` → `content.own`.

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

## Заглушки и TODO (в своих файлах)

- ~~`dict.ts` · `classOf()`, `SERVICE` — `TODO(data)`~~: сняты на этапе 2 — `ZhkView.classSpec`, `ZhkView.ukTariff`, `company.service` data.
- Порог семейной ипотеки `{cap}` — `familyLimitPrice()` data (там `TODO(buy)` — из `mortgage-programs.json`).
- `GuideRaschet.astro` — `TODO(buy)`: блок расчёта Г1 с сигнатурой `MortgageSection` (`section#raschet[data-ad="mortgage"]`, без чисел кредита, Dm `part="body"`).
- `images.ts` — `TODO(core)`: `NEWS_TILE`, `NEWS_LEAD`, `ARTICLE_FRAME`, `articleCover()` (с 768w) — в `IMG` core; `index.css` — `TODO(core)`: метка «ИИ» строки ленты до `aiBadgeSize()` core в `main`.
- `pages/{novosti,zhurnal}/[slug].astro` — `TODO(core)`: подписи крошек раскрывают `{{d}}` сами (подпись `Pub` статьи — сырой `title`).
- Чужие заглушки на моих страницах: `LotCard` (catalog, «Подходящие квартиры»), `LeadForm` (convert, B14 и CTA) — заменятся слиянием зон.
- `storage-registry.ts` — `TODO(convert)`: копия `STORAGE` из `lib/storage.ts` convert (та же сигнатура `{key, area, purpose, ttl, necessary}`); после слияния — реэкспорт `~/lib/storage`.
- `Base.astro` (core) — `data-pd-ver`, `data-ad-ver`, `consentVersion` литералами `@1` (`TODO(content)` у core): значения = `legalRef()`, замена — просьба 1 в `inbox/core.md`.
- `legal.ts` · `ROLE_RU` — `TODO(core)` (просьба data): роль «CRM» обработчика показываем «Система учёта клиентов» ([latin], 168-ФЗ), пока ядро не решит — роль по-русски в данных или «CRM» в списке 70 §70.9.
- `pages/novosti/{index,stranica-[n]}.astro`, `pages/o-kompanii.astro` — `TODO(core)`: импорт партиалов кита `components/ui/kit/{pager,data-table}.css` (inbox core 10.11) — в `main` их ещё нет; до синхронизации core вид `.pager`/`.data-table` даёт `site.css`.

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
11. **H1 документа — название + `.rest` (`summary`):** у длинного документа первый экран — текст; чтобы LCP-узел был `h1` (templates.json, D113), H1 крупный (`--fs-h2`) с подзаголовком, а врезка демо — абзацами 14/20. Видимый H1 целиком — `entry.h1` (JSON-LD `name`), title — «{название}{B}».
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
24. **Таблицы текстов — карточки, когда колонка уже 42rem** (md.ts, `critical/table.css` — инлайн T23a и T28d; `@container`, не `@media`: семь столбцов Г4 не влезают ни в 608 px при зуме 200 %, ни в 621 px колонки 8/12 на 1024): у статей и документов нет областей прокрутки и `tabindex`; поля карточки — столбцами по 9rem; базовые правила таблиц ушли из `site.css` (доля content −63 Б br). Имена в «…» склеиваются и в готовом HTML текстов (`renderWith` → `glueNames`, ссылки-имена не трогает).
25. **Высокое окно T27 (o-proekte, vladelcam):** строка фактов — у нижнего края первого экрана (`margin-block-start: clamp(…, 100svh − 50rem, 14rem)` ≥ 64em, `100svh − 58rem` на 37.5–64em) — абзац первой секции не попадает в 1Э 1920 × 1080 и 768 × 1024 (LCP — `h1 .rest`, D113). На 1440 × 900 и ниже раскладка прежняя.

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
