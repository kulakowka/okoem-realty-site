# Зона qa — фаза 0

> Гейты §6 одним прогоном (`verify`), владение файлами (`zones.json`, `zone-guard`), эталоны (`templates.json`), LH, раскладка, бюджеты, скриншоты. Ядро — `docs/spec/SPEC.md` §6, §7.2; модуль — `docs/spec/60-tech.md` §60.14–60.16, §60.18–60.19. Пути — от `site/`. Порт зоны — 4410.

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `npm run verify` (полный, D98: LH mobile и desktop × 3) | отрабатывает за 2,5 мин, отчёт `dist-report/verify.{json,md}`: ❌ 1 красный гейт (`lh`: `[lcp-element]` на 404 — core), ⚠️ 7 с предупреждениями, ⏭️ 16 пропущено (зона не сдана), ✅ 9 |
| `npm run verify:quick` | ✅ зелёный (известные нарушения — предупреждения, см. ниже) |
| `verify --zone core` | ✅ работает: эталоны зоны, LH mobile × 1, `zone-guard core`, порт 4401 |
| `verify --dist dist --mode closed --only …,lh:T01,lh:T08` (гейты D72 `deploy-demo.sh`) | ✅ работает без сборки |
| `zone-guard --self-test` | ✅ 275 файлов репозитория, у каждого ровно один владелец |
| `zone-guard` на тестовой ветке | ✅ см. «Проверка zone-guard» |
| vitest | ✅ 487 тестов (свои — 101: zone-guard, budget, lint-styles, lh-summary, templates, html-tree, known, html-validate) |
| `astro check` | ✅ 153 файла, 0 ошибок |
| html-validate `dist-audit` | ✅ 0 |
| Lighthouse 13.6 (open, × 3) | T01 (временная главная) 100 × 4 mobile/desktop, LCP 0,90 / 0,24 с, критических 57 / 55 КБ; 404 — 100 × 3 (без SEO), но LCP-узел `p.lead`; closed T01 SEO 100; audit-ym T01 100 × 4 |
| overflow 320/360/390 и 768–1600, h1-lines 360/390/412 | ✅ 0 нарушений на `/` и `/404.html` |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
npm run verify                         # полный: сборки audit/closed/ym, все гейты, LH × 3 (≈ 2,5 мин сейчас, ≈ 1,5 ч на 840 страницах)
npm run verify:quick                   # шаги 1–3 + budget + LH T01, T04, T08 mobile × 1
node scripts/verify.mjs --zone lot     # сдача зоны: эталоны zones.json, LH mobile × 1 (+ desktop T01, T03, T07, T08, T13, T22), zone-guard lot
node scripts/verify.mjs --dist dist --mode closed --only html-validate,budget,overflow-360,lh:T01,lh:T08
node scripts/verify.mjs --only budget --keep-going --verbose          # любой набор гейтов; --skip, --runs N, --port P
node scripts/zone-guard.mjs lot [--base main] [--head zone/lot]       # дифф зоны ⊂ её глобы; --self-test
npm run test:budget | test:html | test:layout | test:links | test:lh -- T01 T29e
PORT=4400 INDEXING_MODE=open OUT_DIR=dist-audit npm run serve           # h2.mjs для lh / shot руками
npm run lh -- T01 T08:free             # LH mobile × 1 по ключам templates.json или URL
npm run shot -- T01 --widths 360,1440  # скриншоты; npm run qa:shots — матрица + контактный лист
```

## Что сделано

- **`scripts/zones.json`** — 12 зон §7.2: порт, глобы `own` (picomatch от `site/`, `../` — корень, `!` — исключение), префиксы CSS (60 §60.18), эталоны сдачи. Неявно зоне принадлежат `../docs/zones/<z>.md` и `src/dev/<z>.astro`; тест `x.test.*` без своего глоба — владельцу `x.*`.
- **`scripts/zone-guard.mjs`** — `git diff --raw --no-renames <base>...<head>` ⊂ глобы зоны; `[own]` (чужой или ничей файл, включая удаление), `[type]` (смена типа, симлинк); печатает метки `TODO` в своих файлах и сколько меток ждут зону. `--self-test` — зоны и порты по ядру, у каждого файла репозитория ровно один владелец. `--head` — проверка ветки зоны без checkout.
- **`scripts/verify.mjs`** — шаги 1–9 60 §60.15.2, флаги `--quick --zone --dist --mode --only --skip --runs --port --keep-going --verbose`. Реально запускает: env (версии §60.1, git-lfs, `.pem`, Chrome, lock), `astro check`, prettier, `lint-styles`, vitest, `zone-guard`, сборку `audit` (+ «сборка не меняет генерируемое»), html-validate, `budget`, h2.mjs, linkinator, overflow, h1-lines, LH по `templates.json` (D98), скриншоты и контактный лист, сборки `dist-closed` (LH SEO) и `dist-ym` (LH). Гейт без скрипта — «skip: зона X ещё не сдана». Отчёт — `dist-report/verify.{json,md}`: шаги, ошибки, известные нарушения по зонам, LH, топ-10 HTML и DOM, слои JS, эталоны вне прогона; логи — `dist-report/logs/`.
- **`src/data/templates.json`** — 53 эталона (§6.1 + эталоны сдачи зон), поле `pending: true` — шаблон зона ещё не сдала (URL — план по каталогу). Не pending — только T29e `/404.html`.
- **`scripts/qa/`**: `lh.mjs` (ключи эталонов или URL; критические байты, `[lcp-element]`, `[no-console]`, медиана; `<out>/{mobile,desktop}/<key>.json` + `summary.jsonl`), `lh-summary.mjs` (чистые функции разбора LH 13), `templates.mjs` (ключи, выборка, гейт `[templates]`), `overflow.mjs` (+ `--json`), `shot.mjs` (эталоны × ширины), `sheet.mjs` (контактный лист `index.html` + `sheet.png`), `h1-lines.mjs` (SS4 против «SS4 Fallback», D40), `html-tree.mjs` (разбор HTML сборки без зависимостей), `known.mjs` + `known.json` (храповик известных нарушений).
- **`scripts/budget.mjs`** (D76, 60 §60.14) — статично по `dist`: HTML br и DOM по шаблонам (предупреждение на бюджете, ошибка ≥ 15 %), глубина, инлайн-CSS, три CSS и `[css-set]`, шрифты и пороги `tokens.json`, `[preload]` на 8 вьюпортах, `[charset-1024]`, `[frame]` (L0, L1 инлайн, L2 и cookie по графу статических импортов, острова по `ISLANDS`), `[boot-inline]`, `[client-deps]`, `[svg-inline]`, `[chrome-dom]`, `[fuse]`, `[templates]`, `[route]`. Бюджеты — из `contracts.ts` (`JS_LAYERS`, `ISLANDS`) и таблицы §6.1.
- **`scripts/lint-styles.mjs`** — `[no-style]` (`<style>`, `style=`), `[no-hex]`, `[media]` (список 30 §30.2, и у `media=`), `[important]`, `[css-rule]` (внешний `@import`, `backdrop-filter`, `#id`), `[css-import]`, `[css-owner]` (самый длинный префикс), `[no-sink]` (вкл. `on…=`). Тесты и `src/dev/**` (витрины, только `astro dev`) — вне `[no-sink]` и `[css-import]`.
- **Конфиги:** `vitest.config.ts` (`getViteConfig` Astro: `~/`, `astro:env`; `VITEST_JSON` — отчёт для verify), `playwright.config.ts` (проекты 60 §60.15.5, Chromium — на Chrome stable, сервер — h2.mjs или `BASE_URL`), `.htmlvalidate.json` + `htmlvalidate-elements.json` (14 островов, Invoker Commands, `closedby`, `popover`).
- **npm-скрипты** (в `package.json` core — по заданию фазы 0, только `scripts`): `lint`, `lint:styles`, `test:{html,budget,seo,legal,feeds,e2e,lh,inp,transfer,layout,links}`, `lh`, `shot`, `qa:shots`, `zone-guard`, `verify`, `verify:quick`; `test:lh` пишет в `dist-report/lh/open`.

## Решения и отклонения

1. **`pending` в `templates.json`** — расширение §7.3 А6: без него «эталоны только существующих страниц» теряют план покрытия. Pending без страницы — пропуск; pending со страницей (временная главная core) — LH, раскладка и ссылки идут **диагностикой** (предупреждения); после интеграции (pending нет) — всё ошибки. Снимает `pending` qa по записи зоны «сдано: T…» в этом файле или при интеграции.
2. **Ключ эталона** — `t`, если запись одна, иначе `t:variant` (`T03:tz`, `T27:kontakty`); выборка `T08` берёт все варианты. `t` = `match(url).t` дословно: ТЗ К4 — `T09k`, статья — `T23a`, документ — `T28d`, 404 — `T29e`; `T15q` сверяется без суффикса `q`.
3. **Лоты T08** — по каталогу data: `tz-k4-118` (free), `tz-k4-22` (reserved). «sl L30» и «ТХ T04» §6.1 страниц не имеют (вопрос data к ядру): взяты предложения data — СЛ `sl-k2-19`/`sl-k1-5` (L27, 5k-182m), T08t — `sg-t2-1`/`sg-t3-1` (T02). T07: `tz` 3e-72m (планировка эталонного лота), `vl` 3e-64m (presale). T05/T16 — 2-комнатные (есть в `landings.json`), T20 — `tz-terrasy-5`, T22 — Н6, T23a — Г4.
4. **`lcp` эталонов** — по таблице §6.1 («LCP-ресурс»): кадр (`img[data-lcp]`) — T01, T02, T03, T11, T13, T22, T23a; прочие — `h1`. Владельцы шаблонов поправят просьбой сюда.
5. **Известные нарушения (`scripts/qa/known.json`)** — храповик для правил, которые qa вводит после кода: ключ ошибки без номера строки → зона-владелец; совпавшее — предупреждение «известно (зона)», новое — ошибка, исчезнувшее — «убрать из known.json» (в полном прогоне). Сейчас 42 записи, все — core. Нарушения гейтов, существовавших до сдачи зоны (LH, `[lcp-element]`), в храповик не идут.
6. **`[links]`** — битая ссылка на страницу шаблона, у которого нет сданного эталона, — предупреждение «T03 ещё не сдан» (сейчас 41: меню и футер ведут на будущие страницы); на сданный шаблон, на ресурс и после интеграции — ошибка. Ссылки на `https://localhost/` без порта (canonical, `og:image` в `audit`) linkinator не ходит — их проверяют `seo-assert` и `[og]` (qa-gates).
7. **`[svg-inline]`** — символы `brand-*` в инлайн-спрайте шапки (вордмарк, решение core № 5) не считаются иконками: лимит 5 — только `i-*`. `hm__bar` (вопрос core № 3) не разрешён — до решения ядра.
8. **`[css-set]`** — T29: `catalog.css` разрешён, не обязателен (избранное и сравнение — да, «Спасибо» — нет); T29e (404) — без `catalog.css`. `buy.css` обязателен на T17–T20 и при `#raschet`/`section[data-ad="mortgage"]`, в остальных — лишний.
9. **DOM в `budget`** — статично по HTML (без содержимого `<template>`, D77); DOM после `load` на 412 × 823 — `qa/transfer.mjs` (фаза 1). Расхождение на каркасе — ≈ 0.
10. **Прогоны LH** (D98) — полный: все эталоны, mobile и desktop × 3; зона: mobile × 1 + desktop × 1 только T01, T03, T07, T08, T13, T22; quick и `lh:<T>` — mobile × 1; closed — T01, T03:tz, T08:free только SEO; ym — T01, T08:free.
11. **prettier в verify** — с `--ignore-path ../.gitignore`: сгенерированное вне git (`src/.generated/`) не проверяется.
12. **zones.json сверх §7.2** (по 60 §60.3, §60.9, §60.18 и факту репозитория): core — `package-lock.json`, `.nvmrc`, `.prettier*`, `src/lib/{images,phone,render-content}.ts`, `heading-ids.mjs`, `media.fixture.json` (временная), `scripts/{build-tokens,no-preload-helper,ph-stub}.mjs`; data — `src/lib/catalog/seo.test.ts` (просьба data «`*.test.ts`» шире — задела бы тесты catalog `filter/facets/url-state/view`); media — `public/apple-touch-icon*` (строка `FILES`); qa — `.htmlvalidate.json`, `htmlvalidate-elements.json`, `.stylelintrc.json` («конфиги», 60 §60.3); `core` получил префиксы `page` (`.page--show`, D40) и `disclaimer` (класс §7.3 Е).

## Проверка zone-guard (тестовая ветка `qa/zone-guard-test`, удалена)

Worktree во временной папке, ветка от `main`. Коммит 1 — только файлы qa (`zone-guard.mjs`, `zones.json`, тест, `docs/zones/qa.md`, `src/dev/qa.astro`): `zone-guard qa` — ✓ чисто, `--self-test` — ✓. Коммит 2 — правка `src/styles/ui.css`, удаление `src/data/market.json`, `cert.sh` → симлинк, новый симлинк `qa/link.mjs`, правка `docs/spec/SPEC.md`, файл `src/lib/catalog/filter.test.ts`: `zone-guard qa` — 6 нарушений (`[own]` ×4: core, data, catalog, «владельца нет»; `[type]` ×2), код 1; `zone-guard core` — 12 (все файлы qa и чужие). Ретроспектива фазы 0 (`--base X~1 --head X`): core 131d6ee — 7 (стабы convert и complex, qa-скрипты по заданию), data 909d4f8 — 2 (`docs/zones/core.md`, `seo/landings.json`), plans ac0722d — 4 (перегенерированный каталог data) — всё описано в заметках зон, фаза 0 шла последовательно в `main`.

## Просьбы другим зонам

| Зона | Что | Где сейчас |
|---|---|---|
| core | **404: LCP-узел — `p.lead`, а не `h1`** (`[lcp-element]`, D98 п. 3; mobile и desktop). Сделать H1 крупнее лида или лид короче/мельче — единственный красный гейт полного verify | `dist-report/lh/open/*/T29e.json` |
| core | `.prettierignore`: `src/data/catalog/`, `src/data/plans/*.json` (просьбы data и plans) — 12 записей `lint` в `known.json` | known.json |
| core | `lint-styles` — 29 записей в `known.json`: HEX в `theme-color` (`Head.astro`, взять из `tokens.json`); `!important` у `[hidden]`, `.vh`, `.mobile-bar` (60 §60.7 п. 7 — только reduced motion); `#napisat` и `#cell-preview` в селекторах (п. 2 «без ID»); классы без префикса core: `mobile-bar`, `logo`, `sprite`, `num`, `nowrap`, `eyebrow`, `chips`, `surface--*`, `has-subnav`, `hy`, `hy-run`; `.lead` — префикс convert, `.zhk--{id}` — префикс complex. Переименовать или вынести на решение ядра (список префиксов core) | known.json |
| core | `git lfs install` на машине (git-lfs не найден; D95 — мастера медиа и видео в LFS); `realty-site/.venv` (сейчас fonttools — из `furniture-site/.venv`) | env |
| qa-gates | CLI гейтов для verify: `node scripts/<gate>.mjs --dist <dir> [--mode open\|closed] [--profile realty]`, код ≠ 0 — провал, строки «✗ …» — ошибки (в отчёт); `lint-content --src`, `seo-lock --check`, `qa/iptc-check.mjs` — так же. Спеки — `e2e/{legal,seo}/**` | `verify.mjs` → `runScript` |
| все | Сдали шаблон — запишите сюда «сдано: T…» (qa снимет `pending`); другой URL или `lcp` эталона — просьбой сюда | `src/data/templates.json` |
| media | `/og/*.jpg` пока нет (ссылаются Head на всех страницах) — проверит `[og]` qa-gates | — |

## Фаза 1 (не сделано)

- `qa/transfer.mjs`, `qa/inp.mjs`, `qa/first-screen.mjs` (инварианты D98 п. 4, `[bar-fit]`, `[header-fit]`, отклонения 1Э > 24 px), `qa/contrast.mjs`, `qa/ad-area.mjs`, `qa/smoke.mjs`; `[contract]` по `dist` и вариантам пропсов (по `src` — уже есть, D124); порты `crumbs`, `cells`, `hyphen`, `glyphs`, `photocontrast`; конфиг stylelint; `e2e/**` (+ `fixtures.ts` с `forceFallbacks` и `cmp-2`, `scenarios.ts`); спайк d с data.
- Перед e2e: `npx playwright install webkit` (сейчас браузеры Playwright 1.64.1 не скачаны; Chromium-проекты идут на Chrome stable).

## Открытые вопросы к ядру

Закрыты 03.11.2026: 1 → D112 (`pending` в §7.3 А6); 2 → D111; 3, 4 → D115; 5 → D114; 6 → D111 (эталон T09 ТЗ К1); `[lcp-element]` mobile (спайк a) → D113.

## Правки по ревью фундамента (03.11.2026, интегратор)

Итоги — `docs/reviews/foundation-fixes.md`. Сделано в файлах qa (просьбы — интегратором, зона их принимает как свои):

- **`scripts/qa/zone.sh setup·build·serve·dev·accept <zone>`** + **`zone.exclude`** (60 §60.18, D124): worktree `.wt/<zone>` на `zone/<zone>` от `contracts-v1`, sparse-checkout без мастеров медиа и видео, симлинки `node_modules`, `src/assets/media`, `public/video`, `.cache/media-{crops,ph}` на `main`, копия `.cache/astro`, сертификаты, `core.excludesFile` в worktree-конфиге; `build` → `../.builds/<zone>` (профиль zone), `serve` — h2 на порту зоны, `dev` — порт − 100, `accept` — `verify --zone` + строка в `docs/zones/<zone>.md`. Требует `extensions.worktreeConfig = true` и git-lfs — включены в репозитории.
- **Порт по worktree** — `scripts/qa/port.mjs` (`portOf()`): npm-скрипты (`serve`, `test:lh`, `test:links`, `lh`, `shot`, `dev`), `verify` без `--zone`, `playwright.config.ts`. В `main` — 4400.
- **`h2.mjs`:** кеш brotli вынесен в `qa/br-cache.mjs` — одно обещание на файл до `await`, tmp `pid.счётчик`, тест 20 параллельных запросов и двух процессов на пустом `.cache/br`.
- **`verify`:** `--zone z` — свои эталоны сданы (ошибки), повтор провала × 3 с медианой (D112); `OUT_DIR` — каталог сборки; шаг 2 `[contract]` — `scripts/qa/contract.mjs` (data-*, `commandfor`, якоря `<a>`, острова §7.3 Ж; тест).
- **`templates.json`:** `lcp` — списки (D113), эталон T09 `/zhk/tihiy-zaton/shahmatka/` (D111); `lh-summary.lcpMatches` и `[templates]` понимают списки.
- **`zones.json`:** `$generated` (D108), владелец `seo/landings.json` — data, префиксы core (D115), формы страниц `dir.astro` и `dir/index.astro` (D122), у lot — эталон T09; `zone-guard` пишет `[gen]`, `lint-styles` — исключения D115.
- **`known.json`** пуст: нарушения core исправлены.
## Спайки фазы 0 (03.11.2026, тех-лид)

Итоги и цифры — журнал SPEC, строка 1.2.

- **`scripts/qa/spike.mjs` + `spike-lib.mjs`** (тест `spike-lib.test.ts`): сборка `SPIKE=1` в `dist-spike` (open) и `dist-spike-closed`; заглушки входов зон `catalog.css` 8,0 и `buy.css` 5,0 КБ br (`.cache/spike/`, страницы берут их через `import.meta.glob`); весовой LCP — AVIF-плейсхолдеры добиты боксом `free` до бюджета (42 КБ на 768w, 150 на 1920w, прочие ширины — по площади); варианты страниц спайков a (`head`, `sazhen`, `inline`) и b (`onest`, `none`, `ss4all`); LH через `h2.mjs` и `lh.mjs` (mobile и desktop × 3, медиана); FOUC (внешний CSS +1,5 с, AVIF +2 с: стиль и геометрия 1Э до и после, CLS); время появления бара при троттлинге LH; `h1-lines`; robots.txt 50 §50.11 до `pages/robots.txt.ts`; тест антиквы (instancer + subset, `qa/shot.mjs` 320–1600). Пригодится спайкам фазы 1 (h — реальная T01 × 5, «T08 реальный»).
- **`lh-summary.lcpMatches`**: селектор-тег засчитывает потомка по `path` LH — у H1-split LCP-узел `h1 > span.main` (t08 desktop был красным); в сводке — `lcpPath`.
- **`known.json`**: ключ `.chips` — `ui.css` → `base.css` (правило переехало в критический CSS, нарушение то же).

**Открытый вопрос к ядру — `[lcp-element]` на T04/T08 mobile.** LCP-узел — Dz `p.disclaimer` (372 × 60, больше H1 в одну строку 24 px), в той же отрисовке, что H1 (FCP = LCP: t04 961, t08 1052 мс). С `lcp: 'h1'` гейт красный на T04, T08 mobile (ожидаемо и на T05, T15, T16; desktop — `h1`). Предложение: значение `lcp: 'hero'` (узел — потомок слота hero, не cookie и не поздний узел выдачи) или `[data-disclaimer]` для mobile. До решения — `templates.json` не трогаю.
