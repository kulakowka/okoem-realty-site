# Зона complex — фаза 1

> Главная, портфель, ЖК, локация, галерея, документы, стройка (SPEC §7.2). Порт — 4405, `astro dev` — 4305. Ядро — SPEC §6, §7.3; модули 20 (§20.3–20.7), 30 (§30.9.1, §30.13), 40 (§40.4–40.6, §40.9), 50 §50.8, 70.
> Этап 1 из 3 (03.11.2026): **ZhkCard × 5, T01, T02, спайк h.** Дальше: этап 2 — T03 × 3 варианта, `GalleryStrip`; этап 3 — T11–T14, T24, `/dokumenty/`, `<gallery-view>`.

## Сделано (этап 1)

| Что | Файлы | Итог |
|---|---|---|
| `ZhkCard` feature · grid · list · compact · menu | `components/zhk/ZhkCard.astro`, `data.ts` (`cardModel`) | факты по `saleState` (presale — «Цена со старта продаж от …» + «{n} квартир и {m} таунхаусов со старта продаж»; sale/built — площади, «от …», «N в продаже»), `[data-price]`/`[data-count]` с `data-queue`, Dz + Dp short, CTA → T04 / «Планировки и цены» → T06, стадия → акция (ссылка-чип на T20 с `data-end`), растяжка на T03, M2 (кроме LCP и compact/menu), M6 |
| T01 `/` | `pages/index.astro`, `Hero.astro`, `HorizonBlock.astro`, `GeoBlock.astro`, `Collections.astro`, `BuildBlock.astro` | 12 блоков 20 §20.5 по порядку и фонам (base · dark · base · alt · tint · base · alt · base · alt · base · alt); hero ВЛ с кадром-блоком, бейдж-ссылка ВЛ до/после старта (D83), ◀ + [Подобрать] ≥ 64em, Dz vl-1, чипы T16, подпись D82; док-поиск ≥ 64em (только `html.js`); `<hero-video>` при записи V1 |
| T02 `/zhk/` | `pages/zhk/index.astro`, `Compare.astro` | текстовый hero (крошки → H1 → «627 квартир в продаже» → ◀ → Dz Г + Dp), чипы стадий (радио + `:has()`, 0 JS), 5 × `list`, «Сравнение проектов», «Где мы строим», FAQ, B14 на dark |
| «Паспорт» B01 · «Горизонт» B02 | `Passport.astro`, `HorizonBlock.astro`, `data.ts` (`passportOf`, `zhkHorizon`) | паспорт — 6 фактов + `<dl>` по `zhkFacts()`; горизонт — главная природная сторона, полосы low · mid · high · roof по лотам (ВЛ: 8 · 12 · 14 км), шкалы `svg.hm__bar` (D114) с M26 |
| `<hero-video>` | `islands/hero-video.ts` | автомат 40 §40.9.2–40.9.3 (idle → playing → ended, 3 цикла, кроссфейд, reduce/saveData/2g-3g, `video_play`); без записи V1 остров не рендерится — постер-кадр |
| CSS | `styles/zhk/critical/hero.css` (инлайн, ≈ 1,4 КБ br), `styles/zhk/index.css` (в `site.css`) | префиксы `zhk`, `hero`, `pass`, `build`; классы core — только в разметке |
| Витрина | `src/dev/complex.astro` | все 5 вариантов по 5 ЖК, паспорта, горизонт на tint (ТЗ, СГ), стройка |
| Тесты | `components/zhk/data.test.ts` | 20 тестов: порядок портфеля, паспорт вида и полосы, факты карточки, стройка, подборки, D64, D83, «Паспорт», focus, V1 |

Порядок портфеля вычисляется (`portfolioOrder`): presale → sale (класс ↓) → built (новее первым) = vl, tz, oy, sl, sg.

## Спайк h (реальная T01, с core) — итог

Стенд — сборка зоны (`audit · open · 2026-11-01`), кадр hero добит до весового бюджета (D76: AVIF 768w 42 КБ, 1920w 150 — `padIsobmff` из `scripts/qa/spike-lib.mjs`, копия сборки), `scripts/qa/h2.mjs`, LH 13.6, нагрузка машины 20–25.

| Метрика | Цель | Итог |
|---|---|---|
| LH mobile × 5 | 100 × 4 в 5 из 5 | ✅ 5/5: perf · a11y · BP · SEO = 100; LCP 1 351 · 1 354 · 1 354 · 1 358 · 1 364 мс, TBT 0, CLS 0, FCP 948 |
| LH desktop × 1 | 100 × 4 | ✅ LCP 361 мс, CLS 0, крит. 174 КБ (≤ 300) |
| Критические байты mobile | ≤ 130 КБ | ✅ 111–112 (HTML 23 + AVIF 43 + Onest 24 + SS4 13 + site.css 6 + спрайт 3) |
| HTML T01 | ≤ 30 КБ br | ✅ 22,9 КБ (128,5 КБ raw); T02 — 19,6 |
| DOM | ≤ 1 400 | ✅ T01 1 121 (LH) / 1 152 (`*` после load), T02 866 |
| Инлайн-CSS · `site.css` | ≤ 9 · ≤ 12 КБ br | 7,3 · 6,0 |
| H1 на 360 | `.rest` — 2 строки (20 §20.5) | ✅ при `.rest` 16/24 < 37.5em: H1 312–403, `h1-lines` 360/390/412 — 3/3/3 (SS4 = фолбэк), 1440 — 4 (2 + 2) |

- **`.rest` T01** (73 знака, D97) при `--fs-h4` 20/26 на 328 px — 4 строки в любом `text-wrap` (типограф держит «бизнес- и», «и премиум-класса», «в Подмосковье —»), 18 px — 3, 16 px — 2. Сделано `.hero--home .rest` < 37.5em — `--fs-body`/24; нужна санкция ядра (просьба core) или короче `.rest` в 50 §50.8.
- **Лёгкие плейсхолдеры** (1–8 КБ, `ph-stub`) дают ложный зелёный: крит. байты 68–73 КБ, а на desktop LCP уходит на H1 (кадр низкой энтропии не кандидат). Мерить T01/T03 — только с весовым кадром, до прихода кадров media.
- Чего не мерили: INP/LoAF (`qa/inp.mjs`) и `first-screen.mjs` — гейтов в зоне ещё нет. Координаты 1Э на 360 × 640 по 20 §20.5: кадр 28–296, H1 312–351, `.rest` 355–403, ◀ 423–479, Dz 487–547, чипы 555–599 — всё в 1Э.

## Как запускать

```bash
cd /Users/ak/sources/experiments/realty-site/.wt/complex
bash ../../.builds/slot.sh bash site/scripts/qa/zone.sh build complex     # → .builds/complex
bash site/scripts/qa/zone.sh serve complex &                              # https://localhost:4405
bash site/scripts/qa/zone.sh dev complex                                  # astro dev :4305, витрина /dev/complex/
cd site && export PATH=/opt/homebrew/opt/node@24/bin:$PATH
npx astro check && npx vitest run src/components/zhk
node scripts/qa/shot.mjs https://localhost:4405 <out> --widths 360,1440 / /zhk/
node scripts/qa/overflow.mjs https://localhost:4405 /,/zhk/ 320,360,390,768,1024,1280,1440,1600
WIDTHS="360 390 412 1440" node scripts/qa/h1-lines.mjs https://localhost:4405 / /zhk/
node scripts/qa/lh.mjs https://localhost:4405 <out> --form both T01 T02
node scripts/zone-guard.mjs complex
```

## Проверено (03.11.2026)

- `astro check` — 0 / 0 / 0; vitest — 540 из 540, 34 файла (под нагрузкой машины 20+ `scripts/qa/spike-lib.test.ts` qa ловит таймаут 5 с — с `--testTimeout 30000` зелёный); `zone-guard complex` — чисто; lint-styles по файлам зоны (`lintCss`, `classOwner`, `lintAstroTemplate`, `lintSinks`, `lintCssImports`) — 0 (сам `lint-styles.mjs` в worktree падает, просьба qa); html-validate с `.htmlvalidate.json` — 0 на `/`, `/zhk/`.
- `verify --zone complex --skip lint-styles --keep-going` (226 с): ✅ check, unit, zone-guard, contract, build, serve, overflow-360; ❌ только внешнее — `html-validate` (конфиг не находится вне `site/`), `budget [preload]` (разбор `(37.5em <= width < 64em)`), `links` (свои T03, T11, T24, `/dokumenty/` — этапы 2–3), `lh [lcp-element]` (T02 — `templates.json`, T01 desktop — лёгкий плейсхолдер). Просьбы — qa. Официальный `zone.sh accept` красный на шаге 2 из-за `lint-styles` (EISDIR).
- Сборка зоны — ✅ (3 страницы: `/`, `/zhk/`, `/404.html`).
- Горизонтальный скролл — 0 на 320, 360, 390, 768, 1024, 1280, 1440, 1600 (`/`, `/zhk/`).
- LH mobile (обычная сборка): T01 100 × 4 (LCP 1 057), T02 100 × 4 (LCP 958; `[lcp-element]` — Dz, просьба qa по `templates.json`); desktop T01 и T02 — 100 × 4.
- Глазами (скриншоты 360 и 1440 через Read): hero, «1 + 4», горизонт на dark, место, подборки, квиз, покупка, доверие, стройка, новости, FAQ, офис; T02 — hero, фильтр, list, сравнение. Найдено и исправлено: порядок `@layer` (импорт критического CSS до `Base`), переполнение карточек 386 px (nowrap-факты и `min-width: auto` у грида), `fieldset` min-content, метка ИИ шире кадра на 320, ссылка tertiary и тексты на dark (a11y 97 → 100).

## Заглушки (`TODO(<зона>)`)

| Где | Чего ждём | Зона |
|---|---|---|
| `components/zhk/meta.ts` | нормативные `meta('T01'·'T02')` 50 §50.8 (сейчас тексты таблицы здесь) | core |
| `components/zhk/stub/QuizBlock.astro`, `OfficeBlock.astro` | B17 «Квиз», B14 «Офис и запись» (`LeadForm` — заглушка convert) | convert |
| `components/zhk/stub/BuyBlock.astro` | B07 «Как купить» + B15 `OfferCard` | buy |
| `components/zhk/stub/FaqBlock.astro`, `NewsBlock.astro`, `TrustBlock.astro` | B13, B16 (`NewsCard`, 3 последних T22), B18 | content |
| `components/zhk/Compare.astro` | гейт `[contract]` ловит класс `data-table` — таблица на своих классах | qa |
| `<LocationScheme portfolio>` в `GeoBlock` | файл `/plans/lokaciya-portfolio.svg` (заглушка plans рисует текст) | plans |
| `graph('T01'·'T02')` | JSON-LD (пустой `@graph` core) | core |

## Просьбы (`.builds/inbox/*.md`, 03.11.2026)

- **core:** `meta()`/`graph()` T01, T02; D на `.rest` T01 16/24 < 37.5em (спайк h); tertiary на `.surface--dark`; перенос `badge--ai`; U+221A в Onest; `.fy-*`; длина T01 на 360 (футер 1 861 px); ловушка порядка `@layer`.
- **qa:** `templates.json` T02 `lcp` → `img[data-lcp], h1, [data-disclaimer]`; `[contract]` и класс `data-table`; `lint-styles` в worktree (симлинк `src/assets/media` → `EISDIR`); гейт порядка `@layer`.
- **convert:** блоки B14, B17. **buy:** B07 + B15. **content:** B13, B16, B18. **plans:** `LocationScheme portfolio` файлом.

## Решения и отклонения

1. **Бейдж стадии `presale` без версий D83** («Старт продаж · 14 ноября» — 30 дней после старта он верен, 30 §30.10): `ZhkCard` стоит и на чужих страницах, а CSS версий строит только дата из `Base dates`. Версии до/после — у бейдж-ссылки hero T01 («…» · продажи открыты»), страница передаёт `salesStarts()`.
2. **Акция на карточке** — ссылка-чип на T20 (ст. 9: срок и правила), только идущая на `asOf`; прячется после `end` (`data-before = end`, страница передаёт `offerEnds()` в `dates.end`; postbuild core строит правило по `data-before`/`data-after`, не по `data-end`).
3. **Бейдж-ссылка ВЛ** — справа под шапкой на кадре (и на 360, и на 1440): у нижнего края кадра 360 рядом с меткой ИИ ↙ не помещается (≈ 290 + 150 px).
4. **Факты карточки** — площади своей строкой, «от … · N в продаже» второй; разделитель — текстовый узел (перенос между фактами), не `::before`.
5. **«Паспорт вида» ЖК** — из лотов сайта (`lotView`), главная сторона — природная с наибольшим горизонтом полосы high; у СГ, СЛ < 2 км — «Окна на лес/парк», B02 — «Что за окном» и `note` при < 1 км.
6. **Стройка B08** — адаптер читает `ConstructionUpdate` каталога (`getCatalog().projects[].construction`) в `data.ts`: проекции стройки у data нет; подписи стадий (`STAGE_LABEL`) — здесь.
7. **Док-поиск** — `<select>` без числа в кнопке; «Цена до» — «до 20 млн» без «₽» в опции (`[price-attr]`), ключ `price=-N`; пустые поля уходят пустыми — разбор `?` у catalog.
8. **Блоки соседей** на T01/T02 — заглушки с данными (`companyFacts()`, `activeOffers()`, `WAYS`, стройка), чтобы спайк h мерил страницу в полный рост; заменяю на компоненты владельцев по их ответу.

## Входящие

`.builds/inbox/complex.md` на старте этапа 1 — нет файла (просьб нет).

