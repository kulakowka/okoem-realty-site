# Зона qa-gates — фаза 1: SEO-, фид- и юр.-гейты

> Гейты SPEC §6.3–6.5 по `dist`. Этап 1 — `seo-assert`, `link-graph`, `uniqueness`, `feeds-assert`, `seo-lock` (+ `[url-lock]`), образец `seo/fixtures/yml-sample.xml`, `e2e/seo/**`. Этап 2 — `lint-ads`, `lint-content`, `qa/{iptc,pdf,storage}-check`, `e2e/legal/**`. Ядро — SPEC §6.3–6.5, §7.2; модули — `50-seo.md` §50.3–§50.14, `70-legal.md` §70.3–§70.15 (D7, D11, D33, D37, D60, D62, D79–D86, D89, D90, D92–D94, D101, D105, D106). Пути — от `site/`. Порт зоны — 4412, `astro dev` — 4312.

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
