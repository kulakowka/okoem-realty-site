# 30 — Дизайн-система «Окоём»

> **Модуль SPEC 1.0, 01.11.2026.** Детализирует ядро (D38, D40–D45, D62, §3.13–3.15, §3.24, §5, §6.2, §6.7, §7.2–7.3); ядро главнее. «Почему» — 04 (весь), 05 §2–3, §9–10, 03 §3, §7, §14.
> **Не здесь:** блоки и Y шаблонов — `20-pages`; движение — `40-motion`; сборка CSS, шрифтов, картинок, бюджеты — `60-tech`; тексты и «5 % площади» — `70-legal`; съёмка — `90-media`; геометрия планов — `10-data`.
> Размеры — CSS px; `16/24` = кегль/интерлиньяж. **Вопросов к ядру — 6 (§30.21)**; до ответа действует правило после «·».

## 30.0 Кто что сдаёт

| Зона | Разделы | Сдаёт |
|---|---|---|
| core | 30.2–30.8, 30.10–30.12, 30.16.1 | токены, базовый CSS, шрифты, компоненты `ui/` и `layout/` (кнопки, поля, чипы, бейджи, оверлеи, `Icon`, `Img`, `Disclaimer`, `HorizonMeter`, `Logo`), шапка, меню, бар, футер |
| plans | 30.14.1–3 | `PlanSvg`, `/plans/*.svg`, PNG, `GenplanSvg`, `FloorScheme`, `LocationScheme` |
| catalog | 30.9.2–3, 30.14.4 | `LotCard`, шахматка, таблицы, сравнение |
| complex | 30.9.1, 30.13 | `ZhkCard`, hero, паспорт, «Горизонт», «Минуты», стройка, галерея |
| buy · convert · content | 30.7.2, 30.9.3, 30.13.3 | `OfferCard`, калькуляторы, формы, квиз, `NewsCard` |
| media | 30.15, 30.16.2–3 | 95 иконок, фавиконы, OG |
| qa | 30.18, 30.20 | `contrast`, `[no-hex]`, `[icon-set]`, `glyphs`, `og-assert` |

## 30.1 Концепция A «Окоём: горизонт у леса» (D41, 04 §3)

1. **Горизонт — сквозной приём.** Линия 1 px `stone-600` отделяет кадр от текста (мобайл — низ кадра, десктоп — верх плиты); измеримый горизонт — `HorizonMeter` (§30.11). Как декор линию не ставим.
2. **Текст не на фото:** мобайл — под кадром, десктоп — плита `chalk-50`. Скримов под текстом нет, кроме прозрачной шапки над небом (гейт `photo-contrast.mjs`).
3. **Асимметрия 7/5** ≥ 64em; hero — плита 6/12 (главная) или 5/12 (ЖК), дом в правых 60 % кадра.
4. **Антиква — витрина, гротеск — данные.** SS4: H1–H2 витрин, имена ЖК, крупные цифры. Onest: цены, таблицы, формы, H1 каталога и лота.
5. **Один Primary на экран** (`pine-700`); тени — только у оверлеев; **только светлая тема** (`color-scheme: only light`, `theme-color` `#F6F4EE`).

## 30.2 Токены

| Файл | Владелец | Что |
|---|---|---|
| `site/src/data/tokens.json` | core | единственный источник значений; читают CSS, `make-og`, `lib/plan`, `build-icons` |
| `site/src/styles/tokens.css` | core | `@layer tokens`: примитивы 1:1 с JSON + семантика §30.3.1 |
| `site/scripts/qa/contrast.mjs` | qa | сверяет `tokens.css` ↔ JSON по каждой переменной (clamp — по формуле §30.4.2) и считает пары §30.3.4 |

**Правила (`lint-styles`):** HEX, `rgb()`, `hsl()` вне файлов токенов — `[no-hex]`. Имена: `--{примитив}`, `--color-*`, `--zhk-*`, `--fs-*`, `--lh-*`, `--space-1…13`, `--r-*`, `--shadow-*`, `--z-*`, слои §30.5.3; новые — только через модуль. Медиазапросы — только `24.375em`, `37.5em`, `64em`, `80em`, `100em`, `(max-height: 30em)`, остальное — container queries. `cedar`, `moss`, `sky`, `water`, `straw` — только через `--zhk-*` и в картах; `copper` — только промо.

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
  "zhk": {
    "default": {"tint": "pine-50", "fg": "pine-700", "line": "pine-300"}, "sg": {"tint": "pine-50", "fg": "pine-700", "line": "pine-300"},
    "sl": {"tint": "cedar-100", "fg": "cedar-600", "line": "cedar-300"}, "tz": {"tint": "sky-100", "fg": "water-700", "line": "water-300"},
    "oy": {"tint": "moss-100", "fg": "moss-700", "line": "moss-400"}, "vl": {"tint": "straw-100", "fg": "straw-700", "line": "straw-300"}
  },
  "alpha": {
    "label-bg": "rgb(246 244 238 / .84)", "backdrop": "rgb(17 26 21 / .48)", "scrim-caption": "rgb(17 26 21 / .72)",
    "scrim-header": "linear-gradient(180deg, rgb(17 26 21 / .5), rgb(17 26 21 / 0))",
    "hatch": "repeating-linear-gradient(45deg, var(--stone-500) 0 1px, transparent 1px 6px)",
    "hatch-plan": "repeating-linear-gradient(45deg, var(--chalk-300) 0 1px, transparent 1px 6px)"
  },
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
  "layer": {"demo-h": 28, "header-h": [56, 72], "subnav-h": [48, 56], "bar-h": 56, "cookie-max": 64},
  "grid": [[0, 4, 16, 12], [390, 4, 20, 16], [600, 8, 32, 20], [1024, 12, 40, 24], [1280, 12, 64, 24], [1600, 12, 64, 32]],
  "container": 1440, "measure": "66ch",
  "contrast": [["ink-900", "chalk-50", 4.5], ["stone-600", "chalk-200", 3]]
}
```

`grid` — `[от px, колонки, поля, гаттер]`; `fs` — `[px@360, px@1440]`; `contrast` — все пары §30.3.4 (здесь две для примера). Ключ `motion` добавляет `40-motion`.

## 30.3 Цвет

### 30.3.1 Семантика (`tokens.css`)

```css
@layer tokens{:root{color-scheme:only light;
 --color-bg:var(--chalk-50);--color-surface:var(--chalk-0);--color-surface-alt:var(--chalk-100);
 --color-text:var(--ink-900);--color-text-2:var(--ink-800);--color-text-muted:var(--stone-700);
 --color-border:var(--chalk-300);--color-border-strong:var(--stone-600);--color-horizon:var(--stone-600);
 --color-primary:var(--pine-700);--color-primary-hover:var(--pine-800);--color-primary-active:var(--pine-900);
 --color-on-primary:var(--chalk-0);--color-link:var(--pine-700);--color-promo:var(--copper-600);
 --zhk-tint:var(--pine-50);--zhk-fg:var(--pine-700);--zhk-line:var(--pine-300)}
[data-zhk=sl]{--zhk-tint:var(--cedar-100);--zhk-fg:var(--cedar-600);--zhk-line:var(--cedar-300)}
[data-zhk=tz]{--zhk-tint:var(--sky-100);--zhk-fg:var(--water-700);--zhk-line:var(--water-300)}
[data-zhk=oy]{--zhk-tint:var(--moss-100);--zhk-fg:var(--moss-700);--zhk-line:var(--moss-400)}
[data-zhk=vl]{--zhk-tint:var(--straw-100);--zhk-fg:var(--straw-700);--zhk-line:var(--straw-300)}
[data-surface=dark]{--color-bg:var(--pine-900);--color-text:var(--night-text);--color-text-muted:var(--night-muted);
 --color-border:var(--pine-800);--color-link:var(--pine-300);--zhk-fg:var(--night-muted);background:var(--color-bg);color:var(--color-text)}}
```

- `data-zhk` — на `<body>` страниц `/zhk/{zhk}/**` и на каждой карточке смешанной выдачи; `sg` = default.
- `--zhk-tint` — паспорт, «Горизонт», обложка новости, пины ЖК. `--zhk-fg` — eyebrow, слоган, `HorizonMeter`, активный пункт подменю. `--zhk-line` — только декоративные волосные. Кнопки, ссылки, статусы под-тема не красит.

### 30.3.2 Поверхности и ритм

Фоны: base `chalk-50` · alt `chalk-100` (чередование; две alt подряд нельзя) · card `chalk-0` (`LotCard`, поля, поповеры, бар) · tint `--zhk-tint` (паспорт, «Горизонт»; ≤ 2 на странице) · dark `pine-900` + `data-surface=dark` (≤ 1 на странице: главная — «Архитектура и подход», ЖК — «Офис и запись») · footer `pine-950` (футер, лайтбокс). Секция — `padding-block: var(--section-y)`, первая после hero и dark — `--section-y-lg`. Eyebrow → H2 12, H2 → лид 16, шапка секции → контент 32 (мобайл 24), между карточками — `--gutter`.

### 30.3.3 Статусы лота (шахматка, схема этажа, генплан)

| Статус | Фон · граница | Текст, второй признак | Ссылка |
|---|---|---|---|
| `free` | `pine-50` · 1 `pine-700`; hover/focus — `pine-700`, текст `chalk-0` | «2к / 18,4» ink-900 | да |
| `reserved` | `status-warn-bg` + `--hatch` в `::before` под текстом · 1 `stone-600` | ink-900 + `lock` 12 + `.vh` «, бронь» | да |
| `sold` | `sold-100` + крест 12 `stone-600` в `::before` | только `.vh` «кв. N, продана» | нет |
| `closed` | `chalk-50` · 1 dashed `stone-600` | только `.vh` «кв. N, не в продаже» | нет |
| текущий (схема этажа) | `pine-700` | номер `chalk-0`, `aria-current="true"` | — |
| фильтр: да · нет | `free` + граница **2** `pine-700` · `chalk-100` + 1 `chalk-300` | ink-900 · `stone-700` + `.vh` «, не подходит под фильтр» | да |

`opacity` для статуса и приглушения запрещена (D43). `forced-colors`: ячейкам `forced-color-adjust: none`, выбранному — `outline: 3px solid Highlight`.

### 30.3.4 Контраст (`contrast[]`, WCAG 2.x, замер 01.11.2026)

Гейт считает каждую пару; в скобках — минимум группы.
- **Текст ≥ 4,5:** ink-900 на chalk-0…200, тинтах, штрихе stone-500 (6,92) · ink-800 на chalk-100, plan-* (10,05) · stone-700 на chalk-0…200, sold-100, pine-50, plan-* (5,19) · pine-700 на chalk-0…100, pine-50 (8,49) · chalk-0 на pine-700/800, water-700, copper-600 (6,14) · `--zhk-fg` на chalk-50, тинте, chalk-200 (**4,60**) · status-fg на status-bg (**5,01**) · copper-600 на copper-100 (**4,92**) · night-text, night-muted, pine-300 на pine-900/950 (7,29) · ink-800 на `label-bg` над чёрным (7,73).
- **UI ≥ 3:** stone-600 на chalk-0…200, sold-100, pine-50, plan-room (**3,27**) · pine-700 на pine-50 (8,49).
- **Декор < 3** (не для текста и границ полей): chalk-300, pine-300, water-300, cedar-300, moss-400, straw-300, stone-500. Текст на фото — `photo-contrast.mjs` (p5 ≥ 4,5).

## 30.4 Типографика

### 30.4.1 Файлы (D40)

| `site/public/fonts/` | Источник (google/fonts по коммиту + OFL.txt) | Инстанс | Гейт | Preload |
|---|---|---|---|---|
| `onest-400-600.woff2` | `ofl/onest/Onest[wght].ttf` | `wght=400:600` | ≤ 24,0 КБ (04: 23,5) | все страницы |
| `ss4-48-400-cyr.woff2` | `ofl/sourceserif4/SourceSerif4[opsz,wght].ttf` | `opsz=48 wght=400` | ≤ 13,5 (13,1) | только `.page--show` |
| `ss4-48-400-lat.woff2` | то же | то же | ≤ 9,0 (8,5) | никогда |

```
ONEST   U+0020-007E,U+00A0-00BB,U+00D7,U+0401,U+0410-044F,U+0451,U+2009-2014,U+2018-201E,U+2022,U+2026,U+202F,
        U+2030,U+2039-203A,U+20BD,U+2116,U+2122,U+2190-2193,U+2197,U+2212,U+2248,U+2264-2265
SS4_CYR U+0020-0040,U+00A0,U+00AB,U+00B2,U+00B7,U+00BB,U+0401,U+0410-044F,U+0451,U+2011,U+2013-2014,U+201C-201E,U+2026,U+202F,U+20BD,U+2116
SS4_LAT U+0041-007E,U+2018-2019
FEATURES kern,calt,tnum,lnum,case,locl,ccmp,mark,mkmk
```

`build-fonts.sh` «Сажени» (core): instancer → `subset --flavor=woff2 --no-hinting --desubroutinize`; алиас U+2010/2011 на дефис; cmap-проверка ₽ ё « » — № U+00A0 U+202F U+2011 (иначе `exit 1`); Onest > 24 КБ → убрать U+2122, U+2030, U+2039–203A. Он же выпускает TTF **Onest 500/600, SS4 400 opsz 48** — источник путей глифов для `lib/plan`, `make-og`, вордмарка. Курсива нет, `font-synthesis: none`; SS4 — только 400.

```css
@font-face{font-family:"Onest";src:url("/fonts/onest-400-600.woff2") format("woff2");font-weight:400 600;font-display:swap}
@font-face{font-family:"SS4";src:url("/fonts/ss4-48-400-cyr.woff2") format("woff2");font-weight:400;font-display:swap;unicode-range:/* SS4_CYR */}
@font-face{font-family:"SS4";src:url("/fonts/ss4-48-400-lat.woff2") format("woff2");font-weight:400;font-display:swap;unicode-range:U+0041-007E,U+2018-2019}
/* "Onest Fallback" (Arial 102.9%) и "Onest Fallback R" (Roboto 102%) — из fonts.css «Сажени» без изменений */
@font-face{font-family:"SS4 Fallback";src:local("Georgia");size-adjust:90.4%;ascent-override:114.6%;descent-override:37.1%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback N";src:local("Noto Serif"),local("NotoSerif-Regular");size-adjust:83.3%;ascent-override:124.4%;descent-override:40.2%;line-gap-override:0%}
@font-face{font-family:"SS4 Fallback T";src:local("Times New Roman"),local("Liberation Serif"),local("Tinos");size-adjust:98.8%;ascent-override:104.9%;descent-override:33.9%;line-gap-override:0%}
:root{--font-sans:"Onest","Onest Fallback","Onest Fallback R",system-ui,sans-serif;--font-serif:"SS4","SS4 Fallback","SS4 Fallback N","SS4 Fallback T",serif}
```

Метрики Noto Serif уточняет `font-metrics.mjs` до `contracts-v1`. **Preload** (`Head.astro`, `as="font" type="font/woff2" crossorigin`): Onest — везде, SS4-cyr — только `.page--show`; ≤ 2 шрифтовых + 1 LCP. **Гейты:** `glyphs.mjs` — в SS4-элементах 1Э только `SS4_CYR` («IV кв.» → Onest), нигде нет символов вне подмножеств, `italic` — ошибка; `h1-lines` — строк H1 с заблокированным SS4 столько же на 360/390/412.

### 30.4.2 Шкала

`clamp(min/16 rem, (min − 360k)/16 rem + 100k vw, max/16 rem)`, `k = (max − min)/1080`, 4 знака после запятой (пример: `--fs-h1: clamp(2.25rem,1.3333rem + 4.0741vw,5rem)`); max ≤ 2,5 × min (1.4.4).

| Токен | 360→1440 | Гарнитура · ls | Роль |
|---|---|---|---|
| `--fs-display` | 44→110 | SS4 · −.02em | одно число «12 км» в «Горизонте» |
| `--fs-h1` | 36→80 | SS4 · −.015em | H1 `.page--show` |
| `--fs-h1-ui` | 24→40 | Onest 500 | H1 `.page--ui` |
| `--fs-h2` | 30→56 | SS4 · −.01em | H2 `.page--show` |
| `--fs-h3s` | 30→40 | SS4 | имя ЖК, цифры паспорта |
| `--fs-stat` | 48→96 | SS4, lining | KPI, «Минуты» |
| `--fs-h4` | 20→24 | Onest 500 | H3 витрин, H2 `.page--ui`, `.rest` |
| `--fs-price` | 24→32 | Onest 600, tnum | цена лота |
| `--fs-lead` | 18→22 | Onest 400 | лид; H3 `.page--ui` (600) |
| `--fs-body` | 16→18 | Onest 400, ≤ 66ch | текст |
| `--fs-sm` = `--fs-fin` | 14→15 | Onest 400/500 | мета, дисклеймеры |
| `--fs-xs` | 12→13 | Onest 500 | только eyebrow, бейджи, плашки, засечки |

### 30.4.3 Заголовки и текст

| Класс `<body>` | Шаблоны | H1 | H2 | H3 |
|---|---|---|---|---|
| `.page--show` | T01, T02, T03, `/o-kompanii/` | `--fs-h1` SS4 + preload SS4-cyr | `--fs-h2` SS4 | `--fs-h4` |
| `.page--ui` | остальные | `--fs-h1-ui` Onest 500 | `--fs-h4` | `--fs-lead` 600 |

- **H1-split** «Сажени»: `<h1><span class="main">…</span> <span class="rest">…</span></h1>`; `.rest` — блок Onest 500 `--fs-h4` (hero главной 20/26 → 24/32), `--color-text-2`; `.main` — главная ≤ 2 строк, прочие ≤ 3. Кегль — по классу шаблона, не по длине; длинное режем в данных.
- `text-wrap: balance` у h1–h3, `pretty` у `p`; `hyphens: manual`; U+2011 — `typograf.ts`. **Eyebrow** «02 — Место» — `<p>` Onest 500 `--fs-xs` caps +.08em `--zhk-fg` (на dark — `night-muted`); капс — только eyebrow, бейджи, плашка ИИ.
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

Контейнер 1152 на 1280, 1312 на 1440. Full-bleed — секция 100 % + `.container` внутри; `100vw` в ширинах запрещён. Раскладки `.split-7-5`, `.split-5-7` (≥ 64em, ниже — стопка). Сетки карточек, шахматка, бокс плана — `container-type: inline-size` (имена `cards`, `chess`, `plan`).

### 30.5.2 Отступы, радиусы, тени, z

- Отступы — только `--space-*`. Радиусы: 0 кадры · 2 бейдж, ячейка · 4 кнопка, поле, сегмент · 8 карточка, поповер, тост · 16 диалог, шторка · 999 чип, счётчик.
- `--shadow-1` — поповер, тост, бар, мега-меню, cookie, FAB; `--shadow-2` — диалог, шторка; в `forced-colors` — `border: 1px solid transparent`.
- `z`: 1 над stretched link, ось шахматки · 40 подменю ЖК, sticky-колонка лота · 50 шапка · 60 бар, cookie, FAB · 70 фолбэк поповера · 100 диалог · 110 тост. `showModal()` и `popover` — top layer без `z-index`.

### 30.5.3 Слои (контракт ядра §7.3 + `--subnav-h`)

| Переменная | Значение | Кто пишет |
|---|---|---|
| `--demo-h` · `--header-h` | 28px · 56px, ≥ 64em 72px | статично |
| `--subnav-h` | 0; на `/zhk/{zhk}/**` 48px / ≥ 64em 56px | `data-subnav` на `<body>` |
| `--bar-h` | `calc(56px + env(safe-area-inset-bottom))` < 64em; 0 ≥ 64em и при `(max-height: 30em)` | статично |
| `--cookie-h` · `--dock-base` | 0…64px · высота видимого нижнего слоя | `consent.ts` · `mobilebar.ts` |

```css
html{scroll-padding-top:calc(var(--header-h) + var(--subnav-h) + 16px);scroll-padding-bottom:calc(var(--dock-base,0px) + 16px)}
html:has(dialog[open]:modal){overflow:hidden}
```

Шапка — `position: sticky; top: 0` сразу после `DemoBadge`; hero уходит под неё `margin-block-start: calc(-1 * var(--header-h))`. Sticky и fixed двигаем только `transform`.

## 30.6 Базовые правила

- **Фокус** (`:focus-visible`, у полей — `:focus`): `outline: 2px solid var(--chalk-0); box-shadow: 0 0 0 5px var(--ink-900)` — кольцо ink 3 px ≥ 3:1 на любом фоне; контейнеры с `overflow` — `padding: 6px`; SVG-ссылки — `stroke: var(--ink-900); stroke-width: 3; paint-order: stroke`; `forced-colors` — `outline: 3px solid CanvasText`.
- **Цели:** 48 — кнопки, ♡ ⇄, вкладки, бар, иконки шапки; 44 — чипы, пагинация, крошки, ссылки футера на мобайле; ячейка ≥ 32 × 44; минимум 24. Меньше 48 визуально — зона `::before { inset: -4px }`.
- **Hover** — только в `(hover: hover) and (pointer: fine)`, без него ничего не прячется; в 1Э ничего не движется (40-motion).
- **Print** (D63): белый фон, Onest 10/14 pt; скрыть шапку, меню, бар, кнопки; план 170 мм, экспликация, цена «на {asOf}», QR 24 мм на URL лота, `Disclaimer zhk` и `price`.

## 30.7 Компоненты UI (core)

### 30.7.1 `<Button variant size icon>`

| Вариант | Покой | Hover | Active | Disabled |
|---|---|---|---|---|
| `primary` | `pine-700` / `chalk-0` | `pine-800` | `pine-900` + `scale(.98)` | `chalk-200` / `stone-700`, `aria-disabled` |
| `secondary` | `chalk-0`, рамка 1 ink-900 | `chalk-100` | `chalk-200` | то же |
| `tertiary` | ink-900, подчёркнут, `arrow-right` 16 | 2 px, стрелка +4 | — | — |
| `on-dark` | `night-text` / ink-900 | `chalk-0` | `chalk-100` | — |

**L** 56, padding 0 28, Onest 500 18/24, иконка 24 (hero, формы; < 37.5em — 100 % ширины) · **M** 48, 0 20, 16/24, 20 (по умолчанию, бар) · **S** 40 с зоной 48, 0 16, 14/20, 16 (карточки, таблицы) · **icon** 48 (в карточке 40 с зоной 48). Радиус 4, gap 8, `nowrap`. Loading — ширина фиксирована, спиннер 16, `aria-busy="true"`. Переход — `<a class="btn">`, действие — `<button>`.

### 30.7.2 Поля и выбор

| Компонент | Покой | Состояния |
|---|---|---|
| Поле (`input`, `select`, `textarea` ≥ 104) | 52, padding 0 16, радиус 4, `chalk-0`, рамка 1 `stone-600`, 16/24; лейбл сверху 14/20 500, подсказка 14/20 `stone-700` | фокус — рамка 2 `pine-700` + кольцо; ошибка — рамка 2 и строка 14/20 `status-err-fg` + `triangle-alert` 16, `aria-invalid`/`aria-describedby`; успех — `circle-check` 20 `status-ok-fg`; disabled — `chalk-100`/`chalk-300`; «(необязательно)» вместо `*`; у `select` — `chevron-down` 20 поверх |
| Чекбокс · радио | 24 в зоне 48, рамка 2 `stone-600` | checked — `pine-700` + белый `check` 16 · точка 12; ссылка согласия — вне `<label>` |
| Радио-карточка (квиз), чип дня 48 × 56, слот 44 | ≥ 56, padding 16, радиус 8, `chalk-0`, рамка 1 `stone-600` | hover — рамка ink-900; checked — `pine-50` + рамка 2 `pine-700` + `check` 20 |
| `<Chip>` (`checkbox`/`radio` + `:has(:checked)`) | 44, padding 0 16, радиус 999, 14/20 500, рамка 1 `stone-600`; счётчик « · 41» `stone-700` | выбран — ink-900/`chalk-0` + `check` 16; ноль — `aria-disabled`, рамка `chalk-300`, фокусируется; применённый — + `x` 16; чип-ссылка — `aria-current`; ряд — `overflow-x: auto` + snap |
| Сегмент | 48, рамка 1 `stone-600`, радиус 4, пункты равные, 14/20 500 | выбран — ink-900/`chalk-0` |
| Ползунок (2 `range` + поля «от/до», 2.5.7) | зона 44, трек 4 `chalk-300`, диапазон `pine-700`, бегунок 24 + рамка 2 `pine-700`; гистограмма 32 `chalk-300`/`pine-300` | `aria-valuetext` «18,5 млн ₽» |
| `<Tabs>` (APG) · `<details>` | 48, 16/24 500 `stone-700`, рамка-низ `chalk-300` · summary ≥ 56, `chevron-down` 20 | выбрана — ink-900 + полоса 2 `pine-700` · открыт — шеврон 180° |

### 30.7.3 Оверлеи

- **`<Dialog>`** ≥ 37.5em: `min(560px, 100% − 2·margin)` (широкий 960), `chalk-50`, радиус 16, `--shadow-2`, `padding: 0` + обёртка 24/32 (условие фолбэка `closedby`); шапка 56 (`--fs-h4` + `x` 48), низ sticky; `::backdrop` — `alpha.backdrop` без blur.
- **`<Sheet>`** < 37.5em — снизу, до `min(92dvh, var(--vvh, 92dvh))`, радиус 16 16 0 0, ручка 32 × 4 `chalk-300`, Primary L sticky над клавиатурой; `side="end"` — 440 (фильтры планшета — 400) × 100dvh.
- **Поповер** (☎, превью ячейки ≥ 64em): ≤ 320, padding 16, `chalk-0`, радиус 8, `--shadow-1`, anchor positioning.
- **`<Toast>`**: ≤ 400, padding 12 16, ink-900/`night-text` 14/20, радиус 8, `--shadow-1`, `popover="manual"`, `role="status"`, `x` 44; мобайл — центр, `bottom: calc(var(--dock-base) + 16px)`, десктоп — справа над FAB.
- Полноэкранные: вьюер плана `chalk-50`, лайтбокс `pine-950`.

### 30.7.4 `<Badge kind icon>`

24, padding 0 8, радиус 2, Onest 500 12/16 caps +.04em, иконка 16, gap 4, `nowrap`, `min-inline-size` в `ch` (CLS при смене статуса). `ok`/`warn`/`info` — `status-*-bg`/`-fg` («Сдан · ключи сразу» + `key-round`, «Осталось 4», «Бронь») · `neutral` — `chalk-100`/ink-900 («Строится · IV кв. 2027» + `hard-hat`) · `brand` — `pine-700`/`chalk-0` («Старт продаж · 14.11») · `promo` — `copper-600`/`chalk-0` («−5 % · до 30.11») · `outline` — рамка 1 `stone-600`, `stone-700` («Скоро», «Образец · демо») · `ai` — `alpha.label-bg`/ink-800, padding 2 6, caps +.08em («Визуализация · ИИ», §30.12).

### 30.7.5 Навигационные мелочи, таблица

- **`<Breadcrumbs items>`** — `<nav aria-label="Навигация по разделам"><ol>`, 14/20, «/» `stone-600`, последний `stone-700` + `aria-current="page"`, зона 44; мобайл — цепочка в строку, `overflow-x: auto`, прокрутка к концу (`scroll-snap-align: end` + 1 строка JS).
- **`<Pagination>`** — ‹ 1 2 3 … 8 ›, 44 × 44, текущая ink-900/`chalk-0` + `aria-current`; мобайл «‹ 2 из 8 ›». Каталог — `<button>` «Показать ещё 24» Secondary M.
- **`SectionHeader`** — eyebrow + H2 + лид + «Все …». **Пусто** — `search` 40, чипы ослабления «Убрать «до 20 млн» → 36», [Сбросить]. **Скелетон** — `chalk-100`, без shimmer.
- **`.data-table`**: 14/20 tnum, шапка 500 `stone-700`, строки ≥ 56 (каталог 64), рамка-низ `chalk-300`, числа вправо, `aria-sort`; < 37.5em — `role="region" tabindex="0"` со скроллом, первая колонка sticky, **цена — вторая**, колонки не прячем.

## 30.8 Навигация и служебные слои

| Элемент | < 64em | ≥ 64em |
|---|---|---|
| `DemoBadge` (первый в `<body>`) | 28, `chalk-200`/ink-900, 500 12/16 (с 24.375em 13/16), 1 строка ≤ 40 знаков | ≤ 70 знаков |
| Шапка | 56: `Logo` 20, ☎ ♡ ≡ по 48; прячется вниз-скроллом | 72: `Logo` 24, меню 500 16/24, ☎ (номер текстом — с 100em), ♡ ⇄ 48, CTA M (Secondary до `hero-passed`, затем Primary) |
| Состояния шапки | над hero — прозрачная, ink-900; вечерний кадр — `chalk-0` + `--scrim-header`; иначе `chalk-50` + рамка-низ `chalk-300` | то же |
| Счётчик ♡ ⇄ | pill 20, `pine-700`/`chalk-0` 12/20 600, `top/right: 6px`; `hidden` при 0 | то же |
| Мега-меню | — | `chalk-50`, рамка-верх, `--shadow-1`, padding-block 32; 5 × `ZhkCard s` + ссылки; без цен |
| Мобильное меню | `<dialog>` на весь экран: шапка 56 → Primary L → пункты 56 (18/24 500) → ЖК со стадией → контакты (MAX, ВК, Telegram — 48 с подписью) → sticky CTA L | — |
| Подменю ЖК | после `hero-passed` вместо шапки, 48: `chevron-left` · имя ЖК 600 (ellipsis) · раздел ▾ · ≡ | sticky под шапкой, 56, 14/20 500; активная — полоса 2 `--zhk-fg` |
| Бар (03 §3.1, D53) | 56 + safe-area, `chalk-0`, рамка-верх, `--shadow-1`, padding 4 8; слот — иконка 24 + 12/16 500 (1fr), CTA Primary M (1,6fr); прячется при клавиатуре, `dialog[open]`, фокусе в поле | — |
| FAB «Написать» | — | pill 56, `chalk-0`, рамка, `--shadow-1`, `message-circle` 24 + 16/24, `right/bottom: 24px` |
| `CookieBanner` (D42) | в слоте бара сразу, ≤ 64: 12/16 + [Принять] [Отклонить] Secondary 48 равные | карточка 360 слева снизу 24, padding 16, кнопки M |
| Футер | `pine-950` dark; колонки — `<details>` 56, «Контакты» открыты | 5 колонок: Logo + контакты · Проекты · Квартиры и покупка · Компания · Правовая; 14/20; юр. полоса `night-muted` |

## 30.9 Карточки и превью

### 30.9.1 `ZhkCard size="l|m|s"` (complex)

Сверху вниз: кадр `{zhk}-EXT` (бейджи ≤ 2 ↗, плашка ИИ ↙) → `<h3>` SS4 `--fs-h3s` — растяжка на `/zhk/{zhk}/` → слоган 500 16/24 `--zhk-fg` → локация 14/20 `stone-700` → `HorizonMeter line` → очереди 14/20 («I очередь · III кв. 2027 · II · I кв. 2028») → факты 500 18/24 tnum («36–186 м² · от 11,8 млн ₽ · 236 в продаже») → CTA Secondary M (z 1; Primary нет) → `Disclaimer zhk`. ≤ 30 элементов.

- **`l`** — флагман `vl` (главная, `/zhk/`): главная ≥ 64em — 2 колонки, высота = кадру `m` (760 × 460 на 1280); `/zhk/` — 21:9 во всю ширину; 37.5–64em — 16:9; мобайл — 4:5.
- **`m`** — главная (≥ 37.5em 4:5), `/zhk/` и «Другие ЖК» (4:3); мобайл — 3:2.
- **`s`** — мега-меню, 4:3: имя 500 16/24, направление и км, бейдж стадии, «{n} в продаже»; без цен и `Disclaimer`.

| `saleState` | Цена · счётчик | Бейдж | Юр. строка | CTA |
|---|---|---|---|---|
| `concept` | — · — | `outline` «Скоро» | «Продажи откроются после РНС и декларации» | «Узнать о старте» |
| `presale` | «от …», «Цены на {asOf}» · «{n} квартир и {m} ТХ со старта {date}» | `brand` | `zhk` | «Смотреть планировки» |
| `sale` | «от …» · «{n} в продаже» | `neutral` / `promo` | `zhk` | «Выбрать квартиру» |
| `built` | «от …» · «{n} в продаже» / «Осталось {n}» | `ok` | «Дом введён в эксплуатацию · разрешение № …» | «Выбрать квартиру» |

Тексты — 70-legal; тест на фикстуру каждого состояния; в `concept` нет «₽», «%», счётчиков, площадей, дат. **«1 + 4» без сирот:** главная ≥ 64em — 3 колонки: `l` (1–2) + `tz`, ниже `oy`, `sg`, `sl`; 37.5–64em — `l` во всю ширину + 2 × 2; мобайл — стопка. `/zhk/` ≥ 37.5em — `l` + 2 × 2. Порядок — `projects.yaml`.

### 30.9.2 `LotCard variant="tile|row"` (catalog)

| | `tile` ≥ 37.5em (270 × ≈ 400 на 1280) | `row` < 37.5em (328 × ≥ 136, на 320 — 152) |
|---|---|---|
| Бокс | `chalk-0`, радиус 8, рамка 1 `chalk-300`, padding 16; hover — рамка `stone-600`, план `scale(1.02)`; бейджи ≤ 2 слева, ♡ ⇄ 40 (зона 48) справа; план 8:7 `contain` | grid `112px 1fr`, gap 12, padding 12; план 112 × 98, бейдж ≤ 1 поверх; ♡ 48 справа сверху |
| Строки | «2-комнатная · 64,8 м²» 500 16/22 (растяжка) → «21 480 000 ₽» 600 24/32 tnum → «331 тыс. ₽/м² · II кв. 2027» 14/20 `stone-700` → «Тихий затон · к. 1 · эт. 5/9» 14/20 → `HorizonMeter line` → Tertiary «Рассчитать платёж →» | «2-комн. · 64,8 м²» 600 16/20 → цена 600 18/24 → «Тихий затон · эт. 5/9» 14/18 → `HorizonMeter line` («12 км · II кв. 2027») → «Рассчитать платёж →» |
| DOM | ≤ 24 элемента | ≤ 20 |

- План — `<img src="/plans/{layout}.svg" width height alt="">`, зеркальная — `.is-mirror { transform: scaleX(-1) }`; первые 4 (мобайл — 2) `eager`, остальные `lazy`. ♡ ⇄ — `<button aria-pressed>`; «Рассчитать платёж» — на `#raschet` лота. **₽/мес, ставок, ПСК в карточке нет** (D12); «251 000 000 ₽» в 24 px — 175 ≤ 238 ✓.
- ТХ: план 1-го уровня, «2 уровня · участок 3 сот.» вместо этажа. **9-я ячейка** — плитка квиза того же бокса: `pine-900` dark, eyebrow, `--fs-h4`, On-dark M.

### 30.9.3 `NewsCard`, `OfferCard`, строки

- **`NewsCard`** (content): 16:10 кадр → `<time>` 12/16 `stone-700` → бейдж-рубрика → заголовок 500 20/26 ≤ 3 строк → лид 14/20 ≤ 2 строк; растяжка; ≤ 14 элементов. Без кадра (0 кр.) — CSS-обложка 16:10 `--zhk-tint` (компания — `chalk-100`): линия горизонта на 62 % высоты, над ней дата SS4 `--fs-h3s`, под ней имя ЖК 14/20. ≥ 64em — 3 колонки, первая на 2 **только при** `(n + 1) % 3 === 0`; мобайл — первая 3:2, остальные строкой 120 × 75 + заголовок 16/22.
- **`OfferCard`** (buy): кадр 16:10 или обложка на `copper-100` → `promo` → заголовок 500 20/26 → условия 14/20 ≤ 3 строк → `Disclaimer offer` и `zhk` → «Условия акции →».
- **Документ** (≥ 64): `file-check` 24 · название 16/24 500 · «PDF · 2,4 МБ · 12.10.2026» 14/20 · `outline` «Образец · демо» · `download` 48. **Паркинг** (агрегат D25): ЖК · очередь · «{count} мест · свободно {free} · от {priceFrom}» · Secondary S «Получить список».
- **Коммерция, сравнение** — `.data-table`; сравнение (≤ 4): колонка признаков 200 sticky, шапка — план 96 · цена · `x`, строка «горизонт, км», «Только различия» — `pine-50` + 600; мобайл — 2 колонки с `<select>`.

### 30.9.4 Пропорции, бюджеты, `sizes`

`SIZES_3` = `(min-width:100em) 459px, (min-width:80em) calc((100vw - 176px) / 3), (min-width:64em) calc((100vw - 128px) / 3), (min-width:37.5em) calc((100vw - 84px) / 2), calc(100vw - 32px)`.

| Место | < 37.5em | 37.5–64em | ≥ 64em | AVIF | `sizes` |
|---|---|---|---|---|---|
| Hero главной · ЖК | кроп 1,15, cover 1,15–1,67 | 3:2 | 16:9 · 21:9 | 768w ≤ 45, 1920w ≤ 150 | `100vw` |
| `ZhkCard m`, галерея | 3:2 | 4:5 (главная) / 4:3 / 3:2 | то же | 540w ≤ 40 | `SIZES_3` |
| Новость, акция | 3:2 / строка 120 × 75 | 16:10 | 16:10 | ≤ 45 / ≤ 12 | `SIZES_3` / `120px` |
| `ZhkCard l` | 4:5 | 16:9 | ≈ 5:3 / 21:9 | 1080w ≤ 90 | `(min-width:100em) 950px, (min-width:64em) 66vw, calc(100vw - 32px)` |
| `ZhkCard s` | — | — | 4:3 | 320w ≤ 12 | `(min-width:100em) 269px, 18vw` |
| Интерьер, двор · вид | 4:5 · 3:2 | 3:2 · 16:9 | 3:2, 21:9 · 21:9 | ≤ 160 · ≤ 90 | `(min-width:64em) 58vw, 100vw` |
| Стройка | 16:9 | 16:9 | 16:9 | ≤ 60 | `(min-width:64em) 50vw, 100vw` |

Наборы `widths` — 60-tech (07 §6), плюс 1440 для `ZhkCard l` и 320/640 для `s`. План — SVG (8:7, лот 328 × 224, вьюер 4:3), 2–8 КБ gz.

`focus`, `horizonY` — из манифеста; `cover`-кадрам — класс `.fy-{0|25|50|75|100}` (вертикаль `object-position`), плейсхолдер — `.ph-{0…15}`; inline `style` запрещён. LCP — `priority` → `fetchpriority="high"` + preload с `imagesrcset`/`imagesizes`/`media`; остальные `lazy` + `decoding="async"`.

## 30.10 Бейджи: правила

`badgesFor(entity, ctx) → Badge[]` — `src/lib/catalog/status.ts` (data) с vitest; `<Badge>` (core) только рисует. ≤ 2; порядок — лот: акция → отделка → терраса/вид; ЖК: стадия → акция → «Осталось». Числа и даты — только из данных.

«Сдан · ключи сразу» `ok` — очередь `built` · «Строится · {quarter}» `neutral` — `sale`, срок `keysByDdu` · «Старт продаж · {date}» `brand` — ЖК `presale` и 30 дней после старта · «Скоро» `outline` — `concept` · «−{pct} % · до {end}» `promo` — применимая акция `offers.yaml`, `end` ≥ epoch · «Осталось {n}» `warn` — свободных в ЖК или корпусе ≤ 5 % или ≤ 5 · «С отделкой», «Терраса», «Вид {km} км» `neutral` — отделка там, где её нет по умолчанию; терраса; `horizonKm ≥ 5` · «В вашем бюджете» `info` — P1.

## 30.11 `<HorizonMeter view variant>` (core)

Данные `view {side, band, horizonKm, openSectorDeg, sunHoursMarch, note, asOf}` (D66). **Без `note`/`asOf` сборка падает; у `concept` не рендерится; число = JSON каталога.** Формат: < 1 км — метры шагом 50 («600 м»), до 15 — «1,4 км», «12 км», > 15 — «15+ км».

- **`line`** (`LotCard`, `ZhkCard`, превью): иконка 16 + 500 14/20 tnum `--zhk-fg`. Правило 01 §4: `horizonKm ≥ 2` → `horizon` «12 км · сектор 150°»; иначе природная сторона → `tree-pine`/`trees`/`waves` «Лес · 600 м»; иначе → `sun` «8 ч солнца в марте».
- **`scale`** (лот, `#gorizont`): 500 16/24 «12 км · долина Москвы-реки»; шкала 240 × 8 — трек `chalk-200`, заполнение `--zhk-fg` `scaleX(horizonKm/15)` (≥ 4 px), засечки 0/5/10/15 500 12/16 `stone-700`; оговорка 14/20 «Оценка по рельефу и разрешённой застройке на {asOf}, не гарантия»; `role="img"` + `aria-label`, число — текстом; анимация — M26.
- **`block`** (обзор ЖК, 3-й блок, `--zhk-tint`): 5/12 — «12 км» `--fs-display`, три шкалы «1–3 эт. · 8 км», «4–7 эт. · 12 км», «крыша · 14 км», «3,57·√h» 12/16; 7/12 — вид 21:9 + плашка ИИ + подпись 14/20 «Иллюстрация вида с 4–7 этажа. Фактический вид может отличаться»; мобайл — кадр 3:2 сверху.
- Фильтр «Вид дальше 5 км · {n}» — `<Chip>` с `horizon` 16.

## 30.12 Юридические и демо-элементы (вид; тексты и логика — 70-legal)

- **`<Disclaimer kind>`:** `zhk`, `price`, `render`, `demo` — 14/20 `stone-700`, ссылки подчёркнуты + `external-link` 16, сразу под ценой, промо или счётчиком, не сворачиваются; `installment`, `offer` — ink-800. `mortgage` — только в `[data-ad="mortgage"]`: `chalk-100`, ink-800 14/20, padding 16, первая строка ПСК 500 16/24, ставка не крупнее ПСК; `order`, `grid-area`, `*-reverse` в `[data-ad]` — ошибка гейта.
- **Бокс `[data-ad]`** — `chalk-0`, рамка `chalk-300`, радиус 8, padding 24 (мобайл 16). **`--ad-warn`** (ч. 2.1, 3.1): полоса во всю ширину бокса, `chalk-200`, Onest 600 18/24 ink-900, padding 12 16; замер < 5 % → `.ad-warn--l` 20/28 → `.ad-warn--xl` 24/32.
- **Плашка ИИ** (`<Badge kind="ai">`) — на каждом сгенерированном кадре (ядро §6.5), `absolute`, inset 12 слева снизу (кадр < 240 — 8; угол занят — справа), `aria-hidden` (alt начинается с «Визуализация:»). Стройка — «ИИ-изображение, не реальная съёмка». Формы в `stub` — строка `status-info` 14/20 + `info` 16 под кнопкой.

## 30.13 Блоки ЖК и главной (complex)

### 30.13.1 Hero

- **< 64em:** кадр `block-size: clamp(13rem, 50svh - var(--demo-h) - 1.5rem, 87vw)` (D38), cover из кропа 1,15, `.fy-*`; горизонт — низ кадра во всю ширину; текст под кадром (H1 `.main` SS4 36/39 → `.rest` 20/26 или локация 14/20 → факты 500 16/20 → CTA L 100 % → `Disclaimer zhk`); плашка ИИ ↙, бейдж стадии ЖК ↘.
- **≥ 64em:** кадр главной `max(640px, 88svh)` 16:9, ЖК `aspect-ratio: 21/9`; плита `chalk-50` в колонках 1–6 (главная) / 1–5 (ЖК), низ = низ кадра, padding 48; горизонт — `::before` плиты от левого края вьюпорта (`left: -100vw`, у hero `overflow: clip`); плашка ИИ ↘, над ней сегмент «День · Вечер» 48 и пауза видео 44 (40-motion).
- Шапка прозрачна над небом (верх 22 % кадра); V1 — тем же боксом поверх `<picture>`, мобайл без видео.

### 30.13.2 Паспорт, «Минуты», стройка

- **Паспорт** — секция `--zhk-tint`, 6 фактов: значение SS4 `--fs-h3s` tnum + подпись 14/20 `stone-700` («6 корпусов», «7–9 этажей», «612 квартир», «3,0–3,15 м», «900 м набережной», «26 км до МКАД»); ≥ 64em — 6 × 2/12 с разделителями `--zhk-line`, ниже — 2 × 3.
- **«Минуты»** — «25–30» SS4 `--fs-stat` + «мин» → куда 16/24 500 → условие 14/20 («будни 8:00») → источник 12/16; сегмент «Будни · Выходной»; рядом `LocationScheme`.
- **Стройка** (D47): одна страница, 4 месяца секциями, сверху чипы-якоря 44; месяц — H2 `--fs-h4` + `<time>`, кадр 16:9 с плашкой ИИ, корпуса «К1 · 72 % · каркас 9/9» 14/20 + полоса 8 (`chalk-200`/`pine-700`), источник 14/20. «Было / стало» (`sl`, `sg`) — два кадра 3:2 рядом, мобайл — стопкой.

### 30.13.3 `EscrowSteps`, калькулятор, квиз, галерея

- `EscrowSteps`: «01…05» SS4 `--fs-h3s` `pine-700` + заголовок 16/24 500 + текст 14/20; ≥ 64em в ряд, номера соединяет линия горизонта; мобайл — столбец.
- Калькулятор: ≥ 64em `.split-7-5`, результат sticky `top: calc(var(--header-h) + 16px)`; всё рекламное — в одном `[data-ad="mortgage"]`; итог SS4 ≤ `--fs-h2` tnum; мобильная сводка в слоте бара — «Ваш расчёт ↓» без чисел.
- Квиз и «Подходит ли семейная»: прогресс 4 px `pine-700` на `chalk-200` + «Шаг 2 из 6»; вопрос `--fs-h4`; ответы — радио-карточки; «Назад» Tertiary, «Далее» Primary M.
- Галерея T13 — сетка 3:2 (2 / 2 / 3 колонки), кадр — `<button>`. Лайтбокс — `<dialog>` на весь экран `pine-950`: `contain`, snap-ряд без автопрокрутки, ‹ › `x` 48 `on-dark`, «3 / 12», подпись на `--scrim-caption`. На обзоре ЖК мобайл — snap-ряд 4:5, карточка 85 %.

## 30.14 Чертёжный язык (plans, catalog)

**Общее.** Линии ink-800 1–1,5 (тонкие — `non-scaling-stroke`); вода `sky-100`, зелень `moss-400` `fill-opacity: .35` (декор), проезды `chalk-200`, участок `chalk-100`. **Текст — пути глифов** из TTF §30.4.1 (`<symbol>` + `<use>`). Встроенный SVG — классы и CSS зоны; **файлы `/plans/*.svg` — только атрибуты `fill`/`stroke`, без `<style>` и `class`** (CSP). A11y: `role="img"` + `<title>` + HTML-дубль; `<a>` в SVG — `aria-label` с видимого текста. **< 600 px подписей нет:** генплан и локация — пины 28 (`chalk-0`, рамка 1,5, номер 13/600) + список. Вес: план ≤ 25 КБ, миниатюра 2–8 КБ gz, генплан ≈ 7 КБ br, локация ≤ 8 КБ br.

### 30.14.1 Планировка `<PlanSvg layout mode>`

| Элемент | Стиль |
|---|---|
| Стены (`plan-wall`) | залитые полигоны ink-800: наружные 300 мм, внутренние 100–200, один `path` |
| Окна · двери | разрыв + 3 линии `stone-700` 1 px · полотно 1,5 ink-800, дуга 0,75 `stone-500` |
| Помещения | `plan-room` жилые · `plan-kitchen` · `plan-wet` санузлы · `plan-store` кладовая, гардероб · `plan-hall` холл |
| Терраса, сад, лоджия | `chalk-0` + `--hatch-plan` + контур 1 `stone-600` |
| `.furniture` · `.dims` | 1 px `stone-500` без заливки · выносные 0,75 `stone-600`, числа 11 px `stone-700` |
| `.labels` | «Спальня» 500 12 ink-800 + «14,6 м²» 400 12 `stone-700` в центре помещения; не влезает — пин-номер 20 + строка экспликации |
| Ориентация | роза «С» 24 справа сверху; «Вид на воду · 4 км» 12 `--zhk-fg` у окон главной стороны |

- **Масштаб подписей:** в единицах SVG подписи = 12 px при боксе 328; CSS масштабирует каждую вокруг центра (`transform-box: fill-box; transform-origin: center; transform: scale(var(--plan-k))`) по container query `plan`: < 480 → 1, 480–719 → .62, ≥ 720 → .45 (итог 11,8–17,5 px). Гейт «не пересекаются» — 320 и 1440.
- **`inline`** (лот, T07): бокс 328 × 224 / 4:3 (755 × 566 на 1440), padding 16, `chalk-0`; [Мебель] вкл., [Размеры] выкл. — `<button aria-pressed>` 44; уровни — сегмент; зеркальная — геометрия зеркалится на сборке. Под планом — `.data-table` «Экспликация» (обязательно).
- **Миниатюра** `/plans/{layout}.svg` — стены, окна, двери, заливки; без мебели, подписей, размеров, розы; толщины под бокс 240. **PNG** (2000 px, resvg) — фон `chalk-0`, поле 80, без размеров, подписи 32 px, линии × 2,5.
- **Вьюер** (D45): ⛶ `maximize-2` 48 → `<dialog>` 100dvw × 100dvh `chalk-50`; [+] `zoom-in`, [−] `zoom-out`, [Сброс] (текстовая) — 48 справа снизу; `touch-action: none` только на холсте.

### 30.14.2 Схема этажа, генплан

- **`<FloorScheme>`** (D65): контур секции 1,5 ink-800 на `chalk-50`; ядро `chalk-200` + `elevator` 16; позиции — прямоугольники со статусами §30.3.3 и номером 12/600, текущий — `pine-700`; `free`/`reserved` — `<a>` на лот («118 — 2-комн., 64,2 м², свободна»); подпись «Схема, не в масштабе».
- **`<GenplanSvg>`**: `chalk-50`, север вверху, линейка «50 м». Корпус — `<a aria-label="Корпус 1, 9 этажей, 38 свободных, от 14,2 млн ₽">` `chalk-200` + 1,5 ink-800; hover/focus — `pine-50` + 2 `pine-700`; продан — `sold-100` + `--hatch` без ссылки; ТХ — `cedar-100`; `concept` — пунктир без ссылки и цен. ≥ 600 — подпись «К2 · 12 свободно», < 600 — пин; список корпусов — всегда; состояние — `#k2-e7`.

### 30.14.3 Схема локации `<LocationScheme>` (D64)

viewBox 4:3; МКАД — дуга 2 ink-800; шоссе 1,5 ink-800 + номер; ж/д и МЦД — пунктир 1,5 `stone-600`; вода `sky-100`; лес `moss-400` .35; ЖК — пин 28 `--zhk-tint` + рамка 2 `--zhk-fg`; инфраструктура — круг 24 `chalk-0` + рамка 1 ink-800 + иконка 16 группы «Место»; масштаб «5 км»; рядом список точек и Tertiary «Открыть в Яндекс Картах ↗».

### 30.14.4 Шахматка (D43, D44)

```
легенда: [ ] Свободна  [/] Бронь  [x] Продана  [:] Не в продаже           14/20, образцы 16x16
Корпус 4 · секция 2 · 9 эт. · 12 свободно                                <caption> 16/24 600
     +----+----+----+----+----+----+
  9  | 2к | x  | 1к | /  | x  | 3к |   th 32: sticky left, chalk-50, 13/16 600 stone-700 tnum
     |18,4|    |11,2|lock|    |24,9|   td w x 44, зазор 3, радиус 2; 12/16 600 + 12/16 400 tnum
```

- **Ширина** < 64em: `w = min(48, (W − 32 − 3n)/n)` — `table-layout: fixed; inline-size: 100%; border-spacing: 3px`, `.chess--n6…n9` дают `min-inline-size: calc(32px + n × 35px)`; скролл только при `w < 32`, в `role="region" aria-label tabindex="0"` с тенями на краях. ≥ 64em — 56, при n ≥ 8 — 48 (класс на сборке); секции — `flex-wrap: wrap; gap: 24px`.
- **Ячейка** (≤ 4 элемента): `<td><a class="c" data-st="free">2к<br>18,4<span class="vh"> млн ₽, кв. 118, 64,2 м², свободна</span></a></td>`, первая строка 600 через `::first-line`; бронь — + `lock` 12; продана — `<td data-st="sold"><span class="vh">кв. 148, продана</span></td>`, крест в `::before`; ПХ — `rowspan="2"`, широкие — `colspan`, пустые позиции — пустой `<td>`.
- «В ячейке» (`cell=`) меняет только текст. Корпуса — чипы-ссылки 48, [В ячейке ▾] [Легенда] [Списком] — 44. Превью: touch — `<Sheet>` 40 % (план 160, «№ 118 · 2-к · 64,2 м² · эт. 7», цена 600 18/24, `HorizonMeter line`, [Открыть] Primary M, ♡); мышь и клавиатура — сразу лот; ≥ 64em hover — поповер.
- Skip-link → `#posle-shahmatki` (список свободных `LotCard row`); DOM ≤ 1 500.

## 30.15 Иконки (файлы — media, `<Icon>` — core)

**Стиль:** сетка 24, штрих 1,5, `round`, `fill: none`, `currentColor`, `vector-effect: non-scaling-stroke`; размеры 16 / 20 / 24 / 40, 12 — только `lock` в ячейке. Иконочный шрифт и растр — нельзя.

**Пайплайн:** `site/src/assets/media/icons/{name}.svg` + `LICENSE.md` (Lucide ISC, Simple Icons CC0); Lucide — `lucide-static@1.66.0` как есть. `<Icon name size label?>` → `<svg width height aria-hidden="true"><use href="#i-{name}"/></svg>` (с `label` — `role="img"`); `postbuild.mjs` вставляет перед `</body>` спрайт иконок страницы (15–25 шт., ≤ 4 КБ br); заливочные бренды — `data-fill="true"`. **`[icon-set]`:** имя ∈ списку, всего 95.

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
Бренды (3)     telegram vk (Simple Icons, версия прибита в package.json) · max (знак из пресс-кита; нет лицензии — подпись «MAX»)
Свои (14)      horizon plan floor-plan facade-select elevator ceiling-height terrace window-panoramic storage
               finish stroller mcd trade-in installment
```

Свои (media): `horizon` — линия y15 (2→22) + пологая дуга (4,15)–(20,15) с вершиной y8 + засечка (12,15)–(12,18); `plan` — квадрат, Т-стена, дверь; `floor-plan` — этаж, 3 ячейки, коридор; `facade-select` — фасад 3 × 4, одно окно залито; `installment` — календарь + полоса 4 сегмента, 3 залиты; `mcd` — горизонталь с 3 станциями; `trade-in` — два дома и круговые стрелки; остальные — предмет по имени.

**Где:** ☎ `phone` · Написать `message-circle` · ♡ `heart` · ⇄ `git-compare-arrows` · фильтры `sliders-horizontal` · «Квартиры», «План» `plan` · «Этаж» `floor-plan` · ипотека `landmark` · акции `percent` · запись `calendar-check` · лист ожидания `bell`. E-mail — текстом. Стрелки в кнопках и ссылках — иконками.

## 30.16 Бренд, фавиконы, OG

### 30.16.1 Вордмарк и знак (core, `src/components/ui/brand/`)

- `wordmark.svg` — «Окоём», SS4 400 opsz 48 в кривых, ≤ 2 КБ, `currentColor`; точки «ё» — часть знака; линия 1,5 px (при высоте 24) на `baseline + .12em` с выносом .5em вправо. Высота: шапка 20 / 24, футер 32, OG 40.
- `mark.svg` — «О», рассечённая горизонтом, viewBox 32: кольцо `cx16 cy15 r11` штрих 3 + `M2 19h28` штрих 2, `pine-700`.

### 30.16.2 Фавиконы (`scripts/media/build-icons.mjs` → `public/`)

`favicon.svg` (`pine-700`; в `prefers-color-scheme: dark` — `chalk-50`) · `favicon.ico` 32 + 16 · `favicon-120.png` (на `chalk-50`) · `apple-touch-icon.png` 180 (`chalk-50` на `pine-700`, 60 %, без прозрачности) · `icon-192/512.png`, `icon-maskable-512.png` (знак 50 %) · `site.webmanifest` (`theme_color`, `background_color` `#F6F4EE`). Все 200 без редиректа.

### 30.16.3 OG (D62, `scripts/media/make-og.mjs`: sharp + SVG, текст — пути глифов)

1200 × 630, JPEG q82, ≤ 120 КБ, IPTC у кадров ИИ. **Безопасная зона** x 60–1140, y 45–585 — весь текст и знак внутри. **Без цен, платежей, «%», ставок, счётчиков.** Строки — `scripts/media/og.config.mjs` (тексты — 70-legal/08b), его проверяет `lint-ads`.

| Шаблон · файл | Шт. | Раскладка |
|---|---|---|
| `zhk` · `og/zhk/{zhk}.jpg` | 5 | кадр `{zhk}-EXT` 1,91:1 по `focus`; плита `chalk-50` x 0–520, текст x 60–480: вордмарк 40 (y 69) → имя SS4 64/68 ≤ 2 строк (y 200) → локация 24/32 → слоган 500 24/32 `--zhk-fg` → линия 1,5 `stone-600` (y 430) → `Disclaimer zhk` 18/24 + «Демо · Визуализация · ИИ» 18/24 до y 585 |
| `plan` · `og/plan/{zhk}-{plan}.jpg` | 1 на T07 (В1) | `chalk-50`; план 540 × 540 (x 600–1140) без размеров; слева: вордмарк → имя ЖК 500 24/32 `--zhk-fg` → тип и площадь SS4 56/60 → «3 спальни · 108 м² · терраса 18 м²» 500 28/36 → «Цены и наличие — на сайте» 24/32 → `Disclaimer zhk` и «Демо-проект» 18/24 |
| `razdel` · `og/razdel/{kvartiry,kak-kupit,novosti,kompaniya}.jpg` | 4 | `pine-950`; вордмарк `night-text`; заголовок SS4 64/68 ≤ 3 строк (y 200); линия 1,5 `pine-300` во всю ширину на y 430; «Демо-проект · компания вымышленная» 18/24 `night-muted` |
| `default` · `og/default.jpg` | 1 | как `zhk` с `vl-EXT`: «Дом с горизонтом», «5 жилых комплексов в Подмосковье», «Демо · Визуализация · ИИ» |

**Привязка:** T01, T02, T29, 404 — `default` · T03–T06, T09–T14 — `zhk` · T07 — свой `plan`, T08 — `plan` своей планировки · T15, T16, T25, T26 — `kvartiry` · T17–T19 — `kak-kupit` · T20 — `zhk` акции (несколько ЖК — `kak-kupit`) · T21–T24 — `novosti` · T27, T28 — `kompaniya`; мета — 50-seo. **`og-assert`:** файлов = 5 + count(T07) + 5, каждый 1200 × 630 ≤ 120 КБ, bbox текста в зоне (`og-layout.json` от `make-og`), `og:image` каждой страницы есть в `dist`.

## 30.17 Ключевые экраны (ASCII)

Y — ориентир 04 §12 и 03 §4 (владелец — 20-pages, проверка — `first-screen.mjs`); `<` — `[data-hero-cta]`, `===` — горизонт.

```
ГЛАВНАЯ · 360x640                       ГЛАВНАЯ · 1440x900 (контейнер 1312)
  0 демо 28                               0 демо 28 · 28 шапка 72 прозрачная: окоём · меню · ☎ ♡ ⇄ [Записаться]
 28 окоём        ☎ ♡ ≡  шапка 56 прозр.  28 +--- кадр vl-EXT 16:9, max(640px, 88svh), дом в правых 60 % ---+
 28 +---------------------------+       383 ===========================+ <- от края вьюпорта             |
    | кадр vl-EXT, кроп 1,15    | 268       | плита chalk-50, 1–6, p 48 |                                 |
    | ВИЗУАЛИЗАЦИЯ · ИИ         |       431 | H1 SS4 80/86 x 2          |                                 |
296 =============================       612 | .rest 500 24/32 x 2       |                   [День|Вечер]  |
312 H1 .main SS4 36                     716 | [Выбрать квартиру] L  <   |               ВИЗУАЛИЗАЦИЯ·ИИ   |
355 .rest 500 20/26 x 2                 820 +---------------------------+---------------------------------+
427 [   Выбрать квартиру   ] L <        820 док 72: [Проект▾][Комнаты][Цена до][Найти {n} квартир]
491 Все {n} квартир ->  · 523 чипы 44
576 cookie <= 64 (только при YM)
```

```
ЖК 360x640: как главная до 296; бейдж стадии ↘ на кадре · 312 «ЖК «Тихий затон»» SS4 36 · 359 локация 14/20 ·
   387 факты по saleState 16/20 · 427 [Выбрать квартиру] L < · 491 Disclaimer zhk x2 · после hero — подменю 48
ЖК 1440x900: кадр 21:9 28–645 · плита 5/12 с 124 (=== верх) · 164 бейдж · 204 H1 SS4 <= 2 строк · 389 локация ·
   421 факты · 493 [Выбрать квартиру] L < · 565 Disclaimer · 645 подменю 56 sticky · плашка ИИ ↘
КАТАЛОГ 360: 84 крошки · 136 H1 x2 · 200 счётчик · 228 Disclaimer · 280 [Фильтры·2][Комнаты▾][Цена▾][↕] 48 ·
   340 подборки 44 · 396 LotCard row · 584 бар сразу
КАТАЛОГ 1280: 148 H1 38/44 · 228 Disclaimer · 284 полоса фильтров 48 · 344 подборки · 392 «Найдено {n}» [▦][▤] ·
   444 4 x tile 270 (9-я — квиз) · при скролле sticky-сводка 56
ЛОТ 360: 136 H1 x2 + ♡ · 200 ЖК·корпус·этаж · 224 HorizonMeter line · 256 план 328x224 · 492 цена 24/28 ·
   524 «Рассчитать платёж ↓» · 552 Disclaimer · 584 бар
ЛОТ 1440: 7/12 — 152 вкладки, 216 вьюер 755x566 · 5/12 sticky — 152 H1 40/46 · 288 HorizonMeter scale ·
   388 цена 32/40 · 460 Disclaimer · 524 [Записаться на показ] L < · 588 [Запросить бронь] M · ♡ ⇄ share print
ШАХМАТКА 360: 136 H1 · 204 корпуса 48 · 260 [В ячейке▾][Легенда][Списком] · 312 caption · 340 таблица (5 этажей)
ШАХМАТКА 1280: 148 H1 · 204 корпуса · 264 фильтры · 320 легенда · 356 секции рядом, ячейка 56/48
```

## 30.18 Запреты и обязательное ради Lighthouse 100

| Запрещено | Аудит · гейт |
|---|---|
| inline `style`; `<style>` в компонентах ниже сгиба; `@import` | CSP · html-validate, `lint-styles` |
| CSS-фон, `lazy`, `content-visibility` у LCP и в 1Э | LCP · `lint-styles` |
| > 2 шрифтовых и > 1 картиночного preload, Google Fonts, иконочный шрифт, курсив | критические байты · `budget`, `glyphs.mjs` |
| `backdrop-filter`, `filter: blur`, `mix-blend-mode`; `opacity` < 1 на тексте и как статус | TBT, `color-contrast` · `lint-styles`, axe |
| анимация `top/left/width/height/margin`, sticky через `top`, статический `will-change` | CLS ≤ 0,01 · `lint-styles` |
| `100vw` в ширинах; `vh` у hero и шторок (→ `svh`/`dvh`); HEX вне токенов | скролл · `overflow`, `[no-hex]` |
| прелоадер, автокарусель, WebGL, Lenis/GSAP, scroll-jacking, GIF, Lottie, base64, WebP | TBT, вес · `budget` |
| `aria-label` поверх видимого текста; ссылки в тексте без подчёркивания; цели < 48/44 без зоны | 2.5.3, `link-in-text-block`, `target-size` · axe |

**Обязательно:** `aspect-ratio` у кадров и плана; `width`/`height` на `<img>` и `<source>`; LCP — `fetchpriority="high"` + preload; `sizes` — §30.9.4; уровни заголовков по порядку; счётчики — `min-inline-size` в `ch`.

## 30.19 MVP · P1 · P2

- **MVP** — §30.2–30.18, кроме пунктов ниже.
- **P1** — «Мой бюджет» и бейдж «В вашем бюджете» (D51); тепловая карта ₽/м² и подсветка стояка; подсветка помещения из экспликации; «Солнце на плане»; «Лестница цен»; фасад-схема; страницы месяцев стройки; iframe карт; витрина коммерции; V2; View Transitions «план → лот»; PDF подборки.
- **P2** — «Профиль взгляда» (SVG-разрез 21:9 ≤ 6 КБ); поштучная схема паркинга; «Закат». Тёмной темы нет.

## 30.20 Критерии готовности модуля

На сборке `INDEXING_MODE=open` (ядро §6) зелёное:

1. `tokens.css` = `tokens.json` (§30.2); `contrast.mjs` — все пары §30.3.4; `[no-hex]` и медиазапросы — 0.
2. Шрифты — 3 файла в гейтах §30.4.1, preload ≤ 2; `glyphs.mjs`, `h1-lines` зелёные; критические байты T01/T03 mobile ≤ 130 КБ.
3. `/dev/ui/` (только dev) — компоненты §30.7–30.8 во всех состояниях; axe 0 при 390, 1440 и в `forced-colors`.
4. `qa/sheet`: `ZhkCard` × 4 `saleState` × 3 `size`, `LotCard` tile/row × (квартира, ТХ, зеркальная, акция, бронь), `NewsCard` ± кадр; DOM-лимиты §30.9; в `concept` нет «₽», «%», счётчиков.
5. vitest: `badgesFor()` по §30.10; `HorizonMeter` без `note`/`asOf` ломает сборку.
6. L03 inline, `/plans/L03.svg`, PNG — по §30.14.1; подписи не пересекаются на 320 и 1440; SVG-файлы без `<style>`/`class`.
7. Шахматка ТЗ К4, ОЯ К4: ширины по формуле на 320/360/390, скролл только при `w < 32`, ≥ 64em — 56/48; без `opacity`; axe 0 с фильтром; DOM ≤ 1 500.
8. `[icon-set]` = 95, спрайт ≤ 4 КБ br; 7 фавиконов + manifest — 200; `og-assert` зелёный.
9. Overflow 0 при 320/360/390; скриншот-матрица ядра §6.7 принята арт-директором (горизонт, под-темы, ритм, «1 + 4» без сирот, H1 > H2).
10. Lighthouse 100 × 4 mobile и desktop (ядро §6.1) без исключений от модуля.

## 30.21 Вопросы к ядру

| # | Где | Что не сходится | Предложение · до ответа |
|---|---|---|---|
| В1 | D62, §5 «OG 57» | «47 планировок» не выводится: планировок 43, страниц T07 — 50, а OG планировки несёт имя ЖК | 1 OG на страницу T07: 5 + 50 + 4 + 1 = **60** · генерируем по правилу, гейт считает так же |
| В2 | §7.2 | папок иконок и бренда в глобах зон нет | иконки — `src/assets/media/icons/**` (media), бренд — `src/components/ui/brand/**` (core) · так и делаем |
| В3 | D43 | `min(48, …)` даёт 48 и на десктопе; 03 §7, 04 §8 — 56 | формула — для < 64em; ≥ 64em — 56, n ≥ 8 — 48 · §30.14.4 |
| В4 | §6.2 «кнопки ≥ 48» | 04 §7.1: кнопка S 40, ♡ ⇄ 44 | вид 40, зона 48 · §30.6 |
| В5 | §5 «95 = Lucide + 14» | фактически 78 + 14 + 3 бренда; иконки сброса зума нет | 95 = 78 + 14 + 3; сброс — текстовая кнопка · §30.15 |
| В6 | §7.3 п. 3 | для `scroll-padding-top` под подменю ЖК (2.4.11) нужна его высота | `--subnav-h` в контракт · §30.5.3 |
