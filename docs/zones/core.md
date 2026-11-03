# Зона core — фаза 0

> Каркас Astro, токены, шрифты, слои JS, каркас страницы, UI-компоненты §7.3 Г, маршруты и SEO-основа. Ядро — `docs/spec/SPEC.md` §3, §6, §7; модули 30, 40, 50, 60, 70.
> Пути — от `site/`. Порт зоны — 4401, `astro dev` — 4300 (`DEV_PORT`).

## Готовность (03.11.2026)

| Проверка | Итог |
|---|---|
| `npm run build` (dev → closed) и сборка `audit` · `open` | ✅ 2 страницы (`/`, `/404.html`), postbuild без предупреждений |
| `astro check` | ✅ 0 ошибок, 0 предупреждений |
| `vitest run` | ✅ 171 тест: routes, query, legend, format, typograf, plural, seo, L0, postbuild, hosting |
| `scripts/qa/h2.mjs` | ✅ HTTP/2 + br q11, заголовки `hosting({mode, local: true})`, 301 на слэш, 404, Range, HEAD, HTTP/1.1 для linkinator |
| Lighthouse 13.6, временная главная, `open`, × 3 | ✅ mobile 100/100/100/100 (LCP 0,90 с, TBT 0, CLS 0) · desktop 100/100/100/100 (LCP 0,24 с) |
| Lighthouse, `closed` (bot-meta), mobile | ✅ SEO 100 — спайк `is-crawlable` на T01-каркасе проходит |
| `/404.html` mobile и desktop | ✅ 100/100/100 (без SEO) |
| Горизонтальный скролл | ✅ 0 на 320, 360, 390, 412, 768, 1024, 1280, 1440, 1600 (`/`, `/404.html`) |
| `[header-fit]` 1024 и 1280 | ✅ `scrollWidth = clientWidth` (944 и 1152) |
| Бюджеты каркаса | L0 357 Б br (≤ 358) · L1 815 Б br, инлайн (≤ 819) · frame 2,1 КБ br (≤ 4) · инлайн-CSS 5,8 КБ br (≤ 9) · `site.css` 2,6 КБ br (≤ 12) · Onest 23,5 КБ, SS4-cyr 12,5, SS4-lat 7,0 |

## Как запускать

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
cd site
npm ci
npm run qa:cert                      # scripts/qa/{key,cert}.pem (вне git)
npm run build                        # prebuild: tokens --check + ph-stub; astro build; postbuild
PUBLIC_SITE_ENV=audit INDEXING_MODE=open LEGEND_EPOCH=2026-11-01 npm run build   # сборка для LH (D106)
PORT=4401 INDEXING_MODE=open npm run serve                                       # h2.mjs
PORT=4401 npm run test:lh            # scripts/qa/lh.mjs <base> <out> [--form mobile|desktop|both] [--runs 3] [url…]
PORT=4401 npm run test:overflow      # scripts/qa/overflow.mjs <base> /,/404.html 320,360,390
npm run check && npm run test:unit
npm run dev                          # витрина /dev/core/ (только astro dev)
npm run tokens                       # tokens.json → src/styles/tokens.css
PYTHON=/Users/ak/sources/experiments/furniture-site/.venv/bin/python npm run fonts   # google/fonts@2fe1e8c6 → public/fonts, fonts.css, TTF
npm run firebase:config -- --mode open --public dist --out firebase.json
```

## Что сделано

- **Каркас:** `package.json` (версии 60 §60.1; + `lucide-static@1.66.0` для media, `@types/picomatch`), `.nvmrc` 24.21.0, `tsconfig.json` (strict, `erasableSyntaxOnly`, `~/*`), `astro.config.mjs` (60 §60.5: проверки профилей, CSP, env-схема, витрины `src/dev/<zone>.astro` только в dev — подключаются, если файл есть), `.prettierrc.json`, `.env.example`, `.firebaserc`, `../.gitattributes` (LFS), `../.gitignore` (60 §60.2).
- **Хостинг:** `hosting.config.mjs` (код 60 §60.11), `scripts/firebase-config.mjs` → `firebase.json` (вне git), `hosting.test.ts`, `seo/lifecycle.json` `{v: 1, below: [], redirects: []}`.
- **postbuild** (`scripts/postbuild.mjs`): 0 — L1 инлайн; 1 — дефисы; 2 — CSS предохранителя D83 по `data-start`/`data-end`; 3 — CSP-хеши по странице; 4 — `modulepreload`; 5 — удаление неиспользуемых оригиналов кадров (Astro копирует в `_astro/` каждый импортированный мастер и кроп).
- **`scripts/no-preload-helper.mjs`** — Vite-плагин: снимает обёртку `__vitePreload` (≈ 0,9 КБ br и статическая связь frame → boot); без него L1 не встраивается.
- **Токены:** `src/data/tokens.json` (30 §30.2 + `motion` 40 §40.2 + `contrast[]`), `scripts/build-tokens.mjs` → `src/styles/tokens.css` (clamp по 30 §30.4.2, семантика и под-темы 30 §30.3.1, слои §7.3 В).
- **CSS:** `@layer reset, tokens, base, layout, components, utilities`; критический — `reset`, `tokens`, `fonts`, `base`, `layout`, `utilities` (инлайн); `site.css` → `ui.css` (мега-меню, `#menu`, диалоги, шторки, вкладки, чипы, футер, тост, `HorizonMeter`, reveal и переходы 40 §40.6) — `<link>` после слота `hero`. `<style>` в `.astro` и `style=` нет.
- **Шрифты:** `scripts/build-fonts.sh` (D40): `public/fonts/onest-400-600.<sha8>.woff2`, `ss4-48-400-{cyr,lat}.<sha8>.woff2`, `src/styles/fonts.css` (фолбэки 30 §30.4.1), `src/assets/fonts/{onest-500,onest-600,ss4-48-400}.ttf` для resvg и fontkit, `fonts.json` для preload.
- **Слои JS:** L0 — `components/layout/l0.ts`; L1 — `components/layout/boot.ts` (код 60 §60.8.1); L2 — `components/layout/frame/{frame,header,mobilebar,actions,toast,goal,track-focus}.ts`; L3 — `components/ui/motion.ts`; фолбэк диалогов — `components/ui/dialog-fallback.ts`; острова core — `ui/islands/tab-set.ts`, `layout/islands/cookie-banner.ts`.
- **Каркас страницы:** `layouts/Base.astro` (сигнатура §7.3 Г), `components/layout/{DemoBar,Header,MegaMenu,SubNav,MobileMenu,Footer,MobileBar,Breadcrumbs,CookieBanner}.astro`, `consent.ts`, `nav.ts` (состав меню из `published()`), `chrome-data.ts` (фикстура, см. ниже).
- **UI §7.3 Г:** `components/ui/{Disclaimer,Img,Badge,Icon,Dialog,Sheet,Tabs,Button,Chip,HorizonMeter}.astro`, `disclaimer.ts` (тексты 70 §70.2–70.3, §70.15), `horizon.ts`, `icons.ts`, `brand/{wordmark.svg,wordmark.py,mark.svg}`; `components/seo/{Head,JsonLd}.astro`.
- **lib:** `routes.ts` (листинг 50 §50.1 + `url.*`, `match`, `build`), `query.ts` (50 §50.2), `published.ts` (D79), `format.ts`, `typograf.ts` (+ правило номеров документов «50-00-000001-2024»), `plural.ts`, `legend.ts` (10 §10.3 + `expand()` токенов `{{d}} {{m}} {{q}} {{y}}`), `seo.ts` (`fitTitle`, `fitDesc`, `robotsMeta`, `canonical`, `ogFile`), `images.ts` (пресеты 30 §30.9.4 / 90 §90.15.3, манифест, AVIF + JPEG), `phone.ts`, `heading-ids.mjs`.
- **Контракты:** `src/types/contracts.ts` — `FormId`, `Place`, `LeadContext`, `BarProfile`, пропсы `Base`/`Disclaimer`/`Img`/`Badge`/`Dialog`, id и якоря (Д), `data-*` (Е), CSS-переменные (В), 14 островов с бюджетами (Ж).
- **Страницы:** `pages/404.astro`; временная `pages/index.astro` (TODO(complex)); витрина `src/dev/core.astro`.
- **QA (по заданию, владелец — qa):** `scripts/qa/{h2.mjs,lh.mjs,overflow.mjs,cert.sh}`.

## Заглушки и TODO для других зон

С 03.11.2026 (правки по ревью фундамента, D121, D125) межзонные компоненты §7.3 Г и 14 островов лежат **по путям владельцев** с контрактными пропсами (`src/types/contracts.ts`) и меткой `TODO(<зона>)`: зона заполняет свой файл, файлы core не трогает.

| Зона | Заглушка в `main` | Что core уже подключил |
|---|---|---|
| data | — (фикстура каркаса удалена) | `chrome-data.ts` — адаптер над `lib/catalog` (`company`, `zhkView`, `getQueueLegal`/`queuesOf`, `market.fetchedAt`); `horizon.ts` — `LotView['view']`, `viewLine()`/`viewLineKind()`; `disclaimer.ts` — `QueueLegal`; `published()` — T05/T05t/T16 из `seo/landings.json`, T07, T08/T08t, T09k, T20; L0 — preload `~/.generated/catalog.json?url`; prebuild 60 §60.6 шаги 1–4 (D108) |
| plans | `components/{genplan,floor,location}/*.astro` | `<PlanSvg>` с `PlanSvgProps`; входы `catalog.css` → `plans/index.css` |
| catalog | `catalog/LotCard.astro`, `catalog/islands/{lot-filter,fav-list}.ts`, `styles/catalog/{catalog,index}.css` | вход `catalog.css` (`@import` catalog, lot, plans) |
| lot | `lot/PlanCard.astro`, `lot/islands/{plan-viewer,genplan-map}.ts`, `chess/islands/chess-grid.ts`, `styles/lot/index.css` | — |
| complex | `zhk/ZhkCard.astro` (вариант `menu` — разметка мега-меню), `zhk/islands/{hero-video,gallery-view}.ts`, `styles/zhk/index.css` | `MegaMenu` рисует `<ZhkCard variant="menu">`; вход `site.css` → `zhk/index.css` |
| buy | `buy/{Raschet.astro,disclosure.ts}`, `buy/islands/{mortgage-calc,installment-calc,family-check}.ts`, `styles/buy/{buy,index}.css` | `<Disclaimer kind="mortgage·installment·offer">` рисует `Disclosure` (`disclosureFor()` или проп `disclosure`) |
| convert | `forms/{LeadForm.astro,frame.ts}`, `quiz/Quiz.astro`, `forms/islands/lead-form.ts`, `quiz/islands/quiz-flow.ts`, `styles/forms/index.css`; `LeadDialog`, `WriteSheet` — как были | `frame.ts` зовёт `initForms()`; вход `site.css` → `forms/index.css` |
| content | `styles/content/index.css` | вход `site.css` → `content/index.css`; версии согласий в Base — `TODO(content)` |
| media | — | фикстура `lib/media.fixture.json` = весь шот-лист (91 кадр + 265 кропов, D118), `ph-stub.mjs` рисует их в `.cache/media-ph/`; во временном спрайте `horizon` площе, у леса — `trees` (ревью P2-14) — **просьба media:** то же в настоящем спрайте 95 иконок, проверить на 16 px при DPR 1 |
| qa | — | `known.json` очищен: нарушения core исправлены (`[css-owner]`, `[important]`, `#id`, HEX `theme-color`, prettier) |

## Решения и отклонения

1. **Шапка ≥ 80em:** «Стройка» и «Акции» в верхнем уровне — только с 100em, на 80–99.99em они в «О компании ▾» (правило «при нехватке» D88): иначе `[header-fit]` на 1280 не проходит (нужно ≈ 1 330 px при контейнере 1 152).
2. **SS4 без `locl` и `calt`:** с ними `ss4-48-400-cyr` — 15,1 КБ при пороге 13,5; без — 12,5 КБ (болгарские и сербские формы для русского не нужны).
3. **L0 — регулярка разделов по префиксу** (`/zhk/…/kvartiry|shahmatka/`, `/kvartiry/`, `/taunhausy/`) вместо точных паттернов ROUTES: иначе L0 ≈ 0,5 КБ br.
4. **L1:** `touchstart` убран (его покрывает `pointerdown`), без `readyState`-ветки (модуль выполняется до `load`). Ключи `import.meta.glob` — с `base`.
5. **Вордмарк** — символ `#brand-wordmark` в инлайн-спрайте шапки (вместе с 5 символами 1Э), шапка и футер — `<svg><use/></svg>`; 3,4 КБ raw (≈ 1,3 КБ br).
6. **Оговорка `zhk` без `zhk` и `queue`** — все очереди сайта (текст Г: футер, выдача), без нового пропса.
7. **Бар `presale`:** `aria-label` «Узнать о старте продаж» — начинается с видимого «Узнать о старте» (2.5.3); в §1.2 А — «Сообщить о старте продаж» (не содержит видимый текст).
8. **Мобильное меню:** у «Электронная почта» нет иконки (30 §30.15 «текстом»).

## Открытые вопросы к ядру

Закрыты 03.11.2026: 1, 2 → D107 (L0 ≤ 0,55, L1 ≤ 1,2, L2 ≤ 3,4); 3 → D114 (`svg.hm__bar`); 4 → D118; 5 → D117 (`viewport-fit=cover`). Новых нет.

## Просьбы data → core (03.11.2026) — выполнены (D108, D125)

Фаза 0 data сдана (`docs/zones/data.md`). Файлы core data не правила; ниже — что поменять, чтобы фикстуры каркаса стали адаптерами реальных данных. Импорты — относительные с `.ts` (тесты идут без `vitest.config.ts`).

1. **`package.json`:** в `prebuild` после `build-tokens --check` — `node scripts/catalog/check.mjs && node scripts/catalog/client.mjs && node scripts/catalog/landings.mjs --check` (60 §60.6 шаги 3–4; без `client.mjs` импорт `~/.generated/catalog.json?url` на чистом клоне падает). Скрипты: `"catalog": "node scripts/catalog/generate.mjs"`, `"test:data": "vitest run src/lib/catalog src/lib/pricing.test.ts scripts/catalog"`.
2. **`.prettierignore`:** `src/data/catalog/` (лот на строку, 10 §10.10 п. 7 — prettier развернёт 1 984 строки) и `src/.generated/`.
3. **`components/layout/chrome-data.ts` → адаптер:**
   - `company` — `getCatalog().company` (`lib/catalog/load.ts`; схема `Company` §7.3 А3, `founded` — год легенды) или `~/data/company.ts` напрямую; поля совпадают, у `channels` есть ещё `whatsapp`.
   - `ZHK` — `zhkView(id)` (`lib/catalog/indexes.ts`): `id, slug, name, saleState, format, highway, km, keysQuarter, salesStart, queues` — те же имена; `gates` — `{chess, hod}`, `gallery` остаётся за манифестом media. `saleState` ВЛ — `presale`, у очередей concept счётчиков нет (D82).
   - `getQueueLegal(id)`, `queuesOf(zhk)` — `indexes.ts`; поля `QueueLegal` §7.3 А2 + `id, projectId (было zhk), n, saleState (было status)`; номера РВЭ и РНС — из `projects.yaml` (у фикстуры другие).
   - `MARKET_FETCHED_AT` — `getCatalog().market.fetchedAt` = **2026-11-01** (в фикстуре 2026-10-28).
4. **`components/ui/horizon.ts`:** тип вида — `LotView['view']` (`src/types/catalog.ts`): `side` — `ViewId` стороны (`water…street`), а не буква фасада; природу даёт `isNature(side)`. Строка — `viewLine(view)` (`lib/catalog/status.ts`, D66), ветка для иконки — `viewLineKind(view)`: `km` · природа · `sun`. `assertView` — без изменений (note есть всегда при `horizonKm < 1`).
5. **`lib/published.ts`:** T05/T05t/T16 — `seo/landings.json` `pages` (или `landings()`); T07 — `plansOf(zhk)` (`PlanView.url`); T08/T08t — `lotsOf({scope: 'pages'})` → `lotView(l).url`, ix `c`, canonical — `lotView(l).plan.url`; T09k — корпуса n ≥ 2 со свободными (`lotsOf({buildingId})`); T20 — `publishedOffers()`; `lastmod` лота — `updatedAt` (D93).
6. **L0:** preload JSON — `import catalogUrl from '~/.generated/catalog.json?url'` (проверено: в сборке — `/_astro/catalog.<hash>.json`, 6,4 КБ br).
7. **`seo/landings.json`** (владелец — core) пишет `scripts/catalog/landings.mjs` (data) на 2026-11-01 через тот же prettier; 10 §10.1 называет вход `scripts/seo/landings.mjs` — можно обернуть его вызовом `landings()` или перенести скрипт. В `near` — поле `fail`.
8. **`meta()` T08/T08t (фаза 1):** формулы 50 §50.8 и `TYPE` сейчас собраны в `src/lib/catalog/seo.test.ts`; когда появятся `lib/seo.ts:meta()` и `lib/morph.ts`, тест переходит на них (проверки те же: уникальность 670 лотов в `closed` и `open`).

## Спайки фазы 0 (03.11.2026, тех-лид)

Итоги и цифры — журнал SPEC, строка 1.2. Страницы — `src/dev/spike-{t01,t04,t08}.astro` и блоки-заглушки `spike-blocks.astro` (core, маршруты `/_spike/{t}/` только при `SPIKE=1`); прогон — `node scripts/qa/spike.mjs [a fouc b crawl serif] --runs 3` (qa), отчёт — `dist-spike-report/spike.json`.

**Что поменялось в каркасе**

1. **`base.css` ← `ui.css`:** вкладки (`.tabs__*` вместе с `html:not(.js) .tabs__list` и `.js .tabs__panel:not(.is-on)`), чипы (`.chip*`, `.chips`) и `HorizonMeter line` (`.hm--line`) — в критическом слое `base`. Они стоят в 1Э T01 (чипы подборок), T04–T08 (полоса фильтров, вкладки и «Вид» лота); при `<link>` в `<main>` до прихода `site.css` рисовались без стилей: при CSS +1,5 с на t01 — 53 расхождения стиля и геометрии (чипы), на t08 — 66 (вкладки показывали все панели, «Вид» — 16 px вместо 14), CLS 0,0166 mobile. После — 0 расхождений, CLS 0. Инлайн-CSS 5,7 → 5,9 КБ br (t08 с `plan.css` — 6,3 → 6,5; ≤ 9), `site.css` 2,6 → 2,2.
2. **`Base.astro`: слой `[data-nosnippet]` (бар, cookie) — после шапки и подменю, перед `<main>`** (было — в конце `<body>`). `<link>` в `<main>` останавливает парсер, и бар после футера появлялся только с приходом CSS: при троттлинге LH mobile — FCP +114 мс (t01), +316 (t04, `catalog.css`), +467 (t08, `catalog.css` + `buy.css`), а SPEC §6.7 требует бар с первой отрисовки на T04, T08, T09. Сейчас бар — в одном кадре с FCP, LH 100 × 4, CLS 0. Фокус: skip-link → шапка → бар → `<main>` (skip-link ведёт в `#main`). Порядок `<body>` в 60 §60.5 в этом пункте устарел — правка зафиксирована в журнале SPEC 1.2.

**Наблюдения (решать владельцам)**

- `frame/header.ts` ставит `html.cta-in-view` по IO на `[data-hero-cta]` и на профиле `lot`, хотя SSR Base для `lot` его не ставит: после L2 бар T08 прячется, пока ◀ целиком во вьюпорте. Сверить с D88 (на лоте цена — в баре).
- `<Img>` в контейнере «по содержимому» (grid `justify-items: start`, как у `.site-hero`; inline-flex) до загрузки кадра имеет бокс 0 × 0 — первая версия спайка t01 дала CLS 0,28 (mobile) и 0,16–0,46 (desktop) в каждом прогоне, где AVIF приходил после первой отрисовки. `.site-hero` — не для кадров; hero T01/T03 (complex) — кадр блоком на всю ширину. FOUC-проверка спайка теперь задерживает и AVIF (+2 с).
- H1 главной на 360: `.rest` — 3 строки («Новостройки бизнес- / и премиум-класса / в Подмосковье»: типограф держит предлоги), 20 §20.5 ждёт 2 (+26 px; диагностика D98) → complex, content.
- D40 подтверждён: preload SS4-cyr на мобайле (вариант `ss4all`) не меняет ни LCP, ни критические байты — SS4 и без preload скачивается до конца LCP-кадра (H1 в hero); экономии «−13 КБ» в LH нет, вреда тоже. Без preload Onest — CLS 0,023 на T04 desktop (> 0,01): preload Onest обязателен.

## Правки по ревью фундамента (03.11.2026, интегратор)

Итог по каждой находке — `docs/reviews/foundation-fixes.md`, решения — SPEC D107–D125. Для core главное:

- **Бюджеты** (D107): L0 ≤ 0,55 КБ br (448 Б с preload JSON), L1 ≤ 1,2 (1 075 Б с 14 островами), L2 ≤ 3,4 (frame 2,0) — `JS_LAYERS`, `BOOT_MAX`.
- **Каркас:** вордмарк в футере — `fill="currentColor"` на `<symbol>`; skip-link в фокусе — chalk-0 на ink-900 (`:where(.demo-bar) a`); `DemoBar` — многоточие у текста, ссылки вне клипа; бар — пороги container query по content-box (21.5em, хвост — 24em): 3 слота с 360; кнопки — иконки 20/24/16 и `vertical-align: middle`; навигационные списки без подчёркивания (2 px по hover и фокусу); юр. полоса ≤ 100ch, `.disclaimer` ≤ `--measure`; ссылки футера < 64em — цель 44; резерв бара — в футере; тост — рамка pine-800; cookie < 24.375em — кнопки уже; `наш.дом.рф` — без пробелов в `<a>` (`ExtLink.astro`, в `.prettierignore`); `HorizonMeter scale` — засечки только со шкалой; `#menu` — стадия строкой, порядок 20 §20.2.4, Telegram с иконкой, почта на колонке иконок, подпункты 16/24, номер — цель 48; мега-меню — поток по колонкам на сетке карточек, бейдж карточки по низу; шапка — D116; крошки внутри `.container` не отступают дважды; `.chips` держат ширину.
- **Кит** (D115): `field check choice seg slider fold status shead data-table pager empty skel` в `ui.css`, `SectionHeader.astro`, витрина `/dev/core/` — все состояния 30 §30.20 п. 3 (`:autofill` и фокус — интерактивно).
- **SEO:** `meta()` и `graph()` — сигнатуры D120 (заглушки той же формы), нормативные тексты — фаза 1.
- **Не сделано (фаза 1 core):** нормативные `TITLES/DESCS/H1S` 50 §50.8 и `morph.ts`; схемы 50 §50.9; `/karta-sayta/`, robots, sitemap, `llms.txt`, OG-привязка.
