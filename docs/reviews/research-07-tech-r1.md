# Ревью 07-tech, раунд 1

> Ревьюер: perf-инженер. Дата: 01.11.2026. Объект: `docs/research/07-tech.md`.
> Как проверял: `npm view` (26 пакетов), GitHub API (Hugo), MDN browser-compat-data (`dialog.json`, `button.json`), официальные страницы Firebase и Яндекс Карт (WebFetch), ЦБ РФ, исходники Lighthouse 13.6 и Lantern в `furniture-site/site/node_modules`. Пересобрал Svelte-бенчмарк автора. Сравнил с 03-ux, 04-design, 05-motion-media, 06-seo, 08-legal и памятью о хостинге демо-комнаты.
> ⚠️ Лимит WebSearch на этот ход исчерпан (200 запросов на всех агентов), поэтому всё проверено прямым чтением первоисточников. Что не удалось проверить, помечено.

## Оценка: 8 / 10

Сильный отчёт. Версии точные, замеры свои, уроки «Сажени» учтены: h2 + br, курсив в цепочке LCP, CSP по странице, бюджеты с первого дня. Фактических ошибок, которые ломают проект, нет (P0 — 0).

Главные минусы:
- одна фактическая ошибка: `closedby` не Baseline;
- устаревший статус хостинга: демо на Spark;
- три противоречия с SEO-отчётом: sitemap лотов, шахматка, Clean-param;
- нет правовых гейтов 214-ФЗ / 38-ФЗ ч. 7 и решения для раздела «Документы»;
- нет гейта INP;
- бюджет HTML на главной без запаса по модели Lantern.

---

## 1. Проверка фактов

| # | Утверждение отчёта | Статус | Источник / как проверено |
|---|---|---|---|
| 1 | Astro 7.4.4 latest (28–29.10.2026), `node >=22.23.4` | ✅ | `npm view astro version engines` |
| 2 | TS 7.0.2 latest, `@astrojs/check@0.9.12` принимает `^5 \|\| ^6` | ✅ | `npm view @astrojs/check peerDependencies` → `^5.0.0 \|\| ^6.0.0` |
| 3 | Lighthouse 13.6.0, `@lhci/cli` 0.15.1 тянет LH 12.6 | ✅ | `npm view @lhci/cli dependencies.lighthouse` → 12.6.1 |
| 4 | Eleventy 3.1.7, Next 16.4.3, SvelteKit 3.1.1, Svelte 5.57.3, Preact 11.1.1, sharp 0.35.5, lightningcss 1.33.0, schema-dts 2.1.0, firebase-tools 15.34.2, vitest 5.0.5, Playwright 1.64.1, html-validate 11.17, linkinator 8.1, axe-playwright 4.14, pa11y-ci 5.0, stylelint 17.16, typograf 7.8, capsize unpack 4.0.1, qrcode 1.5.4 | ✅ | `npm view` |
| 5 | Hugo 0.169.0 | ✅ | GitHub API: v0.169.0, 27.10.2026 |
| 6 | Svelte-остров 20,5 KB br | ✅ ≈ | Пересобрал как чистый ESM с `conditions=browser,production`: 57 KB raw, **19,3 KB br**. Вывод тот же. Оговорка: «vanilla 0,7 KB» — это игрушечный фильтр (460 B логики). Реальный каталог будет 5–8 KB br. |
| 7 | **«Invoker / `closedby` — Baseline с 12.2025»** | ❌ **частично неверно** | MDN BCD: `command`/`commandfor` — Chrome 135, Firefox 144, Safari 26.2 ✅. **`closedby` — Chrome 134, Firefox 141, Safari: только `preview`** (Technology Preview). На iOS light-dismiss через `closedby` не работает. 03-ux §риски это знает, 07 — нет. |
| 8 | Firebase Spark — 360 MB/сут | ✅, но статус проекта устарел | [firebase.google.com/pricing](https://firebase.google.com/pricing): «No-cost up to 360 MB/day», Blaze — $0,15/GB. [usage-quotas-pricing](https://firebase.google.com/docs/hosting/usage-quotas-pricing): при превышении после короткого льготного периода **«your sites will be disabled»**. По памяти демо-комнаты (31.10.2026) проект `antonkulakov` **на Spark, биллинг выключен**. Это не «проверить», а известный факт. |
| 9 | JS API Карт — от 195 000 ₽/год | ✅ | [yandex.ru/maps-api/products/js-api](https://yandex.ru/maps-api/products/js-api): 195 000 ₽/год = **500 запросов в сутки**, сверх лимита — 390 ₽ за 500. Там же новый тариф «Базовый» — 20 000 ₽/год за отключение рекламы на одном домене. Отчёт его не упоминает, для прода стоит уточнить. |
| 10 | Static API — 100 запросов в сутки бесплатно | ⚠️ не подтверждено | [products/static-api](https://yandex.ru/maps-api/products/static-api): платно от 180 000 ₽/год (≤ 10 000 в сутки), бесплатной квоты на странице нет. `yandex.ru/legal/maps_api/` ответил 429, пункты 1.1 / 4.1.1 / 5.1.6 / 6.3.1 не проверены. На решение не влияет: Static API отвергнут. |
| 11 | Ключевая ставка 14 % на 23.10.2026 | ✅ | [cbr.ru/hd_base/KeyRate](https://www.cbr.ru/hd_base/KeyRate/): 14,00 % с 23.10 по 30.10.2026 |
| 12 | 156-ФЗ: отдельное согласие на ПДн с 01.09.2025 | ✅ | [ppt.ru](https://ppt.ru/news/personal-data/oformlyat-soglasie-na-obrabotku-personalnykh-dannykh-nuzhno-budet-po-novomu): ФЗ от 24.06.2025 № 156-ФЗ, «самостоятельным документом, отдельно от иной информации» |
| 13 | Обязательные теги YRL новостроек | ✅ | [yandex.ru/support/realty/…sale-new](https://yandex.ru/support/realty/requirements/requirements-sale-new.html): список совпадает. `floor` обязателен только агентствам, `built-year` — для сданных < 5 лет назад или будущих. |
| 14 | Веса LH: FCP 10, SI 10, LCP 25, TBT 30, CLS 25; Lantern 150 мс / 1,6 Мбит/с / CPU ×4 | ✅ | `lighthouse/core/config/default-config.js` строки 419–423 |
| 15 | Пороги «1,00 / 0,99» в таблице §9 | ⚠️ мелкие расхождения | Посчитал `Audit.computeLogNormalScore` из LH 13.6. Mobile SI — **1,95 / 2,31 с** (в отчёте 1,97 / 2,33). Desktop LCP — **0,59 / 0,73 с** (в отчёте 0,60 / 0,74). Цель «desktop LCP ≤ 0,6 с» лежит ровно на границе. |
| 16 | Аннуитет: 10 млн, 20 лет, 6 % → 71 643 ₽ | ✅ | 50 000 / (1 − 1,005⁻²⁴⁰) = 71 643 |
| 17 | Порядок ответа Firebase: `/__/*` → redirects → static → rewrites → 404 | ✅ | [full-config](https://firebase.google.com/docs/hosting/full-config). Лимит числа redirects в доке **не указан** — проверить на практике. |

---

## 2. Замечания

### P1 — важно исправить

**P1-1. Демо на Spark: при запуске видео на YouTube сайт выключится.**
По памяти проекта, `antonkulakov` на Spark с выключенным биллингом. Лимит — 360 MB/сут, после превышения сайт отключается. Прикинем трафик за первый визит:
- desktop: HTML 40 + CSS 23 + шрифты 70 + hero 150 + ленивые картинки ≈ 600 KB + видео 2 MB ≈ **2,9 MB** → ≈ 120 визитов в сутки;
- mobile: ≈ 0,9 MB → ≈ 400 визитов.

Speculation Rules `moderate`, OG-превью в мессенджерах и прогоны LH и смоука по живому сайту тоже расходуют квоту.

Исправление:
1. В SPEC: «до запуска — Антон включает Blaze и бюджет-алерт $5». 10 GB стоят ≈ $1,5. Это решение Антона.
2. До решения — флаг `PUBLIC_HERO_VIDEO=click|auto` (на Spark — `click`) и бюджет трафика первого визита: mobile ≤ 0,9 MB, desktop ≤ 1,5 MB без видео. Гейт — Playwright, сумма `transferSize` после скролла до футера.
3. По живому сайту — не больше 2 LH-прогонов на шаблон за деплой.
4. Proactive-предупреждение Антону — по правилу из памяти.

**P1-2. `closedby` не Baseline: на iPhone шторки не закрываются тапом по фону.**
Safari поддерживает `closedby` только в Technology Preview (MDN BCD). Премиальная аудитория в Москве — во многом iPhone.

Исправление: фолбэк светлого закрытия ≈ 0,2 KB:
```js
if (!('closedBy' in HTMLDialogElement.prototype)) {
  dlg.addEventListener('click', (e) => e.target === dlg && dlg.close());
}
```
Это работает, если контент диалога лежит в обёртке, а не прямо в `<dialog>`. Ещё нужно:
- поправить §4.6, §17-18, §18-7: «Invoker — Baseline 12.2025; `closedby` — Chrome/Firefox, в Safari фолбэк»;
- добавить e2e на WebKit (см. P1-11).

**P1-3. Противоречие с SEO: `sitemap-lots.xml` против canonical лота на планировку.**
06-seo §430: квартира отдаёт 200, canonical ведёт на планировку, в sitemap её нет. 07 §3 и §12 строит `sitemap-lots.xml` (index → pages, lots, images). В sitemap окажутся неканонические URL: в GSC это «Duplicate, submitted URL not selected as canonical», в Яндексе — лишний обход.

Исправление:
- `sitemap-plans.xml` вместо `sitemap-lots.xml`;
- гейт `seo-assert`: URL в sitemap ⇔ 200 + self-canonical + без noindex;
- §17-50 закрыть ссылкой на решение SEO.

**P1-4. Шахматка: три отчёта — три решения.**
- 07: SSR по корпусу на своём URL, путь краулера `/ → ЖК → корпус → лот`.
- 06-seo §126: «шахматка подгружается из JSON», путь робота — таблица на планировке.
- 03-ux §14: `role=grid`. Это паттерн APG с навигацией стрелками, то есть JS и roving tabindex.

Ещё одна проблема: `aria-label` «Кв. 245, 2-комн., …» не содержит видимый текст ячейки «2 · 14,2». Это нарушение WCAG 2.5.3 Label in Name.

Исправление:
- Оставить вариант 07 (SSR, 0 JS, crawl-путь), в SPEC зафиксировать его над 06 и 03.
- Разметка: `<table>` по секции, `<th scope="row">` — этаж, ячейка `<a>`. `role=grid` не нужен.
- Доступное имя начинается с видимого текста: `aria-label="2 · 14,2 млн ₽ — кв. 245, 2-комн., 58,4 м², свободна"`.
- Перед таблицей — ссылка «Пропустить шахматку», чтобы клавиатура не проходила 288 табов.
- DOM пересчитать: элементы считаются по `a` + `span` ≈ 2–3 на ячейку.

**P1-5. Clean-param: неполный список и узкий путь.**
В 07 §4.2 одна строка `… /kvartiry/` с параметром `page`, и есть проблемы:
- каталоги ЖК живут на `/zhk/{zhk}/kvartiry/` (06-seo §76), их префикс `/kvartiry/` не покрывает;
- нет `ysclid` — его Яндекс сам дописывает к переходам из своих сервисов. Нет `gclid`, `erid`, `_openstat`, `from`, `roistat`, `etext`;
- `page` не существует: индексируемой пагинации нет, по решению 06.

Исправление — взять вариант 06-seo §350, две строки без префикса (правило действует на весь сайт):
```
Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&ysclid&gclid&_openstat&from&roistat&etext&erid
Clean-param: k&pmin&pmax&amin&amax&zk&fl&fin&s&kv
```
Каждая строка ≤ 500 знаков. Те же параметры — в «GET-параметрах» Вебмастера. Гейт: `seo-assert` сверяет ключи `url-state.ts` со строкой Clean-param.

**P1-6. HTML главной без запаса: в Lantern HTML целиком лежит на критическом пути.**
В LH 13.6 запросы, найденные парсером, зависят от узла документа: `PageDependencyGraph.linkNetworkNodes` в trace_engine/lantern. Узел документа завершается только после загрузки всего HTML. TCP моделируется с медленным стартом (`INITIAL_CONGESTION_WINDOW = 10`, сегмент 1460 B). Поэтому в симуляции LCP-картинка стартует только после последнего байта HTML, и preload «первым в head» в лабе почти ничего не даёт.

При 1,6 Мбит/с каждые 10 KB br ≈ +50 мс к FCP и LCP. У «Сажени» главная весила 43,5 KB br, LCP — 1,50 с при пороге 1,546 с: запас 46 мс. Бюджет 07 «T1/T3 ≤ 40 KB br» повторяет ту же ситуацию при более богатом дизайне.

Исправление — новый гейт «критические байты (mobile)»: `HTML br + render-blocking CSS + preload-шрифты + LCP-ресурс ≤ 130 KB`. Бюджеты:
- T1/T3/T4 — HTML ≤ 32 KB br;
- JSON-LD на каталогах — `ItemList` из URL, без 24 полных `Offer`, ≤ 3 KB;
- SVG-иконки — только спрайтом `<use>`, без инлайна.

Проверить в спайке 52 (новый пункт h): 40 KB против 30 KB br на T1, 5 прогонов.

**P1-7. Нет правовых гейтов рекламы новостроек (38-ФЗ ст. 28 ч. 7 и ч. 8).**
08-legal §103: в рекламе ЖК обязательны застройщик и «проектная декларация на наш.дом.рф». Голый адрес без этих слов — нарушение. Ч. 8: без РНС рекламы продаж нет, отсюда статус `concept` (08 §106). В 07 `lint-content` проверяет только ипотечный дисклеймер.

Исправление:
- компонент `<LegalLine kind="eisgs" complex>` в hero ЖК, на акциях и в футере;
- гейт: на T1, T3–T5, T12 и в футере есть «проектная декларация» + ссылка на `наш.дом.рф` + застройщик;
- в модели `complex.salesState: concept | sales | built`. Для `concept` сборка падает, если на странице есть цена, лоты, калькулятор или «от X ₽/мес».

**P1-8. Раздел «Документы» (214-ФЗ) не решён технически, а поддельные «разрешения» проиндексируются.**
В 07 документы — это «content collections», а в 08-legal §468 — `documents.json` с PDF-заглушками. Демо индексируется (так хочет Антон), поэтому правдоподобный PDF «Разрешение на строительство № 50-…» попадёт в Яндекс как настоящий документ вымышленной компании.

Исправление:
- `src/data/documents.json` + Zod;
- PDF-заглушки генерируются на сборке через Playwright `page.pdf()` из HTML-шаблона;
- на каждой странице PDF диагональная плашка «ОБРАЗЕЦ · ДЕМО · документ не существует», размер ≤ 150 KB;
- `firebase.json`: `/dokumenty/**/*.pdf` → `X-Robots-Tag: noindex`, `Cache-Control: max-age=86400`;
- рядом HTML-сводка (номер, дата, орган) — для доступности, по 08 §70;
- ссылка на ЕИСЖС — на корень `наш.дом.рф`, без выдуманного ID объекта;
- владелец — зона `content`, генератор — зона `data`.

**P1-9. INP не измеряется.**
Lighthouse в режиме navigation не видит INP. Каталог с фильтрами, шторки, шахматка и калькулятор — ровно те места, где INP деградирует. В 07 есть только оценка «перерисовка ≈ 3–5 мс».

Исправление: `qa/inp.mjs` на Lighthouse user flows (`startFlow` → `startTimespan`) или Playwright + `web-vitals/attribution`, CPU ×4, 412×823. Сценарии:
1. открыть шторку фильтров;
2. отметить «2-комн.»;
3. «Показать 124»;
4. «Показать ещё 24»;
5. тап по ячейке шахматки;
6. сдвиг слайдера суммы в калькуляторе.

Порог: INP ≤ 100 мс, long task ≤ 50 мс. Гейт — в `verify`.

**P1-10. Git нет, а 8 параллельных зон через `rsync`.**
`realty-site` сейчас не git-репозиторий, отчёт пишет «git worktree (если сделан git init)». Синхронизация через `rsync --delete` с 8 копиями — прямой путь к потере чужих правок при интеграции.

Исправление:
- шаг 0 — `git init`, у каждой зоны свой `git worktree add ../.wt/<zone> -b zone/<zone>`, интеграция — merge;
- `scripts/zone-guard.mjs`: `git diff --name-only main...` сверяется с картой владения §16, чужой файл → ошибка;
- `media/raw` — в `.gitignore`.

**P1-11. Нет WebKit/iOS в e2e.**
В матрице Playwright 360/390/1440/Pixel 7 только Chromium. Спайк 52e «в iOS 18/26» не говорит, чем проверять. Под угрозой `closedby`, клавиатура и `visualViewport` (бар прячется по 03-ux), `@starting-style`, `100dvh`, sticky внутри скролла шахматки, `<input type=range>`.

Исправление:
- Playwright-проекты `webkit` + `devices['iPhone 15 Pro']` (393×852) для всех e2e;
- ручной прогон спайка 52e в Safari iOS Simulator (Xcode есть на машине): форма с клавиатурой, шторка, зум планировки.

### P2 — улучшения

1. **Таблица порогов §9:** mobile SI 1,95 / 2,31 с, desktop LCP 0,59 / 0,73 с. Цель desktop LCP — **≤ 0,55 с**.
2. **Static API «100 в сутки»** — убрать или пометить «не подтверждено». В §5 и §18-5 добавить: JS API 195 000 ₽/год = 500 запросов в сутки, тариф «Базовый» 20 000 ₽/год — уточнить условия.
3. **TL;DR-4 «Lighthouse видит только SSR» неточно.** На каталоге выдача в экране, поэтому IO + `requestIdleCallback` грузит JSON внутри трассы LH. На метрики это не влияет (14 KB, парсинг 1–2 мс), но формулировку стоит поправить.
4. **Заход по URL с параметрами** (Директ, «поделиться»): сначала SSR без фильтров, потом перерисовка. Исправление: инлайн-скрипт ≈ 0,2 KB. Если в `location.search` есть ключи фильтра — сразу `fetch(…, {priority:'high'})`, выдаче — `aria-busy` и зарезервированная высота. Объявления Директа вести на посадочные без `?`.
5. **Морф View Transitions «карточка → лот» не бывает «0 JS».** Нужны уникальные `view-transition-name`, а inline `style` запрещён. Решение: `pageswap`/`pagereveal`, имя через CSSOM `el.style.viewTransitionName` (CSP `style-src` это не блокирует), ≈ 0,3 KB. Или отказаться от морфа.
6. **Invoker + `<template>` противоречат друг другу.** Пустой `<dialog>`, открытый через `command`, требует JS для наполнения. Ссылки меню в `<template>` невидимы для краулеров. Правило: навигация — в DOM (десктоп-шапка и футер гарантированно), в `<template>` — только тяжёлые формы, их наполняет обработчик события `command`.
7. **SVG-планировки в `<img>` не получают веб-шрифты,** а PNG для YRL через sharp/librsvg без fontconfig рендерится запасным шрифтом. Решение: цифры площадей — `<path>` из глифов (opentype.js на сборке) или `system-ui` в файлах. Для sharp — `FONTCONFIG_FILE` со шрифтом проекта. Те же PNG — в `image:image` sitemap: Яндекс Картинки не индексируют SVG.
8. **Доступность планировки:** `role="img"` + `aria-labelledby` и HTML-таблица «Экспликация» (помещение, м²) под SVG. Это ещё и уникальный текст для SEO.
9. **Единицы бюджетов:** 07 считает в br, 03-ux §248 — в gz (каталог ≤ 30), 05-motion — в gzip (ядро ≤ 3). В SPEC — только br q11 и одна таблица (07 §4.7).
10. **Политика hero-видео:** 04-design §677 — «после `load` + idle», 05 и 07 — «после первого ввода». Взять 05/07: после ввода LCP не регистрирует новых кандидатов. Плюс флаг из P1-1.
11. **«От X ₽/мес» на 24 карточках** — реклама банковской услуги (38-ФЗ ст. 28 ч. 1: наименование банка, условия). Один `*` + один дисклеймер на список вместо `<Disclaimer>` у каждой карточки: −24 блока DOM и −2…3 KB HTML. Сверить с 08-legal.
12. **Модель статусов:** 07 — `free|reserved|sold`, 02-product §554 — `free|reserved|sold|closed`, 08 — ЖК `concept`. Свести в `types/catalog.ts`.
13. **Фиды и IndexNow:** 06-seo §16 — YML, YRL, ЦИАН, Авито, Домклик из одного файла; 07 — YRL, остальное в v1.1. Свести объём. `scripts/indexnow.mjs` (06 §330) встроить в `deploy-demo.sh` после смоука, владелец — зона `qa`.
14. **Реестр шаблонов** без генплана (`/zhk/{zhk}/genplan/`, 03-ux §185), лент новостей и акций, «Способов покупки» (рассрочка, trade-in), «О компании», схемы паркинга. Добавить T17–T21.
15. **pa11y-ci 5** тянет `puppeteer ^25` со своим Chrome — третий браузер рядом с Playwright и chrome-launcher, плюс шум HTML_CodeSniffer. Заменить на axe-playwright по `sitemap-pages` в одном Chromium.
16. **Env:** нет `PUBLIC_YANDEX_VERIFICATION` и `PUBLIC_GOOGLE_VERIFICATION` — они были в «Сажени», без них Вебмастер и GSC не подтвердить.
17. **Проданные лоты без роста `firebase.json`:** 200 «Продана» + canonical на планировку (по 06). 301 — только при переименованиях. Лимит правил в доке Firebase не указан — проверить 2 000 правил на preview-канале.
18. **Firebase preview channels** (`hosting:channel:deploy`, живут 7 дней) — живой LH и смоук до продакшена. Деплой — тоже с «ок» Антона.
19. **Trusted Types** (смело): в заголовке `require-trusted-types-for 'script'; trusted-types 'none'`, пока выключен флаг Метрики. Это механически обеспечит правило «`innerHTML` с данными запрещён». В LH 13 есть аудит `trusted-types-xss`. Проверить консоль в спайке 52f.
20. **`content-visibility: auto`** + `contain-intrinsic-size: auto 800px` для секций ниже сгиба на главной и ЖК: меньше style/layout в трассе (LH не скроллит), ниже TBT. Проверить якоря `#zayavka` и CLS при прокрутке.
21. **CORS формы:** POST `application/json` вызывает preflight `OPTIONS`. Либо функция отвечает на `OPTIONS`, либо тело `text/plain;charset=UTF-8`. Вписать в контракт §10.
22. **Прод в РФ:** Firebase отдаёт «Сажень» с европейских POP Fastly (`x-served-by: cache-vie…`). Для боевого девелопера — Yandex Cloud CDN + Object Storage (схема 06-tech «Сажени» §15.2). Одна строка в §15.
23. **Шрифты (смело):** одно VF-семейство с осью `opsz` или `wdth` вместо двух — один preload, −25…35 KB на первом экране. Решает дизайн, техника поддерживает.

---

## 3. Что сделано хорошо (оставить)
- Колоночный JSON 13,7 KB br на 1 500 лотов и фильтр на клиенте — правильный масштаб без индекса и бэкенда.
- Детерминированный генератор (mulberry32, `asOf`, тест sha256) и один источник данных для страниц, фидов, OG и шахматки.
- SVG-планировки из геометрии: 0,7 KB br, инлайн на лоте, файлом в карточках.
- Урок про HTTP/1.1 → h2 + br, курсив в цепочке LCP, CSP по странице — всё перенесено.
- `firebase.json` из одного `hosting.config.mjs` для h2-сервера и смоука.
- Разбиение на зоны с портами, `cacheDir` и lock для Lighthouse.
- Список спайков недели 1 (52a–g) — конкретный и проверяемый.

## 4. Что добавить в спайк 52
- (h) HTML 40 против 30 KB br на T1, 5 прогонов mobile — P1-6;
- (i) INP-сценарии каталога на CPU ×4 — P1-9;
- (j) `closedby`-фолбэк и шторки в iOS Simulator Safari — P1-2, P1-11;
- (k) 2 000 redirect-правил на preview-канале Firebase — P2-17.

## Источники
- npm registry, `npm view` 01.11.2026; GitHub API `gohugoio/hugo/releases/latest`
- MDN browser-compat-data: https://github.com/mdn/browser-compat-data/blob/main/html/elements/dialog.json, …/button.json
- Firebase: https://firebase.google.com/pricing · https://firebase.google.com/docs/hosting/usage-quotas-pricing · https://firebase.google.com/docs/hosting/full-config
- Яндекс Карты: https://yandex.ru/maps-api/products/js-api · https://yandex.ru/maps-api/products/static-api (страница `yandex.ru/legal/maps_api/` вернула 429)
- Яндекс Недвижимость, фид новостроек: https://yandex.ru/support/realty/requirements/requirements-sale-new.html
- ЦБ РФ, ключевая ставка: https://www.cbr.ru/hd_base/KeyRate/
- 156-ФЗ: https://ppt.ru/news/personal-data/oformlyat-soglasie-na-obrabotku-personalnykh-dannykh-nuzhno-budet-po-novomu
- Lighthouse 13.6: `core/config/default-config.js`, `core/audits/metrics/*.js`, trace_engine `insights/RenderBlocking.js`, `lantern/graph/PageDependencyGraph.js`, `lantern/simulation/TCPConnection.js` (в `furniture-site/site/node_modules`)
- Живой заголовок «Сажени»: `curl -sI https://sazhen.demo.antonkulakov.com/`
- Память: `~/.claude/projects/-Users-ak-sources-experiments/memory/demo-room-hosting.md` (Spark, биллинг выключен)
