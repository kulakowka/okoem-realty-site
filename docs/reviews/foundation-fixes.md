# Правки фундамента по ревью (фаза 0)

> 03.11.2026 · интегратор фазы 0. Вход — `docs/reviews/foundation-review-tech.md` (7 P0 · 10 P1 · 8 P2) и `foundation-review-design.md` (5 P1 · 18 P2), сведены в 47 находок задания. Решения ядра — SPEC **D107–D125** (§1, §1.1, §7.3, журнал SPEC 1.3). Заметки зон — `docs/zones/*.md`.
> **Итог:** P0 — 7 из 7, P1 — 14 из 15 полностью, № 13 — частично с аргументом (сами 4 геометрии — ручная работа plans; API и страницы работают на черновике). P2 — 21 из 25 сделано, № 44 и № 47 — частично, № 45 и № 46 переданы plans (визуал чертежа, фаза 1). Отклонённых находок нет. Проверка — раздел «Как проверено».

✅ — принято и сделано · ◐ — сделано частично (что и почему — в строке) · → — передано зоне-владельцу

## P0

| № | Находка | | Что сделано |
|---|---|---|---|
| 1 | Нет заглушек межзонных компонентов §7.3 Г | ✅ | D121, D125. По путям владельцев с `TODO(<зона>)`: `catalog/LotCard`, `zhk/ZhkCard` (вариант `menu` — рабочая разметка мега-меню), `lot/PlanCard`, `forms/LeadForm`, `forms/frame.ts` (`initForms()`), `quiz/Quiz`, `buy/Raschet`, `buy/disclosure.ts` (`disclosureFor()` → `Disclosure`), `genplan/GenplanSvg`, `floor/FloorScheme`, `location/LocationScheme` и **все 14 островов** (пустой `define`). Пропсы — `*Props` в `contracts.ts` (+ `Disclosure`, `HorizonMeterProps`, `PlanSvgProps`). Крючки core переведены на заглушки: `frame.ts` → `initForms()`, `Disclaimer` рисует `mortgage·installment·offer` из `Disclosure` (`div.disclaimer.ad-head·ad-body`), `MegaMenu` → `<ZhkCard variant="menu">` |
| 2 | Входы CSS зон не подключены | ✅ | `site.css` → `zhk`, `forms`, `content/index.css`; `catalog/catalog.css` → `catalog`, `lot`, `plans/index.css`; `buy/buy.css` → `buy/index.css` — файлы созданы у владельцев (у complex — CSS варианта `ZhkCard menu`) |
| 3 | Первый остров ломает L1 | ✅ | D107: **L1 ≤ 1,2 КБ** (сборка с 14 заглушками — 1 075 Б, инлайн), L0 ≤ 0,55, L2 ≤ 3,4 — каркас 6,0 не меняется. Компактную карту отклонили внутри решения: −0,1 КБ ценой переписывания минифицированного чанка |
| 4 | prebuild без шагов 60 §60.6 № 2–4 | ✅ | `build-tokens --check → plans/derive --check → plans/scaffold --check → catalog/check → catalog/client → catalog/landings --check → ph-stub` (≈ 1,5 с без новых плейсхолдеров); скрипты `catalog`, `plans`, `plans:derive`, `test:data`, `test:plans`, `media:stub` |
| 5 | Нет инфраструктуры worktree | ✅ | D124. `scripts/qa/zone.sh setup·build·serve·dev·accept` по 60 §60.18 + `zone.exclude`; порт — по worktree (`scripts/qa/port.mjs`) в npm-скриптах, `verify` и Playwright (зона без `PORT` больше не попадает на 4400); `git config extensions.worktreeConfig true`; git-lfs 3.8.1 (`brew install`, `git lfs install --local` — только этот репозиторий); тег `contracts-v1` — на коммите правок |
| 6 | Цепочка генерируемых plans → data → core не проходит `zone-guard` | ✅ | D108, вариант (а): `$generated` в `zones.json` (`derived.json`, `src/data/catalog/**`, `seo/landings.json`) — может менять любая зона, если prebuild воспроизводит побайтно; `zone-guard` пишет `[gen]`, удаление — `[own]`. Владелец `seo/landings.json` — data (кто пишет). Вариант (б) отклонён: перенос площадей из каталога в `load.ts` ломает sha-контракт генератора и фикстуры data |
| 7 | ≈ 15 вопросов зон без D — тег заблокирован | ✅ | D107–D125, в §1.1 — 18 строк «зона · №»; §7.3: А4 (JSON v3), А6 (`pending`, `lcp`), Г (`<PlanSvg>`, `<Disclaimer disclosure>`, viewport, заглушки зон), Е (`.u-track`, `data-nosnippet`), Ж (бюджеты, острова). Тег `contracts-v1` поставлен |

## P1

| № | Находка | | Что сделано |
|---|---|---|---|
| 8 | Каркас и `published()` на фикстуре | ✅ | `chrome-data.ts` — адаптер над `lib/catalog` (`company`, `ZhkView`, `getQueueLegal`/`queuesOf`, `market.fetchedAt`, гейт галереи по манифесту); `horizon.ts` — `LotView['view']` + `viewLine()`/`viewLineKind()`; `disclaimer.ts` — `QueueLegal`; `published()` — T05/T05t/T16 (`landings.json`), T07, T08/T08t (canonical — планировка, `lastmod` — `updatedAt`), T09k, T20. Фикстура удалена, РВЭ sl-1 — `50-00-000103-2025`, рынок — 1 ноября; оставшиеся метки — `TODO(content)` (новости, статьи) |
| 9 | Гонка кеша brotli в `h2.mjs` | ✅ | `qa/br-cache.mjs`: обещание в `mem` до `await`, tmp `pid.счётчик`; тест — 20 параллельных запросов и два процесса на пустом кеше |
| 10 | `verify --zone` не валит LH своей зоны | ✅ | D112: эталоны зоны — сданы (ошибки), `pending` — только у чужих; провал × 1 → повтор × 3 медианой |
| 11 | `[lcp-element]` и `[svg-inline]` заведомо красные | ✅ | D113: `lcp` — список селекторов (`h1, [data-disclaimer]` у текстовых шаблонов, `h1, [data-price], [data-disclaimer]` у T07/T08/T08t), `lcpMatches` и `[templates]` понимают списки; D114: `svg.hm__bar` разрешён; 404 — текст 70 §70.14.6 («Возможно, квартиру уже продали.») абзацем основного кегля, LCP — H1 |
| 12 | L0 с preload JSON 446/522 Б | ✅ | D107: L0 ≤ 0,55, preload — в L0; `Base` передаёт `~/.generated/catalog.json?url` — L0 448 Б (без YM) |
| 13 | Эталоны lot на несуществующей геометрии | ◐ | D110: черновая геометрия scaffold — API не бросает, файлы `/plans/*` у всех 50 `FloorPlan` (132 файла), `hasPlan()` — точная, `isDraft()`, `plan--draft`. **Сами геометрии L13, L27, L31, T02 не нарисованы** — это ручная работа зоны plans (оверрайды, мебель, проверки `checkPlan`) первой недели фазы 1; поставлены первыми в её очередь (`docs/zones/plans.md`). Черновик даёт lot рабочие страницы до них |
| 14 | Фикстура медиа — 15 id из 100 | ✅ | D118: `ph-stub.mjs --write` строит фикстуру из шот-листа — 91 кадр + 265 кропов (бокс 90 §90.15.3, кроп — из мастера); prebuild сверяет фикстуру с шот-листом и рисует JPEG (≈ 20 с один раз, `.cache/media-ph` общий для worktree) |
| 15 | git-lfs не установлен | ✅ | git-lfs 3.8.1, `git lfs install --local`, `filter.lfs.required = true`; ветка media мастеров в `site/` ещё не коммитила (проверено) |
| 16 | `.prettierignore` без данных data и plans | ✅ | + `src/data/catalog/`, `src/data/plans/*.json`, `src/.generated/`; 12 записей `lint` из `known.json` убраны |
| 17 | Нет `meta()`/`graph()` | ✅ | D120: `meta(t, ctx): PageMeta {title[], description, descOptional, h1 {main, rest?}}` в `lib/seo.ts` (+ `h1Text`), `graph(t, ctx): Graph` в `lib/schema/index.ts`; заглушки той же формы проходят `fitTitle`/`fitDesc` (тест), нормативные тексты — фаза 1 core |
| 25 | Вордмарк в футере чёрный | ✅ | `fill="currentColor"` на `<symbol id="brand-wordmark">`; футер снят на 375 и 1280 — вордмарк `night-text` |
| 26 | Skip-link невидим в фокусе | ✅ | `:where(.demo-bar) a` — `.skip-link` побеждает: в фокусе `#fff` на `ink-900` (замер `getComputedStyle`). e2e-проверку контраста в фокусе — qa, фаза 1 (`e2e/keyboard`) |
| 27 | Кольцо «О проекте» обрезано | ✅ | Многоточие — у `span.disclaimer__clip`, ссылки вне клипа, у `p` — `overflow: visible` |
| 28 | Бар на 360/375 теряет слот | ✅ | Пороги по content-box: `width < 21.5em` (скрыть первый слот), хвост «на показ» — `>= 24em`; замер: 320 — 2 слота, 360/375/390 — 3, без переполнения детей. Проверку числа слотов в `[bar-fit]` — qa, фаза 1 (`first-screen.mjs`) |
| 29 | Кит UI неполон | ✅ | D115: `ui.css` — поля 52 (покой, фокус 2 `pine-700`, `:user-invalid`/`aria-invalid` + строка ошибки, успех, `:autofill`, disabled, «(необязательно)», `select` с шевроном, `textarea` ≥ 104), чекбокс и радио 24/48, радио-карточка, сегмент, ползунок 2 × `range` + поля, `<details>` 56, строка статуса (`err·warn·info·ok`), `SectionHeader` (горизонт — `.page--show`) + компонент, `.data-table`, пагинация, «Пусто», скелетон, `forced-colors`; витрина `/dev/core/` — все состояния, **axe 0 при 390, 1440 и `forced-colors`** (для этого `DemoBar` — `<aside aria-label>`, на `.surface--dark` в `forced-colors` цвет текста — `CanvasText` и в вычисленном стиле). Слой — `site.css`: формы и таблицы стоят после `<link>` (не 1Э) |

## P2

| № | Находка | | Что сделано |
|---|---|---|---|
| 18 | Страницы без владельца | ✅ | D122: глобы `dir.astro` + `dir/**`, ЖК — `{раздел}{.astro,/**}` |
| 19 | `data-track` вне канона | ✅ | D119: класс `.u-track` |
| 20 | Нет `badgesFor()`; минимумы D3 ≠ данным | ✅ | `badgesFor()` и `zhkStage()` в `lib/catalog/status.ts` с vitest (30 §30.10); D125 — «₽/м² от» только из данных |
| 21 | 60 §60.4/§60.17 держат `closed` | ✅ | D123: `scripts/deploy-demo.sh` — по умолчанию `open` (эпоха — `seo/epoch.lock`), `--closed`, `--preview` → `closed`; не запускался (нет «ок» Антона) |
| 22 | `verify` игнорирует `OUT_DIR`; lock только у LH | ✅ | `OUT_DIR` — каталог сборки; повтор провала × 3 (D112) вместо lock на сборки — 10 параллельных сборок по lock шли бы последовательно |
| 23 | Глоб островов | ✅ | D121 + правило в `docs/zones/catalog.md`; `[contract]` ловит файл вне §7.3 Ж и чужую папку |
| 24 | `[contract]` не запускается | ✅ | D124: `scripts/qa/contract.mjs` — `data-*`, `commandfor`, якоря `<a>`, острова; шаг 2 `verify`, тест |
| 30 | Кнопки: иконки и базовая линия | ✅ | `.btn { vertical-align: middle }`, иконка 20 · L 24 · S и Tertiary 16; «Секундарная» → «Вторичная» |
| 31 | Засечки без шкалы при < 1 км | ✅ | Засечки — только в ветке с `svg.hm__bar` |
| 32 | `#menu`: ритм и иерархия | ✅ | Стадия — строка 14/20 `stone-700`; порядок 20 §20.2.4 (Квартиры → Покупка → Стройка → Акции → Коммерческая → Паркинг → О компании → Контакты); Telegram — иконка 20, без подчёркивания; почта — на колонке иконок; подпункты 16/24 400 с отступом 12; номер — цель 48 (`MenuGroup.astro`) |
| 33 | Шапка ≥ 80em без групп; вопрос к D88 | ✅ | D116: вордмарк → меню и меню → утилиты ≥ 32; на 80–99.99em «Акции» — наверху, «Написать», «Стройка» и хвост CTA — со 100em; `[header-fit]` 1024 — 944/944, 1280 — 1152/1152, 1600 — 1440/1440 |
| 34 | Мега-меню: раскладка | ✅ | Ссылки — поток по 5 колонкам той же сетки, что карточки (группы не перемешиваются); карточки — `grid-template-rows: auto auto 1fr auto`, бейдж по низу. Eyebrow-заголовков подгрупп нет — при потоке по колонкам группы и так идут подряд |
| 35 | Подчёркнуты все ссылки навигации | ✅ | Колонки и полоса футера, список 404, крошки — без подчёркивания, 2 px по hover и фокусу; оговорки и юр. текст — подчёркнуты |
| 36 | Длина строки оговорок | ✅ | `.ftr__legal > * { max-inline-size: 100ch }`, `.disclaimer { max-inline-size: var(--measure) }` (у плашки — `none`) |
| 37 | `.chips` и крошки не держат ширину | ✅ | `.chips` — `justify-self: stretch; min-inline-size: 0; max-inline-size: calc(100% + 12px)`; крошки внутри `.container` не отступают второй раз (CSS, без нового пропса). Ряд «под край экрана» — по желанию зон, переменных хватает |
| 38 | Ссылки футера: зона 44 не нажимается | ✅ | < 64em `a` — `inline-flex`, `min-block-size: 44px` |
| 39 | Светлая полоса под футером | ✅ | Резерв бара — `padding-block-end` футера, у `body` убран |
| 40 | Тост сливается с тёмным | ✅ | `border: 1px solid var(--pine-800)` |
| 41 | Бейджи стадии без иконок | ✅ | `zhkStage()` отдаёт `key-round`/`hard-hat`; мега-меню и временная главная рисуют иконку, `#menu` — строкой (№ 32) |
| 42 | Cookie на 320 в 3 строки | ✅ | < 24.375em кнопки — padding 8, 14/20. Визуально — на сборке `audit-ym` (шаг 8 verify) |
| 43 | «наш.дом.рф ↗» с пробелом внутри | ✅ | `ExtLink.astro` (текст пропсом, одна строка, файл — в `.prettierignore`); «на» и ссылка — через U+00A0 снаружи |
| 44 | Иконки `horizon`, `tree-pine` на 16 | ◐ → media | Во временном спрайте core `horizon` площе (вершина y ≈ 11,5, без засечки), лес в `HorizonMeter line` — `trees`. Настоящий спрайт 95 иконок — зона media (`docs/zones/core.md`, просьба) |
| 45 | Подписи плана наезжают на стены | → plans | Правило `checkPlan` (bbox подписи внутри помещения за вычетом стен и вне открывания) — зона plans, фаза 1 (`docs/zones/plans.md`) |
| 46 | Роза «С» как пузырь; перенос «Кухня-гостиная» | → plans | То же: стрелка-игла и однострочная `--alt` при .45 — plans, фаза 1; правило подписи — в D110 п. 4 |
| 47 | Витрина `/dev/plans/` шире 320 | ◐ | Бокс 328 резиновый, `caption` слева — сделано; высоту строк экспликации (32 против ≥ 56) — согласование lot и plans до T07/T08 |

## Как проверено

| Проверка | Итог |
|---|---|
| `npm run build` (`audit · open · 2026-11-01`) | ✅ 2 страницы + 132 файла `/plans/*`; L1 инлайн 1 074 Б br, L0 448 Б, frame 2,0 КБ, инлайн-CSS 6,0 КБ, `site.css` 2,3 КБ |
| `astro check` · vitest | ✅ 193 файла, 0 / 0 / 0 · ✅ 520 тестов, 33 файла (новые: `contract`, `port`, `br-cache`, `badgesFor`, `meta()`, `[gen]`, `lcp`-списки, `hm__bar`) |
| `verify` полный (LH mobile и desktop × 3) | ✅ зелёный, 178 с: красных 0; skip — гейты qa-gates и фазы 1 qa (честные: скриптов ещё нет); предупреждения — 47 ссылок на несданные шаблоны, `.venv` и stylelint (qa), `[lcp-element]` у временной главной T01 (pending, complex) |
| Lighthouse 13.6 скелета | `/` mobile 100 · 100 · 100 · 100 (LCP 949 мс, CLS 0, крит. 57,7 КБ), desktop 100 × 4 (253 мс); `/404.html` 100 × 3 mobile и desktop, LCP-узел — `h1`; `closed` — SEO 100; `audit-ym` — 100 × 4 |
| `verify --zone core` | ✗ одна ошибка — `[links] 404 /karta-sayta/`: свой эталон core (`T27:karta-sayta`) теперь «сдан» (D112), страница — фаза 1 core (D79). Так и задумано: зона не сдаётся, пока её шаблона нет |
| `zone-guard --self-test` | ✅ 335 файлов, у каждого один владелец |
| worktree зоны | ✅ ручной прогон шагов `zone.sh setup` в scratch-worktree: `git status` чист (симлинки — в `zone.exclude`), sparse-checkout и `excludesFile` — только в конфиге worktree, сборка с симлинком `node_modules` и `OUT_DIR` вне репозитория — зелёная. `.wt/` не трогали |
| Замеры Playwright | `[header-fit]` 1024 — 944/944, 1280 — 1152/1152, 1440 — 1312/1312, 1600 — 1440/1440, кластеры ≥ 32; бар 320 — 2 слота, 360/375/390 — 3, переполнения нет; skip-link в фокусе `#fff` на `#191C18`; вордмарк футера — `night-text` |
| axe `/dev/core/` (кит) | ✅ 0 нарушений при 390, 1440 и `forced-colors` |
| Скриншоты | `/` 1280, `/404.html` 375, витрина кита 1440 — глазами |

**Не закрыто (вне фундамента):** `realty-site/.venv` (предупреждение `env`: `build-fonts.sh` берёт Python из `furniture-site/.venv` через `PYTHON`); stylelint-конфиг, `first-screen.mjs` с `[bar-fit]` по числу слотов и e2e-контраст skip-link — qa, фаза 1; геометрии L13, L27, L31, T02 — plans, первая неделя фазы 1.
