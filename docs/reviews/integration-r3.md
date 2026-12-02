# Интеграция, раунд 3 — слияние r2 и прогон (фаза 2, SPEC §7.4)

02.12.2026 · `main` @ `e8c7e59` → `90daad2` (8 веток + 5 правок интегратора) → `c046659` (re-anchor) · два полных `verify --keep-going` под `caffeinate -i` и `slot.sh`, крышка открыта весь прогон (`AppleClamshellState = No`, сна не было) · отчёт: `site/dist-report/verify.{json,md}` (прогон № 2).

## Сводка

**Зелёное: красных гейтов 0, `TODO(` 0, `known.json` 0, pending 0 — тег `rc-1` на коммите этого отчёта (код и lock = `c046659`).**

LH 13.6 по `templates.json`: **108 из 108 × 3 — все четыре категории 100**; mobile LCP 0,93–1,36 с, TBT ≤ 5 мс; desktop LCP 0,25–0,37 с; CLS 0 везде.

| Прогон | Коммит | Время | Итог |
|---|---|---|---|
| № 1 | `90daad2` (без lock) | 8 329 с (2 ч 19 мин) | ✅ 36 зелёных · 10 с предупреждениями · 1 пропуск (`pdf-check` — внутри `lint-ads`, так задумано) · 0 красных |
| № 2 | `c046659` (эпоха и lock прибиты, `[url-lock]` в силе) | 8 397 с (2 ч 20 мин) | ✅ 36 · 10 · 1 · **0 красных** — этот отчёт в `dist-report/verify.{json,md}` |

Между прогонами в сборке изменился **только** `feeds/yrl-realty.xml` (`creation` оффера = max(salesStart, первая дата в lock), D93) — сверено `shasum` всех 2 497 файлов `dist-audit` до и после lock.

| Гейт | r2 | r3 |
|---|---|---|
| `todo` | 1 (`TODO(convert)` в `catalog/critical/quiz.css`) | **0** |
| `budget` | ✗ `[frame]` L2 core 2,62 > 2,6 | ✅ (△ 696 `[html]`/`[dom]` < 15 %) |
| `transfer` | ✗ 10 (`[js-start]` T02, T11, T24, T27, T29) | ✅ 54 × 2 |
| `layout` | ✗ 79 (`[motion-1e]` 71, `[cta]` 3, `[page-length]` 5) | ✅ (△ 6) |
| `e2e` | ✗ 17 + 1 ~ | ✅ 2 039 ✓ · 0 ✗ · 0 ~ (skip 3 371 — фильтры проектов `qa-skip`) |
| `inp`, `glyphs`, `storage-check` | ✗ (сон машины) | ✅ / ✅ / △ 1 |
| `lh` | 4 из 108 (сон) | ✅ **108 из 108 × 3** |
| `shots`, `lh-closed`, `seo-mode`, `lh-ym`, `ym-diag`, `consent`, `integration` | не запускались | ✅ все (consent △ 1) |
| `mutate` | круг изменений | круг изменений (0,5 с; `--full` не гоняли — договорённость r1) |

## Слияние

8 веток с новыми коммитами (24 коммита зон), порядок §7.4: core (3) → plans (2) → lot (2) → complex (3) → buy (3) → convert (2) → qa-gates (3) → qa (6). `zone-guard <зона> --base main --head zone/<зона>` — ✓ у всех восьми; `git merge --no-ff` — конфликтов 0, `$generated` не задет. data, catalog, content, media — новых коммитов нет.

## Что сделал интегратор (`main`)

| Коммит | Стык |
|---|---|
| `3bd8a29` | **SPEC 1.5** — патч ядра `.builds/core-spec-1.5.patch` (`zone/core` `30b96d6`; `SPEC.md` без владельца в `zones.json` — вносит интегратор): D144 `quiz.css`, D145 длина T01/T03, D146 мега-меню чанком |
| `d9fd265` | convert ↔ catalog ↔ complex по **D144**: `c970d7f` convert (`forms/opt/quiz.css` по классу) вместе с импортами complex `t01.css` и catalog `critical/quiz.css` давал правила квиза на T01, T15, T16 дважды — возврат `c970d7f`, правила снова в `forms/quiz.css` (строка порядка слоёв первой); **последняя метка `TODO(convert)` снята**; `quiz.test.ts` — страж D144 |
| `3fb10ab` | qa ← **D145**: `PAGE_LENGTH` T01, T03 15 500 / 16 500 → 18 000 (`first-screen-lib.mjs`), тесты по норме |
| `dc58542` | формат prettier `quiz.test.ts` (`lint` предпрогона) |
| `90daad2` | core ↔ lot: `ym-diag [css-inline]` шахматки `dist-ym` **9 222 > 9 216** × 12 — правило `.cookie__long { display: none }` в `cookie.css` переставлено выше (каскад тот же): по всем 843 страницам `dist-ym` max **9 215**, T01 9 203, cookie на T08 ≤ 247 (D129 ≤ 250) |
| `c046659` | **re-anchor**: `seo/epoch.lock` = 2026-11-01 (эпоха полного прогона), `seo/published-urls.lock` — 842 URL (`seo-lock --write`), `--check` по `dist-audit` 842 / 0 ошибок; `published.test` — `firstSeen` из lock, когда он записан |

Письма — `.builds/inbox/{convert,catalog,complex,qa,core,lot}.md` (02.12, r3).

## Красное

Нет.

## Предупреждения (не красное) — по владельцам

| Гейт | △ | Что | Зона |
|---|---|---|---|
| ym-diag | — | запас инлайна T09/T09k в `dist-ym` — **1 Б** (9 215 из 9 216), T01 — 13 Б: любой рост `lot/critical/chess.css` или `cookie.css` снова красит 12 страниц | **lot**, **core** |
| layout | 4 | `[lcp]` LCP-узел не по `templates.json.lcp`: T24 `/hod-stroitelstva/` 320×568 (`p.build-lede`) и 1920×1080 (`img`), T13 `/zhk/tihiy-zaton/galereya/` 1366×657 (`p.hero__lede`) | **complex** (или `lcp` в `templates.json` — qa) |
| | 1 | `[lcp]` T10 `/zhk/tihiy-zaton/genplan/` 1920×1080 — узел `p` | **lot** |
| | 2 | `[clip]` `span.badge` срезан `div.zhk-card__frame` (`overflow-x: clip`) на `/kvartiry/` 1024 (и `?zhk=tz&rooms=2`) | **complex** (`ZhkCard`) |
| budget | 696 | `[html]`/`[dom]` сверх бюджета < 15 %: `/` 31,4 > 30, T03 ОЯ 31,2 > 30, лоты ОЯ 29,2–30 > 28, `/faq/` 25,1 > 25 | complex · lot · content |
| budget (dist-ym) | — | `[frame] L0 586 Б > 563,2` на страницах с Метрикой — в `ym-diag` не входит (гейт меряет `css-inline` и `chrome-dom`) | **core** — к сведению |
| e2e | 151 | аннотации `warning` спеков (249), не провалы | qa |
| lint-content | 3 066 | как r2 | content |
| uniqueness | 75 · img 18 · lint-ads 6 | как r2 | qa-gates · media · qa-gates |
| storage-check | 1 | `[storage-cookie]` `document.cookie = …` в `cookie-banner` — диагностика | qa-gates |
| env | 1 | нет `.venv` (fonttools, brotli) | — |

## Ложные срабатывания методики (владельцу гейта)

- **qa:** `verify --only … ` перезаписывает `dist-report/verify.{json,md}` полного прогона (так затёрт отчёт прогона № 1 — пришлось гонять № 2). Предложение: `--only` пишет `verify-only.{json,md}` или не трогает отчёт полного.
- **core:** `src/lib/published.test.ts` ждал `firstSeen('/') === undefined` всегда — падал после записи lock (фаза 2 по D79). Поправлено в `c046659`.

## Не гейт, но открыто (с r2)

- **catalog:** D139 п. 1 — `STEP.price` 1e4 и `mlnQ` с двумя знаками (`url-state.ts:46`, `chess.ts:26`).
- **plans:** флигель СЛ в `GenplanFile.structures` (D138).
- **media:** снять `awaits: 'lot'` у «вид лота 4:3» (`scripts/media/lib.ts:934`).
- **qa-gates:** `mutate --full --write-base` (826 мутантов) не прогонялся — в `verify` круг изменений.
- **convert:** при `merge main` — версия `main` в `forms/quiz.css`, `forms/opt/quiz.css` (удалён), `quiz.test.ts`.
