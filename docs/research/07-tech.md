# 07 — Технологии: стек, архитектура, производительность, тесты

> 01.11.2026, ред. 2 (после ревью R1). Версии — `npm view`, GitHub API. Браузеры — MDN BCD (raw JSON). Firebase и Яндекс — официальные страницы. Пороги LH — `Util.computeLogNormalScore` из lighthouse 13.6.0, калибровка — 73 mobile-отчёта LH «Сажени».
> Замеры — scratchpad (M4 Pro, Node 24.21). База — «Сажень» (`furniture-site`). `{brand}` — бренд, его ещё не выбрали.
> ⚠️ Лимит WebSearch на ход исчерпан: факты ред. 2 проверены чтением первоисточников.

## 1. TL;DR

1. **Astro 7.4.4, без UI-фреймворка:** custom elements + `import()` по намерению. Фильтр: vanilla 0,7 KB br (игрушка; реальный — 5–8), Preact 11 — 5,7, Svelte 5 — 19–20.
2. **Каталог на клиенте:** 1 500 лотов в колоночном JSON — **13,7 KB br**, фильтр < 1 мс.
3. **SSR первой выдачи** (24 лота, `<form method=get>`). JSON — по намерению; заход с `?фильтрами` — сразу, `priority: 'high'`.
4. **Один детерминированный генератор** (seed, `asOf`, Zod) → страницы, JSON, шахматка, SVG-планировки, фиды, sitemap, OG, PDF-образцы документов.
5. **Шахматка — SSR `<table>` по секциям,** ячейка `<a>`, имя от видимого текста, без `role=grid`, 0 JS.
6. **Критические байты mobile ≤ 130 KB** — всё, что закончилось до LCP. В Lantern весь HTML на критическом пути: 10 KB br ≈ +50 мс. HTML T1/T3/T4 ≤ 32 KB br.
7. **INP под гейтом:** 6 сценариев, CPU ×4, ≤ 100 мс. LH navigation INP не видит.
8. **Право (38-ФЗ ст. 28 ч. 7–8):** застройщик + «проектная декларация на наш.дом.рф» в hero ЖК, акциях, футере. ЖК `concept` с ценой роняет сборку. PDF документов — образцы с плашкой и `noindex`.
9. **Медиа:** AVIF q50 + JPEG q75. Шрифты ≤ 2 семейства, без курсива. CSS инлайн ≤ 9 KB br.
10. **Firebase, h2 + br q11.** Проект на **Spark**: 360 MB/сут на весь проект, потом сайты отключаются. До запуска — Blaze + алерт $5 (решает Антон), до этого — видео по клику и гейт трафика.
11. **Диалоги:** `<dialog>` + Invoker (Baseline 12.2025). `closedby` в Safari нет — фолбэк 0,2 KB.
12. **Тесты:** LH по T1–T21 (медиана 3, ≥ 0,995), бюджеты, axe, e2e на Chromium **и WebKit / iPhone 15 Pro**, iOS Simulator руками. `npm run verify`.
13. **Процесс:** `git init` → 8 зон в `git worktree`, merge, `zone-guard`.

## 2. Генератор статики

| | **Astro 7.4.4** | Eleventy 3.1.7 | Hugo 0.169.0 | Next 16.4.3 export | SvelteKit 3.1.1 |
|---|---|---|---|---|---|
| JS по умолчанию | 0 | 0 | 0 | React ≈ 90–110 KB gz | роутер ≈ 25–35 KB |
| Острова | нативно | вручную | `js.Build` | нет | нет |
| Данные | Content Layer + Zod 4 | без схем | Go-шаблоны | сторонние | ручные |
| Картинки | sharp, AVIF, `priority` | плагин | встроенно | при export не работает | `enhanced-img` |
| CSP-хеши | из коробки | нет | нет | nonce в SSR | `kit.csp` |
| Код «Сажени» | ≈ 60 % как есть | 0 | 0 | 0 | 0 |

**Решение — Astro.** Hugo выигрывает секунды, но теряются TS, Zod, CSP-хеши и наработки.

**Сборка.** 2 000 лотов (SVG, `dl`, 6 «похожих», JSON-LD) → 2 001 страница за 1,36 с. Реальный шаблон — 10–30 мс на страницу. Главная цена — картинки: AVIF 768w — 170 мс, 2560w — 713 мс, ≈ 1 500 энкодов → холодная сборка 3–6 мин. `Intl.NumberFormat` и индексы — один раз на модуль, «похожие» — из корзин.

**Ловушки:**
- Astro требует `node >=22.23.4` → `/opt/homebrew/opt/node@24/bin`, `.nvmrc` = 24.
- TS **6.0.3**: `@astrojs/check@0.9.12` принимает `^5 || ^6`, latest — 7.0.2.
- Markdown — Sätteri, remark-плагины не работают. Типограф — `lib/typograf.ts` на сборке.
- `@lhci/cli` 0.15.1 тянет LH 12.6 → свой скрипт на `lighthouse@13.6.0`.
- В `scripts/qa/*.mjs` «Сажени» — абсолютный путь к `furniture-site` → `import.meta.url`.

**Из «Сажени»:**
- как есть — `postbuild` (CSP-хеши, modulepreload, `image:image`, спрайт), `typograf`, `plural`, `phone`, `Img`, `Icon`, `JsonLd`, `DemoBadge`, `CookieBanner`, `consent`, `metrika`, `forms/*`, `qa/{h2,lh,overflow,shot,sheet,h1-lines}`, `glyphs`, `uniqueness`, `encode-video`, `iptc-dist`, конфиги;
- адаптировать — `astro.config`, `format`, `images`, `schema`, `seo`, `Head` (верификация Вебмастера и GSC уже есть), шапка, шторка, `budget`, `seo-assert`, `link-graph`, `lint-content`, `make-og`, `import-media`, `deploy-demo`;
- не брать — `italic-font`, квиз мебели, `@lhci/cli`, `serve`, pa11y.

## 3. Данные каталога

```
CatalogSource (demo | profitbase | xml) → src/data/catalog/*.json (prebuild, в git)
  → lib/catalog: Zod + инварианты + индексы → страницы (ЖК, лоты, планировки, шахматка, посадочные)
  → endpoints: /plans/{layout}.svg|.png · /feeds/*.xml · sitemap-*.xml (без квартир)
  → lots.v1.json (колонки, ?url → /_astro/…<hash>.json, immutable)
```

Тексты ЖК, новости, FAQ, юр. страницы — content collections. Каталог и документы — JSON + Zod.

**Модель** (`types/catalog.ts` — единственный источник статусов):
- `complex`: `salesState: concept | presale | sale | built` (08), `developer` (СЗ, ИНН — нули), `commissioning` → `building` (`readyQuarter`, `yandexHouseId?`) → `section` → `floorPlan`;
- `lot`: `id`, `floor`, `number`, `layout`, `rooms` 0–5, `euro`, `area`, `kitchen`, `finish`, `price`, `priceOld?`, `status: free | reserved | sold | closed` (02), `features` (битмаска), `kind: flat | commercial | parking | storage`;
- `layout` — комнаты-полигоны в мм, стены, проёмы;
- `documents.json` — схема 08 §1.2.

**Генератор** `scripts/catalog/generate.mjs`: mulberry32, `SEED=20261101`, `ASOF=2026-11-01`, `Date.now()` и `Math.random()` запрещены, тест — одинаковый sha256 двух прогонов. Доли и ₽/м² — из `catalog.config.json`. Инварианты: номер уникален в корпусе; этаж ≤ этажности; сумма комнат = `area` ± 1 %; ₽/м² в коридоре класса; `priceOld > price`; у `concept` нет цен.

**Вес JSON** (br q11):

| Лотов | Объекты | Кортежи | Колонки | Колонки, целые |
|---|---|---|---|---|
| 600 | 8,7 KB | 8,2 | 6,3 | **5,9** |
| 1 500 | 20,1 | 19,1 | 14,2 | **13,7** (74 KB raw) |
| 3 000 | 38,4 | 36,5 | 27,2 | **26,5** |

Парсинг ≈ 1–2 мс на CPU ×4.

**Жизненный цикл** (URL — по 06-seo, `/zhk/{zhk}/kvartira/{k}-{n}/`): проданная квартира — 200 «Продана», похожие, canonical на планировку. 301 — только переименования и «ЖК сдан» одной маской, поэтому `firebase.json` от продаж не растёт. Прод v2 — `status.json` (≈ 375 байт, `max-age=60`) + cron.

## 4. Интерактив без потери Lighthouse

### 4.1 Острова
SSR-разметка + `<script>` с `customElements.define`. До `load` — только инлайн-`boot` ≈ 0,5 KB, остальное — `import()` по `pointerdown` / `focusin` / IntersectionObserver. Так JS не попадает в критические байты.

### 4.2 Подбор квартир
1. **SSR:** `fieldset` (комнаты, цена ⇄ платёж, площадь, ЖК, срок, отделка, сортировка), счётчик, 24 карточки, ссылки на посадочные. Без JS форма уходит GET.
2. **Данные** — `fetch` по первому взаимодействию или когда выдача в экране + idle. LH может загрузить JSON внутри трассы: 14 KB и 1–2 мс на метрики не влияют.
3. **Заход с фильтрами** (Директ, «поделиться»): инлайн ≈ 0,2 KB. Есть ключ фильтра в `location.search` → сразу `fetch(src, {priority: 'high'})`, `aria-busy`, `min-block-size` по SSR. Директ ведём на посадочные без `?`.
4. **Логика** — чистые `lib/catalog/{filter,facets,url-state}.ts` с vitest. Нулевые фасеты → `disabled`.
5. **Рендер** — клон `<template>` того же `LotCard`, `[data-slot]` + `textContent`. `innerHTML` с данными запрещён. «Ещё 24» — в `history.state`, не в URL.
6. **URL:** `?zhk=sp&rooms=2,3&price=15.5-30&area=60-&floor=2-12` (имена — 03-ux и 06), `replaceState`. Canonical без параметров. Все query-ключи сайта — в `lib/url-keys.ts`, из него генерируются `robots.txt` и тест. Без префикса пути правило действует на весь сайт, ≤ 500 знаков, регистр учитывается ([справка](https://yandex.ru/support/webmaster/robot-workings/clean-param.html)):
   ```
   Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&ysclid&gclid&_openstat&from&roistat&etext&erid
   Clean-param: zhk&rooms&price&pay&area&floor&finish&korpus&ready&view&terrace&sort&kv&ids
   ```
   Генплан берёт те же `korpus` и `floor` (у 03-ux — `?k=&e=`). Тот же список — в «GET-параметрах» Вебмастера.
7. **A11y:** `aria-live` счётчика, debounce 400 мс, после «Показать» фокус — на заголовок выдачи.
8. **Мобайл:** шторка с липкой «Показать 124 квартиры», чипы активных фильтров.

### 4.3 Шахматка
Вариант 07 фиксируем над 06-seo («из JSON») и 03-ux (`role=grid`): SSR, 0 JS, путь краулера.
- **URL:** `/zhk/{zhk}/shahmatka/` (первый корпус) и `/{korpus}/`. Вкладки корпусов — ссылки.
- **Разметка:** `<table>` на секцию, `<caption>` «Корпус 2, секция 1 · 41 из 96 в продаже», этаж — `<th scope="row">`, ячейка — `<td><a>`. `role=grid` не нужен: APG grid требует roving tabindex и стрелок, то есть JS.
- **Имя ячейки** начинается с видимого текста (WCAG 2.5.3): `<a aria-label="2 · 14,2 млн ₽ — кв. 245, 58,4 м²">2 · 14,2</a>`, бронь — «, бронь». Проданная — `<td class="sold">—</td>`, вне табуляции. Статус — цвет + знак + легенда.
- **Перед таблицами** — ссылка «Пропустить шахматку» → `#posle-shahmatki`.
- **Мобайл:** секция в `overflow-x: auto` + `scroll-snap-type: x proximity`, `th` — `sticky; left: 0`, ячейка ≥ 44 px.
- **DOM:** `td` + `a` на квартиру, `tr` + `th` на этаж. 288 квартир ≈ 576 + 144 + каркас 500 = **1 230**; 400 → 1 460. Больше — секции на своих URL.
- **Фильтр** — тот же `lots.v1.json` по намерению, ключ — из `href`, `data-*` в HTML не нужны. Несовпадающим — `data-dim`.

### 4.4 Планировки, фасад, зум
- `lib/plan/render.ts`: мм → SVG. Целые координаты, стены — один `path`, мебель — слой `<use>`, стили — классы.
- **Цифры площадей — пути глифов** (opentype.js 2.0.0 на сборке, `<symbol>` на цифру + `<use>`). SVG в `<img>` не грузит веб-шрифты, а librsvg в sharp без fontconfig берёт запасной. Так план одинаков инлайн, в `<img>` и в PNG.
- **A11y:** `role="img"` + `aria-labelledby` на `<title>`, под планом — HTML-таблица «Экспликация» (помещение, м²). Это ещё и уникальный текст.
- Инлайн на лоте и планировке, файлом `/plans/{layout}.svg` — в карточках (`loading=lazy`). PNG 1200 px — для YRL и `image:image`.
- Фасад и этаж: рендер + SVG-оверлей `<a><path/></a>`, полигоны — на `/dev/facade/` (только dev).
- Зум: `<dialog>` на весь экран, ×1/×2/×4, нативный pinch (`touch-action: pan-x pan-y pinch-zoom`), ≤ 1,5 KB.

### 4.5 Калькулятор ипотеки
- `lib/mortgage.ts`: аннуитет `M = S·i / (1 − (1 + i)^−n)`, `i = r/12`; переплата; доход при ПДН 50 %. Эталон: 10 млн, 20 лет, 6 % → 71 643 ₽.
- `mortgage.json` — программы с `asOf` и `source`, ставка — правило `{rate, when: {childrenMin?, region?, maxSum?, minDown?}}` (семейная с 01.10.2026 зависит от детей и региона, по СМИ).
- SSR дефолта (CLS 0), `<mortgage-calc>` ≤ 3 KB br, `<output>`, `tabular-nums`.
- **«От X ₽/мес\*»** считается на сборке. В карточке — звёздочка, на список — **один** `<Disclaimer kind="mortgage">`: кредитор, полная стоимость кредита, ставка, взнос, срок, `asOf` (ст. 28 ч. 1, 3, 3.2). −24 блока DOM, −2–3 KB HTML. Текст сверяет 08.

### 4.6 Избранное, сравнение, диалоги
- `localStorage` `{brand}:fav:v1` (≤ 100), `cmp:v1` (≤ 4), try/catch, событие `storage`. `/izbrannoe/`, `/sravnenie/` — `noindex`, share `?ids=`.
- **Invoker Commands:** Chrome 135, Firefox 144, Safari 26.2 — Baseline 12.2025. Для iOS < 26.2 фолбэк ≈ 0,3 KB при `!('command' in HTMLButtonElement.prototype)`: делегированный click по `[commandfor]` диспатчит `command`, затем `showModal()` / `close()`.
- **`closedby="any"` — не Baseline:** Chrome 134, Firefox 141, Safari — только Technology Preview. Фолбэк ≈ 0,2 KB:
  ```js
  if (!('closedBy' in HTMLDialogElement.prototype))
    addEventListener('click', (e) => { const d = e.target;
      if (d instanceof HTMLDialogElement && d.hasAttribute('closedby')) d.close(); });
  ```
  Условие: у `<dialog>` `padding: 0`, контент — во внутренней обёртке. Тогда клик по фону приходит в сам `dialog`.
- Шторки — `@starting-style`, `aria-labelledby`.
- **Навигация — всегда в DOM:** ссылки в `<template>` краулер не видит. В `<template>` — только тяжёлые формы, их наполняет обработчик `command`.

### 4.7 Бюджет JS
Все бюджеты проекта — **только br q11** (у 03-ux — gz, у 05 — gzip; в SPEC не переносить).

| Шаблон | Старт | По намерению |
|---|---|---|
| Каркас (шапка, consent, form-boot, бейдж) | ≤ 6 | — |
| Главная / ЖК | +2 / +3 | ≤ 10 / ≤ 15 |
| Каталог | +5 | ≤ 8 + JSON ≤ 16 |
| Шахматка / лот | +3 | ≤ 4 / ≤ 6 |
| **Максимум** | **≤ 15** | **≤ 30** |

Сторонних скриптов до взаимодействия — 0.

## 5. Карты

| Вариант | LH | Условия | Решение |
|---|---|---|---|
| JS API v3 на загрузке | ❌ сотни KB, cookie, CSP | 195 000 ₽/год = 500 запросов в сутки, сверх — 390 ₽ за 500. «Базовый» — 20 000 ₽/год, без рекламы на 1 домене | запрещено |
| Static API | ✅ | от 180 000 ₽/год (≤ 10 000 в сутки). Бесплатная квота не указана, «100 в сутки» снято | нет |
| **Своя SVG-схема** | ✅ 0 JS | своя графика (OSM — подпись ODbL) | демо и прод |
| Заглушка → iframe `map-widget` по клику | ✅ | `frame-src https://yandex.ru` | прод, опция |

`LocationScheme.astro` — схема из `location.json` (шоссе, ж/д, инфраструктура, км от МКАД). «Маршрут» — `yandex.ru/maps/?rtext=~{lat},{lon}&rtt=auto`, в демо — на город: адреса вымышленные. JS API в проде — только в iframe со своим CSP. Подходит ли «Базовый» коммерческому сайту — уточнить.

## 6. Изображения и видео
- **Пайплайн «Сажени»:** `media/raw` + `manifest.json` → `import-media.mjs`: ≤ 2560 (hero ≤ 3840), кропы по `focus`, `dominant`, IPTC `trainedAlgorithmicMedia`.
- **Форматы:** AVIF q50 (LCP q45) + JPEG q75 одним кандидатом 1440w в `<img src>`. Замер 768w: AVIF 28 KB, JPEG 48, WebP 64 — WebP не нужен.
- **widths:** hero mobile `[640, 768, 1080]` (768 = 412 × 1,75), desktop `[1280, 1600, 1920, 2560]`, карточки `[360, 540, 640, 720, 1080]`.
- **LCP:** eager + `fetchpriority=high` + preload с `imagesrcset`; арт-дирекшн 4:5 / 16:9; ≤ 45 KB mobile (у «Сажени» 8–23), ≤ 150 KB desktop.
- Фиксированные размеры — `densities [1, 2]`; плейсхолдер — класс `.ph-N` (без `data:` и inline `style`).
- **Видео — политика 05-motion:** hero ≥ 64em после первого ввода + 600 мс (после ввода LCP новых кандидатов не пишет), AV1 + H.264, ≤ 1,5 MB, ≤ 3 циклов, кнопка «Пауза». Не при `saveData`, 2g/3g, `reduce`. Мобайл — кадр 4:5.
- **Флаг `PUBLIC_HERO_VIDEO=click|auto`.** На Spark — `click`: кнопка «▶ Видео» вместо автозапуска.

## 7. Шрифты
- ≤ 2 семейства: текстовый VF (wght 300–700) + акцидентный, кириллица и OFL. Смело — одно VF с `opsz` или `wdth`: один preload, −25…35 KB. Решает дизайн.
- `build-fonts.sh`: `varLib.instancer` → `fontTools.subset --flavor=woff2 --no-hinting --desubroutinize`, фичи `kern,calt,tnum,lnum,case,locl`. Набор: Latin, кириллица, ₽ № × − ≤ ≥ ², NBSP, U+202F, U+2011. ≤ 35 KB на файл, ≤ 70 KB на первом экране.
- `swap`, фолбэки с `size-adjust` и override-метриками (`@capsizecss/unpack` 4.0.1), проверка — `qa/h1-lines.mjs`.
- Preload на мобиле — один текстовый файл. Акцидентный в первом экране мобайла попадает в критические байты: у «Сажени» Playfair 34 KB грузился до LCP на `/`.
- **Курсива нет.** У «Сажени» курсив 24 KB стартовал до LCP в 36 из 73 прогонов: 1,55 с вместо 1,35. Гейт `glyphs.mjs`.

## 8. CSS
- Ванильный CSS, `@layer reset, tokens, base, layout, components, utilities`, nesting, container queries, `:has()`, `@starting-style`. lightningcss 1.33, цели — Baseline 2024.
- **Инлайн ≤ 9 KB br** — токены, reset, шапка, hero, сетки первого экрана.
- **`site.css` ≤ 14 KB br** — `<link>` в `<body>` перед первой секцией ниже сгиба. Выигрывает только FCP: в граф LCP Lantern он попадает, если закончился до LCP (`LargestContentfulPaint.getOptimisticGraph`).
- Компонентам ниже сгиба `<style>` запрещён — `styles/sections/*.css`, гейт `lint-styles`.
- **`content-visibility: auto` + `contain-intrinsic-size: auto 800px`** у секций ниже сгиба на T1 и T3: LH не скроллит, style/layout выпадают из трассы. Chrome 85, Firefox 125, Safari 18. Проверка — якорь `#zayavka` и CLS при скролле.
- Контраст токенов ≥ 4,5:1 — `qa/contrast.mjs`.
- **View Transitions:** `@view-transition { navigation: auto }`. Морфу «карточка → лот» нужно уникальное имя, а inline `style` запрещён. Поэтому `pageswap` / `pagereveal` + `el.style.viewTransitionName` через CSSOM (CSP это не блокирует), ≈ 0,3 KB на каталоге и лоте. Не пройдёт спайк — без морфа.

## 9. Безопасность и HTTP

**CSP.** Meta от Astro `security.csp`, `postbuild` оставляет хеши только этой страницы (у «Сажени» было ≈ 90 хешей, 4,6 KB). `default-src 'self'`; `img/font/media-src 'self'`; `worker-src`, `object-src 'none'`; `connect-src` и `form-action` — `'self'` + эндпоинт. Метрика и `frame-src https://yandex.ru` — только при флагах. Заголовком: `frame-ancestors 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests`.

**Trusted Types (смело).** В заголовок — `require-trusted-types-for 'script'; trusted-types 'none'`, пока пуст `PUBLIC_YM_ID`. Механически запрещает `innerHTML` с данными. Chrome 83, Firefox 148, Safari 26. Аудит LH `trusted-types-xss` информационный, но нарушение в консоли роняет BP → спайк §17-25f.

**Заголовки:** HSTS 1 год без preload, nosniff, `strict-origin-when-cross-origin`, `Permissions-Policy` без `browsing-topics` (иначе ошибка в консоли), COOP `same-origin`, XFO `DENY`.

**HTTP/2 и brotli.** На HTTP/1.1 Lantern моделирует отдельные соединения: у «Сажени» на `serve` Perf 99 и LCP 2,18 с, на h2 + br — 100 и 1,50. Firebase отдаёт h2, h3, br q11 (43 534 B против 43 532 локально). `qa/h2.mjs` — единственный сервер для LH и Playwright, заголовки — из `firebase.json`.

**HTML на критическом пути.** В Lantern (`PageDependencyGraph.linkNetworkNodes`) все найденные парсером запросы зависят от узла документа, а он завершается после последнего байта. TCP — с медленным стартом (окно 10 × 1460 B). Итог: LCP-картинка стартует после всего HTML, preload «первым в `<head>`» в лабе почти ничего не даёт. 1,6 Мбит/с → 10 KB br ≈ +50 мс. LCP Lantern = максимум `endTime` всех запросов, закончившихся до LCP, кроме картинок Low/VeryLow.

**Калибровка (73 mobile-отчёта «Сажени»).** Критические байты ≤ 129 KB → LCP ≤ 1,41 с (n = 49); 130–153 KB → до 1,525 с. `/`: HTML 47,5 + шрифты 31,3 + 34,0 + LCP 19,3 = 136,7 KB → 1,50 с при пороге 1,546. LCP растёт ступенями в один RTT (1,35 → 1,50): следующая — 1,65 с, подбалл 0,98.

**Пороги LH 13.6** (буст > 0,9, веса FCP 10, SI 10, LCP 25, TBT 30, CLS 25; 100 — сумма ≥ 0,995):

| | FCP | LCP | SI | TBT | CLS |
|---|---|---|---|---|---|
| Mobile 1,00 / 0,99 до | 1,07 / 1,25 с | 1,55 / 1,79 с | 1,95 / 2,31 с | 65 / 92 мс | 0,039 / 0,052 |
| Desktop 1,00 / 0,99 до | 0,54 / 0,64 с | 0,59 / 0,73 с | 0,74 / 0,88 с | 63 / 82 мс | 0,039 / 0,052 |

Цели: LCP mobile ≤ 1,45 с, desktop ≤ 0,55 с (у «Сажени» 0,32–0,38); TBT ≤ 30 мс; CLS ≤ 0,01; INP ≤ 100 мс.

## 10. Формы без бэкенда
- **Адаптер** `PUBLIC_FORM_PROVIDER`: `stub` (демо, код «K4F2Q7»), `endpoint` (POST JSON → Yandex Cloud Function в РФ → CRM + письмо), `mailto`. Мессенджеры (MAX, Telegram — флагами) — deep link с кодом, без ПДн.
- **CORS:** JSON на чужой домен даёт preflight. Функция отвечает на `OPTIONS`: точный origin, `POST`, `Content-Type`, `Max-Age: 7200` (потолок Chrome). `text/plain` не берём: тип тела остаётся честным.
- **Типы:** `callback`, `viewing`, `lot`, `mortgage`, `tradein`, `commercial`, `parking`, `subscribe`, `brochure`. У ЖК `concept` — только `subscribe`.
- **Payload:** `{form, code, lotId?, complex?, calc?, name?, phone, email?, slot?, page, referrer, utm{first,last}, yclid?, consent{pd, doc, version, ts}, marketing?, hp, fillMs, suspect?}`.
- **Антиспам:** honeypot, `fillMs < 3000` → `suspect`. Прод — SmartCaptcha invisible, rate-limit.
- **152-ФЗ:** отдельный неотмеченный чекбокс → отдельный документ согласия (156-ФЗ, с 01.09.2025); отдельный чекбокс рассылок; версия согласия в заявке; Formspree — только демо.
- UTM и yclid — first/last touch, 30 дней, только в теле заявки. `enhance.ts` — по первому `focusin`.

## 11. Аналитика
Метрика — после «Принять», `load` + idle, только prod с `PUBLIC_YM_ID`, без Вебвизора; отзыв — удалить `_ym*`. Цели без ПДн: `lead_submit`, `phone_click`, `messenger_click`, `viewing_open`, `filter_apply`, `lot_open`, `chess_open`, `plan_zoom`, `fav_add`, `compare_add`, `calc_change`, `print_plan`, `map_open`, `video_play`. Коллтрекинг — с резервом ширины номера.

## 12. Генерация на сборке
- **Sitemap — по 06-seo:** index → `sitemap-{pages,zhk,planirovki,kvartiry,media}.xml`. `kvartiry` — посадочные, не квартиры. `lastmod` — по хешу данных, PNG планировок — `image:image` в `planirovki`.
- **Фиды** `src/pages/feeds/*.xml.ts`: флаги `PUBLIC_FEEDS` и `feeds.ids`, `noindex`, `feeds-assert` (06). В демо строятся, но **не отправляются**.
  - v1 — YRL (только `free`, без `concept`) и YML «Квартиры в ЖК». Обязательные теги YRL: `internal-id`, `type`, `category`, `creation-date`, `location/address`, `deal-status`, `price/value`, `sales-agent/phone`, `area`, `new-flat`, `rooms`, `yandex-building-id`, `yandex-house-id`, `built-year`, `ready-quarter`, `building-state` + `floor`, `image tag="plan"`.
  - ЦИАН, Авито, Домклик — тем же путём после сверки ТТ (06, вопрос 3).
- **Документы 214-ФЗ** — `scripts/docs/make-pdf.mjs` в prebuild, кеш по хешу:
  - HTML-шаблон → Playwright `page.pdf()`, A4, ≤ 150 KB;
  - на каждой странице диагональная плашка «ОБРАЗЕЦ · ДЕМО · документ не существует» (`position: fixed` повторяется при печати);
  - без гербов, печатей, подписей; номера из нулей (08);
  - путь `/files/dokumenty/…`, заголовок `X-Robots-Tag: noindex` (Яндекс его поддерживает);
  - рядом — HTML-сводка (номер, дата, орган, размер); первой — ссылка на корень `наш.дом.рф` без выдуманного ID.
- **OG** (1200×630, ≤ 150 KB) ≈ 250 файлов, лоты берут OG планировки. **PDF лота** — print-CSS + QR-SVG + `window.print()`.
- **JSON-LD** — schema-dts 2.1, цена = видимому тексту. На каталогах — `ItemList` из URL планировок без `Offer`, ≤ 3 KB.
- **IndexNow** (`scripts/indexnow.mjs`, 06) — в `deploy-demo.sh` после смоука, только при `PUBLIC_INDEXING=true`.

## 13. Тесты, гейты, бюджеты

**Реестр** `src/data/templates.json` (шаблон → эталонные URL) питает LH, axe, бюджеты, скриншоты, overflow.

| T | Шаблон | T | Шаблон | T | Шаблон |
|---|---|---|---|---|---|
| 1 | Главная | 8 | Планировка | 15 | Юр. страница |
| 2 | Портфель ЖК | 9 | Ипотека | 16 | `noindex`: избранное, сравнение, 404 — LH без SEO |
| 3 | ЖК | 10 | Ход строительства | 17 | Генплан |
| 4 | Каталог | 11 | Документы | 18 | Ленты новостей и акций |
| 5 | ЖК × тип | 12 | Новость / акция | 19 | Рассрочка, trade-in |
| 6 | Шахматка | 13 | Контакты | 20 | О компании |
| 7 | Лот | 14 | Коммерция | 21 | Паркинг и кладовые |

**Бюджеты** (ошибка CI; HTML — br q11, DOM — 412×823 после `load`, инлайн-CSS ≤ 9 KB везде):

| Шаблон | HTML | DOM | LCP-ресурс mob / desk |
|---|---|---|---|
| T1, T3, T4 | ≤ 32 KB | ≤ 1 400 | ≤ 45 / 150 KB |
| T5 / T6 | ≤ 36 / 40 KB | ≤ 1 400 / 1 500 | H1 или карточка |
| Прочие | ≤ 25 KB | ≤ 1 000 | ≤ 45 / 150 KB |

**Критические байты** — `transferSize` из `network-requests` того же LH-прогона: запросы с `networkEndTime` ≤ `observedLargestContentfulPaint`, без картинок Low/VeryLow. Это граф LCP Lantern, лишних прогонов нет. Mobile ≤ 130 KB, desktop ≤ 300 KB. Ориентир mobile: HTML 32 + `site.css` 14 + шрифт 32 + LCP 45 = 123.

**На все страницы:** `site.css` ≤ 14 KB; шрифты ≤ 70 KB; иконки — `<use href="#i-…">` на один инлайн-спрайт; 0 сторонних запросов; глубина DOM ≤ 32. **Трафик первого визита** (`qa/transfer.mjs`: скролл до футера, сумма `transferSize`): mobile ≤ 0,9 MB, desktop ≤ 1,5 MB без видео.

**INP** — `qa/inp.mjs`: Playwright Chromium 412×823, CDP `setCPUThrottlingRate 4`, web-vitals 6.2.3 `onINP` (attribution) + `long-animation-frame`. LH user flows не берём — им нужен Puppeteer. Сценарии: 1) открыть шторку; 2) «2-комн.»; 3) «Показать 124»; 4) «Ещё 24»; 5) тап по ячейке шахматки; 6) слайдер калькулятора. Порог INP ≤ 100 мс, LoAF ≤ 50 мс, медиана 3. Тяжёлый рендер — после `scheduler.yield()`.

**Правовые гейты** (`lint-content`, по 08):
- `[eisgs]` — T1, T3–T5, T7, T8, T12 и футер у ЖК `presale | sale`: «проектная декларация», ссылка на наш.дом.рф (кириллица или punycode), имя СЗ из данных. Компонент — `<Disclaimer kind="zhk">` из 08. У `built` не действует: продажа по ДКП [юрист].
- `[concept]` — у ЖК `concept` есть `[data-price]`, `LotCard`, `<mortgage-calc>`, «₽/мес» или бронь → сборка падает (ч. 8).
- `[mortgage]` — платёж без дисклеймера списка; `[docs]` — PDF без плашки, > 150 KB или без `noindex`.

**Проверки:**

| Что | Правило |
|---|---|
| Типы, линт | `astro check`, prettier, stylelint 17.16, `lint-styles`, `lint-content` |
| Юнит | vitest 5.0.5: filter, facets, url-state, `url-keys` = robots.txt, mortgage, plan, generate (sha256), feeds, schema |
| HTML, ссылки | html-validate 11.17 по всем; `link-graph` (orphan, глубина ≤ 3); linkinator 8.1 на эталонах |
| SEO | `seo-assert`: canonical, title, description, H1, JSON-LD = видимое. `[sitemap]`: в sitemap ⇔ 200 + self-canonical + без noindex (кроме пагинации новостей). `[clean-param]` = `url-keys.ts`, ≤ 500 знаков. `uniqueness` |
| A11y | `@axe-core/playwright` 4.14: T × 390/1440 + состояния (шторка, диалог, зум) + все URL `sitemap-pages` на 390. Клавиатура: каталог → шахматка → лот → заявка |
| Вёрстка | `qa/overflow` 320/360/390; CLS при скролле до футера ≤ 0,01; `qa/shot` + `qa/sheet` |
| E2E | Playwright 1.64: Chromium 360 / 412 / 1440, **WebKit iPhone 15 Pro** (393×659, DPR 3, touch) и WebKit 1440. Фильтр → URL → reload, заход с `?`, шахматка → лот, избранное, калькулятор, зум, форма, consent (отказ → 0 запросов к `mc.yandex.*`), печать |
| WebKit-нюанс | Playwright WebKit — trunk (UA `Version/27.2`), ближе к Technology Preview. Фолбэки проверяем принудительно: `addInitScript` удаляет `closedBy` и `command` из прототипов |
| iOS руками | Safari в iOS Simulator 18.2 и 26.2 (Xcode 26.2 есть): клавиатура и `visualViewport`, шторки, `100dvh`, sticky в шахматке, `range`, зум, фолбэки |
| Lighthouse | `qa/lh.mjs` (lock): T × mobile/desktop, PR — 1 прогон, final — медиана 3, ≥ 0,995 + критические байты |
| После деплоя | `qa/smoke.mjs`: `curl -sI` (`_astro`, avif, mp4 Range → 206, feeds, PDF `noindex`, 404, `/x` → 301), заголовки = `firebase.json`; живой LH ≤ 2 прогонов на шаблон |

## 14. Репозиторий и команды

```
realty-site/ .gitignore: media/raw node_modules dist* .cache .builds .wt site/public/files
  .wt/<zone>/  — worktree зон
  site/ astro.config.mjs hosting.config.mjs
    scripts/ catalog/ docs/ build-fonts.sh import-media.mjs make-og.mjs firebase-config.mjs deploy-demo.sh
             indexnow.mjs verify.mjs budget.mjs seo-assert.mjs link-graph.mjs lint-*.mjs zone-guard.mjs zones.json
             qa/{h2,lh,inp,transfer,overflow,smoke,shot,sheet}.mjs
    e2e/ catalog chess lot forms consent a11y layout dialogs
    src/ data/{catalog,location}/ documents.json mortgage.json templates.json · content/
         lib/{catalog,plan}/ url-keys.ts mortgage.ts · components/ · styles/ · pages/{plans,feeds}/
```

Скрипты: `catalog`; `prebuild` (плейсхолдеры, `generate --check`, PDF); `build` (astro + IPTC + `firebase-config`); `serve` (`qa/h2.mjs`); `test:{unit,html,seo,budget,e2e,lh,inp}`; `verify`, `verify:quick`; `deploy:preview`, `deploy:demo` — только после «ок» Антона.

`verify.mjs` (стоп на первой ошибке, `--keep-going`): 1) check, lint, unit; 2) сборка `PUBLIC_INDEXING=true` в `dist-audit`; 3) html, seo, budget, legal; 4) `serve`; 5) overflow, e2e (Chromium + WebKit), axe, LH + критические байты, INP, трафик; 6) стоп сервера. Отчёт — `dist-report/verify.{json,md}`. `--quick`: check, unit, build, budget, LH T1/T4/T7 mobile.

## 15. Хостинг Firebase
- Проект `antonkulakov`, сайт `{brand}-demo`, домен `{brand}.demo.antonkulakov.com`. DNS — Squarespace, Антон руками: `CNAME {brand}.demo → {brand}-demo.web.app`. Домен подключается REST API v1beta1 `customDomains` (в CLI команды нет).
- `firebase.json` генерирует `firebase-config.mjs` из `hosting.config.mjs` — один источник для `h2.mjs` и смоука. `trailingSlash: true`, `404.html`, `cleanUrls: false` (при `format: 'directory'` эффекта нет, `true` даёт 301 любым `*.html`; у 06 — `true`, свести). `redirects` — переименования и маски. Лимит числа правил в доке не указан — спайк §17-25k.

| Путь | Заголовки |
|---|---|
| `/_astro/**` | `public, max-age=31536000, immutable` |
| HTML | `public, max-age=0, must-revalidate` |
| `/plans/**`, `/og/**`, `/files/**` | `max-age=86400`; `/og/` и `/files/` — `X-Robots-Tag: noindex` |
| `/feeds/**` | `max-age=3600`, `application/xml; charset=utf-8`, `noindex` |

**⚠️ Spark — факт, а не «проверить».** Проект на Spark, биллинг выключен (память демо-комнаты, 31.10.2026). Лимит 360 MB/сут ([тарифы](https://firebase.google.com/pricing)) или 10 GB/мес ([квоты](https://firebase.google.com/docs/hosting/usage-quotas-pricing)), **общий на проект**: главный сайт, `sazhen-demo` и этот. При превышении — короткий льготный период, потом сайты отключаются до следующего месяца или перехода на Blaze. Mobile ≈ 0,9 MB на визит → ≈ 400 визитов в сутки; desktop с видео ≈ 3 MB → ≈ 120. Ролик на YouTube выберет лимит за часы.

Решение:
1. **До запуска Антон включает Blaze и бюджет-алерт $5** ($0,15/GB, 10 GB ≈ $1,5). Предупреждаем заранее: в отчёте о готовности и в запросе на деплой.
2. До этого — `PUBLIC_HERO_VIDEO=click`, гейт трафика, живой LH ≤ 2 прогонов на шаблон.
3. **Preview-канал** `firebase hosting:channel:deploy rc --expires 7d` (по умолчанию 7 дней, максимум 30): живой LH, смоук, 2 000 правил. Тоже после «ок».

Деплой — `deploy-demo.sh`: build → `firebase deploy --only hosting --project antonkulakov` → smoke → IndexNow. firebase-tools 15.2.1 → 15.34.2. **Прод девелопера** — Yandex Cloud CDN + Object Storage: Firebase отдаёт «Сажень» с европейских POP (`x-served-by: cache-vie…`).

## 16. Параллельная разработка

| Зона | Владеет | Порт |
|---|---|---|
| core | конфиги, `layouts`, `styles`, `components/{layout,seo,ui,consent}`, `lib/{seo,schema,format,images,postbuild,url-keys}` | 4401 |
| data | `scripts/{catalog,docs}`, `data/catalog`, `documents.json`, `lib/{catalog,plan}`, `pages/{plans,feeds}`, `types/catalog.ts` | 4402 |
| catalog | `components/{catalog,chess,plan}`, каталог, шахматка, генплан, лот, планировка, избранное | 4403 |
| complex | страницы ЖК: hero, галерея, `LocationScheme`, стройка, документы, паркинг, коммерция | 4404 |
| buy | ипотека, рассрочка, trade-in, акции, `lib/mortgage` | 4405 |
| content | `content/*`, контентные и юр. страницы, тексты документов | 4406 |
| media | `media/`, `import-media`, OG, иконки, видео | 4407 |
| qa | `scripts/qa`, `e2e`, `*-assert`, `budget`, `verify`, `indexnow`, `templates.json` | 4408 |

**Порядок:**
0. `git init -b main` в `realty-site`, первый коммит `docs/` + каркас `site/`, `.gitignore`.
1. core + data: каркас, контракты, генератор, спайк.
2. Зоны параллельно, каждая в `git worktree add .wt/<zone> -b zone/<zone>`.
3. Интеграция — `git merge --no-ff zone/<zone>` в `main`: core → data → остальные, порт 4410.
4. Ревью.

**Контракты:** `types/catalog.ts`, `url-keys.ts`, `data-{lot,slot,dim,form,goal}`, `--header-h`, `--dock-h`, `#zayavka`, `SIZES`, `<Disclaimer>`. Чужие файлы не правим — просьба в отчёт зоны.

**`zone-guard.mjs <zone>`** сверяет `git diff --name-only main...HEAD` с глобами `zones.json`. Чужой файл — ошибка. Запуск — при сдаче зоны и перед merge.

**Изоляция:** `node_modules` — симлинк, только чтение. Свои `cacheDir` (`ASTRO_CACHE_DIR`, `VITE_CACHE_DIR`), засев `cp -cR` (клон APFS): общий `.astro` в «Сажени» давал гонки. Сборка `--outDir ../.builds/<zone>`, сервер `qa/h2.mjs` на порту зоны. Lighthouse — через lock, 1 прогон на 2–3 URL, медиану делает `qa`. **Сдача зоны:** `astro check` 0, vitest, `zone-guard` чистые, эталоны 100 × 4, CLS 0, overflow 320/360.

## 17. Решения для SPEC

**Стек и данные**
1. Astro 7.4.4 static (`trailingSlash: 'always'`, `format: 'directory'`), Node 24.21, TS 6.0.3, sharp 0.35.5, lightningcss 1.33, schema-dts 2.1, web-vitals 6.2.3, opentype.js 2.0.0. Без UI-фреймворка.
2. Каталог — JSON в git + Zod + инварианты, `CatalogSource`, детерминизм (sha256). Статусы: лот `free | reserved | sold | closed`, ЖК `concept | presale | sale | built`.
3. URL и индексация — по 06: индексируется планировка, квартира — 200 + canonical на планировку, вне sitemap. Проданная — 200 «Продана».

**Интерактив**
4. Клиентский JSON ≤ 16 KB br по намерению; при `?фильтрах` — сразу. SSR 24 карточек, `<template>` + `textContent`.
5. `url-keys.ts` — единственный список query-ключей → две строки Clean-param без префикса, «GET-параметры» Вебмастера, тест.
6. Шахматка — SSR `<table>`, `th scope=row`, `<a>` с именем от видимого текста, «Пропустить шахматку», без `role=grid`, ≤ 1 500 DOM.
7. Планировки — SVG из `lib/plan`, цифры — пути глифов, `role=img` + «Экспликация», PNG для фидов. Растр и нейросеть запрещены.
8. Ипотека — эталонные тесты, `asOf`, SSR дефолта, ≤ 3 KB; в карточках `*` + один дисклеймер.
9. Диалоги — Invoker + фолбэк 0,3 KB, `closedby` + фолбэк 0,2 KB, контент в обёртке. Навигация — в DOM.
10. JS: старт ≤ 15 KB, по намерению ≤ 30, сторонних — 0; до `load` — только инлайн-boot.

**Медиа и CSS**
11. Карта — своя SVG-схема, Яндекс — iframe по клику.
12. AVIF + JPEG, LCP mobile ≤ 45 KB. Видео — по 05, флаг `PUBLIC_HERO_VIDEO` (на Spark — `click`).
13. Шрифты ≤ 2 (или одно VF), preload одного, без курсива. CSS: инлайн ≤ 9, `site.css` ≤ 14, `content-visibility` ниже сгиба, VT, Speculation Rules `prefetch moderate`. Без Service Worker.

**Безопасность, хостинг, формы**
14. CSP meta с хешами + заголовок; Trusted Types — после спайка §17-25f, без Метрики.
15. Firebase, `firebase.json` генерируется; все проверки — на `qa/h2.mjs`. **До запуска — Blaze + алерт $5 (решение Антона).** Preview и деплой — после «ок». Прод — Yandex Cloud CDN.
16. Формы — адаптер, CORS через `OPTIONS`, endpoint в РФ, 152-ФЗ (§10). Метрика — после согласия.

**Право, генерация**
17. Гейты `[eisgs]`, `[concept]`, `[mortgage]`, `[docs]`. ЖК `concept` с ценой роняет сборку.
18. Документы — `documents.json`, PDF-образцы с плашкой ≤ 150 KB, `noindex`, HTML-сводка, наш.дом.рф.
19. Sitemap — 5 файлов по 06, гейт «в sitemap ⇔ 200 + self-canonical». Фиды v1 — YRL + YML, не отправляем. IndexNow — в деплое.

**Тесты и процесс**
20. Реестр T1–T21; LH ≥ 0,995 (медиана 3); критические байты mobile ≤ 130 / desktop ≤ 300 KB; бюджеты §13 только в br; трафик mobile ≤ 0,9 / desktop ≤ 1,5 MB; INP ≤ 100 мс.
21. E2E — Chromium + WebKit с принудительными фолбэками; iOS Simulator 18.2 / 26.2 перед раундом ревью; axe по `sitemap-pages`.
22. Git worktree на зону, merge, `zone-guard`, порты 4401–4410.
23. Env (`astro:env`): `PUBLIC_SITE_ENV`, `PUBLIC_SITE_URL`, `PUBLIC_INDEXING`, `PUBLIC_FORM_PROVIDER` / `_ENDPOINT`, `PUBLIC_YM_ID`, `PUBLIC_YMAPS_KEY`, `PUBLIC_YANDEX_VERIFICATION`, `PUBLIC_GOOGLE_VERIFICATION`, `PUBLIC_HERO_VIDEO`, `PUBLIC_FEEDS`, `PUBLIC_DEMO_AUTHOR_URL`.
24. Без service worker, SPA-роутера, base64-картинок, inline `style`.
25. **Спайк первой недели** (итоги — в журнал SPEC):
    - (a) `site.css` в `<body>` против инлайна: FCP, FOUC, критические байты;
    - (b) preload шрифтов: оба / один / без, 5 прогонов на T1 и T4;
    - (c) DOM, HTML и TBT шахматки на 288 и 400 ячейках;
    - (d) сборка на 1 500 лотах, холодный энкод;
    - (e) Invoker, `closedby`, `@starting-style` в iOS 18.2 / 26.2;
    - (f) заголовки Firebase и Trusted Types через `h2.mjs` — консоль пустая;
    - (g) вес `lots.v1.json` на реальной квартирографии;
    - (h) HTML T1 40 против 30 KB br, 5 прогонов mobile;
    - (i) INP-сценарии каталога;
    - (k) 2 000 redirect-правил и живой LH на preview-канале.

## 18. Открытые вопросы и риски
1. **Spark.** Без Blaze ролик отключит все демо проекта. Решает Антон до запуска.
2. **Ипотека меняется.** Семейная с 01.10.2026 — по единичному источнику; ключевая 14 % (с 23.10.2026). Цифры — в `mortgage.json` с `asOf`.
3. **Запас LCP mobile.** «Сажень» при 136 KB стояла на 1,50 с из 1,546. Богатый дизайн раздувает HTML: у «Сажени» к R3 было 27 ошибок бюджета.
4. **CSS в `<body>`** может дать FOUC — спайк §17-25a, запасной вариант — инлайн всего.
5. **Яндекс Карты в проде:** условия «Базового» и `map-widget` уточнить.
6. **Фолбэки диалогов** Playwright WebKit не ловит — нужен Simulator.
7. **Лимит redirects Firebase** не документирован — спайк §17-25k.
8. **Статусы на статике:** демо — снимок `asOf`, прод — cron + Profitbase API.
9. **Демо-документы** могут принять за настоящие: плашка, `noindex`, нули.
10. **Метрика и коллтрекинг** — новые домены в CSP, конфликт с Trusted Types, риск CLS.
11. **Telegram и WhatsApp** в РФ нестабильны — под флагами, основной канал — MAX и телефон.

## Источники
- npm registry (`npm view`, 01.11.2026); Hugo — github.com/gohugoio/hugo/releases.
- MDN BCD, https://github.com/mdn/browser-compat-data: `html/elements/dialog.json` (`closedby` 134 / 141 / preview), `button.json` (`command` 135 / 144 / 26.2), `api/TrustedTypePolicyFactory.json` (83 / 148 / 26), `css/properties/content-visibility.json` (85 / 125 / 18).
- Firebase: https://firebase.google.com/pricing · https://firebase.google.com/docs/hosting/usage-quotas-pricing · https://firebase.google.com/docs/hosting/full-config · https://firebase.google.com/docs/hosting/manage-hosting-resources
- Яндекс: https://yandex.ru/maps-api/products/js-api · https://yandex.ru/maps-api/products/static-api · https://yandex.ru/support/webmaster/robot-workings/clean-param.html · https://yandex.ru/support/webmaster/controlling-robot/meta-robots.html · https://yandex.ru/support/realty/requirements/requirements-sale-new.html
- 38-ФЗ ст. 28 ч. 7–9: https://www.consultant.ru/document/cons_doc_LAW_58968/0021818db8b93ae5fbd38076074a7182e157186c/
- 156-ФЗ: https://ppt.ru/news/personal-data/oformlyat-soglasie-na-obrabotku-personalnykh-dannykh-nuzhno-budet-po-novomu
- Ставки: https://www.cbr.ru/hd_base/KeyRate/ · https://incrussia.ru/news/semejnaya-ipoteka-s-1-oktyabrya-2026-goda-chto-izmenilos-i-komu-teper-dadut-6/
- LH 13.6 и lantern (в `furniture-site/site/node_modules`): `shared/util.js`, `core/audits/metrics/*.js`, `core/audits/network-requests.js`, `lantern/graph/{PageDependencyGraph,NetworkNode}.js`, `lantern/metrics/LargestContentfulPaint.js`, `lantern/simulation/TCPConnection.js`. Playwright 1.64.1 — дескриптор `iPhone 15 Pro`.
- «Сажень»: `REPORT.md`, `reviews/{build-lighthouse,round-3-perf-a11y,round-1-fixes}.md`, `reviews/lh/mobile/*.json`.
- Соседи: 02 §13, 03-ux §6, 05 §4, 06-seo §3, §9, §11, 08 §1.2, §2.2, §12.
- Замеры: `/private/tmp/claude-501/-Users-ak-sources-experiments/7c1ee457-94c9-4261-9e56-6322fffb2cab/scratchpad/{tech,bench}/`.

## Журнал ревью (раунд 1)

Ревью `docs/reviews/research-07-tech-r1.md`: 8/10, P0 нет. Все P1 приняты, факты перепроверены.

| # | Решение | Где |
|---|---|---|
| P1-1 Spark | ✅ Лимит общий на проект; Blaze + $5 до запуска; флаг видео; гейт трафика; ≤ 2 живых LH | §6, §13, §15 |
| P1-2 `closedby` | ✅ Подтверждено BCD; фолбэк 0,2 KB, обёртка | §4.6 |
| P1-3 sitemap | ✅ Вместо одного `sitemap-plans` — 5 файлов по 06-seo §9; гейт `[sitemap]` | §12, §13 |
| P1-4 шахматка | ✅ Таблица, имя от видимого текста, skip, DOM пересчитан; фильтр из JSON закрывает и пожелание 06 | §4.3 |
| P1-5 Clean-param | ✅ Две строки без префикса. ⚠️ Имена ключей — из 03/06 (`rooms`, `price`), не `k`/`pmin`; + `pay`, `ids`; `page` убран («ещё 24» — в `history.state`) | §4.2 |
| P1-6 HTML | ✅ 130 KB подтверждён калибровкой (≤ 129 KB → LCP ≤ 1,41 с). Гейт — из того же LH JSON. T6 оставлен 40 KB: LCP там — H1 | §9, §13 |
| P1-7 ч. 7 / ч. 8 | ✅ Компонент — `<Disclaimer kind="zhk">` из 08 вместо нового `LegalLine`; статусы по 08 (с `presale`); `built` вне `[eisgs]` [юрист] | §3, §13 |
| P1-8 документы | ✅ PDF — в `/files/**`: одна маска для `noindex` | §12, §15 |
| P1-9 INP | ✅ Playwright + web-vitals, а не LH flows (нужен Puppeteer) | §13 |
| P1-10 git | ✅ Worktree в `.wt/` внутри проекта (в `.gitignore`), не `../.wt` | §16 |
| P1-11 WebKit | ✅ + находка: Playwright WebKit — trunk, фолбэки отключаем принудительно; Simulator 18.2 и 26.2 | §13 |
| P2-1 пороги | ✅ Пересчитаны, исправлены ещё FCP 1,25, LCP 1,79, TBT 92 / 82. Цели: desktop ≤ 0,55, mobile ≤ 1,45 с | §9 |
| P2-2 Карты | ✅ Static от 180 000 ₽, «100/сут» снято; JS — 500 в сутки; «Базовый» уточнить | §5 |
| P2-3…8 | ✅ TL;DR, заход с `?`, морф через CSSOM (опция), навигация вне `<template>`, пути глифов вместо fontconfig, экспликация | §4, §8 |
| P2-9, 10, 12 | ✅ Только br; видео по 05 (≤ 1,5 MB); статусы в `types/catalog.ts` | §3, §4.7, §6 |
| P2-11 ₽/мес | ✅ `*` + один дисклеймер, текст — 08 | §4.5 |
| P2-13 фиды | ⚠️ Частично: v1 — YRL + YML; ЦИАН, Авито, Домклик — после сверки ТТ (06 сам их не сверил). IndexNow — в деплое | §12 |
| P2-14…18 | ✅ T17–T21; axe вместо pa11y; коды верификации; проданные — 200; preview-канал после «ок» | §13, §15 |
| P2-19…22 | ✅ Trusted Types под спайком; `content-visibility` + CLS-проверка; CORS через `OPTIONS` (`text/plain` отклонён: прячет тип тела); прод-CDN в РФ | §8–10, §15 |
| P2-23 VF | ↪ Решает дизайн, техника поддерживает | §7 |

Свои находки: `site.css` в `<body>` остаётся в графе LCP Lantern; LCP растёт ступенями в RTT; `cleanUrls` у 06 конфликтует; спайк (j) из ревью влит в (e).
