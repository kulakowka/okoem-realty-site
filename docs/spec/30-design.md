# 30 — Дизайн-система «Окоём»

> **Модуль SPEC 1.1, 01.11.2026.** Детализирует ядро 1.1 (D38, D40–D45, D53, D62, D64–D66, D77, D80, D85, D88–D91, D97, D102, §6.2, §6.7, §7.3 В–Г); ядро главнее. Имена компонентов, вариантов, пропсов, id, атрибутов, CSS-переменных — **только §7.3** (D73): модуль их рисует, сигнатуры не повторяет. «Почему» — 04 (весь), 05 §2–3, 03 §3, §7, §14.
> **Не здесь:** состав и порядок блоков, координаты 1Э — `20-pages` (D97); движение — `40-motion`; сборка CSS, шрифтов, картинок — `60-tech`, бюджеты — ядро §6.1; тексты и оговорки — `70-legal`; кадры и кропы — `90-media`; геометрия планов, `viewLine()`, `badgesFor()` — `10-data`.
> Размеры — CSS px; `16/24` = кегль/интерлиньяж. Вопросы 1.0 закрыты (§30.21), открыт В7. Журнал ревью — в конце.

## 30.0 Кто что сдаёт

| Зона | Разделы | Сдаёт |
|---|---|---|
| core | 30.2–30.8, 30.10–30.12, 30.15 (`<Icon>`), 30.16.1 | токены, базовый CSS, шрифты; кнопки, поля, чипы, `<Badge>`, `<Dialog>`, `<Sheet>`, `<Tabs>`, `<Img>`, `<Icon>`, `<Disclaimer>`, `<HorizonMeter>`; `DemoBar`, шапка, подменю ЖК, мега-меню, `#menu`, бар, cookie, футер, вордмарк |
| plans | 30.14.1–3 | `<PlanSvg>`, файлы и PNG планов, `<GenplanSvg>` и файлы корпусов, `<FloorScheme>`, `<LocationScheme>` |
| catalog | 30.9.2–3 | `LotCard`, выдача, таблицы, сравнение |
| lot | 30.9.2, 30.13.4, 30.14.4 | `PlanCard`, лот, вьюер, шахматка, `#cell-preview` |
| complex | 30.9.1, 30.13.1–3 | `ZhkCard`, hero, «Паспорт», «Горизонт», `GalleryStrip`, лайтбокс, стройка |
| buy · convert · content | 30.7.2, 30.9.3, 30.13.3 | `OfferCard`, `EscrowSteps`, калькуляторы, формы, квиз, `NewsCard` |
| media | 30.15, 30.16.2–3 | 95 иконок и спрайт, фавиконы, 10 OG |
| qa · qa-gates | 30.18, 30.20 | `contrast`, `lint-styles`, `[icon-set]`, `glyphs`, `qa/sheet` · `[og]` |

## 30.1 Концепция A «Окоём: горизонт у леса» (D41, 04 §3)

1. **Горизонт — приём, не декор.** Линия 1 px `stone-600` стоит только здесь: hero (граница кадра и текста: мобайл — низ кадра, десктоп — верх плиты от края вьюпорта); `SectionHeader` секций `.page--show` — над eyebrow во всю ширину контейнера, ≤ 6 на странице (M27); соединитель `EscrowSteps`; OG; вордмарк и знак. Измеримый горизонт — `<HorizonMeter>`. Других линий-разделителей нет (рамки полей и таблиц `chalk-300` — не горизонт).
2. **Текст не на фото:** мобайл — под кадром, десктоп — плита `chalk-50`. Скримов нет. Над кадром — только прозрачная шапка над небом (верх 22 % кадра), гейт `photocontrast.mjs` p5 ≥ 4,5; не прошёл — media перекадрирует.
3. **Асимметрия 7/5** ≥ 64em; hero — плита 6/12 (главная) или 5/12 (ЖК), дом в правых 60 % кадра.
4. **Антиква — витрина, гротеск — данные.** SS4: H1–H2 `.page--show`, имена ЖК, крупные цифры. Onest: цены, таблицы, формы, H1 `.page--ui`.
5. **Один Primary на экран** (`pine-700`); тени — только у оверлеев; **только светлая тема** (`color-scheme: only light`, `theme-color` `#F6F4EE`).

## 30.2 Токены

`site/src/data/tokens.json` (core) — единственный источник значений: его читают `tokens.css` (`@layer tokens`, примитивы 1:1 + семантика §30.3.1), `make-og`, `lib/plan`, `build-icons`, `budget` (`fonts.budget`). `ad.warnFs` подбирает `scripts/qa/ad-area.mjs --write` (вне CI, результат — коммитом в JSON и CSS); в CI он только проверяет. `scripts/qa/contrast.mjs` (qa) сверяет CSS ↔ JSON по каждой переменной (clamp — по формуле §30.4.2) и считает все пары `contrast[]`.

**`lint-styles`:** HEX, `rgb()`, `hsl()` вне файлов токенов — `[no-hex]` (SVG-файлы, OG, фавиконы красятся из JSON на сборке — гейт смотрит только CSS и `.astro`). Имена: `--{примитив}`, `--color-*`, `--fs-*`, `--lh-*`, `--space-1…13`, `--r-*`, `--shadow-*`, `--z-*` и переменные §7.3 В. Медиазапросы — только `24.375em`, `37.5em`, `64em`, `80em`, `100em`, `(max-height: 30em)`, `(hover: hover) and (pointer: fine)`, `(pointer: coarse)`, `prefers-reduced-motion`, `forced-colors`, `print`; остальное — container queries. `cedar`, `moss`, `sky`, `water`, `straw` — только через `--zhk-*` и в картах; `copper` — только промо.

```json
{
  "version": 1,
  "color": {
    "chalk-0": "#FFFFFF", "chalk-50": "#F6F4EE", "chalk-100": "#EEEBE3", "chalk-200": "#E3DFD5", "chalk-300": "#D2CDC1",
    "stone-500": "#A9A497", "stone-600": "#7D796E", "stone-700": "#5C5A52", "ink-800": "#33362F", "ink-900": "#191C18",
    "pine-50": "#E2E9E3", "pine-300": "#9DB3A3", "pine-700": "#2A4535", "pine-800": "#1E3328", "pine-900": "#16231C", "pine-950": "#111A15",
    "cedar-100": "#F2E6DC", "cedar-300": "#C99A78", "cedar-600": "#8A5535", "copper-100": "#F6E2DA", "copper-600": "#A3442A",
    "moss-100": "#E6EADF", "moss-400": "#8E9C7E", "moss-700": "#4A5A3C", "sky-100": "#E4EAEC", "water-300": "#8FA9B5", "water-700": "#2F4F5E",
    "straw-100": "#F3EDDC", "straw-300": "#D8C9A0", "straw-700": "#6E5A2A",
    "status-ok-fg": "#2F6B48", "status-ok-bg": "#E1EEE5", "status-warn-fg": "#8A5A00", "status-warn-bg": "#F6EBD3",
    "status-err-fg": "#B3261E", "status-err-bg": "#F8E1DE", "status-info-fg": "#2D5B7F", "status-info-bg": "#E0EAF2",
    "sold-100": "#E7E5E0", "night-text": "#ECEAE3", "night-muted": "#A9B0A8",
    "plan-room": "#F3F0E8", "plan-kitchen": "#EEF1EA", "plan-wet": "#E7ECEE", "plan-store": "#ECE8E0", "plan-hall": "#FAF9F6"
  },
  "zhk": {"sg": ["pine-50", "pine-700", "pine-300"], "sl": ["cedar-100", "cedar-600", "cedar-300"], "tz": ["sky-100", "water-700", "water-300"],
          "oy": ["moss-100", "moss-700", "moss-400"], "vl": ["straw-100", "straw-700", "straw-300"]},
  "alpha": {"label-bg": "rgb(246 244 238 / .84)", "backdrop": "rgb(17 26 21 / .48)",
            "hatch": "repeating-linear-gradient(45deg, var(--stone-500) 0 1px, transparent 1px 6px)"},
  "fs": {"display": [44, 110], "h1": [36, 80], "h1-ui": [24, 40], "h2": [30, 56], "h3s": [30, 40], "stat": [48, 96],
         "h4": [20, 24], "price": [24, 32], "lead": [18, 22], "body": [16, 18], "sm": [14, 15], "xs": [12, 13]},
  "lh": {"display": 1.06, "h1": 1.08, "h1-ui": 1.15, "h2": 1.12, "h3s": 1.15, "stat": 1.0, "h4": 1.3, "price": 1.25,
         "lead": 1.45, "body": 1.55, "sm": 1.43, "xs": 1.33},
  "space": [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128],
  "section": {"y": "clamp(56px, 8vw, 80px)", "y-lg": "clamp(96px, 9vw, 160px)"},
  "radius": {"0": 0, "badge": 2, "control": 4, "card": 8, "sheet": 16, "pill": 999},
  "shadow": {"1": "0 1px 2px rgb(17 26 21 / .06), 0 8px 24px rgb(17 26 21 / .08)", "2": "0 24px 64px rgb(17 26 21 / .18)"},
  "z": {"raised": 1, "sticky": 40, "header": 50, "dock": 60, "popover": 70, "dialog": 100, "toast": 110},
  "control": {"l": 56, "m": 48, "s": 40, "field": 52, "tap": 48, "tap-chip": 44, "tap-min": 24},
  "layer": {"demo-h": 28, "header-h": [56, 72], "subnav-h": [48, 56], "bar-h": 56, "bar-slot": 64, "cookie-max": 64},
  "fonts": {"budget": {"onest": 24.0, "ss4Cyr": 13.5, "ss4Lat": 9.0}},
  "ad": {"psk": [20, 28], "warnFs": {"s": 18, "m": 18, "l": 18}},
  "grid": [[0, 4, 16, 12], [390, 4, 20, 16], [600, 8, 32, 20], [1024, 12, 40, 24], [1280, 12, 64, 24], [1600, 12, 64, 32]],
  "container": 1440, "measure": "66ch",
  "contrast": [["ink-900", "chalk-50", 4.5], ["stone-600", "chalk-200", 3]]
}
```

`zhk` — `[tint, fg, line]`; `grid` — `[от px, колонки, поля, гаттер]`; `fs` — `[px@360, px@1440]`; `fonts.budget` — КБ woff2 (D40); `ad.warnFs` — px полос `.ad-warn` по `s·m·l` (< 37.5em · 37.5–64em · ≥ 64em): старт 18, `--write` поднимает до 20/24, если полоса < 5 % (D85 п. 3); `contrast` — все пары §30.3.4 (здесь две для примера). Ключ `motion` — 40-motion.

## 30.3 Цвет

### 30.3.1 Семантика (`tokens.css`)

```css
@layer tokens{:root{color-scheme:only light;
 --color-bg:var(--chalk-50);--color-surface:var(--chalk-0);--color-surface-alt:var(--chalk-100);
 --color-text:var(--ink-900);--color-text-2:var(--ink-800);--color-text-muted:var(--stone-700);
 --color-border:var(--chalk-300);--color-border-strong:var(--stone-600);--color-horizon:var(--stone-600);
 --color-primary:var(--pine-700);--color-primary-hover:var(--pine-800);--color-primary-active:var(--pine-900);
 --color-on-primary:var(--chalk-0);--color-link:var(--pine-700);--color-promo:var(--copper-600);
 --zhk-tint:var(--pine-50);--zhk-fg:var(--pine-700);--zhk-line:var(--pine-300);--cell-muted:var(--chalk-100);
 --ad-psk:600 1.25rem/1.75rem var(--font-sans);--ad-result:400 var(--fs-h3s)/var(--lh-h3s) var(--font-serif);
 --ad-warn-fs-s:1.125rem;--ad-warn-fs-m:1.125rem;--ad-warn-fs-l:1.125rem}
.zhk--sl{--zhk-tint:var(--cedar-100);--zhk-fg:var(--cedar-600);--zhk-line:var(--cedar-300)}
.zhk--tz{--zhk-tint:var(--sky-100);--zhk-fg:var(--water-700);--zhk-line:var(--water-300)}
.zhk--oy{--zhk-tint:var(--moss-100);--zhk-fg:var(--moss-700);--zhk-line:var(--moss-400)}
.zhk--vl{--zhk-tint:var(--straw-100);--zhk-fg:var(--straw-700);--zhk-line:var(--straw-300)}
.surface--alt{--color-bg:var(--chalk-100)} .surface--tint{--color-bg:var(--zhk-tint)}
.surface--dark{--color-bg:var(--pine-900);--color-text:var(--night-text);--color-text-muted:var(--night-muted);
 --color-border:var(--pine-800);--color-link:var(--pine-300);--zhk-fg:var(--night-muted)}
:is(.surface--alt,.surface--tint,.surface--dark){background:var(--color-bg);color:var(--color-text)}}
```

- **Под-тема** — класс `zhk--{id}` на `<body>` страниц `/zhk/{zhk}/**` и на корне карточек смешанной выдачи; `sg` — умолчание. Под-тему и поверхность задают классы: `data-zhk`, `data-surface` в §7.3 Е нет. Шторка M2 (40) красится в `--color-bg` секции.
- `--zhk-tint` — «Паспорт», «Горизонт» ЖК, пины ЖК; `--zhk-fg` — eyebrow, слоган, `HorizonMeter`, активный пункт подменю; `--zhk-line` — разделители «Паспорта». Кнопки, ссылки, статусы под-тема не красит. `--ad-warn-fs-*` = `ad.warnFs`.

### 30.3.2 Поверхности и ритм

Фон блока — столбец «Фон» таблиц 20 (D89 п. 4): `base` `chalk-50` · `alt` (две подряд нельзя) · `tint` (≤ 2 на странице) · `dark` `pine-900` (≤ 1: T01 — «Сколько видно из окон», `/zhk/**` — B14 «Офис и запись») · card `chalk-0` (`LotCard`, поля, поповеры, бар) · футер и лайтбокс `pine-950`. Секция — `padding-block: var(--section-y)`, первая после hero и после `dark` — `--section-y-lg`. Eyebrow → H2 12, H2 → лид 16, шапка секции → контент 32 (мобайл 24), между карточками — `--gutter`.

### 30.3.3 Статусы лота (шахматка, схема этажа, генплан; D43)

| Статус · класс `<td>` | Фон · граница | Текст, второй признак | Ссылка |
|---|---|---|---|
| `free` · `c--free` | `pine-50` · 1 `pine-700`; hover/focus — `pine-700`, текст `chalk-0` | «2к / 18,4» ink-900 | да |
| `reserved` · `c--reserved` | `status-warn-bg` + `--hatch` в `::before` · 1 `stone-600` | ink-900 + `lock` 12 + `.vh` «, забронирована» | да |
| `sold` · `c--sold` | `sold-100` + крест 12 `stone-600` в `::before` | только `.vh` «кв. N, продана» | нет |
| `closed` · `c--closed` | `chalk-50` · 1 dashed `stone-600` | только `.vh` «кв. N, не в продаже» | нет |
| текущая (схема этажа) | `pine-700` | номер `chalk-0`, `aria-current="true"` | — |
| фильтр: подходит · `c--match` | фон статуса + граница **2** `pine-700` | как у статуса | да |
| фильтр: не подходит · `c--miss` | `--cell-muted` · 1 `chalk-300`, **без штриховки** | `stone-700` (5,19); `lock` у брони остаётся; `.vh` «, не подходит под фильтр» | да |

Штриховка — только `reserved`; фильтр меняет лишь `free` и `reserved`. При фильтре легенда получает образец «рамка 2 — подходит». `opacity` для статуса и приглушения запрещена. `forced-colors`: ячейкам `forced-color-adjust: none`, выбранной — `outline: 3px solid Highlight`.

### 30.3.4 Контраст (`contrast[]`, WCAG 2.x, замер 01.11.2026)

Гейт считает каждую пару; в скобках — минимум группы.
- **Текст ≥ 4,5:** ink-900 на chalk-0…200, тинтах, штрихе stone-500 (6,92) · ink-800 на chalk-100, plan-* (10,05) · stone-700 на chalk-0…200, sold-100, pine-50, plan-* (5,19) · pine-700 на chalk-0…100, pine-50 (8,49) · chalk-0 на pine-700/800, water-700, copper-600 (6,14) · `--zhk-fg` на chalk-50, тинте, chalk-200 (**4,60**) · status-fg на status-bg (**5,01**) · copper-600 на copper-100 (**4,92**) · night-text, night-muted, pine-300 на pine-900/950 (7,29) · ink-800 на `label-bg` над чёрным (7,73; метка ИИ `s` — ≥ 7).
- **UI ≥ 3:** stone-600 на chalk-0…200, sold-100, pine-50, plan-room (**3,27**) · pine-700 на pine-50 (8,49) · pine-300 на pine-900 (шкала `block` на `dark`).
- **Декор < 3** (не для текста и границ полей): chalk-300, pine-300 на светлом, water-300, cedar-300, moss-400, straw-300, stone-500, pine-800 на pine-900. Текст на фото — `photocontrast.mjs` (p5 ≥ 4,5).

## 30.4 Типографика

### 30.4.1 Файлы (D40)

| `public/fonts/` | Источник (google/fonts по коммиту + OFL.txt) | Инстанс | `fonts.budget` | Preload |
|---|---|---|---|---|
| `onest-400-600.<sha8>.woff2` | `ofl/onest/Onest[wght].ttf` | `wght=400:600` | ≤ 24,0 КБ | все страницы |
| `ss4-48-400-cyr.<sha8>.woff2` | `ofl/sourceserif4/SourceSerif4[opsz,wght].ttf` | `opsz=48 wght=400` | ≤ 13,5 | `.page--show`, `media="(min-width: 64em)"` |
| `ss4-48-400-lat.<sha8>.woff2` | то же | то же | ≤ 9,0 | никогда |

```
ONEST   U+0020-007E,U+00A0-00BB,U+00D7,U+0401,U+0410-044F,U+0451,U+2009-2014,U+2018-201E,U+2022,U+2026,U+202F,
        U+2030,U+2039-203A,U+20BD,U+2116,U+2122,U+2190-2193,U+2197,U+2212,U+2248,U+2264-2265
SS4_CYR U+0020-0040,U+00A0,U+00AB,U+00B2,U+00B7,U+00BB,U+0401,U+0410-044F,U+0451,U+2011,U+2013-2014,U+201C-201E,U+2026,U+202F,U+20BD,U+2116
SS4_LAT U+0041-007E,U+2018-2019
FEATURES kern,calt,tnum,lnum,case,locl,ccmp,mark,mkmk
```

`build-fonts.sh` «Сажени» (core): instancer → `subset --flavor=woff2 --no-hinting --desubroutinize`; алиас U+2010/2011 на дефис; cmap-проверка ₽ ё « » — № U+00A0 U+202F U+2011 (иначе `exit 1`); Onest выше порога → убрать U+2122, U+2030, U+2039–203A. Он же выпускает TTF **Onest 500, Onest 600, SS4 400 opsz 48** тех же подмножеств — для resvg (PNG планов, OG: `fontFiles`, `loadSystemFonts: false`) и метрик `fontkit` (пересечение подписей, D75). Путей глифов и opentype.js нет (D77). Курсива нет, `font-synthesis: none`.

```css
@font-face{font-family:"Onest";src:url("/fonts/onest-400-600.<sha8>.woff2") format("woff2");font-weight:400 600;font-display:swap}
@font-face{font-family:"SS4";src:url("/fonts/ss4-48-400-cyr.<sha8>.woff2") format("woff2");font-weight:400;font-display:swap;unicode-range:/* SS4_CYR */}
@font-face{font-family:"SS4";src:url("/fonts/ss4-48-400-lat.<sha8>.woff2") format("woff2");font-weight:400;font-display:swap;unicode-range:U+0041-007E,U+2018-2019}
/* "Onest Fallback" (Arial 102.9%) и "Onest Fallback R" (Roboto 102%) — из fonts.css «Сажени» без изменений */
@font-face{font-family:"SS4 Fallback";src:local("Georgia");size-adjust:90.4%;ascent-override:114.6%;descent-override:37.1%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback N";src:local("Noto Serif"),local("NotoSerif-Regular");size-adjust:83.3%;ascent-override:124.4%;descent-override:40.2%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback T";src:local("Times New Roman"),local("Liberation Serif"),local("Tinos");size-adjust:98.8%;ascent-override:104.9%;descent-override:33.9%;line-gap-override:0%}
:root{--font-sans:"Onest","Onest Fallback","Onest Fallback R",system-ui,sans-serif;--font-serif:"SS4","SS4 Fallback","SS4 Fallback N","SS4 Fallback T",serif}
```

**Preload** (`Head.astro`, `as="font" type="font/woff2" crossorigin`) — по таблице; на мобайле H1 рисует `SS4 Fallback` и меняется по `swap`; ≤ 2 шрифтовых + 1 LCP на вьюпорт. Метрики Noto Serif уточняет `font-metrics.mjs` до `contracts-v1`. **Гейты:** `glyphs.mjs` — в SS4-элементах только `SS4_CYR` («IV кв.» → Onest), строки `og.config.mjs` и подписи планов ⊂ подмножеств, `italic` — ошибка; `h1-lines` — с заблокированным SS4 строк H1 столько же на 360/390/412 (лот — по самым длинным `nom`).

### 30.4.2 Шкала

`clamp(min/16 rem, (min − 360k)/16 rem + 100k vw, max/16 rem)`, `k = (max − min)/1080`, 4 знака (пример: `--fs-h1: clamp(2.25rem,1.3333rem + 4.0741vw,5rem)`); max ≤ 2,5 × min (1.4.4).

| Токен | 360→1440 | Гарнитура · ls | Роль |
|---|---|---|---|
| `--fs-display` | 44→110 | SS4 · −.02em | число `HorizonMeter block` |
| `--fs-h1` | 36→80 | SS4 · −.015em | H1 `.page--show` (T01 Д — 80/86) |
| `--fs-h1-ui` | 24→40 | Onest 500 | H1 `.page--ui` |
| `--fs-h2` | 30→56 | SS4 · −.01em | H2 `.page--show` |
| `--fs-h3s` | 30→40 | SS4 | имя ЖК, цифры «Паспорта», `--ad-result` |
| `--fs-stat` | 48→96 | SS4, lining | KPI, «Минуты» |
| `--fs-h4` | 20→24 | Onest 500 | H3 витрин, H2 `.page--ui`, `.rest` `.page--show` |
| `--fs-price` | 24→32 | Onest 600, tnum | цена лота |
| `--fs-lead` | 18→22 | Onest 400 | лид; H3 `.page--ui` (600) |
| `--fs-body` | 16→18 | Onest 400, ≤ 66ch | текст; `.rest` `.page--ui` (500) |
| `--fs-sm` = `--fs-fin` | 14→15 | Onest 400/500 | мета, оговорки |
| `--fs-xs` | 12→13 | Onest 500 | eyebrow, бейджи, метка ИИ, `DemoBar`, подписи бара, ячейки шахматки, подписи плана при `--plan-k` 1, засечки |

### 30.4.3 Заголовки и текст

| `<body>` | Шаблоны | H1 | `.rest` | H2 | H3 |
|---|---|---|---|---|---|
| `.page--show` | T01, T02, T03, `/o-kompanii/` | `--fs-h1` SS4 | `--fs-h4` Onest 500 | `--fs-h2` SS4 | `--fs-h4` |
| `.page--ui` | остальные | `--fs-h1-ui` Onest 500 | `--fs-body` 500 | `--fs-h4` | `--fs-lead` 600 |

- **H1-split** «Сажени»: `<h1><span class="main">…</span> <span class="rest">…</span></h1>`; `.rest` — блок, `--color-text-2`; `.main` — главная ≤ 2 строк, прочие ≤ 3. Кегль — по классу шаблона; длинное режем в данных. Тексты H1 — 50 §50.8, разбиение — 20 (D97), лот — D90.
- `text-wrap: balance` у h1–h3, `pretty` у `p`; `hyphens: manual`; U+2011 — `typograf.ts`. **Eyebrow** — `<p>` Onest 500 `--fs-xs`, `uppercase` +.08em, `--zhk-fg` (на `dark` — `night-muted`); только `.page--show`, текст — имя блока без номера («Место», «Двор»; D89 п. 4). Капс — только CSS, в DOM обычный регистр (D105); только eyebrow, бейджи, метка ИИ.
- `.num` = `tabular-nums lining-nums`; разряды U+202F, перед ₽ м² % — U+00A0 (`lib/format.ts`); старая цена — `<del>` `stone-700`; `[data-price]` — `nowrap`. Ссылки в тексте — `--color-link`, подчёркивание 1 px (offset .2em, hover 2 px). `::selection` — `pine-50`.

## 30.5 Сетка, отступы, слои

### 30.5.1 Сетка

| Ширина | Медиа | Кол. | Поля | Гаттер | Лоты |
|---|---|---|---|---|---|
| 320–389 / 390–599 | — / `24.375em` | 4 | 16 / 20 | 12 / 16 | строки |
| 600–1023 | `37.5em` | 8 | 32 | 20 | 2 |
| 1024–1279 | `64em` | 12 | 40 | 24 | 3 × 299 |
| 1280–1599 / ≥ 1600 | `80em` / `100em` | 12 | 64, контейнер ≤ 1440 | 24 / 32 | 4 × 270 / 310 (1440) / 336 |

```css
:root{--cols:4;--page-margin:16px;--gutter:12px;--container:min(100% - 2 * var(--page-margin), 1440px)}
@media (min-width:24.375em){:root{--page-margin:20px;--gutter:16px}}
@media (min-width:37.5em){:root{--cols:8;--page-margin:32px;--gutter:20px}}
@media (min-width:64em){:root{--cols:12;--page-margin:40px;--gutter:24px}}
@media (min-width:80em){:root{--page-margin:64px}}
@media (min-width:100em){:root{--gutter:32px}}
.container{inline-size:var(--container);margin-inline:auto}
.grid{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--gutter)}
```

Контейнер 1152 на 1280, 1312 на 1440. Full-bleed — секция 100 % + `.container` внутри. Раскладки `.split-7-5`, `.split-5-7` (≥ 64em, ниже — стопка). Container queries: `cards`, `chess`, `plan`, `bar`.

### 30.5.2 Отступы, радиусы, тени, z

- Отступы — только `--space-*`. Радиусы: 0 кадры · 2 бейдж, ячейка · 4 кнопка, поле, сегмент · 8 карточка, поповер, тост · 16 диалог, шторка · 999 чип, счётчик.
- `--shadow-1` — поповер, тост, бар, мега-меню, cookie, `#cell-preview`; `--shadow-2` — диалог, шторка; в `forced-colors` — `border: 1px solid transparent`.
- `z`: 1 над ссылкой-растяжкой, ось шахматки · 40 подменю ЖК, sticky-колонка лота · 50 шапка · 60 бар, cookie · 70 фолбэк поповера · 100 диалог · 110 тост. `showModal()` и `popover` — top layer без `z-index`.

### 30.5.3 Слои (§7.3 В, D88, D102)

| Переменная | Значение | Кто пишет |
|---|---|---|
| `--demo-h` · `--header-h` | 28px · 56px, ≥ 64em 72px | статично |
| `--subnav-h` | 0; у `body.has-subnav` (`/zhk/{zhk}/**`) 48px, ≥ 64em 56px | класс ставит `Base` |
| `--bar-h` | `calc(56px + env(safe-area-inset-bottom))` < 64em; 0 ≥ 64em и при `(max-height: 30em)` | статично |
| `--bar-icons` | 3; профиль `presale` — 2; при ширине бара < 22.5em — минус 1 | класс `.bar--{profile}` |
| `--cookie-h` · `--dock-base` | 0…64px · высота видимого нижнего слоя | `consent.ts` · `mobilebar.ts` |
| `--sticky-extra` | 0; 56 при sticky-сводке фильтров (T15 Д); высота sticky-шапки таблицы `/sravnenie/` | `lot-filter` · CSS страницы |

```css
html{scroll-padding-top:calc(var(--header-h) + var(--subnav-h, 0px) + var(--sticky-extra, 0px) + 16px);scroll-padding-bottom:calc(var(--dock-base,0px) + 16px)}
html:has(dialog[open]:modal){overflow:hidden}
```

Шапка — `position: sticky; top: 0` сразу после `DemoBar`; hero уходит под неё `margin-block-start: calc(-1 * var(--header-h))`. Сдвиг sticky и fixed — только `transform`.

## 30.6 Базовые правила

- **Фокус** (`:focus-visible`, у полей — `:focus`): `outline: 2px solid var(--chalk-0); box-shadow: 0 0 0 5px var(--ink-900)` — кольцо ink 3 px ≥ 3:1 на любом фоне; контейнеры с `overflow` — `padding: 6px`; SVG-ссылки — `stroke: var(--ink-900); stroke-width: 3; paint-order: stroke`; `forced-colors` — `outline: 3px solid CanvasText`.
- **Цели (D102):** кнопки — зона ≥ 48 (вид S 40 — с зоной 48), ♡ ⇄, вкладки, бар, иконки шапки — 48; чипы, пагинация, крошки, ссылки футера на мобайле — 44; ячейка ≥ 32 × 44; минимум 24. Меньше визуально — зона `::before { inset: -4px }`.
- **Hover** — только в `(hover: hover) and (pointer: fine)`; без него ничего не прячется; в 1Э ничего не движется (40-motion).
- **Print** (D63): белый фон, Onest 10/14 pt; скрыть шапку, подменю, меню, бар, кнопки и весь `[data-ad]` (D85 п. 7); вкладки — панелями подряд; `DemoBar` — строкой; план 170 мм, экспликация, цена «на {asOf}», Dz и `price`. QR — P1.

## 30.7 Компоненты UI (core)

### 30.7.1 `<Button>`

| Вариант | Покой | Hover | Active | Disabled |
|---|---|---|---|---|
| `primary` | `pine-700` / `chalk-0` | `pine-800` | `pine-900` + `scale(.98)` | `chalk-200` / `stone-700`, `aria-disabled` |
| `secondary` | `chalk-0`, рамка 1 ink-900 | `chalk-100` | `chalk-200` | то же |
| `tertiary` | ink-900, подчёркнут, `arrow-right` 16 | 2 px, стрелка +4 | — | — |
| `on-dark` | `night-text` / ink-900 | `chalk-0` | `chalk-100` | — |

**L** 56, padding 0 28, Onest 500 18/24, иконка 24 (hero, формы; < 37.5em — 100 %) · **M** 48, 0 20 (в баре 0 12), 16/24, 20 · **S** 40 с зоной 48, 0 16, 14/20, 16 (карточки, таблицы) · **icon** 48 (в карточке 40 с зоной 48). Радиус 4, gap 8, `nowrap`. Loading — ширина фиксирована, спиннер 16, `aria-busy="true"`. Переход — `<a class="btn">`, действие — `<button>`.

### 30.7.2 Поля и выбор

| Компонент | Покой | Состояния |
|---|---|---|
| Поле (`input`, `select`, `textarea` ≥ 104) | 52, padding 0 16, радиус 4, `chalk-0`, рамка 1 `stone-600`, 16/24; лейбл сверху 14/20 500, подсказка 14/20 `stone-700` | фокус — рамка 2 `pine-700` + кольцо; **ошибка** — по `:user-invalid` (до ввода и `submit` не красим) и `aria-invalid="true"`: рамка 2 и строка 14/20 `status-err-fg` + `triangle-alert` 16, `aria-describedby`; успех — `circle-check` 20 `status-ok-fg`; **`:autofill`** — `box-shadow: inset 0 0 0 60px var(--chalk-0)`, `-webkit-text-fill-color: var(--ink-900)`; disabled — `chalk-100`/`chalk-300`; «(необязательно)» вместо `*`; `select` — `chevron-down` 20 |
| Строка статуса формы (`role="status"`) | под кнопкой, 14/20, padding 12 16, радиус 4 | ошибка отправки — `status-err-bg`/`-fg` + `triangle-alert` 16, текст 70 («Не отправилось. Позвоните {phone} или напишите в MAX») + [Повторить] Secondary S; `stub` — `status-info` + `info` 16 |
| Чекбокс · радио | 24 в зоне 48, рамка 2 `stone-600` | checked — `pine-700` + белый `check` 16 · точка 12; ссылка согласия — вне `<label>` |
| Радио-карточка (квиз), чип дня 48 × 56, слот 44 | ≥ 56, padding 16, радиус 8, `chalk-0`, рамка 1 `stone-600` | hover — рамка ink-900; checked — `pine-50` + рамка 2 `pine-700` + `check` 20 |
| `<Chip>` (`checkbox`/`radio` + `:has(:checked)`) | 44, padding 0 16, радиус 999, 14/20 500, рамка 1 `stone-600`; счётчик « · 41» `stone-700` | выбран — ink-900/`chalk-0` + `check` 16; ноль — `aria-disabled`, рамка `chalk-300`, фокусируется; применённый — + `x` 16; чип-ссылка — `aria-current`; ряд — `overflow-x: auto` + snap |
| Сегмент | 48, рамка 1 `stone-600`, радиус 4, пункты равные, 14/20 500 | выбран — ink-900/`chalk-0` |
| Ползунок (2 `range` + поля «от/до», 2.5.7) | зона 44, трек 4 `chalk-300`, диапазон `pine-700`, бегунок 24 + рамка 2 `pine-700`; гистограмма 32 `chalk-300`/`pine-300` | `aria-valuetext` «18,5 млн ₽» |
| `<Tabs>` (APG) · `<details>` | 48, 16/24 500 `stone-700`, рамка-низ `chalk-300` · summary ≥ 56, `chevron-down` 20 | выбрана — ink-900 + полоса 2 `pine-700` · открыт — шеврон 180° |

### 30.7.3 Оверлеи

- **`<Dialog>`** ≥ 37.5em: `min(560px, 100% − 2·margin)` (широкий 960), `chalk-50`, радиус 16, `--shadow-2`, `padding: 0` + обёртка 24/32 (условие фолбэка `closedby`); шапка 56 (`--fs-h4` + `x` 48), низ sticky; `::backdrop` — `alpha.backdrop` без blur.
- **`<Sheet>`** < 37.5em — снизу, до `92dvh` (`interactive-widget=resizes-content` ужимает `dvh` под клавиатуру), радиус 16 16 0 0, шапка 56 с `x` 48, **без ручки** (drag — P1), Primary L sticky внизу; ≥ 37.5em — панель у `inline-end` 400 × 100dvh. `#napisat` (convert) ≥ 37.5em — панель 400 у правого нижнего угла, inset 24, высота по содержимому.
- **Поповер** («{Раздел} ▾» подменю ЖК): ≤ 320, `chalk-0`, радиус 8, `--shadow-1`, пункты 56, anchor positioning; фолбэк — `absolute` под кнопкой, z 70.
- **`<Toast>`**: ≤ 400, padding 12 16, ink-900/`night-text` 14/20, радиус 8, `--shadow-1`, `popover="manual"`, `role="status"`, `x` 44; мобайл — по центру, `bottom: calc(var(--dock-base) + 16px)`; десктоп — справа снизу 24.
- Полноэкранные: вьюер плана `chalk-50`, лайтбокс `pine-950`. `#cell-preview` — §30.14.4.

### 30.7.4 `<Badge>`

`size="m"` (умолчание) — 24, padding 0 8, радиус 2, Onest 500 12/16, `uppercase` +.04em, иконка 16, gap 4, `nowrap`, `min-inline-size` в `ch` (CLS). `size="s"` — 20, padding 0 4: только `ai` на кадрах < 160 px («ИИ»). Виды MVP: `ok` (`status-ok`) — «Сдан · ключи сразу» + `key-round` · `warn` (`status-warn`) — **только «Бронь»** + `lock` · `neutral` (`chalk-100`/ink-900) — «Строится · IV кв. 2027» + `hard-hat`, «С отделкой», «Терраса», «Сад», рубрика · `brand` (`pine-700`/`chalk-0`) — «Старт продаж · {date}», две версии `data-before`/`data-after` (D83) · `promo` (`copper-600`/`chalk-0`) — `offer.chip` («−5 % · до 30.11», D54) · `outline` (рамка 1 `stone-600`, `stone-700`) — «Образец · демо», очередь `concept` · `ai` — §30.12. `info` — P1. Тексты — 70.

### 30.7.5 Навигационные мелочи, таблица

- **`<Breadcrumbs items>`** — `<nav aria-label="Навигация по разделам"><ol>`, 14/20, «/» `stone-600`, последний `stone-700` + `aria-current="page"`, зона 44; мобайл — в строку, `overflow-x: auto`, прокрутка к концу (`scroll-snap-align: end` + 1 строка JS).
- **Пагинация** — ‹ 1 2 3 … 8 ›, 44 × 44, текущая ink-900/`chalk-0` + `aria-current`; мобайл «‹ 2 из 8 ›». Каталог — `<button>` «Показать ещё 24» Secondary M.
- **`SectionHeader`** — линия (только `.page--show`) → eyebrow → H2 → лид → «Все …» Tertiary. **Пусто** — `search` 40, чипы ослабления «Убрать «до 20 млн» → 36», [Сбросить]. **Скелетон** — `chalk-100`, без shimmer.
- **`.data-table`**: 14/20 tnum, шапка 500 `stone-700`, строки ≥ 56 (каталог 64), рамка-низ `chalk-300`, числа вправо, `aria-sort`; < 37.5em — `role="region" tabindex="0"` со скроллом, первая колонка sticky, **цена — вторая**, колонки не прячем.

## 30.8 Навигация и служебные слои

| Элемент | < 64em | ≥ 64em |
|---|---|---|
| `DemoBar` (D80) | 28, `chalk-200`/ink-900, 500 12/16 (с 24.375em 13/16), padding 0 8, одна строка ≤ 48 знаков на 320; первый ребёнок — skip-link `.vh`, при фокусе ink-900/`chalk-0` 14/20, padding 8 12 | ≤ 70 знаков |
| Шапка (D88 п. 1) | 56: вордмарк 20, ☎ ♡ ≡ по 48; уходит вниз-скроллом (порог — 40-motion), на `/zhk/**` не возвращается | 72: вордмарк 24 · меню 500 16/24, gap 24 · номер `tel:` Onest 500 16 tnum · ♡ ⇄ 48 · CTA M; **64–79.99em:** меню 500 15/20, gap 16, ⇄ скрыт, CTA «Записаться» (`aria-label` «Записаться на показ»), «Акции» и «Стройка» при нехватке — в «О компании ▾» (`[header-fit]`) |
| CTA шапки · состояния | над hero T01, T03 — прозрачная, ink-900; иначе `chalk-50` + рамка-низ `chalk-300` | то же; CTA Secondary до `hero-passed`, затем Primary; T07, T08, T08t — всегда Secondary |
| Счётчик ♡ ⇄ | pill 20, `pine-700`/`chalk-0` 12/20 600, `top/right: 6px`; `hidden` при 0 | то же |
| Мега-меню | — | `chalk-50`, рамка-верх `chalk-300`, `--shadow-1`, padding-block 32; «Проекты» — 5 × `ZhkCard menu` + ссылки 16/24; **без цен и счётчиков** (D89 п. 6) |
| `#menu` | `<dialog>` на весь экран: шапка 56 → номер текстом 600 18/24 → Secondary L «Подобрать квартиру» → пункты 56 (18/24 500, группы `<details>`) → ЖК со стадией 14/20 → «Написать в MAX», «Написать во ВКонтакте», «Электронная почта» — строки 48 с иконкой → «Новости в Telegram» (`telegram` 20) отдельной строкой → sticky Primary L «Записаться на показ» | — |
| Подменю ЖК (D88 п. 2) | полоса 48 на `/zhk/**` при `scrollY > var(--header-h)`: `‹` 48 (`aria-label` «Все проекты») · имя ЖК 600 16/20 ellipsis · «{Раздел} ▾» (поповер, `aria-current`) · ≡ 48; `chalk-50`, рамка-низ `chalk-300` | sticky `top: var(--header-h)`, 56, 14/20 500, **без CTA**; активный — полоса 2 `--zhk-fg`; на 1024 при 9 пунктах — `overflow-x: auto`, текущий в поле зрения |
| Бар (D53, §1.2 А) | `.mobilebar` — `container: bar / inline-size`, 56 + safe-area, `chalk-0`, рамка-верх `chalk-300`, `--shadow-1`; ряд — `grid-template-columns: repeat(var(--bar-icons), 64px) 1fr`, gap 4, padding 4 8; слот 64 × 48 (бар 56 минус padding) — иконка 24 + подпись 12/16 500 ≤ 8 знаков; Primary M с `barLabel`, `aria-label` начинается с видимого. `@container bar (width < 22.5em)` — первый слот скрыт. `lot` — колонки `minmax(104px, max-content) 64px 1fr`: цена 600 16/20 tnum + площадь 12/16 `stone-700`; «Записаться», `@container bar (width >= 25em)` — «Записаться на показ». Виден с первой отрисовки; скрыт при `html.cta-in-view`, `dialog[open]`, клавиатуре | — |
| Нижний слой | один фиксированный: бар · cookie · `#cell-preview` (D88 п. 4) | cookie |
| `CookieBanner` (D42) | в слоте бара сразу, ≤ 64: 12/16 ≤ 2 строк + [Принять] [Отклонить] Secondary 48 равные; стили — в критическом CSS | карточка 360 слева снизу 24, padding 16, кнопки M |
| Футер | `.surface--dark` с `--color-bg: var(--pine-950)`; состав — 20 §20.2.8; колонки — `<details>` 56, «Связь» первой и открыта; ссылки 14/20, зона 44 | 5 колонок: заголовок 600 14/20 `night-text`, ссылки 14/20; вордмарк 32; юр. полоса во всю ширину 14/20 `night-muted`, рамка-верх 1 `pine-800`, открыта |

FAB «Написать» — P1 (`FloatWrite`, D74).

## 30.9 Карточки и превью

### 30.9.1 `ZhkCard` (complex)

**Состав** (кроме `menu`): кадр `{zhk}-EXT` (бейджи ≤ 2 ↗ — стадия → акция; метка ИИ ↙) → `<h3>` — ссылка-растяжка на `/zhk/{zhk}/` → слоган 500 16/24 `--zhk-fg` → локация 14/20 `stone-700` → `HorizonMeter line` → очереди 14/20 (без `concept`, D82) → факты 500 18/24 tnum (`[data-price]`, `[data-count]`) → CTA (z 1; Primary нет) → Dz (ссылки — `position: relative; z-index: 1`). CTA «О проекте» нет. Корень — `<article class="zhk--{id}">`.

| Вариант | Где (раскладка — 20) | Кадр < 37.5em · 37.5–64em · ≥ 64em | Имя | Состав · CTA | DOM |
|---|---|---|---|---|---|
| `feature` | T01, флагман `vl` | `~4x5` · мастер 16:9 · `~5x3` (колонки 1–2, высота = кадру `grid`) | SS4 `--fs-h3s` | полный · Secondary M | ≤ 30 |
| `grid` | T01, остальные | `~3x2` · `~4x5` · `~4x5` | SS4 `--fs-h3s` | полный · Secondary M | ≤ 30 |
| `list` | T02 | `~3x2`: стопка · кадр 1/2 · кадр 5/12 + текст 7/12 | SS4 `--fs-h3s` | полный · Secondary M | ≤ 30 |
| `compact` | B12, T15, «О ЖК» лота, T22, `/o-kompanii/` | `~3x2` | Onest 500 `--fs-h4` | без слогана, `HorizonMeter`, очередей; факты 14/20 · Tertiary «Выбрать квартиру →» | ≤ 16 |
| `menu` | мега-меню | `~4x3` | Onest 500 16/24 | «{highway} · {km} км» 14/20 `stone-700` + бейдж стадии; карточка — ссылка; **без цен, счётчиков, Dz, `HorizonMeter`** | ≤ 8 |

| `saleState` | Факты | Бейдж стадии | CTA |
|---|---|---|---|
| `presale` | «от … · цены на {asOf}» · «{n} квартир и {m} ТХ со старта продаж» | `brand` «Старт продаж · {date}» | «Планировки и цены» → T06 |
| `sale` | «{S1}–{S2} м² · от … · {n} в продаже» | `neutral` «Строится · {quarter}» | «Выбрать квартиру» → T04 |
| `built` | то же | `ok` «Сдан · ключи сразу» | «Выбрать квартиру» → T04 |

Dz — `zhk` (у `built` — вариант ввода). `concept` в `ZhkView.saleState` не бывает (vl-2 — очередь). Числа — `zhkFacts()` (ВЛ = vl-1), тексты — 70. **«1 + 4» без сирот** (порядок — 20): ≥ 64em — 3 колонки: `feature` (1–2) + `grid`, ниже 3 × `grid`; 37.5–64em — `feature` во всю ширину + 2 × 2; мобайл — стопка. T02 — `list` стопкой через 48.

### 30.9.2 `LotCard` (catalog), `PlanCard` (lot)

| | `tile` (≥ 37.5em; 270–310 × ≈ 400) | `row` (< 37.5em; 328 × ≥ 136, на 320 — ≥ 160) | `compact` (240 × ≈ 300; B20) |
|---|---|---|---|
| Бокс | `chalk-0`, радиус 8, рамка 1 `chalk-300`, padding 16; hover — рамка `stone-600`, план `scale(1.02)`; бейджи ≤ 2 слева сверху; ♡ ⇄ 40 (зона 48) справа; план 8:7 `contain` | grid `112px 1fr`, gap 12, padding 12; план 112 × 98, бейдж ≤ 1 поверх; **только ♡** 48 | как `tile`, padding 12; бейдж ≤ 1; ♡ 40 (зона 48) |
| Строки | «2-комнатная (евро-3) · 64,8 м²» 500 16/22 ≤ 2 строк (растяжка) → цена 600 `--fs-price` tnum → «{ppm} тыс. ₽/м²» 14/20 `stone-700` → «Тихий затон · корп. 1 · эт. 5/9» 14/20 (ЖК — при `showZhk`) → `HorizonMeter line` → «Ключи — III кв. 2027» 14/20 `stone-700` → Tertiary S «Рассчитать платёж →» | «2-комн. (евро-3) · 64,8 м²» 600 16/20 ≤ 2 строк, отступ под ♡ → цена 600 18/24 → «Тихий затон · эт. 5/9» 14/18 → `HorizonMeter line` → срок 14/18 `stone-700` отдельной строкой | заголовок 500 16/22 → цена 600 18/24 → «{ЖК} · эт. 5/9» 14/20 |
| DOM | ≤ 24 | ≤ 20 | ≤ 16 |

- «Рассчитать платёж» (→ `#raschet` лота) — **только `tile`**: в DOM всегда; при `(hover: hover) and (pointer: fine)` — `clip-path: inset(0 0 100% 0)` до `:hover`/`:focus-within` (место зарезервировано, CLS 0), на touch видна. ₽/мес, ставок, ПСК в карточке нет (D12). «251 000 000 ₽» в 24 px — 175 ≤ 238 ✓.
- План — `<img src="/plans/{zhk}-{plan}{-m}.svg" width height alt="">` (зеркальная — файл `-m`); первые 4 (мобайл 2) `eager`, прочие `lazy`. ♡ ⇄ — `<button aria-pressed>` над растяжкой. Тексты — слоты `lotSlots()`; Dz — у контейнера выдачи; корень — `zhk--{id}`. ТХ: план 1-го уровня, «2 уровня · участок 3 сот.» вместо этажа.
- **9-я ячейка** T15, T16 — плитка квиза того же бокса: `.surface--dark`, H3 `--fs-h4`, строка 14/20, On-dark M.
- **`PlanCard`** `tile` — бокс `LotCard tile`, миниатюра 8:7, «1-комн. (евро-2) · 44 м²» 500 16/22 (растяжка на T07), строка 14/20: `sale` — «от {priceFrom} млн ₽ · {freeCount} свободно» (`[data-price]`), `presale` — «Цена со старта продаж от …», `soldout` — «Нет в продаже» `stone-700`; ≤ 14 узлов. `row` — сетка `LotCard row`.

### 30.9.3 `NewsCard`, `OfferCard`, строки

- **`NewsCard`** (content): обложка 4:3 `~4x3` (`cover` обязателен, D95 п. 3) → `<time>` 12/16 `stone-700` → бейдж-рубрика → заголовок 500 20/26 ≤ 3 строк → лид 14/20 ≤ 2 строк; растяжка; ≤ 14 элементов. ≥ 64em — 3 колонки, первая на 2 **только при** `(n + 1) % 3 === 0`; мобайл — первая 4:3, остальные строкой 96 × 72 + заголовок 16/22.
- **`OfferCard`** (buy): кадр 4:3 ЖК → `promo` → заголовок 500 20/26 (без чисел и %, D54) → условия 14/20 ≤ 3 строк → `Disclaimer offer` и Dz → «Условия акции →».
- **Документ** (≥ 64): `file-check` 24 · название 16/24 500 · «PDF · 2,4 МБ · {date}» 14/20 · `outline` «Образец · демо» · `download` 48. **Паркинг** (D25): ЖК · очередь · «{count} мест · свободно {free} · от {priceFrom}» · Secondary S «Получить список».
- **Коммерция** T25 — `.data-table`, «Цена с НДС, ₽» (D24). **Сравнение** (≤ 4): колонка признаков 200 sticky, sticky-шапка — план 96 · цена · `x` (её высота → `--sticky-extra`), строка «Вид из окон» — `viewLine()`, «Только различия» — `pine-50` + 600; мобайл — 2 колонки с `<select>`.

### 30.9.4 Пропорции, бюджеты, `sizes`

`SIZES_3` = `(min-width:100em) 459px, (min-width:80em) calc((100vw - 176px) / 3), (min-width:64em) calc((100vw - 128px) / 3), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)`.
`SIZES_2` = `(min-width:100em) 704px, (min-width:80em) calc((100vw - 152px) / 2), (min-width:64em) calc((100vw - 104px) / 2), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)`.

| Место | Кадр < 37.5em · 37.5–64em · ≥ 64em | AVIF, предел | `sizes` |
|---|---|---|---|
| Hero T01 · T03 (D38) | `~m115` · `~3x2` cover · мастер 16:9 / `~21x9` | 768w ≤ 42 (D76), 1920w ≤ 150 | `100vw` |
| `ZhkCard feature` | `~4x5` · мастер · `~5x3` | 1080w ≤ 90 | `(min-width:100em) 950px, (min-width:64em) 66vw, calc(100vw - 32px)` |
| `ZhkCard grid`, `compact` | по §30.9.1 | 540w ≤ 40 | `SIZES_3` |
| `ZhkCard list` | `~3x2` | 540w ≤ 40 | `(min-width:64em) 40vw, (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)` |
| `ZhkCard menu` | `~4x3` | 320w ≤ 12 | `(min-width:100em) 269px, 18vw` |
| `GalleryStrip` | `~4x5` · `~4x5` · 3:2 | 540w ≤ 40 | `(min-width:100em) 336px, (min-width:64em) calc((100vw - 152px) / 4), 85vw` |
| Интерьер, двор · вид | `~4x5` · 3:2 · 3:2 / `~21x9` · вид `~win-3x2` / `~win-21x9` | 1440w ≤ 160 · ≤ 90 | `(min-width:64em) 58vw, 100vw` |
| Новость, акция · строка | 4:3 · 96 × 72 | 540w ≤ 45 · ≤ 12 | `SIZES_3` · `96px` |
| Стройка | 16:9 | 1440w ≤ 60 | `(min-width:64em) 50vw, 100vw` |

Наборы `widths`, `q` и загрузка — 90 §90.15.3 (`lib/images.ts` переносит их, 60 §60.9); T02 берёт кадры и ширины карточек T01, [320, 640] — только `menu` (D95 п. 9). План — SVG: миниатюра 2–8 КБ gz; инлайн T07/T08 ≤ 4 КБ br и ≤ 120 узлов (D77). `focus`, `horizonY` — из манифеста; `cover`-кадрам — `.fy-{0|25|50|75|100}` (вертикаль `object-position`); фон бокса до загрузки — `--color-surface-alt`, до прихода кадра — весовой плейсхолдер (D95 п. 5); inline `style` запрещён. LCP — `priority` → `fetchpriority="high"` + preload с `imagesrcset`/`imagesizes`/`media`; прочие — `lazy` + `decoding="async"`.

## 30.10 Бейджи: правила

`badgesFor(entity, ctx)` — `src/lib/catalog/status.ts` (data) с vitest; `<Badge>` только рисует. ≤ 2; порядок — лот: акция → отделка → терраса/сад; ЖК: стадия → акция. Числа и даты — из данных, даты — версиями D83.

«Сдан · ключи сразу» `ok` — очередь `built` · «Строится · {quarter}» `neutral` — `sale`, квартал `keysByDdu` · «Старт продаж · {date}» `brand` — `presale` и 30 дней после старта · `offer.chip` `promo` — применимая акция, истёкшие исключены (D54) · «С отделкой», «Терраса», «Сад» `neutral` — отделка не по умолчанию; терраса; сад · «Бронь» `warn` — лот `reserved`. **В MVP нет:** «Осталось {n}» (P1, только по `status.json`, D19, D54), «Вид {km} км» (вид уже в `HorizonMeter line`), «В вашем бюджете» (P1, D51).

## 30.11 `<HorizonMeter>` (core, D66)

Данные `view {side, band, horizonKm, openSectorDeg, sunHoursMarch, note, asOf}`. **Без `note`/`asOf` сборка падает; у очереди `concept` не рендерится; число = JSON каталога.** **Текст — только `viewLine(view)`** (data): «Вид на {km} км» · «Окна на {лес · парк · воду · овраг · луг · долину}» · «{h} ч солнца в марте». Километры — `lib/format.ts`: < 1 км — метры шагом 50, до 15 — «1,4 км», «12 км», > 15 — «15+ км».

- **`line`** (`LotCard tile`/`row`, `ZhkCard`, `#cell-preview`): иконка 16 + 500 14/20 tnum `--zhk-fg`; иконка — по ветке `viewLine`: км → `horizon`; `forest` → `tree-pine`; `park`, `ravine` → `trees`; `water` → `waves`; `meadow`, `valley` → `sprout`; солнце → `sun`. Срока ввода в строке нет.
- **`scale`** (лот: вкладка «Вид» или строка «Вид из окон» в «Характеристиках», D65): `viewLine(view)` + « · {deg}°» 500 16/24 (сектор — только здесь); шкала 240 × 8 — трек `chalk-200`, заполнение `--zhk-fg` `scaleX(horizonKm/15)` (≥ 4 px), засечки 0/5/10/15 12/16 `stone-700`; оговорка 14/20 «оценка, не гарантия» (70); `role="img"` + `aria-label` = видимой строке; M26. При `horizonKm < 1` шкалы нет — строка `note`.
- **`block`** (T01 «Сколько видно из окон» на `dark`, D89 п. 1; T03 `#gorizont` на `tint`): 5/12 — «12 км» SS4 `--fs-display`, три шкалы полос D48 («1–2 эт. · 8 км», «3–4 эт. · 12 км», «крыша · 14 км» (`vl`: 4 этажа, D48)), «3,57·√h» 12/16, оговорка 14/20; 7/12 — кадр `{zhk}-VIEW-{side}-high~win-21x9` (мобайл `~win-3x2` сверху) + метка ИИ + подпись 14/20 (70). На `dark`: трек `pine-800`, заполнение `pine-300`, текст `night-text`, засечки `night-muted`. У ЖК с `horizonKm < 1` на всех полосах — вместо числа и шкал `note` SS4 `--fs-h3s`, H2 «Что за окном».
- Фильтр «Вид дальше 5 км · {n}» — `<Chip>` с `horizon` 16 (`view=far`).

## 30.12 Юридические и демо-элементы (вид; тексты и логика — 70)

- **`<Disclaimer>`:** `zhk`, `price`, `render`, `demo` — 14/20 `stone-700`; `installment`, `offer` — ink-800; ссылки подчёркнуты + `external-link` 16; не сворачиваются; место — D89 п. 7. `variant`: `footer` — `night-muted`; `bar`, `form` — 12/16; `og` — 18/24; `pdf` — 8/10 pt. `render` — под галереей T13, под `GalleryStrip` T03 и в футере, не под hero (D89 п. 8). `price` выдачи (T04, T05, T15, T16, квиз) несёт строку «вид — оценка по рельефу на {asOf}, не гарантия» (70).
- **`[data-ad]`** — `section`, `chalk-0`, рамка `chalk-300`, радиус 8, padding 24 (мобайл 16); `order`, `grid-area`, `*-reverse` внутри — ошибка гейта. **`mortgage`** (один на странице — `#raschet`, D85): `part="head"` — `.ad-psk` `font: var(--ad-psk)` (Onest 600 20/28), условия и `.ad-rates` 500 16/24; результат — `.ad-psk-calc`, платёж, «затем … ₽/мес», «Итого» — `font: var(--ad-result)` + `.num`, `.ad-psk-calc` в DOM раньше платежа, крупнее нет ни одного узла с цифрой. **`.ad-warn`** — полоса во всю ширину, `chalk-200`, Onest 600 `var(--ad-warn-fs-{s|m|l})`/1,33, padding-block ≤ 12, ink-900; в рантайме не меряем. Высота секции — ≤ 1 400 на 360, ≤ 900 на 1440.
- **Метка ИИ** `<Badge kind="ai">` (`.badge--ai`, ставит `<Img>` по `manifest.ai`, D80): `alpha.label-bg`/ink-800, padding 2 6, 12/16 500, `uppercase` +.08em; `absolute`, inset 12 слева снизу (кадр < 240 — 8; угол занят — справа); `aria-hidden="true"`, раскрытие — в `alt` («ИИ-иллюстрация вида …», «ИИ-изображение: …», «ИИ-визуализация: …»). Кадр < 160 px — `size="s"` «ИИ».
- Подпись D82 под `vl-EXT`, `vl-AER`, V1 — 14/20 `stone-700` под кадром (мобайл) или в плите; место — 20.

## 30.13 Блоки ЖК, главной и лота

### 30.13.1 Hero (complex)

- **< 64em** (D38): кадр `block-size: clamp(13rem, 50svh - var(--demo-h) - 1.5rem, 87vw)`; < 37.5em — `~m115`, 37.5–64em — `~3x2`; `object-fit: cover` + `.fy-*`; горизонт — низ кадра; под кадром — H1 `.main` SS4 → `.rest` → факты 500 16/20 tnum → CTA L ◀ (< 37.5em — 100 %) → Dz; метка ИИ ↙, бейдж ↘. Порядок — 20 §20.5, §20.7.
- **≥ 64em:** кадр главной `max(640px, 88svh)` 16:9, ЖК — `aspect-ratio: 21/9`; плита `chalk-50` в колонках 1–6 / 1–5, низ = низ кадра, padding 48; горизонт — `::before` плиты от левого края вьюпорта (`left: -100vw` внутри `overflow: clip` hero); метка ИИ ↘; на T01 над ней — ▶ / пауза V1 44 (40-motion, D39), видео — тем же боксом поверх `<picture>`.
- **Док-поиск T01** ≥ 64em под кадром: 72, `chalk-0`, рамка-верх `chalk-300`; поля M 48 «Проект · Комнаты · Цена до» + [Показать квартиры] Secondary M **без числа** (D89 п. 6).

### 30.13.2 «Паспорт», «Минуты», стройка (complex)

- **«Паспорт»** = B01 (D89 п. 3): `tint`; 6 фактов — значение SS4 `--fs-h3s` tnum + подпись 14/20 `stone-700`; ≥ 64em — 6 × 2/12 с разделителями 1 `--zhk-line`, ниже — 2 × 3; под ними `<dl>` 14/20 из 4 строк (класс, отделка, ввод, «до МКАД утром / вечером»). Цен и «в продаже» нет; числа — `zhkFacts()`.
- **«Минуты»** (B06): «25–30» SS4 `--fs-stat` + «мин» 500 16/24 → куда 16/24 500 → «будни 8:00 · вечером 19:00 — 40» 14/20 → источник 12/16 `stone-700`; рядом — `LocationScheme` файлом в боксе 4:3.
- **Стройка** (D47): 4 месяца секциями, сверху чипы-якоря 44; месяц — H2 `--fs-h4` + `<time>`, кадр 16:9 + метка ИИ + «ИИ-изображение, не реальная съёмка» (70), корпуса «К1 · 72 % · каркас 9/9» 14/20 + полоса 8 (`chalk-200`/`pine-700`, `scaleX`), источник 14/20; проценты — `progress` (D95 п. 6). B09 «Фото готового ЖК» (`sg`, `sl`) — 3 кадра 3:2 в ряд, мобайл — snap-ряд 85 %.

### 30.13.3 `GalleryStrip`, лайтбокс, `EscrowSteps`, калькулятор, квиз

- **`GalleryStrip`** (T03, D89 п. 2, без острова): 6 кадров — `<a>` на T13 с якорем; < 64em — `scroll-snap` ряд, кадр 4:5 шириной 85 %, gap `--gutter`; ≥ 64em — 4 × 3:2 (5–6-й `display: none`, `lazy` их не грузит) + Tertiary «Все {n} изображений →»; метка ИИ на каждом; `render` под лентой.
- **T13** — сетка 3:2 (2 / 2 / 3 колонки), кадр — `<button>`; лайтбокс — `<dialog>` на весь экран `pine-950`: `contain`, snap-ряд без автопрокрутки, ‹ › ✕ 48 `on-dark`, «3 / 12» и подпись под кадром 14/20 `night-text`.
- **`EscrowSteps`** (buy): «01…05» SS4 `--fs-h3s` `pine-700` + заголовок 16/24 500 + текст 14/20; ≥ 64em — в ряд, номера соединяет линия горизонта; мобайл — столбец.
- **Калькулятор** (`<Raschet>` лота, T18, Г1): `<Tabs>` снаружи над `#raschet` и `#rassrochka` (у `built` — только ипотека); ≥ 64em — `.split-7-5`, результат sticky `top: calc(var(--header-h) + var(--subnav-h) + 16px)`; мобайл — стопка. Сводки в баре нет; на T03 калькулятора нет. Боксы — §30.12.
- **Квиз, `FamilyCheck`:** прогресс 4 px `pine-700` на `chalk-200` + «Шаг {i} из {n}» 14/20; вопрос `--fs-h4`; ответы — радио-карточки; «Назад» Tertiary, «Далее» Primary M; результат — `LotCard` по ширине.

### 30.13.4 Лот (lot)

- **Вкладки** D65 «План · Этаж · Генплан · Вид» — `<Tabs>` 48; «Вид» — только при кадре в манифесте, иначе три. Мобайл — все панели в одном боксе 328 × 224 (`aspect-ratio`), цена при смене вкладки не прыгает; без JS — панели подряд. «План» — `<PlanSvg>` + [Мебель] [Размеры] [⛶] 44; «Этаж» — `<FloorScheme>`; «Генплан» — `<img>` файла корпуса + ссылка «Генплан ЖК»; «Вид» — `~win-3x2` (< 600) / `~win-21x9` + метка ИИ + `HorizonMeter scale`.
- **≥ 64em:** 7/12 — вкладки + вьюер 4:3 (755 × 566 на 1440); 5/12 sticky `top: calc(var(--header-h) + var(--subnav-h) + 16px)` — H1 (D90) → мета 14/20 + ♡ → `HorizonMeter scale` → цена 600 `--fs-price` tnum → ₽/м² + «Рассчитать платёж ↓» → Dz → [Записаться на показ] L ◀ → [Запросить бронь] M + подпись 14/20 → ♡ ⇄ ↗ 🖨 48. Мобайл — тот же порядок под панелью; координаты — 20 §20.10.
- «Эта планировка на других этажах» — `.data-table` ≤ 8 строк (№ · этаж · цена · статус) + ссылка на T07; B20 — 4 × `LotCard compact` (≥ 64em — в ряд, мобайл — snap-ряд).

## 30.14 Чертёжный язык (plans, lot)

**Общее.** Линии ink-800 1–1,5 (тонкие — `vector-effect: non-scaling-stroke`); вода `sky-100`, лес и парк `moss-100`, проезды `chalk-200`, участок `chalk-100`. **Текст — `<text>` (D77):** инлайн — шрифт страницы, классы `plan-*` (CSS — `src/styles/plans/**`); **файлы `/plans/*.svg` — только атрибуты**, без `<style>`, `class` и внешних ссылок; в `<img>` шрифт страницы недоступен, поэтому в файлах из текста — только номера пинов, «К{n}» и масштаб (`font-family="Arial, sans-serif"` 600), слова — в HTML-списке. PNG — resvg с TTF §30.4.1. **Инлайн** — только план в 1Э T07/T08, генплан T10, локация T12, схема этажа лота; прочее — `<img loading="lazy" width height>` (`[svg-inline]`). A11y: `role="img"` + `<title>` + HTML-дубль (экспликация, списки корпусов и точек); `<a>` в SVG — `aria-label` начинается с видимого текста. **< 600 px подписей нет:** генплан и локация — пины 28 (`chalk-0`, рамка 1,5, номер 13/600) + список. Вес: генплан ≈ 7 КБ br, локация ≤ 8 КБ br, план — §30.9.4.

### 30.14.1 `<PlanSvg>`

| Элемент | Стиль |
|---|---|
| Стены `plan-wall` | залитые полигоны ink-800: наружные 300 мм, внутренние 100–200; один `path` |
| Окна · двери | разрыв + 3 линии `stone-700` 1 px · полотно 1,5 ink-800, дуга 0,75 `stone-500`; по одному `path` |
| Помещения | `plan-room` жилые · `plan-kitchen` · `plan-wet` санузлы · `plan-store` кладовая, гардероб · `plan-hall` холл; `path` на помещение |
| Терраса, сад, лоджия | `chalk-0` + штриховка 45° шаг 6, штрих 1 `chalk-300` (`<pattern>`) + контур 1 `stone-600` |
| Мебель · размеры | 1 px `stone-500`, один `path` · выносные 0,75 `stone-600` одним `path`, числа 12 `stone-700` |
| Подписи `plan-label` | **только название помещения** 500 12 ink-800 в центре; площади — в HTML-экспликации (D90); не влезает — номер 12/600 в круге 20 + строка экспликации |
| Ориентация | роза «С» 24 справа сверху |

- **Масштаб подписей:** 12 px в единицах SVG при боксе 328; `--plan-k` по container query `plan`: < 480 → 1, 480–719 → .62, ≥ 720 → .45; подпись масштабируется вокруг центра (`transform-box: fill-box; transform-origin: center; transform: scale(var(--plan-k))`), итог 11,8–17,5 px. «Не пересекаются» — по метрикам TTF при `--plan-k` 1 и .45 (D75) и скриншотами 320 и 1440.
- **Инлайн** (T07, лот): бокс 328 × 224 / 4:3 (755 × 566 на 1440), padding 16, `chalk-0`; [Мебель] вкл., [Размеры] выкл. — `<button aria-pressed>` 44; уровни ТХ — сегмент; зеркальная — на сборке. Под планом — `.data-table` «Экспликация» (T07 — номинал, T08 — площади лота).
- **Миниатюра** `/plans/{zhk}-{plan}{-m}.svg`: стены, окна, двери, заливки; без текста, мебели, размеров, розы; толщины под бокс 240. **PNG** `…{-m}.png` (2000 px): фон `chalk-0`, поле 80, без размеров, названия 32 px Onest 500, линии × 2,5.
- **Вьюер** `#plan-viewer` (D45): [⛶] `maximize-2` 48 → `<dialog>` 100dvw × 100dvh `chalk-50`; ✕ 48 справа сверху; [+] `zoom-in`, [−] `zoom-out`, [Сброс] (текстом) — 48 справа снизу; pinch 1–4×, двойной тап 2,5×; `touch-action: none` только на холсте.

### 30.14.2 Схема этажа, генплан

- **`<FloorScheme>`** (D65, инлайн на лоте, ≈ 50 узлов): контур секции 1,5 ink-800 на `chalk-50`; ядро `chalk-200` + `elevator` 16; позиции — прямоугольники со статусами §30.3.3 и номером 12/600; текущая — `pine-700`; `free`/`reserved` — `<a>` на лот («118 — 2-комн., 64,2 м², свободна»); «Схема, не в масштабе» 12/16 `stone-700`.
- **`<GenplanSvg>`** — `full` (инлайн T10) и `preview` (файл `/plans/genplan-{zhk}.svg`); на лоте — `/plans/genplan-{zhk}-k{n}.svg` (D65). `chalk-50`, север вверху, линейка «50 м». `full`: корпус — `<a>` `chalk-200` + 1,5 ink-800, ≥ 600 подпись «К2 · 12 свободно» 13/600, `aria-label` «К2 · 12 свободно, корпус 2, 9 этажей»; hover/focus — `pine-50` + 2 `pine-700`; продан — `sold-100` без ссылки; ТХ — `cedar-100`; очередь `concept` — пунктир 1,5 `stone-600`, без ссылки и цифр; < 600 — пины; список корпусов — всегда; состояние — `#k2-e7`. Файлы — без ссылок и слов, номера корпусов; в файле корпуса он залит `pine-700`, номер `chalk-0`.

### 30.14.3 `<LocationScheme>` (D64)

`full` и `portfolio`; инлайн — только T12; прочие места — файл `/plans/lokaciya-{zhk|portfolio}.svg` в боксе 4:3 + HTML-список. viewBox 4:3; МКАД — дуга 2 ink-800; шоссе 1,5 ink-800 + номер; ж/д и МЦД — пунктир 1,5 `stone-600`; вода `sky-100`; лес `moss-100`; ЖК — пин 28 `--zhk-tint` + рамка 2 `--zhk-fg` (в файле — цвета ЖК атрибутами); инфраструктура — круг 24 `chalk-0` + рамка 1 ink-800 + иконка 16 группы «Место» (в файле — путь иконки); масштаб «5 км»; рядом — список и Tertiary «Открыть в Яндекс Картах ↗» (в демо — направление).

### 30.14.4 Шахматка (lot; D43, D44, D91)

```
[Пропустить шахматку]                                               skip-link .vh, виден при фокусе
[К1 · 12] [К2 · 8] [К4 · 31] …                                      чипы-ссылки 48 × ≥ 52
[В ячейке ▾ Цена] [Фильтры · 2] [Списком ↓]                         тулбар 48
[■] Свободна [/] Бронь [x] Продана [:] Не в продаже [▢] Подходит    легенда 14/20, образцы 16 × 16
Корпус 4 · секция 2 · 9 эт. · 12 свободно                           <caption> 16/24 600
     +----+----+----+----+----+----+
  9  | 2к | x  | 1к | /  | x  | 3к |   th 32: sticky left, chalk-50, 13/16 600 stone-700 tnum
     |18,4|    |11,2|lock|    |24,9|   td w × 44, зазор 3, радиус 2; 12/16 600 + 12/16 400 tnum
```

- **Ширина** < 64em: `w = min(48, (W − 32 − 3n)/n)` — `table-layout: fixed; inline-size: 100%; border-spacing: 3px`, `.chess--n6…n9` дают `min-inline-size: calc(32px + n × 35px)`; скролл только при `w < 32`, в `role="region" aria-label tabindex="0"` с тенями на краях. ≥ 64em — 56, при n ≥ 8 — 48 (класс на сборке); секции — `flex-wrap: wrap; gap: 24px`.
- **Ячейка** (≤ 4 элемента): `<td class="c--free"><a href data-price>2к<br>18,4<span class="vh"> млн ₽, кв. 118, 64,2 м², свободна</span></a></td>`; первая строка 600 через `::first-line`; бронь — `c--reserved` + `lock` 12; продана — `<td class="c--sold"><span class="vh">кв. 148, продана</span></td>`, крест в `::before`; фильтр — `c--match`/`c--miss`; тип — по `roomsLegal` (студия — «ст»); ПХ — `rowspan="2"`, широкие — `colspan`, пустые — пустой `<td>`. «В ячейке» (`cell=price·area`) меняет только текст; `ppm`, `num`, тепловая карта — P1; состав тулбара — 20 §20.11.
- **`#cell-preview`** (D91 п. 6; `(pointer: coarse)`): немодальная `<section popover="manual" aria-labelledby>` в слоте бара (бар скрыт), ≤ 40svh, `chalk-0`, рамка-верх `chalk-300`, `--shadow-1`, padding 12 16; сетка `96px 1fr`: план 96 `contain` · заголовок «№ 118 · 2-комн. · 64,2 м² · эт. 7» 500 16/20 (`tabindex="-1"`, фокус при открытии) → цена 600 18/24 tnum → `HorizonMeter line` → [Открыть квартиру] Primary M; ♡ 48 и ✕ 48 справа сверху. Esc/✕ — фокус на ячейку; другая ячейка — содержимое меняется; повторный тап по той же — переход. Мышь и клавиатура — сразу на лот; hover-поповер ≥ 64em — P1.
- **Список под шахматкой** — `<ul>`, строки 56 «Кв. 118 · 2-комн. · 64,2 м² · эт. 7 · 18,4 млн ₽» (ссылка, цена в `[data-price]`); его якорь — цель skip-link и [Списком ↓] (В7). DOM T09 ≤ 1 500.

## 30.15 Иконки (файлы — media, `<Icon>` — core)

**Стиль:** сетка 24, штрих 1,5, `round`, `fill: none`, `currentColor`, `vector-effect: non-scaling-stroke`; размер — CSS места: 16 / 20 / 24 / 40 (12 — только `lock` в ячейке). Иконочный шрифт и растр — нельзя.

**Пайплайн (D77):** `src/assets/media/icons/{name}.svg` + `LICENSE.md` (Lucide ISC — `lucide-static@1.66.0` как есть; Simple Icons CC0, версия прибита в `package.json`; MAX — знак из пресс-кита, без лицензии — подпись «MAX»; заливка брендов — в файле). `scripts/media/build-icons.mjs` собирает `src/assets/media/icons.svg` (95 `<symbol id="i-{name}">`, ≤ 12 КБ br); core импортирует его `?url` → `/_astro/icons.<hash>.svg` (immutable). `<Icon name>` → `<svg aria-hidden="true" focusable="false"><use href="/_astro/icons.<hash>.svg#i-{name}"/></svg>`; 5 символов 1Э (`phone`, `heart`, `menu`, `x`, `play`) — инлайн в `Base` (≤ 1,5 КБ). Смысл — в видимом тексте или `aria-label` кнопки. В файлах `/plans/*` иконки — путями. **`[icon-set]`:** имя ∈ списку, символов 95.

```
UI (26)        menu x chevron-down chevron-left chevron-right arrow-right arrow-up-right search sliders-horizontal
               arrow-up-down layout-grid list map plus minus check circle-check lock maximize-2 zoom-in zoom-out
               play pause info external-link triangle-alert
Действия (12)  heart git-compare-arrows share-2 download printer file-text phone message-circle calendar
               calendar-check clock bell
Покупка (7)    percent calculator wallet landmark shield-check key-round hard-hat
Квартира (10)  ruler-dimension-line layers bed-double bath eye sun sunset moon compass building-2
Место (23)     map-pin tree-pine trees sprout waves sailboat school baby dumbbell bike dog shopping-bag store
               train-front car square-parking plug-zap fence cctv door-open concierge-bell land-plot file-check
Бренды (3)     telegram vk max
Свои (14)      horizon plan floor-plan facade-select elevator ceiling-height terrace window-panoramic storage
               finish stroller mcd trade-in installment
```

Свои (media): `horizon` — линия y15 (2→22) + пологая дуга (4,15)–(20,15) с вершиной y8 + засечка (12,15)–(12,18); `plan` — квадрат, Т-стена, дверь; `floor-plan` — этаж, 3 ячейки, коридор; `facade-select` — фасад 3 × 4, одно окно залито; `installment` — календарь + полоса 4 сегмента, 3 залиты; `mcd` — горизонталь с 3 станциями; `trade-in` — два дома и круговые стрелки; остальные — предмет по имени.

**Где:** ☎ `phone` (≥ 64em — номер текстом) · Написать `message-circle` · ♡ `heart` · ⇄ `git-compare-arrows` · ↗ `share-2` · 🖨 `printer` · фильтры `sliders-horizontal` · «Квартиры», «План» `plan` · «Этаж» `floor-plan` · ипотека `landmark` · акции `percent` · запись `calendar-check` · лист ожидания `bell` · «Новости в Telegram» `telegram`. Электронная почта — текстом. Стрелки в кнопках и ссылках — иконками.

## 30.16 Бренд, фавиконы, OG

### 30.16.1 Вордмарк и знак (core, `src/components/ui/brand/`)

- `wordmark.svg` — «Окоём», SS4 400 opsz 48 в кривых: контуры один раз сняты с TTF (fontTools `SVGPathPen`), кернинг выправлен руками, файл в git — это логотип, не текст в SVG (D77 — о подписях планов и OG). ≤ 2 КБ, `currentColor`; точки «ё» — часть знака; линия 1,5 px (при высоте 24) на `baseline + .12em` с выносом .5em вправо. Высота: шапка 20 / 24, футер 32, OG 40.
- `mark.svg` — «О», рассечённая горизонтом, viewBox 32: кольцо `cx16 cy15 r11` штрих 3 + `M2 19h28` штрих 2, `pine-700`.

### 30.16.2 Фавиконы (`scripts/media/build-icons.mjs` → `public/`)

`favicon.svg` (`pine-700`; в `prefers-color-scheme: dark` — `chalk-50`, это вкладка браузера) · `favicon.ico` 32 + 16 · `favicon-120.png` (на `chalk-50`) · `apple-touch-icon.png` 180 (`chalk-50` на `pine-700`, 60 %, без прозрачности) · `icon-192/512.png`, `icon-maskable-512.png` (знак 50 %) · `site.webmanifest` (`theme_color`, `background_color` `#F6F4EE`). Все 200 без редиректа.

### 30.16.3 OG (D62; `scripts/media/make-og.mjs`, media)

**10 файлов** `public/og/*.jpg`, 1200 × 630, JPEG q82, ≤ 120 КБ, IPTC у кадров ИИ. Текст — `<text>` в SVG-слое, resvg с `fontFiles` §30.4.1, `loadSystemFonts: false`. **Безопасная зона** x 60–1140, y 45–585. **Без цен, платежей, «%», ставок, счётчиков, дат легенды.** Строки — `scripts/media/og.config.mjs` (тексты 70, 08b), проверяют `lint-ads`, `lint-content`, `glyphs.mjs`.

| Файл | Шт. | Раскладка |
|---|---|---|
| `zhk-{slug}.jpg` | 5 | кадр `{zhk}-EXT~og` (1,91 : 1 по `focus`); плита `chalk-50` x 0–520, текст x 60–480: вордмарк 40 (y 69) → имя SS4 64/68 ≤ 2 строк (y 200) → локация 24/32 → слоган 500 24/32 `--zhk-fg` → линия 1,5 `stone-600` (y 430) → Dz `og` 18/24 + строка ИИ 18/24 до y 585 |
| `razdel-{kvartiry,kak-kupit,novosti,o-kompanii}.jpg` | 4 | `pine-950`; вордмарк `night-text`; заголовок SS4 64/68 ≤ 3 строк (y 200); линия 1,5 `pine-300` во всю ширину на y 430; «Демо-проект · компания вымышленная» 18/24 `night-muted` |
| `default.jpg` | 1 | как `zhk` с `vl-EXT`: «Дом с горизонтом», «5 жилых комплексов в Подмосковье», строка ИИ |

**Привязка — D62** (`ogImage()`, core): `/zhk/{zhk}/**` → `zhk-{slug}`; T15, T16, T25, T26 → `razdel-kvartiry`; T17–T20 → `razdel-kak-kupit`; T21–T23 → `razdel-novosti`; T27 → `razdel-o-kompanii`; T01, T02, T24, T28, T29 → `default`. Обложка новости — только `Article.image`. `og:image:alt` кадров ИИ — «ИИ-визуализация: …» (D80). **`[og]`** (qa-gates): 10 файлов 1200 × 630 ≤ 120 КБ; bbox текста в зоне (`og-layout.json` от `make-og`); `og:image` каждой страницы есть в `dist`. OG планировок — P1.

## 30.17 Ключевые экраны (схемы)

Координаты и порядок — только 20 §20.5–20.15 (D97); инварианты 1Э — `first-screen.mjs` (D98). ◀ — `[data-hero-cta]`, `===` — горизонт.

```
ГЛАВНАЯ · 360                        ГЛАВНАЯ · 1440 (контейнер 1312)
 демо 28                               демо · шапка 72 прозрачная: окоём · меню · +7 (495) … · ♡ ⇄ · [Записаться на показ]
 окоём          ☎ ♡ ≡  шапка 56        +--- кадр vl-EXT 16:9, max(640px, 88svh), дом в правых 60 % ---+
 +------------------------+            ===========================+ <- от края вьюпорта               |
 | кадр vl-EXT ~m115      |            | плита chalk-50, кол. 1–6  |                                   |
 | ИИ ↙        бейдж ↘    |            | H1 SS4 80/86 · .rest      |                       ▶ 44        |
 ==========================            | [Выбрать квартиру] L ◀    |                     ИИ ↘          |
 H1 .main SS4 · .rest                  | Dz                        |                                   |
 [ Выбрать квартиру ] L ◀              +---------------------------+-----------------------------------+
 Dz · чипы T16 44 · бар home           док 72: [Проект ▾] [Комнаты] [Цена до] [Показать квартиры]
```

ЖК — как главная, плита 5/12, кадр 21:9; каталог, лот, шахматка — §30.9.2, §30.13.4, §30.14.4, порядок — 20.

## 30.18 Запреты и обязательное ради Lighthouse 100

| Запрещено | Аудит · гейт |
|---|---|
| inline `style`; `<style>` в `.astro` целиком (и в SVG); `@import` | CSP · html-validate, `lint-styles` |
| CSS-фон, `lazy`, `content-visibility` у LCP и в 1Э | LCP · `lint-styles` |
| > 2 шрифтовых и > 1 картиночного preload на вьюпорт; Google Fonts, иконочный шрифт, курсив, пути глифов, opentype.js | критические байты · `budget`, `glyphs.mjs` |
| инлайн-SVG ниже 1Э | DOM, HTML · `[svg-inline]` |
| `backdrop-filter`, `filter: blur`, `mix-blend-mode`; `opacity` < 1 на тексте и как статус | TBT, `color-contrast` · `lint-styles`, axe |
| анимация `top/left/width/height/margin`, сдвиг sticky через `top`, статический `will-change` | CLS ≤ 0,01 · `lint-styles` |
| `100vw` в CSS-ширинах (кроме `left: -100vw` горизонта hero); `vh` у hero и шторок (→ `svh`/`dvh`); HEX вне токенов | overflow, `[no-hex]` |
| прелоадер, автокарусель, WebGL, Lenis/GSAP, scroll-jacking, GIF, Lottie, base64, WebP | TBT, вес · `budget` |
| `aria-label`, не начинающийся с видимого текста; ссылки в тексте без подчёркивания; цели меньше D102 без зоны | 2.5.3, `link-in-text-block`, `target-size` · axe |
| `data-*` вне §7.3 Е (под-тема, поверхность, статус ячейки — классами) | `[contract]` |

**Обязательно:** `aspect-ratio` у кадров и плана; `width`/`height` на `<img>` и `<source>`; LCP — `fetchpriority="high"` + preload; `sizes` — §30.9.4; уровни заголовков по порядку; счётчики — `min-inline-size` в `ch`. Критический CSS инлайн ≤ 9 КБ br — токены, база, `DemoBar`, шапка, hero, бар, cookie, root-fade VT; прочее — `site.css` ≤ 12, `catalog.css` ≤ 8, `buy.css` ≤ 5, на странице ≤ 25 (D76).

## 30.19 MVP · P1 · P2

- **MVP** — §30.2–30.18.
- **P1** (D74, §1.2 В): «Мой бюджет» и бейдж `info`; «Осталось N» (с `status.json`); тепловая карта ₽/м², `cell=ppm·num`, hover-поповер ячейки, подсветка стояка; «Плитка · Список»; «День · Вечер», композит V1, V2; `FloatWrite`; drag шторки и ручка; VT-морф «карточка → hero» и «план → лот»; QR в печати; OG планировок; `LocationScheme office`; подсветка помещения из экспликации; «Солнце на плане»; «Лестница цен»; фасад-схема; страницы месяцев стройки; iframe карт; витрина коммерции; PDF подборки.
- **P2** — «Профиль взгляда» (SVG-разрез 21:9 ≤ 6 КБ); поштучная схема паркинга; «Закат»; `before-after`. Тёмной темы нет.

## 30.20 Критерии готовности модуля

На сборке `INDEXING_MODE=open` (ядро §6) зелёное:

1. `tokens.css` = `tokens.json`; `contrast.mjs` — все пары; `[no-hex]` и медиазапросы вне §30.2 — 0.
2. Шрифты — 3 файла в порогах `fonts.budget`, preload ≤ 2 на вьюпорт (SS4 — только ≥ 64em на `.page--show`); `glyphs.mjs`, `h1-lines` зелёные; критические байты T01/T03 mobile ≤ 130 КБ.
3. `src/dev/core.astro` — компоненты §30.7–30.8 во всех состояниях (поле: покой, фокус, `:user-invalid`, `:autofill`, ошибка отправки); axe 0 при 390, 1440 и в `forced-colors`.
4. `qa/sheet`: `ZhkCard` × 5 вариантов × 3 `saleState`; `LotCard` × 3 варианта × (квартира, евро, ТХ, зеркальная, акция, бронь); `PlanCard` × 3 состояния; `NewsCard`; DOM-лимиты §30.9; в `header`, `nav`, `#menu` нет `[data-count]`, `[data-price]`, «в продаже».
5. vitest (data): `badgesFor()` по §30.10 (нет «Осталось», `warn` — только бронь); `viewLine()`; `HorizonMeter` без `note`/`asOf` ломает сборку.
6. L03: инлайн ≤ 4 КБ br и ≤ 120 узлов, в SVG только названия; файлы `/plans/{zhk}-{plan}{-m}.{svg,png}` по §30.14.1, без `<style>`, `class`, слов; подписи не пересекаются при `--plan-k` 1 и .45.
7. Шахматка ТЗ К4, ОЯ К4: ширины по формуле на 320/360/390, скролл только при `w < 32`, ≥ 64em — 56/48; без `opacity`, штриховка только у брони; axe 0 с фильтром и с открытым `#cell-preview`, фокус возвращается на ячейку; DOM ≤ 1 500.
8. `[icon-set]` = 95, спрайт ≤ 12 КБ br, инлайн — 5 символов; 7 фавиконов + manifest — 200; `[og]` — 10 файлов.
9. Overflow 0 при 320/360/390; `[header-fit]` 1024, 1280; `[bar-fit]` 320/360/390/412; скриншот-матрица 360, 390, 1024, 1440 принята арт-директором (горизонт, под-темы, ритм «Фон», «1 + 4» без сирот, H1 > H2).
10. Lighthouse 100 × 4 mobile и desktop (§6.1) без исключений от модуля.

## 30.21 Вопросы к ядру

1.0 закрыты: **В1** OG — 10, планировки P1 (D62) · **В2** иконки — media, бренд — core (D78) · **В3** ячейка ≥ 64em — 56, n ≥ 8 — 48 (D43) · **В4** вид S 40, зона 48 (D102) · **В5** 95 = 78 + 14 + 3, «Сброс» текстом (D77) · **В6** `--subnav-h` в контракте (D73, D102).

| # | Где | Что не сходится | Предложение · до ответа |
|---|---|---|---|
| **В7** | §7.3 Д | Цели skip-link шахматки и [Списком ↓] (список свободных) в каноне якорей нет, а `[contract]` пропускает только id §7.3 | Якорь `#spisok` (20 §20.11 его уже использует) · **внесён в §7.3 Д ядра** как локальный (редакционно, `docs/reviews/spec-consistency.md`) |

## Журнал ревью (v1.1)

Ревью 1.0 — `docs/reviews/spec-review-*.md`, решения ядра — журнал в `SPEC.md`. ✅ принято · ◐ частично · ❌ отклонено.

| Находка · P | Решение | Где |
|---|---|---|
| DU-03 · P1 · счётчик в `ZhkCard` меню | ✅ `menu` — кадр 4:3, имя, «{highway} · {km} км», бейдж; проверка `qa/sheet`, `[legal-zhk]` | §30.9.1, §30.20 |
| DU-10 · P1 · Y 1Э против 20 | ✅ Y удалены, схемы + ссылка на 20 (D97); Dz T09 и лид каталога правит 20 | §30.17 |
| DU-15 · P1 · «не подходит» штриховкой | ✅ `--cell-muted`, `c--miss` без штриховки, образец «Подходит» (D43); 20 §20.11, 40 §40.7.2 правят их авторы | §30.3, §30.14.4 |
| DU-16 · P1 · модальное превью | ✅ немодальный `#cell-preview` (D91 п. 6), план 96 | §30.14.4 |
| DU-18 · P1 · три строки вида | ✅ только `viewLine()`, «Лес · 600 м» убран, срок в `row` — своей строкой | §30.11, §30.9.2 |
| DU-34 · P2 · два футера | ✅ состав — 20 §20.2.8, здесь вид; «Связь» первой и открыта | §30.8 |
| DU-35 · P2 · мелкие числа | ✅ порог шапки — 40; `.rest` ui `--fs-body` 500, show `--fs-h4`; H1 80/86; порядок ЖК — 20; hero планшета — D38; роли `--fs-xs`; 2,5×; «Сброс» | §30.4, §30.8, §30.13, §30.14.1 |
| DU-37 · P2 · ссылки в карточках | ✅ «Рассчитать платёж» — только `tile` по hover/focus; `row` — только ♡; Dz над растяжкой; «О проекте» убран | §30.9.1–2 |
| DU-39 · P2 · «Осталось» в `warn` | ✅ снято ядром: «Осталось» в MVP нет (D54); `warn` — только «Бронь» | §30.7.4, §30.10 |
| DU-43 · P2 · состояния полей | ◐ `:autofill`, `:user-invalid`, ошибка отправки — да; вместо компонента `FormStatus` — строка статуса формы | §30.7.2 |
| DU-44 · P2 · фокус под sticky | ✅ `--sticky-extra`, формула D102 | §30.5.3 |
| DU-46 · P2 · линия M27 | ✅ закрытый список мест; `SectionHeader` `.page--show` ≤ 6 | §30.1 |
| DU-47 · P2 · варианты схем | ✅ `full`/`portfolio`, `full`/`preview`, лот — файл корпуса (D64, D65) | §30.14.2–3 |
| SEO P1-6 · P1 · 60 OG в папках | ❌ ядро выбрало 10 плоских файлов (D62, конфликт снят в пользу тех-перфа: OG планировок в `closed` почти не видны) — планировки в P1. Принято: один набор путей и привязок, T21–T23 → `razdel-novosti`, обложка — только `Article.image`, кадров 1440w в OG нет | §30.16.3 |
| ТП P1-16 · P1 · пути глифов | ✅ `<text>`, resvg с TTF, `loadSystemFonts: false`, без opentype.js; план ≤ 4 КБ br, ≤ 120 узлов, в SVG только названия (D90) | §30.4.1, §30.14, §30.16.3 |
| Право P1-1 · P1 · «Осталось N» | ✅ бейдж удалён; ЖК «стадия → акция»; пример `warn` — «Бронь» | §30.7.4, §30.10 |
| Право P1-2 · P1 · счётчики в меню и hero | ✅ `menu` без счётчика; док T01 «Показать квартиры» без числа | §30.9.1, §30.13.1 |
| Право P2-3 · P2 · вид без оговорки | ✅ `price` выдачи несёт строку об оценке вида (текст 70) | §30.12 |

**Приведение к 1.1.** Имена — §7.3: `ZhkCard` × 5 (`l` → `feature`, `s` → `menu`, нарисованы `grid`, `list`, `compact`, строка `concept` удалена — DU-02), `LotCard compact`, `PlanCard`, `HorizonMeter line·scale·block`, `DemoBar`, `<Badge kind="ai">` (D80). Бар — D53 на container queries; шапка, подменю, `#menu` — D88; внешний спрайт, инлайн-SVG только в 1Э (D77); `fonts.budget` (D40); `<Raschet>` двумя секциями и токены `--ad-*` (D85); «Паспорт» = B01, `GalleryStrip`, поверхности, eyebrow без номеров (D89); `SIZES_2`, кадры T02 = T01 (DU-20, D95); «Электронная почта», «Новости в Telegram» (право P2-11). **Убрано из MVP:** FAB «Написать», ручка шторки, «День · Вечер», hover-поповер ячейки, «Плитка · Список», QR, «Ваш расчёт ↓», «было / стало», бейдж «Вид {km} км», скримы, CSS-обложка новости, `.ph-*`. **Атрибуты → классы** (в §7.3 Е их нет): `data-zhk`, `data-surface`, `data-subnav`, `data-st`, `data-fill` → `zhk--{id}`, `surface--*`, `has-subnav`, `c--*`; для 40: цвет шторки M2 — `--color-bg` секции, не `--section-bg`.
