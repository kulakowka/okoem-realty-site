# Интеграция, раунд 2 — слияние и прогон (фаза 2, SPEC §7.4)

01–02.12.2026 · `main` @ `ef22cbf` (прогон) → `a9bad48` (правки гейтов после прогона) · полный `verify --keep-going` под `caffeinate -i` и `slot.sh` · 22:57 → остановлен 05:56 · лог: scratchpad интегратора, отчёты гейтов — `site/dist-report/` (итоговых `verify.{json,md}` нет: прогон остановлен).

> ⚠️ **Машина ушла в сон крышкой в 00:03** (`pmset -g log`: «Entering Sleep state due to 'Clamshell Sleep'», дальше — DarkWake ≈ 45 с раз в 16 мин). `caffeinate -i` от сна по крышке не спасает. Всё, что шло до 00:03, — достоверно (шаги 1–4, `links`, `overflow-360`, `layout`, `e2e`); после — `transfer` (байты верны, время — нет), `inp`, `glyphs`, `storage-check` упали по `page.goto` 30 с, LH mobile упал после 4 из 54 (`Target.setAutoAttach timed out`), desktop не дошёл. `shots`, `lh-closed`, `seo-mode`, `lh-ym`, `ym-diag`, `consent`, `pdf-check`, `integration` — **не запускались**. Перезапуск при открытой крышке: `node scripts/verify.mjs --only lh,shots,lh-closed,seo-mode,lh-ym,ym-diag,consent,pdf-check,storage-check,glyphs,inp,integration --keep-going`.

## Сводка

**Не зелёное, `rc-1` не ставлю.** `TODO(` 28 → **1** (D129 `quiz.css` — нужен D ядра). Красных гейтов в прогоне 10 (r1 — 18): из них 2 закрыты интегратором после прогона (`contract` 46 → 0, `link-graph` 11 → 0 — перепроверены скриптами по той же сборке), 3 — сон машины (`inp`, `glyphs`, `storage-check`). Настоящих — 5: `todo`, `budget`, `transfer`, `layout`, `e2e`. e2e 134 ✗ + 2 ~ → **17 ✗ + 1 ~** (2 021 ✓). `known.json` — пусто (было 142).

| | |
|---|---|
| Слияние | 12 веток, 48 коммитов зон, `zone-guard` чист у всех, конфликтов 0, `$generated` не задет; заметки `buy`, `core`, `qa-gates` закоммичены в их worktree (`cb46aeb`, `59f76eb`, `1f468c9`) |
| Зелёные | `check` 0/0/0 (713), `lint`, `contrast`, `lint-styles`, `lint-content`, `unit` 4 856 из 4 857, `zone-guard`, `mutate` (круг изменений — пуст на `main`), `contract` src, `build` 843, `templates` 54/54, `html-validate` 843, `seo-assert`, `url-lock`, `feeds-assert`, `iptc`, `media`, `motion`, `ad-area` (было 10 ✗), `links` 2 314 / 0, `photocontrast`; после правок — `contract` dist, `link-graph` |
| С предупреждениями | `budget` 688 (`[html]`/`[dom]`), `lint-ads` 6 (было 2 637 ✗), `lint-content` 3 066, `uniqueness` 75 (было 4 ✗), `img` 18, `overflow-360` 20 (было 2 715 ✗) |
| LH (до сна) | mobile T01, T02, T03:tz, T03:sl — 100 × 4, LCP 1,20–1,35 с, TBT 0, CLS 0 |

## Что сделал интегратор (`main`)

| Коммит | Стык |
|---|---|
| `db6756a` | catalog ← core D138/D126: `QueueDz` → `<Disclaimer kind="zhk" lines>`, `dz.ts` снят, `dz-live` и CSS hero — по строкам core; тост событием `toast`. `TODO(core)` × 3 |
| `7f55075` | lot ← core/content/media/plans/data: `<Disclaimer variant="line">` в `#cell-preview` (D139 п. 8), `HmStatic` → `reveal={false}` (D138), `PlanCardProps.priority`, q40 у T07 presale (D134 п. 11), `VIEW` ≥ 37.5em `~win-4x3` (D142), генплан блока ТХ (D141); тесты lot — по `similar()` D137 п. 3 и `genplanFile` ТХ; `lint-ads [legal-zhk]` знает строку превью. `TODO(` × 6 |
| `1f6149b` | catalog ← content: B13 сданных ЖК (СГ, СЛ) — q41 вместо q23 |
| `ef22cbf` | тесты по букве соседей: `seo.test` H1 хаба T28 (content D133), `feeds-assert.test` концовка ИИ (data D137 п. 7) |
| `a9bad48` | гейты ← SPEC 1.4: `contract` знает `.disclaimer--line`/`--lines` (46 ✗ → 0), `link-graph` «4 похожих» = min(4, `similar()` data) по D137 п. 3 (11 ✗ → 0) |
| — | `src/.generated/catalog.json` (gitignore) от 26.11 — перегенерирован (`client.mjs`): `quiz.test` падал на старых ценах |

Письма — `.builds/inbox/{catalog,lot,qa-gates,core,media,qa,convert}.md` (01.12).

## Красное

| Гейт | ✗ | Страница · что | Зона · где править |
|---|---|---|---|
| todo | 1 | `styles/catalog/critical/quiz.css` — `TODO(convert)`: D129 «`quiz.css` в `site.css`» против квоты convert 2,25 (с квизом 3 274 Б br, склейка 12 657 > 12 288) | **convert** после **D core** (варианты: `forms/opt/quiz.css`, квота, «инлайн шаблона») |
| budget | 1 | `[frame] L2 core ≈ 2,62 КБ > 2,6` (D107) | **core** — `frame/actions.ts` (слушатель `toast`), клон меги D130 в `initHeader()`, `lot_view` D139 п. 10 |
| transfer | 10 | `[js-start] 6,2 > 6` — T02, T11, T24, T27 `o-kompanii` (mobile, desktop); `14,2 > 14` — T29 `izbrannoe` (D127; у catalog было 13,91) | **core** — тот же рост L2 ≈ +0,3 КБ |
| layout | 71 | `[motion-1e]` `g` `transition: opacity` в 1Э — T07 sale/presale, T08 free/reserved, СЛ, T08t (11 окон): `catalog.css` с `plans/index.css` приходит после отрисовки и включает `opacity: 0` + `transition` у `.plan-dims`/`.plan-furn` | **plans** — `opacity: 0` скрытых слоёв в `critical/plan.css` под `@media screen` (или переход только после ввода) |
| | 3 | `[cta]` ◀ `[data-hero-cta]` ниже 1Э и бара нет — T07:sale `/zhk/tihiy-zaton/planirovki/3e-72m/` 320×568 (500–556 > 552), T07:presale `/zhk/vysokiy-lug/planirovki/3e-64m/` 320×568 (564–620), 375×553 (497–553 > 537) | **lot** — hero T07 |
| | 3 | `[page-length]` 360: T01 > 15 500, T03:tz > 16 500, `/zhk/olhovyy-yar/` 16 987 > 16 500 | **complex** (+ buy B07, convert B14) после **D131 core** |
| | 2 | `[page-length]` T08 СГ `k10-4`, `k14-6` — 11 062 > 11 000 | **lot** |
| e2e | 5 | `calc.spec` «семейная, 2 детей» (412, 1440, webkit-iphone) — `#prog=family&children=2` не пишется; `a11y` «FamilyCheck: результат» (412, 1440) — `[data-slot=res]` остаётся `hidden`. D126 (б): ранний клик по радио — без `preventDefault`, «остров читает поля при подключении» | **buy** — `mortgage-calc`, `family-check`: при подключении — hash и результат по текущим полям |
| | 1 | `keyboard` T03:vl 412 — кольцо `a.u-stretch` `PlanCard` срезано `ul.zhk-apt__plans` (overflow) справа 88/17 px | **complex** — полоса B03 presale |
| | 2 | `dates.spec` стадия «Старт продаж · 14 ноября» без `[data-before]` на `/karta-sayta/` (`span.badge--brand`) и в `<template>` меги | **core** (карта сайта, пара D83) · **complex** (`ZhkCard menu`) |
| | 2 + 1 ~ | `dialogs.spec` webkit-iphone: `#napisat` не открывается (`closedby`, «Перезвоните мне») | **core** (commandfor / ранний клик L1 на WebKit), проверить с convert |
| | 9 | `dates.spec [fuse]` 1440 — «`[data-after="2026-11-14"]` скрыт после даты» на T07:presale, T03:vl, T19, T20: это `div.lead__ctx[hidden]` (convert, скрыт до контекста) | **qa-gates** — методика: `fuse` не считает узлы с `[hidden]` |
| inp | 1 | `more-24` T15 — `locator.waitFor` 5 с (сон) | **qa** — перепрогон |
| glyphs | 1 | падение `page.goto` 30 с на `/zhk/tihiy-zaton/planirovki/3e-72m/` (сон) | **qa** — перепрогон; таймаут без падения скрипта |
| storage-check | 1 | падение `page.goto` 30 с на `/zhk/tihiy-zaton/shahmatka/k4/` (сон) | **qa-gates** — перепрогон; таймаут без падения |
| lh, lh-ym, lh-closed, consent… | — | не измерены (сон с 00:03) | **qa** — перепрогон списком выше |

## Не гейт, но открыто

- **catalog:** D139 п. 1 — `STEP.price` 1e4 и `mlnQ` с двумя знаками (`url-state.ts:46`, `chess.ts:26`); `N1` core уже принимает `18.75`.
- **plans:** флигель СЛ в `GenplanFile.structures` (D138) — поле у data есть, перенос из `STRUCTURES`.
- **media:** снять `awaits: 'lot'` у «вид лота 4:3» (`scripts/media/lib.ts:934`).
- **qa:** `unit` идёт до prebuild — устаревший `src/.generated/*` даёт ложный ✗; генераторы или `--check` свежести перед шагом 2.
- **qa-gates:** `mutate --full --write-base` не прогонялся (826 мутантов); в `verify` — круг изменений (на `main` пуст).
- **core:** D131 (нормы длины T01/T03 с боевыми блоками), D по D129 `quiz.css`.
