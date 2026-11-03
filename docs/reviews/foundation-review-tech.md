# Ревью фундамента (фаза 0) — техника

> **03.11.2026 · независимый principal-инженер · коммит `48630a5` (`main`).** Линза — сможет ли 10 зон стартовать параллельно и не встать в первый же день. Ядро — `docs/spec/SPEC.md` §0, §2–§4, §6, §7 (D73, D75, D76, D78, D79, D98, D99, D106); модули 10, 50, 60.
> **Метод.** Чистый `git worktree` от `main` во временной папке (не `site/`, чтобы не мешать параллельным прогонам) → `npm ci` → сборки, `astro check`, vitest, полный `verify` и `verify --zone catalog` на свободных портах, точечные эксперименты (добавить острова, замерить L0/L1, сверить данные с §2 скриптами поверх `lib/catalog`). В git ничего, кроме этого файла.

## Итог

**Ядро фундамента крепкое, к старту зон — не готово.** Данные совпадают с §2 до лота, `routes.ts`/`query.ts` = 50 §50.1–50.2 побуквенно, `zone-guard` и `verify` работают, LH 100 на скелете — настоящий. Но **7 P0**: нет заглушек межзонных компонентов и входов CSS, первый же остров ломает бюджет L1 у всех, чистый клон не собирает клиентский JSON, нет `zone.sh` и тега `contracts-v1`, цепочка генерируемых файлов plans → data → core не проходит `zone-guard`, у вопросов зон нет D. Всё P0 — работа core/qa на 1–2 дня в `main` **до** `zone.sh setup`.

## Что проверено

| Проверка | Итог |
|---|---|
| Чистый клон: `npm ci` → `npm run build` (dev · closed) | ✅ 2 страницы + 22 файла `/plans/*`, 8 с |
| `astro check` | ✅ 160 файлов, 0 / 0 / 0 |
| vitest | ✅ 502 теста, 30 файлов |
| `verify` полный (порт 4398) | ❌ 1 красный (`lh`: `[lcp-element]` 404 — `p.lead` ≠ `h1`, mobile и desktop), △ 7, – 16, ✅ 9, 158 с |
| `verify --zone catalog` (порт 4397) | ✅ зелёный, 22 с; эталонов зоны в `dist` нет — LH пропущен |
| `zone-guard --self-test` | ✅ 282 файла, у каждого один владелец; пробы 85 типичных новых путей зон — см. P2-1 |
| html-validate · overflow 320–1600 · h1-lines | ✅ 0 |
| `furniture-site`, абсолютные пути, `createRequire('/…')` в `src`, `scripts` | ✅ 0 |
| Данные ↔ SPEC §2 (независимый скрипт поверх `getCatalog()`) | ✅ см. ниже |
| Канон §7.3 ↔ код | ◐ А, Б, В, Д, Е, Ж — да; Г — только компоненты core (P0-1) |

**Данные ↔ §2.** Квартир 1 900 + 58 ТХ (sg 428 + 36, sl 72 с 6 ПХ, tz 612, oy 640, vl-1 90 + 12 с 4 ДнК и 2 сити-виллами, vl-2 58 + 10 `closed`); свободно / бронь — sg 11 + 2 ТХ / 3 + 1, sl 6/2, tz 236/18, oy 372/19 (снимок 02 §8 по очередям совпал); страниц лотов 670 (627 + 43, ТХ 3); коммерция 26 / 19; ppm в коридорах Таблицы Б; бюджеты ±5 %; `companyFacts()` 102 894 · 9 из 9 · 1 121 · 98 313 · 1 354; `legendSync()` = `[]`; посадочных 27 + 10 у порога. Расхождение только в иллюстративных минимумах D3 (P2-3).

**Lighthouse 13.6 скелета** (`audit · open`, h2 + br, × 3, медиана): `/` mobile 100 · 100 · 100 · 100, LCP 929 мс, TBT 0, CLS 0, критических 57,4 КБ; desktop 100 × 4, LCP 251 мс; `/404.html` 100 × 3 (без SEO); `closed` — SEO 100; `audit-ym` — 100 × 4. Вместе со спайками a/b (журнал SPEC 1.2: 100 × 4 при HTML 30/32/28 КБ и DOM ≈ 1 400) — реально. Риск не в баллах, а в гейтах вокруг них: P0-3, P1-4.

## P0 — остановят зоны

**P0-1 · core · Нет заглушек межзонных компонентов §7.3 Г (60 §60.19 шаг 6 не сделан).** В `main` нет `src/components/{catalog,zhk,lot,buy,quiz,genplan,floor,location}/`: `LotCard`, `ZhkCard`, `PlanCard`, `<LeadForm>`, `Quiz`, `<Raschet>`, `<GenplanSvg>`, `<FloorScheme>`, `<LocationScheme>`, `buy/disclosure.ts`, `forms/frame.ts`; в `contracts.ts` нет их пропсов (есть только `Base`, `Disclaimer`, `Img`, `Badge`, `Dialog`/`Sheet`). lot импортирует `LotCard` и `<Raschet>`, complex — `LotCard`, все страницы — `<LeadForm>`: без файла по контрактному пути сборка зоны падает, а заглушка в чужой папке — `[own]` у `zone-guard`. Крючки core ждут правки *своих* файлов чужими зонами: `frame.ts` — `TODO(convert): import '../../forms/frame'`, `Disclaimer.astro` бросает `TODO(buy)` на `mortgage·installment·offer`, `MegaMenu` — `TODO(complex)` для `ZhkCard menu`.
→ core в `main`: файлы-заглушки по путям владельцев с сигнатурой §7.3 Г и `// TODO(<зона>)` (как уже сделано для `LeadDialog`, `WriteSheet`), интерфейсы пропсов — в `contracts.ts`, импорты в `frame.ts`, `Disclaimer`, `MegaMenu` — на заглушки. Тогда зона только заполняет свой файл.

**P0-2 · core · Входы CSS зон не подключены.** `site.css` импортирует только `ui.css` (`TODO(complex, convert, content)`); `src/styles/catalog/catalog.css`, `src/styles/lot/index.css`, `src/styles/buy/buy.css`, `src/styles/{zhk,forms,content}/index.css` не существуют. Стили complex, convert, content не попадут на страницы без правки `site.css` (core); стили lot и plans — без правки `catalog.css` (catalog); `<Raschet>` на T08 — без `buy.css` (buy). Ни одна зона не увидит свой вид и не сдаст LH в своём worktree.
→ core: пустые файлы владельцев + строки `@import` сейчас: `site.css` → `./zhk/index.css`, `./forms/index.css`, `./content/index.css`; `catalog/catalog.css` → `../catalog/index.css`, `../lot/index.css`, `../plans/index.css`; `buy/buy.css` → `./index.css`.

**P0-3 · core · Первый же остров ломает бюджет L1 на всех страницах.** Замер в чистом worktree: L1 сейчас 815 Б br при лимите 819 (0,8 КБ); **+1 остров (`catalog/islands/lot-filter.ts`) — 839 Б**, все 14 — **1 065 Б**. Postbuild перестаёт встраивать L1 (`[boot-inline] … > 819.2`), `budget` — ✗ `[boot-inline] L1 подключён файлом` на каждой странице. Первая зона, добавившая свой остров, получает красный бюджет в файле core, который не может править.
→ решение ядра до старта (вопрос core № 1): бюджет L1 ≈ 1,2 КБ или компактная карта островов, которую пишет postbuild (без `import.meta.glob` в теле L1). Проверка — сборка с 14 пустыми островами.

**P0-4 · core · Чистый клон не собирает клиентский JSON.** `prebuild` = `build-tokens --check && ph-stub`; шагов 60 §60.6 № 2–4 нет. `src/.generated/` в `.gitignore`, `client.mjs` никто не зовёт → в свежем worktree нет `src/.generated/catalog.json`, импорт `~/.generated/catalog.json?url` (выдача catalog, шахматка lot, квиз convert, preload L0) роняет сборку. Без `catalog/check.mjs`, `plans/derive.mjs --check`, `landings.mjs --check` расхождение генерируемого с источниками в зонах не видно.
→ `prebuild`: `build-tokens --check && plans/derive.mjs --check && plans/scaffold.mjs --check && catalog/check.mjs && catalog/client.mjs && catalog/landings.mjs --check && ph-stub` (просьбы data № 1 и plans в `docs/zones/core.md`, `plans.md`).

**P0-5 · qa (+ core) · Нет инфраструктуры worktree.** Тега `contracts-v1` нет (`git tag` пуст), а `zone.sh setup` ветвится от него; `scripts/qa/zone.sh` и `zone.exclude` не написаны (qa — «фаза 1»); `extensions.worktreeConfig` не включён (`git config --worktree core.excludesFile` из 60 §60.18 упадёт); git-lfs не установлен (`GIT_LFS_SKIP_SMUDGE`, `lfs pull` не работают). Без скрипта каждый агент соберёт worktree по-своему: `npm install` в worktree (запрещён 60 §60.1), симлинки `node_modules` и медиа без `zone.exclude` (симлинк на каталог `.gitignore` `node_modules/` не ловит — он виден в `git status`), общий `.cache`. Порты: `npm run serve`, `test:lh`, `test:links` по умолчанию — 4400, `dev` — 4300, Playwright — `PORT ?? 4400` с `reuseExistingServer: true`: зона без `PORT` молча гоняет e2e по чужому серверу.
→ qa: `zone.sh setup|build|serve|accept` по 60 §60.18, порт и `DEV_PORT` — из `zones.json` по имени worktree; core: `git config extensions.worktreeConfig true`, git-lfs (P1-8); тег — после P0-7.

**P0-6 · data + plans + core · Цепочка генерируемых файлов не проходит `zone-guard`.** `derived.json` (plans) входит в sha входов генератора (`scripts/catalog/inputs.ts`, `manifest.configSha256`) → любая новая геометрия требует перегенерировать `src/data/catalog/**` (data) → `landings.mjs` (data) переписывает `seo/landings.json` (core). В фазе 1 plans делает 37 геометрий: на ветке plans либо красный vitest (`generate.test.ts` — sha), либо `[own]` за файлы data и core. В фазе 0 это уже случилось (ретроспектива `docs/zones/qa.md`: plans `ac0722d` — 4 чужих файла, data `909d4f8` — `seo/landings.json`), но там шли последовательно в `main`.
→ решение ядра до старта, варианты: (а) список генерируемых выходов в `zones.json` (`generated: ["src/data/catalog/**", "seo/landings.json"]`), которые может менять любая зона, если `catalog/check.mjs` и `landings.mjs --check` воспроизводят их побайтно; (б) площади из геометрии — только в `load.ts`, без записи в `catalog/*.json` и без `derived.json` в sha, `landings.json` перегенерирует интегратор после merge. Владельца `seo/landings.json` привести к тому, кто его пишет (data), или перенести скрипт в `scripts/seo/` (core, как в 10 §10.1).

**P0-7 · core (ядро) · Вопросы зон без D — тег заблокирован (§0 п. 2).** Открыто ≈ 15 вопросов, меняющих контракты: core — L1 и L0 (P0-3, P1-5), `[svg-inline]` и `hm__bar`, плейсхолдеры AVIF, `viewport-fit=cover`; data — эталоны «sl L30» и «ТХ T04» (страниц нет), `derived.json` вместо блока `catalog.config.ts`, три добавки JSON v3; plans — `mode`, `north`, `title` у `<PlanSvg>`, глубина ≥ 3 комнат, запасная подпись; qa — поле `pending`, префиксы core в `[css-owner]`, `!important` у `[hidden]`/`.vh`, символы бренда, T09 `shahmatka/` вне покрытия, `[lcp-element]` mobile (P1-4). Пока их нет в §1.1, зоны пишут по двум источникам (ядро и заметки зон).
→ ядро: строки D107+ в §1.1, правка §7.3 (Г — `<PlanSvg>`, А4 — JSON v3, А6 — `pending`), затем тег `contracts-v1`.

## P1 — запутают или дадут ложный красный

**P1-1 · core · Каркас и `published()` — на фикстуре, расходятся с данными.** `components/layout/chrome-data.ts` держит свои `company`, `ZHK`, `getQueueLegal`, `queuesOf` и `MARKET_FETCHED_AT = '2026-10-28'` (в `market.json` — `2026-11-01`); РВЭ в оговорке футера — `50-00-000011-2025 от 15.12.2025` у sl-1, в `projects.yaml` — `50-00-000103-{Y}` от 20.11.2025. Одноимённые `getQueueLegal`/`queuesOf` в core и data возвращают разные формы (`QueueLegalChrome` и `QueueLegal`) — зона, взявшая не тот импорт, напечатает на странице другой номер, чем футер. `published()` не знает T05, T07, T08/T08t, T09k, T20 — а это «единственный список для `getStaticPaths`» (50 §50.3); метка `TODO(data)` стоит в файле core, data его править не может.
→ core до старта — 8 просьб data (`docs/zones/core.md`, «Просьбы data → core»): адаптеры `chrome-data`, `horizon.ts`, `disclaimer.ts`, `published.ts` на `lib/catalog`; фикстуру удалить. Метки `TODO(data)` в файлах core переписать на `TODO(core)`.

**P1-2 · qa · `h2.mjs`: гонка в кеше brotli → 500.** `compressed()` пишет `${file}.${process.pid}.tmp` — у параллельных запросов одного файла один и тот же tmp: второй `rename` → `ENOENT` → 500. Полный `verify` на холодном кеше: 46 `ENOENT` в `serve.log`, linkinator записал 500 вместо 404 у 23 путей. В каждом свежем worktree первый прогон `links` и e2e (`noConsole` роняет тест на ответ ≥ 400) будет мигать; после интеграции `[links]` — ошибка.
→ мемо обещаний (`mem.set(key, promise)` до `await`) и уникальный tmp (`pid` + счётчик); тест — 20 параллельных запросов к одному файлу на пустом `.cache/br`.

**P1-3 · qa · `verify --zone` не валит LH своей зоны.** Все 52 эталона, кроме 404, — `pending: true`, а в `lighthouse()` ошибка у `pending` идёт в предупреждения. Зона, сделавшая T15 с Performance 70, получит зелёный `verify --zone catalog`; снять `pending` может только qa (`templates.json` — его файл).
→ при `--zone z` эталоны `zones.json[z].templates` считать сданными (ошибки), `pending` — только для чужих.

**P1-4 · qa + core · Гейты заведомо красные на контрактных компонентах core.** `[lcp-element]`: на текстовых шаблонах mobile LCP-узлом становится Dz `p.disclaimer` (спайк: T04, T08; скелет главной — тоже Dz), на 404 — `p.lead` (это и есть единственный красный гейт полного `verify`); с `lcp: 'h1'` catalog и lot покраснеют в первый день. `[svg-inline]`: `<HorizonMeter variant="scale">` рисует `<svg class="hm__bar">` — `budget` ✗ на любой странице с «Видом» (T08, блок «Горизонт» complex).
→ D: значение `lcp` для mobile (узел внутри слота `hero` или `[data-disclaimer]`) и исключение `hm__bar` в `[svg-inline]`; 404 — H1 крупнее лида (core).

**P1-5 · core · L0 с preload каталога не влезает.** `l0({json})` — 446 Б br, с `consentVersion` — 522 Б при лимите 358 (0,35 КБ). Catalog (T15q, `html.q`) упрётся сразу, как core подключит `~/.generated/catalog.json?url`.
→ D вместе с P0-3: порог 0,45 или preload из L1.

**P1-6 · plans (+ lot) · Эталоны lot стоят на геометрии, которой нет.** Готовы 6 планировок (L01, L03, L04, L05, L23, T01) — это 9 страниц T07 из 50. Эталоны: `tz-k4-118` и T07 `tz/3e-72m` — L13, `sl-k2-19`, `sl-k1-5` — L27, T08t `sg-t2-1`, `sg-t3-1` — T02, T07 `vl/3e-64m` — L31: ни одной геометрии. `planFile()`, `planSvg()`, `planThumbSize()` бросают на отсутствующей — сборка T07, T08 и тайлов `LotCard` падает на 41 планировке.
→ plans: первыми — L13, L27, L31, T02; до них — черновик `scaffold` как запасная геометрия (`draft: true`, файлы `/plans/*` для всех 50 `FloorPlan`), API не бросает, `hasPlan()` — признак «точная».

**P1-7 · core (+ media) · Фикстура медиа покрывает 15 id из 100.** `media.fixture.json` — только `{zhk}-EXT` и `~4x3`, полный набор кропов — только у `vl-EXT`. `<Img sizes={IMG.heroZhk}>` для tz, sl, sg, oy требует `~m115`, `~3x2`, `~21x9` → `[img-crop] нет кадра` и падение T03 у complex; любой `INT`, `G`, `BUILD`, `VIEW` из шот-листа роняет сборку, пока партия media не влита в `main`.
→ `ph-stub.mjs`: весовые плейсхолдеры для всех id и `crops` из `docs/spec/media-shotlist.json`.

**P1-8 · core · git-lfs не установлен.** `.gitattributes` вешает `filter=lfs` на `site/src/assets/media/**/*.jpg` и `site/public/video/*.mp4`, но без git-lfs фильтр не определён и git молча кладёт мастера обычными блобами (сотни МБ в историю, необратимо). Media уже работает.
→ до первого импорта мастеров в `site/`: `brew install git-lfs && git lfs install`, `git config filter.lfs.required true`.

**P1-9 · core · `.prettierignore` без данных data и plans.** `src/data/catalog/` и `src/data/plans/*.json` форматируются своими сериализаторами; сейчас 12 нарушений `lint` держит храповик `known.json`, но каждая новая геометрия plans — новая ошибка вне храповика → `verify --zone plans` красный.
→ две строки в `.prettierignore` (просьбы data № 2 и plans).

**P1-10 · core · SEO-слоя нет даже сигнатурой.** `meta(t, ctx)` и `graph(t, ctx)` — фаза 1 core, но страницы зон пишутся параллельно и уже сейчас ставят `<Head title description h1>`; нормативные тексты 50 §50.8 и «H1 — из `meta()`» каждая зона наберёт руками, потом перепишет.
→ заглушки `meta()` / `graph()` с контрактной сигнатурой (возврат `{title[], description, descOptional, h1}`), страницы зон зовут их с первого дня.

## P2

1. **qa · Страницы без владельца.** Глобы страниц — `dir/**` или конкретные `.astro`: `src/pages/o-kompanii.astro`, `zhk/[zhk]/lokaciya/index.astro`, `zhk/[zhk]/genplan/index.astro` — «владельца нет». Одна строка в заметках зон: страница-раздел — `dir/index.astro`, страница ЖК — как в §7.2.
2. **core · `data-track`** (`frame/track-focus.ts`) — атрибут вне §7.3 Е; `[contract]` его не пропустит. В канон или на класс.
3. **data · `badgesFor()`** (30 §30.7.4, `status.ts`) нет — catalog и complex соберут бейджи каждый по-своему. Минимумы ppm в D3 (ОЯ 265,8, СЛ 630,1, ВЛ 441,5) ≠ данным (278,6; 634,1; квартиры ВЛ 447,8, ТХ 373,7) — тексты с «₽/м² от» только из данных.
4. **core · D106 не дошёл до 60.** 60 §60.4 и §60.17 по-прежнему держат `demo` в `closed` по умолчанию; `deploy-demo.sh` писать с `open` по умолчанию (эпоха — `seo/epoch.lock`), preview — `closed`.
5. **qa · Изоляция сборок.** `verify` всегда пишет `dist-audit` в своём `site/` и не читает `OUT_DIR` (60 §60.18 — `../.builds/<zone>`); безвредно в worktree, но расходится с модулем. Lock держит только LH, а 10 параллельных `astro build` + sharp съедают CPU и шатают TBT — для сдачи зоны брать `--runs 3` или lock и на сборку.
6. **core · Глоб островов.** L1 берёт любой `components/**/islands/*.ts`: движок `lot-filter` (`import('./engine')`, 60 §60.8.3) в папке `islands/` станет 15-м «островом». Правило — в заметку catalog.
7. **qa · `[contract]` не запускается** — до фазы 1 канон §7.3 в зонах никто не сверяет; минимальный grep id и `data-*` по `src` стоит включить до старта.
8. **qa · Эталоны content — догадки.** Слаги T22 `skidka-na-kvartiry-s-terrasoy-tihiy-zaton` (7 слов при лимите 6, 50 §50.1) и T23a `klassy-zhilya` — до текстов content; сверить при сдаче.

## Канон §7.3 ↔ код

| Пункт | Итог |
|---|---|
| А1–А2 `types/catalog.ts` | ✅ zod `.strict()`, все сущности; `QueueLegal` + `id`, `projectId`, `n`, `saleState` (вопрос data) |
| А3 `company.ts`, А4 JSON v3 | ✅ / ◐ три добавки без D (P0-7) |
| А5 манифест · А6 `templates.json` | ◐ фикстура 15 id (P1-7) · + `pending` без D |
| Б `routes.ts`, `query.ts` | ✅ = 50 §50.1–50.2; `FILES` — `/_astro/**` вместо `/_astro/**/*.@(js\|css)`, заголовки те же |
| В CSS-переменные, слои | ✅ 15 переменных в `CSS_VARS`; входы CSS зон — P0-2 |
| Г компоненты | ◐ `Base`, `DemoBar`, `Disclaimer`, `Img`, `Badge`, `Icon`, `Dialog`, `Sheet`, `Tabs`, `Breadcrumbs`, `HorizonMeter`, `PlanSvg` — есть; прочие 9 — P0-1. Сверх канона: `Dialog.wide`, `Img.eager`/`class`, `PlanSvg.north`/`title` |
| Д id · Е атрибуты · Ж острова | ✅ `DIALOG_IDS`, `ANCHORS`, 35 `data-*`, `HTML_CLASSES`, `ISLANDS` (14) и `JS_LAYERS` — побуквенно; лишний `data-track` (P2-2) |

## До старта зон — по порядку

1. Ядро: D на вопросы P0-7, в т. ч. L0/L1 (P0-3, P1-5), генерируемые файлы (P0-6), `[lcp-element]` и `hm__bar` (P1-4).
2. core: заглушки и пропсы §7.3 Г (P0-1), входы CSS (P0-2), `prebuild` (P0-4), адаптеры данных (P1-1), `.prettierignore` (P1-9), сигнатуры `meta()`/`graph()` (P1-10), плейсхолдеры по шот-листу (P1-7), git-lfs и `worktreeConfig` (P1-8, P0-5), 404.
3. qa: `zone.sh` + `zone.exclude` + порты (P0-5), гонка `h2.mjs` (P1-2), `--zone` без `pending` для своих (P1-3).
4. plans: очередь L13, L27, L31, T02 и черновики-запаска (P1-6).
5. `verify` полный зелёный на `main` → тег `contracts-v1` → `zone.sh setup` по зонам.
