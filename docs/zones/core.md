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

| Зона | Что ждёт core | Где сейчас |
|---|---|---|
| data | `company.ts`, `projects.yaml`, `zhkFacts()`, `getQueueLegal()`, `market.json.fetchedAt`, `viewLine()`, `LotView['view']`, `landings.json` (T05/T16), лоты, планировки, акции для `published()`; `~/.generated/catalog.json?url` для L0 | `components/layout/chrome-data.ts` (фикстура с контрактными полями), `components/ui/horizon.ts`, `lib/published.ts` — `TODO(data)` |
| media | `src/data/media-manifest.json`, мастера и кропы, `scripts/media/placeholders.mjs` (с бисекцией σ), спрайт `src/assets/media/icons.svg` (95), фавиконы и `site.webmanifest`, 10 OG | фикстура `lib/media.fixture.json` + `scripts/ph-stub.mjs` (шум σ 6 без бисекции: AVIF плейсхолдера весит 1–17 КБ, не «весовой»), временный спрайт `components/ui/stub/icons.svg` (Lucide ISC, Simple Icons CC0, MAX — условный знак), favicon — `brand/mark.svg` через `?url`; `og:image` указывает на ещё не существующие `/og/*.jpg` |
| convert | `LeadDialog`, `WriteSheet`, `Quiz` (`#quiz`), `forms/frame.ts`, `lib/storage.ts`, `lib/metrika.ts` | заглушки с контрактом §7.3 Г в `components/forms/{LeadDialog,WriteSheet}.astro`; `frame/actions.ts` пишет `fav.v1`/`cmp.v1` сам (try/catch); Primary бара `home` и «Подобрать квартиру» ведут на `/kvartiry/#podbor` |
| complex | `ZhkCard variant="menu"`, hero T01/T03 (`margin-block-start: calc(-1 * var(--header-h))`), главная | карточки мега-меню — разметка каркаса того же состава; `pages/index.astro` — временная |
| content | версии `soglasie-pd`, `soglasie-reklama`, `cookies` из `src/content/legal/*.md` | `data-pd-ver="soglasie-pd@1"`, `data-ad-ver="soglasie-reklama@1"`, `cookies@1` в Base |
| buy | `disclosure.ts` для `<Disclaimer kind="mortgage·installment·offer">` | `Disclaimer` падает с `TODO(buy)` на этих видах |
| complex, convert, content | `src/styles/{zhk,forms,content}/index.css` | `@import` в `site.css` допишет core при сдаче файлов |
| qa | `zones.json`, `zone-guard`, `verify.mjs`, `templates.json`, `vitest.config.ts`, `.htmlvalidate.json` + `htmlvalidate-elements.json` (`tab-set`, `cookie-banner[version]`, `commandfor`, `closedby`), stylelint | тесты идут без `vitest.config.ts`: модули с тестами импортируют относительно (`.ts`), без `~/` |

Острова других зон (12 из 14) core пока не заглушал (§60.19 шаг 6): L1 грузит только существующие `islands/*.ts`.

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

1. **L1 ≤ 0,8 КБ br** при 14 островах: карта `import.meta.glob` растёт ≈ 25–30 Б br на остров; сейчас 815 Б при 2 островах. Предлагаю бюджет L1 1,2 КБ или карту островов, которую postbuild пишет компактно.
2. **L0 ≤ 0,35 КБ br** с preload `catalog.<hash>.json` (data) вырастет до ≈ 0,45: нужен порог 0,45 или preload из L1.
3. **`[svg-inline]`** запрещает инлайн-SVG кроме иконки с `<use>`, а 40 §40.6.3 требует шкалу `HorizonMeter scale` SVG-ом (трек + `rect data-reveal="draw"`). Внести `hm__bar` в исключения гейта.
4. **Весовые плейсхолдеры (D95):** шум σ 6 AVIF почти не кодирует (1–17 КБ вместо ≈ 42 КБ на 768w) — бисекция σ в `placeholders.mjs` должна идти по AVIF, а не JPEG.
5. **Viewport без `viewport-fit=cover`** (60 §60.22 В12) — оставлено по ядру; бар — `padding-block-end: max(4px, env(safe-area-inset-bottom))`.
