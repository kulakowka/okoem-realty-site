# 50-seo — маршруты, индексация, мета, разметка, фиды

> **Модуль, версия 1.1, 01.11.2026.** Приведён к ядру 1.1. «Почему» — 06 (весь), 03 §2, 02 §11, 08 §2.10, §2.11, §9.1, 08b §2, §4.
> **Код** (зоны — §7.2). core: `lib/{routes,query,published,morph,seo}.ts`, `lib/schema/**`, `components/seo/**`, `pages/{robots.txt,llms.txt,sitemap.xml}.ts`, `pages/karta-sayta/`, `site/seo/*.{lock,json}`, `scripts/seo/landings.mjs`. data: `pages/feeds/**`, `zhkFacts()`, `stats()`, `getQueueLegal()`, `feedDescription()`. qa-gates: `scripts/{seo-assert,seo-lock,uniqueness,link-graph,feeds-assert}.mjs`, `e2e/seo/**`, `site/seo/fixtures/**`.
> **Принципы.** URL и пороги — только `routes.ts` и `published()` (`url.*`). Мета — `meta(t, ctx)`, разметка — `graph(t, ctx)`, H1 — из `meta()`. Числа — из проекций data; ВЛ — vl-1 (D82). Режимное — `mode()`.

## §50.1 `lib/routes.ts` — нормативный листинг

```ts
// src/lib/routes.ts · без импорта данных (его читают robots, hosting.config, тесты)
export const TIP = ['studii','1-komnatnye','2-komnatnye','3-komnatnye','4-komnatnye','penthausy',
  's-terrasoy','s-otdelkoy','s-patio','dvuhurovnevye'] as const;                       // комнаты — roomsLegal (D21)
export const KV_FACET = [...TIP,'gotovye','sdacha-{yyyy}','pod-semeynuyu-ipoteku','s-vysokimi-potolkami'] as const;
export const WAYS = ['ipoteka','semeynaya-ipoteka','rassrochka','trade-in','eskrou','bronirovanie','distancionno'] as const;
export const COMPANY = ['o-kompanii','o-proekte','dokumenty','kontakty','zapis-na-prosmotr','partneram','vladelcam','faq','karta-sayta'] as const;
export const LEGAL = ['politika','soglasie-pd','soglasie-reklama','cookies','dostupnost'] as const;
export const SERVICE = ['izbrannoe','sravnenie','spasibo'] as const;
export const SM = ['pages','zhk','planirovki','podborki','media'] as const;   // группы; MVP — один /sitemap.xml (D60)
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLAN_RE = /^(studiya|[1-5]k|[2-6]e|penthaus|taunhaus|dom-na-kryshe|siti-villa)-\d{2,3}m(?:-[2-9])?$/;   // D20
export const PARAM = { /* zhk, slug, plan — по RE; tip, facet, way, doc — по спискам ({yyyy} → 20\d{2}) */
  korpus: '\\d{1,2}', blok: '\\d{1,2}', nomer: '\\d{1,4}', k2: '[2-9]|1\\d', n: '[2-9]|[1-9]\\d+' };
export type Ix = 'i' | 'c' | 'n';   // §4
interface Route { t: string; p: string; ix: Ix; sm?: string; gate?: string; parent?: string; prio?: 'P1' }
export const ROUTES: Route[] = [...rows(`   // t p ix sm gate parent ('-' — нет); порядок важен: match() берёт первое совпадение
T01 / i pages - -
T02 /zhk/ i pages - T01
T03 /zhk/:zhk/ i zhk zhk T02
T04 /zhk/:zhk/kvartiry/ i podborki zhk-sale T03
T05 /zhk/:zhk/kvartiry/:tip/ i podborki landing T04
T05t /zhk/:zhk/taunhausy/ i podborki landing T04
T06 /zhk/:zhk/planirovki/ i planirovki zhk T03
T07 /zhk/:zhk/planirovki/:plan/ i planirovki plan T06
T08 /zhk/:zhk/kvartira/k:korpus-:nomer/ c - lot T07
T08t /zhk/:zhk/taunhaus/t:blok-:nomer/ c - lot T07
T09 /zhk/:zhk/shahmatka/ i zhk chess T03
T09k /zhk/:zhk/shahmatka/k:k2/ n - chess-k T09
T10 /zhk/:zhk/genplan/ i zhk not-concept T03
T11 /zhk/:zhk/hod-stroitelstva/ i media hod T03
T12 /zhk/:zhk/lokaciya/ i zhk zhk T03
T13 /zhk/:zhk/galereya/ i media gallery T03
T14 /zhk/:zhk/dokumenty/ i zhk zhk T03
T15 /kvartiry/ i podborki - T01
T16 /kvartiry/:facet/ i podborki landing T15
T16 /taunhausy/ i podborki landing T15
T17 /kak-kupit/ i pages - T01
T18 /kak-kupit/:way/ i pages - T17
T19 /akcii/ i pages - T01
T20 /akcii/:slug/ i pages offer T19
T21p /novosti/stranica-:n/ i - news-page T21
T21 /novosti/ i media - T01
T22 /novosti/:slug/ i media - T21
T23 /zhurnal/ i media - T01
T23a /zhurnal/:slug/ i media - T23
T24 /hod-stroitelstva/ i media - T01
T25 /kommercheskaya-nedvizhimost/ i pages - T01
T26 /parking-i-kladovye/ i pages - T01
T27 /:s(COMPANY)/ i pages - T01
T28 /pravovaya-informaciya/ i pages - T01
T28d /pravovaya-informaciya/:doc/ n - - T28
T29 /:s(SERVICE)/ n - - T01
T29e /404.html n - - -`), ...P1_PATHS.map(p => ({ t: 'P1', p, ix: 'i', prio: 'P1' }))];
// a — X-Robots-Tag: noindex всегда · o — только в closed · f — без заголовка; единственный список файлов (D92)
export const FILES = [
  { p:'/robots.txt', ix:'f' }, { p:'/sitemap.xml', ix:'f', modes:['open','prod'] }, { p:'/llms.txt', ix:'f', modes:['open','prod'] },
  { p:'/feeds/*.xml', ix:'a', type:'application/xml; charset=utf-8' }, { p:'/files/**', ix:'a' }, { p:'/og/*.jpg', ix:'a' },
  { p:'/_astro/catalog.*.json', ix:'a' }, { p:'/plans/**', ix:'o' }, { p:'/video/*.mp4', ix:'o' },
  { p:'/_astro/**/*.@(jpg|jpeg|png|avif|svg)', ix:'o' }, { p:'/_astro/**/*.@(js|css)', ix:'f' }, { p:'/fonts/**', ix:'f' },
  { p:'/@(favicon*|apple-touch-icon*|icon-*|site.webmanifest)', ix:'f' } ] as const;
export const url = {   // = паттерн ROUTES с подстановкой; особые —
  lot: (l: { zhk: string; kind: 'apartment'|'townhouse'; korpus: number; number: number }) =>   // у ТХ korpus = блок
    `/zhk/${l.zhk}/${l.kind === 'townhouse' ? 'taunhaus/t' : 'kvartira/k'}${l.korpus}-${l.number}/`,
  chess: (z: { slug: string }, k: number) => `/zhk/${z.slug}/shahmatka/${k === 1 ? '' : `k${k}/`}`,
  news: (n = 1) => n === 1 ? '/novosti/' : `/novosti/stranica-${n}/`, /* … */ } as const;
export function match(path: string, o?: { withP1?: boolean }): { route: Route; params: Record<string, string> } | null;
```

`P1_PATHS` — пути §4.2: держат URL-пространство, не собираются. `hosting.config.mjs` строит `headers` из `FILES` по режиму; на HTML `X-Robots-Tag` — никогда (06 §3.7); `hosting.test.ts` сверяет `X-Robots-Tag` и `Content-Type` в каждом режиме.

**Слаги.** `slugify()` — транслит «Сажени» (`х→h`, `ц→c`, `щ→shch`), ≤ 60 знаков, без исключений (D101). `planSlug()` (D20): `penthaus`, `dom-na-kryshe`, `siti-villa`, `taunhaus`, `studiya`, иначе `{rooms}e`/`{rooms}k` (`rooms` — 10 §10.6, не `roomsLegal`) + `-{round(areaNominal)}m`; коллизия — `-2`, `-3` по `(areaNominal, layoutId)`; зеркальная — та же страница. Лот — `k{Building.n}-{Lot.number}`, ТХ — `t{блок}-{номер}` (D22). Новость, статья, акция — `SLUG_RE`, ≤ 6 слов, **без дат легенды** (D7), не меняется (`[url-lock]`).

## §50.2 `lib/query.ts`

```ts
// Порядок = порядок нормализации; резервные ключи держим ради Clean-param
export const QUERY_KEYS = ['zhk','korpus','bedrooms','rooms','euro','price','area','plot','pay','down','term',
  'prog','children','etazh','ready','finish','view','feat','kind','levels','status','promo','sort','mode','cell','ids','note'] as const;
export const AD_KEYS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_referrer','yclid',
  'ysclid','gclid','_gl','cm_id','yadclid','yadordid','_openstat','from','roistat','etext','erid','rb_clickid','_ym_debug'] as const;
const list = (v: string) => new RegExp(`^(?:${v})(?:,(?:${v}))*$`);
const range = (n: string) => new RegExp(`^(?:(?:${n})-(?:${n})?|-(?:${n}))$`);     // 15.5-30 · 40- · -25.8
const N1 = '\\d{1,3}(?:\\.\\d)?';
export const GRAMMAR = {
  zhk: list('[a-z]{2}'), korpus: list('\\d{1,2}'), bedrooms: list('[0-4]'), rooms: list('[0-4]') /* roomsLegal */, euro: /^1$/,
  price: range(N1), area: range('\\d{2,3}'), plot: range(N1), pay: /^\d{2,4}$/, down: /^[1-9]\d?$/, term: /^(?:[3-9]|[12]\d|30)$/,
  prog: /^(?:market|family|combo)$/, children: /^[1-5]$/, etazh: list('\\d{1,2}-\\d{1,2}|not-first|not-last'),
  ready: list('built|20\\d{2}'), finish: list('none|prefinish|final|design'),
  view: list('water|valley|forest|ravine|park|meadow|yard|street|far'), feat: list('[a-z][a-z0-9-]{1,23}'),
  kind: /^(?:flat|townhouse)$/, levels: list('[1-3]'), status: /^reserved$/, promo: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  sort: /^(?:price-asc|price-desc|area-asc|area-desc|ppm-asc|etazh-desc|ready-asc)$/, mode: /^(?:list|tile|table)$/,
  cell: /^(?:price|area)$/, ids: list('[a-z]{2}\\/[kt]\\d{1,2}-\\d{1,4}') /* ≤ 20 */, note: /^[^<>]{1,140}$/ };
// P1: prog it, sort plan, cell ppm·num; mode — резерв
export const DEFAULTS = { kind: 'flat', mode: 'tile', cell: 'price' } as const;
export function parse(search: string): Partial<Record<QueryKey, string>>;   // неизвестное, невалидное и AD_KEYS — отброшены
export function normalize(q, ctx?: { sort?: string; preset?: Partial<Record<QueryKey, string>> }): string;
// идемпотентна; порядок QUERY_KEYS, списки без дублей, числа ↑, строки по алфавиту; DEFAULTS, ctx.sort, ctx.preset выкидываются
export const cleanParam = () => [AD_KEYS, QUERY_KEYS].map(k => `Clean-param: ${k.join('&')}`);   // 182 и 165 знаков
export const HASH = { calc: ['prog','children','down','term','pay'], genplan: /^k(\d{1,2})(?:-e(\d{1,2}))?$/ };  // D29
```

1. Внутренних `<a href>` с `?` нет (`[param-href]`): чипы и пресеты — `<a>` на чистый путь, query дописывает JS (`data-carry`). Внешние с `?text=` разрешены.
2. Фильтры — `replaceState` (debounce 300 мс) строкой `normalize()`, шторка и вьюер — `pushState`; AD_KEYS снимает `lib/attr.ts`.
3. **Пресет посадочной:** на T05/T16 ключ фасета в query не пишется; смена значения — `location.assign` на посадочную из `published()`, иначе на родителя с query.
4. `pay`, `down`, `term`, `prog`, `children` — только внутри `[data-ad]` (D12); калькулятор — в hash.

## §50.3 Реестр `published()`

`lib/published.ts` (core, порт «Сажени», D79) — один список для `getStaticPaths`, sitemap, `/karta-sayta/`, меню, футера, `llms.txt`, `templates.json` и гейтов: `Pub {path, t, ix, sm?, canonical, label, parent?, lastmod?, ctx}`.

| Gate | Условие (на `asOf` после `legend.ts`) |
|---|---|
| `zhk` · `zhk-sale` · `plan` | очередь `presale`/`sale`/`built` · `sale`/`built` · `FloorPlan.status = active` (и в `presale`) |
| `lot` · `landing` | очередь `sale`/`built` и (`free`/`reserved` или путь в lock) · §50.4 |
| `chess` · `chess-k` | ЖК `sale`, `midrise`, свободных > 24 → `shahmatka/` (i) · корпус n ≥ 2 с ≥ 1 свободной → `k{n}/` (n), иначе «К{n} · продано» без ссылки (D44) |
| `not-concept` · `hod` · `gallery` | ЖК ≠ `concept` · ≥ 1 `ConstructionUpdate` у `unfinished` · ≥ 6 кадров (до медиа — `tier: A`) |
| `offer` · `news-page` | `end ≥ asOf − 30` (скоро · идёт · завершена, D54) · новостей > 12 × (n − 1) |

## §50.4 Программные посадочные

Считаем только **свободные** лоты `sale`/`built`; комнаты — `roomsLegal` (D21).

| Ключ | Лот попадает, если |
|---|---|
| `studii` · `{n}-komnatnye` | `studio` · `!studio && roomsLegal = n` (`4` — `≥ 4`) |
| `penthausy` · `dvuhurovnevye` · `s-terrasoy` · `s-patio` · `s-otdelkoy` | `format = penthouse` · `levels ≥ 2` · `outdoor ∋ terrace` · `∋ garden` · `Finish.kind ∈ {final, design}` |
| `taunhausy` · `gotovye` · `sdacha-{yyyy}` · `s-vysokimi-potolkami` | `kind = townhouse` · `saleState = built` · `sale` и год `readyQuarter` · `ceiling ≥ 3,3` |
| `pod-semeynuyu-ipoteku` | `price ≤ cap = rates[children=2].limit / (1 − minDownPct/100)` программы `family` (18,75 млн ₽) |

| Страница | Публикуем (`LANDING_RULES`) | Текст |
|---|---|---|
| T05 · T05t | ≥ 3 лотов типа в ЖК; доля от T04 ≤ 0,8 (`maxParentShare`) | `landings.{tip}` ≥ 80 слов в `src/content/zhk/{slug}.md` |
| T16 TIP, `taunhausy`, `pod-semeynuyu-ipoteku`, `s-vysokimi-potolkami` | ≥ 5 лотов в ≥ 2 ЖК; доля от всех ≤ 0,8; одного ЖК ≤ 0,8 (`maxZhkShare`) | `src/content/pages/kvartiry/{facet}.md` ≥ 150 слов |
| T16 `gotovye`, `sdacha-{yyyy}` | правило T16 выше (≥ 5 лотов в ≥ 2 ЖК, доли ≤ 0,8 — ядро §4.1, D94) + ≥ 2 корпусов и ≥ 10 лотов; `sdacha-2028` (один ЖК) не проходит (10 §10.8) | то же, `sdacha.md` с токеном `{year}` |

- **`site/seo/landings.json`** (D94) пишет `scripts/seo/landings.mjs` (core) в фазе 0 на эпохе 2026-11-01: `{v: 1, epoch, pages: [{path, t, zhk?, facet, count, share, parentShare?, zhkShare?}], near: [...]}` (`near` — не прошли, ≥ 2 лотов). content пишет тексты по `pages ∪ near`; `[facet-text]` — текст у каждой строки; на другой эпохе посадочная без текста не публикуется (строка в `verify.md`). Площадь, этаж, цена, вид — только фильтр.
- Ожидаемо не проходят: T05t и `/taunhausy/` (ТХ — 2 у СГ), `s-vysokimi-potolkami` (только СЛ), `s-otdelkoy` (отделка в цене у всех лотов ОЯ и СГ: T05 — доля 1,0, T16 — доля ОЯ ≈ 0,97).
- **`pod-semeynuyu-ipoteku`** — без `[data-ad]` (D85 п. 5): H1, лид, description без условий кредита; лид → `/kak-kupit/semeynaya-ipoteka/#raschet` (текст — 70).
- **P1:** `/novostroyki/*` (D68: ≥ 2 ЖК не `concept`, Wordstat ≥ 200/мес, 400–700 слов); `it-ipoteka`, `voennaya-ipoteka` — ≥ 10 лотов в лимите.

## §50.5 Жизненный цикл URL

| Событие | Страница | Потом |
|---|---|---|
| Лот продан | 200 «Продана», похожие; из фидов уходит, в шахматке `<span>` | 200 навсегда, canonical — планировка или её 301-цель (D23) |
| Планировка распродана | 200 «Сейчас нет в продаже», [Перезвоните мне] (`callback`) + похожие (D86 п. 2) | +60 дней — 301 на T05 типа, иначе T04 |
| T05/T16 ниже порога | 200, плашка, ссылки на родителя и соседей | +60 дней — 301 на T04 / T15 |
| ЖК распродан 60 дней | — | маска `/zhk/{zhk}/@(kvartiry\|kvartira\|taunhaus\|taunhausy\|planirovki\|shahmatka)/**` → `/zhk/{zhk}/` |
| `end < asOf ≤ end + 30` | 200 «Завершена {end}», без лотов (D54) | 301 на `/akcii/` |
| Re-anchor эпохи (D7) | — | 301 для исчезнувших `sdacha-*` |

- **`site/seo/`** (core, §7.3 А7): `published-urls.lock` (`путь<TAB>первая публикация`, с лотами); `lifecycle.json` `{v: 1, below: [{path, since}], redirects: [{from, to, since, why}]}` — в MVP пуст, правится PR; `epoch.lock`. `hosting.config.mjs` пишет `redirects` (сразу на итоговую цель); `published()` держит `below` в 200.
- Lock пишет `scripts/seo-lock.mjs --write` (qa-gates) **только на прибитой эпохе**: фаза 2 — 2026-11-01; `open`/`prod` — из `epoch.lock`, после «ок» Антона. Re-anchor — один коммит: `epoch.lock` + lock + 301. `[url-lock]` — там же; `deploy-demo.sh` в `closed` — без него (D72).
- **P1:** `seo-lifecycle.mjs` ведёт `below` и `redirects`; неканонических лотов в индексе > 10 % — `LOT_INDEXING = 'noindex'` (06 §8).

## §50.6 Режимы индексации

`INDEXING_MODE = closed | open | prod`, по умолчанию `closed` (D32), переключает только Антон. CI собирает `dist-audit` (`open`) и `dist-closed`.

| Что | `closed` | `open` | `prod` |
|---|---|---|---|
| bot-meta `yandex`, `googlebot`, `bingbot`: i, c · n | `noindex, nofollow` · то же | — · `noindex, follow` | — · `noindex, follow` |
| `robots` `max-image-preview:large` на i | — | да | да |
| `X-Robots-Tag: noindex` (на HTML — никогда) | `a`, `o` | `a` | `a` |
| ИИ-боты `Disallow: /` · `/sitemap.xml` · `/llms.txt` | да · нет · нет | — · да · демо | — · да · полный |
| title | ≤ 60 | база ≤ 53 + « · демо» (D33) | ≤ 60 |
| `geo`, `sameAs`, `contactPoint`, координаты фидов · `taxID`, ИНН, ОГРН | — · — | — · — | да · при `site.demo = false` (D32) |
| verification · эпоха | — · `LEGEND_EPOCH` (деплой — сегодня МСК) | env · `epoch.lock` | env · `epoch.lock` |

- «Демо-проект. » в description — пока `site.demo`, во всех режимах. Видимые нули ИНН/ОГРН — только `#rekvizity` и юр. документы.
- `open` — только с основным доменом; зеркала `*.web.app` — canonical на него (D101).
- LH SEO = 100 во всех режимах; спайк `is-crawlable` в `closed` — фаза 0 (D99), фолбэк — D32.

## §50.7 `<head>`

`Head.astro`: `charset`; viewport по §7.3 Г; CSP; L0 — единственный скрипт в `<head>` (D46); `<title>`; `description`; `canonical`; bot-meta, `robots`; preload и `<style>` (60); `og:type` (`article` на T22, T23a), `og:locale` ru_RU, `og:site_name` Окоём, `og:url`, `og:title`, `og:description`, `og:image` 1200 × 630 + `alt`; `twitter:card` summary_large_image; `article:*_time`; verification; фавиконы (30); JSON-LD.

- **canonical** = `PUBLIC_SITE_URL` + путь (https, без `www`, слэш, без query и hash): self на i и n; у c — планировка или её 301-цель; на 404 нет canonical и `og:url`. **og:url** — свой URL на i, c, n (D101). **og:title** = title без « | Окоём» и « · демо», у T20 — `seoTitle`.
- **`ogImage()`** → `{url, alt}`, 10 файлов (D62): `/zhk/{zhk}/**` → `/og/zhk-{slug}.jpg`; T15, T16, T25, T26 → `razdel-kvartiry`; T17–T20 → `razdel-kak-kupit`; T21–T23a → `razdel-novosti`; T27 → `razdel-o-kompanii`; T01, T02, T24, T28, T29 → `default`. `alt` — `OG_ALT` в `lib/seo.ts`, с «ИИ-визуализация: » (D80).
- **`tpMeta()`** в мете, JSON-LD, фидах: обычные пробелы и дефисы, без U+00A0, U+2011, мнемоник (`[nbsp]`).

## §50.8 Title, description, H1 (нормативно, D97)

1. **Title** ≤ 60 графем (`tpMeta`), в `open` — база ≤ 53 + « · демо». `fitTitle(variants, limit, h1)` — первый влезший вариант, **чей текст без « | Окоём» ≠ полному H1** (так сравнивает `[h1-title]` «Сажени»); последний вариант ≤ 53 на всех ЖК и ≠ H1 (проверено скриптом, держит `seo.test.ts`). Порядок — ключ → объект → место → бренд (06 §4).
2. **`INTENT[t]`** (флаги `iu`) — в каждом варианте title, у T01, T02, T04–T09, T15, T16 — и в полном H1 (`[intent-kw]`): T01, T02 `новостройк`; T03 `ЖК «`; T04 `квартиры( и таунхаусы)? в ЖК`; T05, T05t, T16 — `FACET.kw`; T08 `№ \d+`; T12 `на карте`; T15 `квартиры в новостройках`; T18 — `ипотек`, `семейная ипотека`, `рассрочка`, `обмен квартиры`, `эскроу`, `бронь`, `дистанционно`; T06, T07 `планировк`; T26 `машино-места`; прочие с ключом (T09–T11, T13, T14, T17, T19, T21, T23–T25) — первые 1–2 слова H1; T20, T22, T23a, T27–T29 — без ключа.
3. В title, og, H1 нет цены, %, ₽/мес, ставки, взноса, срока (D12, 08 §9.1); цены — только в description, с «на {asOf}»; в мете T19, T20 нет цифр (§6.5).
4. **Description** 120–160 = «Демо-проект. » (пока `site.demo`, D33) + обязательное + необязательное по порядку; < 120 — филлеры «Планировки, цены и бесплатная бронь.», «Не является офертой.»; иначе `[desc-all]`. **У страниц ЖК с очередью `sale`/`presale` первое необязательное — «Застройщик — {developerName}.»** (все режимы).
5. **H1** один: `meta().h1 = {main, rest?}`, полный = `main + ' ' + rest`; 20 рисует разбиение, примеры — дословно отсюда. Счётчики и даты — вне H1. Title, description, H1 уникальны среди i и c (`[dup]`, D90); без `{`, `undefined`, `NaN`, «г. о.», латиницы.

**Токены** (`lib/format.ts`): `{min}` — `fromLabel()` («11,8»); `{price}` — «19 452 300 ₽»; `{asOf}` — «1 ноября 2026»; `{ready}` — «II кв. 2027»; `{S}` — «43,8 м²» (план — `areaNominal`, лот — `area`); `{cap}` — «18,75»; `{Z}` — «ЖК «{name}»»; `{B}` — « | Окоём» (только общие страницы); счётные — `plural()`.

**`lib/morph.ts`.** `TYPE` = nom (H1 лота) · gen (H1 T07) · short (title, крошка), `r = roomsLegal`: `studiya` Квартира-студия · квартиры-студии · Студия; `{r}k` {r}-комнатная квартира · {r}-комнатной квартиры · {r}-комнатная; `{m}e` {r}-комнатная квартира (евро-{m}) · {r}-комнатной квартиры (евро-{m}) · Евродвушка (`2e`), Евротрёшка (`3e`), Евро-{m}; `penthaus`, `taunhaus`, `dom-na-kryshe`, `siti-villa` — Пентхаус, Таунхаус, Дом на крыше, Сити-вилла · пентхауса, таунхауса, дома на крыше, сити-виллы · = nom.
`FACET` = h1 · kw (crumb — h1 без слова «квартиры», особые «Студии», «Сдача в {yyyy}»): `studii` Квартиры-студии · `студи`; `{n}-komnatnye` {n}-комнатные квартиры · `{n}-комнатн` (евро в выдаче: n = 1 — «… и евродвушки», n = 2 — «… и евротрёшки», D21; у `4` лид «4 комнаты и больше»); `sdacha-{yyyy}` Квартиры со сдачей в {yyyy} году · `сдач\p{L}* в 20\d{2}`; `pod-semeynuyu-ipoteku` Квартиры под семейную ипотеку · `семейн\p{L}* ипотек`; Пентхаусы, Двухуровневые квартиры, Квартиры с террасой / с отделкой / с патио / с высокими потолками, Готовые квартиры, Таунхаусы — kw = основа отличительного слова. `{h1}` — с евро-хвостом, `{h1b}` — без.
**Место ЖК** (`Project.seo`, §7.3 А1; значения заносит 10): `prep` ≤ 20 (шоссе или город) — в title; `text` ≤ 60 (фишка + округ или город) — в description T03, T05, T07; `okrug` (полное имя, §2.2) — в T12. СГ «на Новорижском шоссе» · «у соснового бора в Истринском округе»; СЛ «на Рублёвке» · «у липового парка в Одинцовском округе»; ТЗ «на Дмитровском шоссе» · «у Пестовского водохранилища в Мытищинском округе»; ОЯ «в Апрелевке» · «у лесного оврага в Апрелевке»; ВЛ «в Звенигороде» · «на берегу Москвы-реки в Звенигороде».

**Title и H1** (`→` — следующий вариант, `…` — начало предыдущего). T01–T26 — `TITLES`/`DESCS`/`H1S` в `lib/seo.ts`; T22, T23a, T27, T28 — frontmatter (zod: `title` ≤ 60, `h1` ≠ `title`, `description` 107–147 без `^Демо-проект`); « · демо» к нему — только если итог ≤ 60.

| T | Title | H1 `.main` · `.rest` |
|---|---|---|
| T01 | Окоём — новостройки у леса и воды в Подмосковье → Окоём — новостройки у леса и воды | Дом с горизонтом · Новостройки бизнес- и премиум-класса в Подмосковье — у воды, леса и реки |
| T02 | Новостройки в Подмосковье от застройщика: {N} ЖК{B} → Новостройки в Подмосковье: {N} ЖК{B} | Жилые комплексы «Окоёма» · Новостройки в Подмосковье — сданные и строящиеся |
| T03 | {Z} {prep} — официальный сайт застройщика → {Z} {prep} — сайт застройщика → {Z} — официальный сайт застройщика | {Z} |
| T04 | Квартиры в {Z}: цены и наличие от застройщика → …: цены и наличие → …: цены (с ТХ — «Квартиры и таунхаусы в {Z}…») | Квартиры в {Z} (Квартиры и таунхаусы в {Z}) |
| T05, T05t | {h1} в {Z} {prep}: цены → {h1} в {Z}: цены и планировки → {h1} в {Z}: цены → {h1b} в {Z}: цены | {h1} · в {Z} |
| T06 | Планировки квартир в {Z} с ценами → Планировки {Z} с ценами | Планировки квартир в {Z} |
| T07 | {short} {S} в {Z} {prep}: планировка → {short} {S} в {Z}: планировка и цена → …: планировка → Планировка: {short} {S}, {Z} | Планировка {gen} {S} · в {Z} (слаг `-{n}` — «в {Z}, вариант {n}») |
| T08 | {short} № {num}, корп. {k}, {S}, {floor}-й этаж — {Z} → {short} № {num}, корп. {k}, {S} — {Z} → {short} № {num}, корп. {k} — {Z} | {nom} № {num} · {S} · {floor}-й этаж · корпус {k}, {Z} |
| T08t | Таунхаус № {num}, блок {b}, {S} — {Z} → Таунхаус № {num}, блок {b} — {Z} | Таунхаус № {num} · {S} · участок {plot} сот. · блок {b}, {Z} |
| T09 | Шахматка {Z}: свободные квартиры по корпусам → …: свободные квартиры → …: квартиры; T09k — Шахматка {Z}, корпус {k}: свободные квартиры → Шахматка {Z}, корпус {k} | Шахматка {Z} · корпус {k} |
| T10 | Генплан {Z}: корпуса и свободные квартиры → …: корпуса и квартиры; `presale` — …: дома, двор и благоустройство → …: дома и двор | Генплан {Z} |
| T11 | Ход строительства {Z}: этапы и сроки по корпусам → Ход строительства {Z} по корпусам | Ход строительства {Z} |
| T12 | {Z} {prep} на карте: дорога и школы → {Z} на карте: дорога, школы и природа рядом → …: дорога и школы → {Z} на карте | Расположение {Z} |
| T13 | Галерея {Z}: двор, холлы и квартиры → Галерея {Z}: визуализации | Галерея {Z} |
| T14 | Документы {Z}: разрешение и проектная декларация → …: разрешение и декларация; `built` — …: разрешение на ввод и договор → …: разрешение на ввод | Документы {Z} |
| T15 | Квартиры в новостройках Подмосковья от застройщика{B} → …: цены{B} | Квартиры в новостройках Подмосковья |
| T16 | {h1} в новостройках Подмосковья: цены{B} → {h1} в Подмосковье: цены{B} → {h1b} в Подмосковье: цены; `gotovye` — Готовые квартиры от застройщика в Подмосковье{B} → Готовые квартиры в Подмосковье: цены{B}; `sdacha-*` — Новостройки со сдачей в {yyyy} году в Подмосковье{B} → …году: цены{B}; `pod-semeynuyu-ipoteku`, `taunhausy` — {h1} в Подмосковье{B} (у ТХ + «от застройщика») → …: цены{B} | {h1} · в новостройках Подмосковья; `pod-semeynuyu-ipoteku` — Квартиры под семейную ипотеку (D85); `taunhausy` — Таунхаусы · в Подмосковье |
| T17 | Как купить квартиру у застройщика: способы оплаты{B} → Как купить квартиру у застройщика{B} | Как купить квартиру |
| T19 · T20 | Акции на квартиры в новостройках Подмосковья{B} · {seoTitle} — {Z} → {seoTitle}{B} | Акции и специальные условия · `offer.title` (без чисел и %, D54) |
| T21 · T23 · T24 | Новости застройщика Окоём (T21p + « — страница {n}») · Журнал Окоёма: как выбрать и купить квартиру · Ход строительства жилых комплексов в Подмосковье{B} → Ход строительства жилых комплексов{B} | Новости (T21p · страница {n}) · Журнал о покупке квартиры · Ход строительства |
| T25 · T26 | Коммерческие помещения от застройщика в Подмосковье{B} → Коммерческие помещения в Подмосковье{B} · Машино-места и кладовые в ЖК от застройщика{B} | Коммерческие помещения в ЖК «Окоёма» · Паркинг и кладовые |
| T22, T23a · T28 · T29 | `entry.title` · Правовая информация: политика и согласия{B}, T28d — `legal.title`{B} · Избранные квартиры, Сравнение квартир, Заявка принята, Страница не найдена + {B} | `entry.h1` · Правовая информация, документ · Избранное, Сравнение квартир, Заявка принята, Страница не найдена |

**T18** (H1 — 08b §2): `ipoteka` Ипотека на квартиру в новостройке: программы и расчёт; `semeynaya-ipoteka` Семейная ипотека на новостройку: условия и расчёт{B} → Семейная ипотека на новостройку{B}; `rassrochka` Рассрочка на квартиру от застройщика{B}; `trade-in` Обмен квартиры на новостройку (трейд-ин){B}; `eskrou` Эскроу-счёт при покупке квартиры в новостройке{B} → Эскроу-счёт при покупке новостройки{B}; `bronirovanie` Бесплатная бронь квартиры: условия и сроки{B}; `distancionno` Покупка квартиры дистанционно, без визита в офис{B} → Как купить квартиру дистанционно{B}.
**T27** (frontmatter, H1 — 08b §4): `o-kompanii` О компании Окоём — застройщик в Подмосковье с {founded} года → … без года; `o-proekte` О проекте: демо-сайт застройщика Окоём; `dokumenty` Документы застройщика Окоём по всем ЖК; `kontakty` Контакты отдела продаж Окоём: офис и часы работы; `zapis-na-prosmotr` Записаться на показ квартиры в офисе или ЖК{B}; `partneram` Агентам и брокерам: условия работы с Окоём; `vladelcam` Владельцам квартир: управляющая компания и гарантия; `faq` Вопросы и ответы о покупке квартиры{B}; `karta-sayta` Карта сайта: все разделы и жилые комплексы{B}.

**Description** = префикс + объект + цена «{count} от {min} млн ₽ на {asOf}.» + [застройщик] + [факты по порядку]; объект — из H1 и `zhkFacts()` (T03, T05, T07 — с `{place.text}`, T04 — с `{prep}`, T12 — с `{okrug}`, км и минутами утром/вечером; евроформат назван, если есть). Особые: `presale` — «Старт продаж — {salesStart}, цены от …»; `soldout` — «Сейчас нет в продаже — перезвоним и подберём похожую планировку.»; T08 — «{short} № {num}, {S}, {floor}-й этаж из {floors}, корпус {k}, {Z}. {price} на {asOf}.» [«Сдача — {ready}.» / «Дом сдан, ключи после сделки.»], продана — «Продана. Похожие квартиры и планировка — на странице.»; `pod-semeynuyu-ipoteku` — «{count} в {M} ЖК до {cap} млн ₽ для покупки с семейной ипотекой. Расчёт — на странице программы, цены на {asOf}.» (D85); T13 — + «Изображения созданы с помощью ИИ.»; T17–T29 — фиксированные строки без %, ₽/мес, взноса, срока; T20 — «{seoTitle} в {Z}: условия, сроки и квартиры-участники. Организатор — {organizerName}.»

## §50.9 Schema.org

1. Один `@graph` из тех же данных, что текст (schema-dts 2.1). `@id`: `{s}/#org`, `#website`, `#sz-{slug}`, `/kontakty/#office`, `/zhk/{slug}/#zhk`, `{planUrl}#plan`, `{u}#webpage|lot|breadcrumbs|list|faq|article`; чужой узел — заглушка `{@type, @id, url}` (`[jsonld-id]`). Полные `Organization`, `WebSite` — T01 и T27 (`o-kompanii`, `kontakty`).
2. **= видимому** (`[jsonld-visible]`): `lowPrice` = `data-price` первого `[data-price]` в `<main>`, `offerCount` = его `<data value>`; `name`/`headline` = полный H1; `datePublished` = `<time datetime>`; `numberOfRooms` = `roomsLegal`.
3. **Не ставим** (`[schema-ban]`): `Product`, `Offer` на лотах, `Review`, `AggregateRating`, `Person`, `SearchAction`, `Event`, `FinancialProduct`, `LoanOrCredit`; у `presale` — без `offers`, у `concept` — без `Offer`. **`FAQPage` — только `/faq/` (39) и T03** (D89 п. 5), `Question.name` в JSON-LD сайта — один раз (`[question]`).
4. `prod` — `geo`, `sameAs`, `contactPoint` (`areaServed: ['RU-MOW','RU-MOS']`); `taxID` — при `site.demo = false`; при `site.demo` `Organization.description` = «Вымышленная компания, демонстрационный сайт».

| T | Узлы (+ заглушки, крошки) | Обязательно (`[schema-req]`) |
|---|---|---|
| T01 | `WebSite`, `Organization#org`, `WebPage` | name, alternateName `["Окоем","Okoem"]`, legalName (ГК), url, logo `/icon-512.png`, foundingDate, address, telephone, email, description |
| T03 `sale`/`built` | `RealEstateListing#webpage` (`datePosted` = min `salesStart`, `about` → `#zhk`), `ApartmentComplex#zhk`, `Organization#sz-{slug}` (`parentOrganization` → `#org`), `FAQPage` (6 + ≤ 2) | `AggregateOffer`: priceCurrency, lowPrice, highPrice, offerCount, businessFunction Sell, seller → `#sz-{slug}` (D81); `ApartmentComplex`: name, url, address, numberOfAccommodationUnits, numberOfAvailableAccommodationUnits, image 1–3 JPEG |
| T03 `presale` | `WebPage`, `ApartmentComplex#zhk` (vl-1), `FAQPage` | без `offers` |
| T02, T06, T21, T23 | `CollectionPage` + `ItemList#list` (5 ЖК · планировки · статьи), ≤ 3 КБ | `ListItem`: position, url, name |
| T04, T05, T05t, T15, T16 | `CollectionPage` **без `ItemList`** (на странице лоты) | name, url, breadcrumb |
| T07 | `RealEstateListing#webpage` (`about` → `#plan`, `AggregateOffer` по свободным; иначе `WebPage`), `FloorPlan#plan` | name, floorSize `MTK`, numberOfRooms, numberOfBedrooms, numberOfBathroomsTotal, layoutImage `/plans/…png` |
| T08, T08t | `Apartment#lot` / `SingleFamilyResidence#lot`, заглушки `#plan`, `#zhk`; **без offers** | floorLevel, floorSize, numberOfRooms, numberOfBedrooms, accommodationFloorPlan, containedInPlace; ТХ — `additionalProperty` «Участок, сот.» |
| T22 · T23a | `NewsArticle` · `Article`, `WebPage` | headline, datePublished, dateModified, author и publisher → `#org`, image `[{cover}, ~4x3, ~1x1]` JPEG 1440w (1x1 — 1200w, D95) |
| T27 `kontakty` · `faq` | `ContactPage`, `RealEstateAgent#office` · `FAQPage` (39) | address, telephone, email, openingHours, parentOrganization |
| прочие, T17, T18 | `WebPage` (T13 — `ImageGallery`, `o-kompanii`, `o-proekte` — `AboutPage`) | name, url, breadcrumb |

`BreadcrumbList` — везде, кроме T01 и 404; последний элемент без `item`. Образец T03 — 06 §5.

## §50.10 Фиды (D92)

Строим всегда, не отправляем; дата — `LEGEND_EPOCH` T00:05+03:00. **Офферы** — свободные квартиры и ТХ `sale`/`built` (627); бронь, `presale`, `concept`, коммерция, паркинг — нет. **Описание** = факты + `feedDescription(lot·zhk)` (data; тексты строящихся, `built` и демо — D92), ≤ 1 000 знаков, `lint-ads`.

**YML «Квартиры в ЖК»** `/feeds/yml-realty.xml` — главный рычаг Яндекса (06 §6); имена и значения `param` — по `site/seo/fixtures/yml-sample.xml` (образец справки Вебмастера, qa-gates).

| Элемент | Правило |
|---|---|
| `categories` · `sets` | `101` ЖК; `1` Квартира → `10`–`14` Студия · 1 · 2 · 3 · 4+ (`roomsLegal`); `2` Таунхаус · сет `zhk` + сет на ЖК `sale`/`built` |
| оффер ЖК | `id="zhk-{id}"`, `url` T03, `categoryId` 101, `price from="true"` = lowPrice, ≥ 4 `picture` JPEG 1440w; `param` — Конверсия, Тип предложения, Рынок жилья, Класс жилья, Адрес, Число этажей, Сайт застройщика, Отделка; `prod` — координаты |
| строка-группа | ЖК ≥ 20 свободных — на каждую опубликованную T05 **комнатного** `tip`: `id="{id}-{tip}"`, `url` T05, `name` «{h1} в {Z}», `categoryId` 10–14, `price from`; Число комнат, Площадь (мин.), Число объявлений; `picture` — `/plans/{zhk}-{plan}.png` самого дешёвого лота |
| строка-планировка | ЖК < 20 свободных (СГ, СЛ) — все планировки со свободными; иначе — комнатные типы без T05: `id="{zhk}-{plan}"`, `url` T07, `categoryId` по `roomsLegal` (ТХ — 2), `price from` = минимум свободных; Площадь, Число комнат, Этажи «{a}–{b}», Число объявлений; `picture` `/plans/{zhk}-{plan}.png` |
| нельзя | URL лотов (T08 — `c`); признаковые T05; ставки, платежи; повтор `url` и `picture` в сете |

**YRL `realty`** `/feeds/yrl-realty.xml` — `yrl(profile)`, профиль `direct` — P1; маппинг — 02 §11. Решения: `xmlns="http://webmaster.yandex.ru/schemas/feed/realty/2010-06"`; `internal-id` = lot.id; `category` `квартира` (ДнК и сити-вилла — тоже) или `таунхаус`; `deal-status` ДДУ → `214ФЗ`, ДКП → `продажа от застройщика`; `sales-agent.organization` = `developerName`; `creation-date` = max(`phase.salesStart`, первая дата URL в lock) T10:00:00+03:00, `last-update-date` = `lot.updatedAt` (D93), без `asOf`; `rooms` = `roomsLegal` (студия — `studio`); `yandex-building-id` = `Project.feed.yandexBuildingId`, `yandex-house-id` = `Building.feed.yandexHouseId` (демо `'0'`); `building-state` `constructed` → `built`, `commissioned` или прошедший `readyQuarter` → `hand-over`; первым `<image tag="plan">` = `/plans/{zhk}-{plan}{-m}.png` (≥ 1 200 px; копий под `{lotId}` и `/feeds/img/` нет), затем 2–4 JPEG ЖК 1440w.

**P1:** отправка (YML — P0 при запуске, §8), YRL `direct`, коммерция, ЦИАН, Авито.

## §50.11 Sitemap, robots.txt, llms.txt

**`/sitemap.xml`** (D60), `open`/`prod`: `published()` с `ix = 'i'`; вне — T08, T08t, T09k, T21p, T28d, T29, 404, источники 301, `below`. Без `changefreq`, `priority`. До 10 `<image:image>` JPEG 1440w: T03, T13 — кадры, T07 — PNG плана, T22, T23a — обложка. `loc` — 200, self-canonical, без noindex (`[sitemap]`).
**`lastmod`** (D93) — максимум дат источников после `legend.ts`, будущие обрезаются до epoch, без даты сборки и `asOf`: ЖК — `updatedAt` лотов, `ConstructionUpdate.date`, `updatedDate` текста, даты документов; T04, T05, T07, T15, T16 — `updatedAt` лотов выдачи + `updatedDate`; T11, T24 — последний `ConstructionUpdate`; T18 — `asOf` `mortgage-programs.json`; T19, T20 — `start`; T22, T23a — `updatedDate ?? date`; прочие — `updatedDate`, нет — не пишем.
**robots.txt.** `closed`: группа ИИ-ботов (по строке `User-agent:` — GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, CCBot, Google-Extended, Applebot-Extended, YandexAdditional, YandexAdditionalBot) с `Disallow: /`; затем `User-agent: *`, `Disallow:`, две строки `cleanParam()`. `open`/`prod` — без ИИ-группы, плюс `Sitemap: {PUBLIC_SITE_URL}/sitemap.xml`. Общему агенту не закрываем ничего (робот должен видеть noindex).
**llms.txt** (`open`/`prod`): `text/plain; charset=utf-8`, ≤ 4 КБ, под `lint-ads` и `[ad-meta]`: `# Окоём`; `> Демо-проект: компания, ЖК и цены вымышлены.` (`prod` — описание компании); `## Жилые комплексы` — по строке: `- [ЖК «Тихий затон»]({s}/zhk/tihiy-zaton/): Мытищинский городской округ, 26 км от МКАД; бизнес-класс; 6 корпусов 7–9 этажей; 236 квартир в продаже от 11,8 млн ₽; ввод II кв. 2027 по декларации. {feedDescription(zhk)}` (ВЛ — vl-1, «старт продаж {salesStart}»); `## Квартиры` (T15, T16), `## Покупка` (T17, T18), `## Компания`.

## §50.12 Перелинковка и крошки

**Крошки** — `crumbs()` по `parent` = `BreadcrumbList`: «Главная», «Жилые комплексы» (T02), «ЖК «{name}»», «Квартиры» (T04, T15), `FACET.crumb`, «Планировки», T07 «{short} {S}», T08 «Кв. {num}, корп. {k}», T08t «Таунхаус № {num}, блок {b}», «Шахматка», T09k «Корпус {k}», T18 — H1. Лот: Главная › Жилые комплексы › ЖК › Планировки › {планировка} › Кв. {num}, корп. {k}.

| Откуда | Обязательные ссылки (`link-graph`) |
|---|---|
| шапка, меню, футер | T02, 5 × T03, T15, ≤ 6 T16, T17, 7 × T18, T19, T24–T28, `/karta-sayta/` (без цен и счётчиков, D89) |
| T01 · T03 | 5 × T03, T15, ≥ 4 T16, T17, T24, T19, 3 последние T22 · подменю (T04, T06, T09–T14), T05 по типам, 2–3 T03 того же класса, T18 `semeynaya-ipoteka`, `rassrochka`, лоты (D85 п. 4) |
| T04 · T05 | все T05, T05t, T06, T09/T10, 24 лота (СГ, СЛ — все) · T07 типа, соседние T05, T05 типа в других ЖК, T16 фасета, 24 лота |
| T06 · T07 · T08 | все T07 · T06, T05 типа, ≤ 24 свободных лота + T09, 4 похожих T07 · T07, T09, T10, 4 похожих, ≤ 8 лотов планировки (D90), T03, T14 |
| T09 · T10 | `free`/`reserved` → T08 (проданные — `<span>`), корпуса с ≥ 1 свободной, T10, T03 · корпуса → T09/T09k (D29) |
| T15 · T16 | все T16, T04 каждого ЖК, 24 лота · 24 лота, T05 фасета по ЖК, соседние T16; `pod-semeynuyu-ipoteku` → `/kak-kupit/semeynaya-ipoteka/#raschet` |
| T17, T18 · T22, T23a | друг друга, `semeynaya-ipoteka` → `pod-semeynuyu-ipoteku`, T15 · ≥ 2 коммерческих (T03–T07, T15, T16, T18; `[money-links]`) |
| `/karta-sayta/` | все i, кроме T21p; планировки — под ЖК; без лотов и T09k |

- Ссылка на посадочную (и `money[]`) — только если она в `published()`, иначе на родителя (T04 / T15).
- **Глубина** от T01 по SSR-ссылкам без JS: T03 — 1; T05, T09 — 2; T07, лот через T04 или шахматку — 3; лот через T05 → T07 — 4 (`[depth]`). Сирот нет (`[orphan]`, кроме `/spasibo/`, `/404.html`).
- **Анкоры** — с объектом; целиком запрещены (`[link-text]`): Подробнее, Здесь, Тут, Далее, Читать, Читать далее, Узнать больше, Смотреть, Перейти, Ещё. Нет внутренних ссылок на 301, 404, с `?` и с `nofollow`.

## §50.13 Текст и контент

**Объём** — слова `<main>` без `nav`, `form`, `dialog`, `template`, крошек, шахматки, карточек. **Уникальность** — `uniqueness.mjs` «Сажени» (шинглы по 5 слов против группы и родителя). **`[kw-stuff]`** (D94 п. 6): фраза H1 — ≤ 2 раз в B19, ≤ 1 в H2.

| Шаблон | Слов · рукописных · уник. | Обязательно |
|---|---|---|
| T03 | 900–1500 (не в `<details>`) · ≥ 500 · ≥ 0,8 | «Факты о ЖК», «Квартиры в ЖК» по типам, 6–8 FAQ, документы |
| T04 · T15 | ≥ 150 · 0 (B19 + `lead`) · ≥ 300 · ≥ 150 (`pages/kvartiry/index.md`) | сводка по типам · как выбрать, сравнение ЖК |
| T05, T05t · T16 | 250–500 · ≥ 80 · ≥ 0,6 · 400–700 · ≥ 150 · ≥ 0,6 | сводка, планировки, 3–4 FAQ без разметки · критерии, сравнение ЖК |
| T07 | 120–250 · 0 · ≥ 0,4 | экспликация, ≥ 3 `Layout.features` |
| T18 `eskrou` · T22 · T23a | 600–900 · 250–600 · 1200–2500 рукописных (T23a ≥ 0,8) | источник у каждого числа; у статьи ≥ 2 коммерческих ссылки |
| T06 ≥ 120, T09 ≥ 80, T10 ≥ 120, T11 и T12 ≥ 200, T13 ≥ 80, T14 ≥ 120, T19 и T24 ≥ 100 | шаблоны из данных (D94 п. 5) | T09: «Корпус {k}: {floors} этажей, {sections} секции, {free} из {total} в продаже, ввод {ready}, отделка {finish}» + как читать шахматку |

`[words]`: последняя строка — предупреждение, остальные — ошибка; выше максимума — предупреждение.

**Одна правда.** `zhkFacts(zhk)` (без `concept`) — 10 чисел «Факты о ЖК»; `stats(scope)` — `count`, `minPrice`, `maxPrice`, `minArea`, `maxArea`; `{plans}` — число планировок выдачи. Первый абзац под H2 «Квартиры в ЖК» — цифрами, без ипотеки (06 §7). Цены в тексте — в `[data-price]` (D105).
**FAQ ЖК** (T03) — 6 шаблонов (complex): «Когда сдача {Z}?», «Сколько стоят квартиры в {Z}?» (от–до на {asOf}, «одна цена при любом способе оплаты»), «Какая отделка в {Z}?», «Сколько ехать от {Z} до МКАД?» («оценка, не гарантия»), «Какие школы и детские сады рядом с {Z}?», «Как купить квартиру в {Z}?» (без чисел кредита); до 2 своих — `faq` во frontmatter.
**Frontmatter** — D94 п. 3, §7.3 А1; ключи `landings` — строго по `landings.json`; `src/content/pages/kvartiry/index.md` — текст T15. Числа легенды — токены, даты легенды — `{{d}}`, `{{m}}`, `{{q}}` (`[legend-words]`); даты рынка — литералами в `guides/**` с `market: true`.

**Контент-план MVP** (D67). Даты — от `anchor`, ≤ `asOf`; H1 — свой, ≠ title.

| # | Слаг · дата | Title | `money[]` |
|---|---|---|---|
| Н1 | `razreshenie-na-stroitelstvo-vysokiy-lug` · 02.10 | Получено разрешение на строительство «Высокого луга» | T03, T14 `vl` |
| Н2 | `gotovye-kvartiry-sosnovaya-gryada-starye-lipy` · 20.10 | Готовые квартиры в «Сосновой гряде» и «Старых липах» | T16 `gotovye`, T03 `sg`, `sl` |
| Н3, Н4 | `fasady-pervoy-ocheredi-tihiy-zaton`, `krovlya-pervoy-ocheredi-olhovyy-yar` · 28.10 | Фасады первой очереди «Тихого затона» · Кровля первой очереди «Ольхового яра» | T11, T04 ЖК |
| Н5 | `start-prodazh-vysokiy-lug` · 30.10 | Старт продаж «Высокого луга» — {{d 2026-11-14}} (текст — с D83) | T03, T06 `vl`, T20 `vl-pervye-20` |
| Н6 | `skidka-na-kvartiry-s-terrasoy-tihiy-zaton` · 01.11 | Скидка на квартиры с террасой в «Тихом затоне» | T20 `tz-terrasy-5`, T05 `tz` `s-terrasoy` |
| Г1 | `semeynaya-ipoteka-s-1-oktyabrya-2026` (`market: true`) | Семейная ипотека с 1 октября 2026: что изменилось | T18 `semeynaya-ipoteka`, T16 `pod-semeynuyu-ipoteku` |
| Г4 | `klassy-zhilya` | Классы новостроек: комфорт, бизнес и премиум | T02, 5 × T03 |
| Г5 | `otdelka-predchistovaya-chistovaya-dizaynerskaya` | Предчистовая, чистовая или дизайнерская отделка | `/kvartiry/s-otdelkoy/` (если в `landings.json`), T04 `oy`, T03 `tz` |

Условия кредита в Г1 — только в одном блоке расчёта в конце статьи (D85 п. 6); «элитный» в Г4 — только в `article[data-kind="guide"] p, li` (D105); эскроу — только T18. **P1:** гайды № 3, 11, 13 (06 §10); месяцы стройки (≥ 150 рукописных слов, ≥ 6 фото, `[hod-min]`, при прибитой эпохе).

## §50.14 SEO-гейты и тесты

`npm run verify` гоняет `dist-audit` (`open`, эпоха 2026-11-01) и `dist-closed` через `scripts/qa/h2.mjs`; ошибка — exit 1 и `[код] url: суть` в `dist-report/verify.md`. `seo-assert.mjs` — из «Сажени» со всеми правилами (`[h1-title]`; `[repeat]` — подряд повторённая n-грамма 1–4 слов); ниже — дополнения к §6.4. (обе) — на обеих сборках.

| Код | Проверка |
|---|---|
| `[h1]` `[len]` `[desc-all]` `[h1-title]` `[intent-kw]` `[nbsp]` · `[dup]` `[question]` | §50.7–§50.8 (обе) · уникальность title, description, полного H1 (i + c) и `Question.name` |
| `[words]` `[text]` `[kw-stuff]` (uniqueness) | §50.13 |
| `[canonical]` `[canonical-target]` `[404]` `[og]` | §50.7; цель — 200, self, не источник 301; `og:image` — один из 10, 1200×630, ≤ 120 КБ |
| `[mode]` `[robots]` `[clean-param-sync]` `[llms]` `[asset-noindex]` `[favicon]` | §50.6, §50.11, заголовки по `FILES` (обе) |
| `[route-contract]` · `[url-lock]` `[redirect-chain]` | всё в `dist` и `<a href>` — на `ROUTES`/`FILES` без P1; меню, футер, карта, sitemap ⊆ `published()` · §50.5; без слэша → один 301, регистр → 404, 301 → 200 одним шагом |
| `[param-href]` `[link-text]` `[orphan]` `[depth]` `[money-links]` (link-graph) | §50.2, §50.12 |
| `[sitemap]` `[lastmod]` `[imgloc]` · `[jsonld-id]` `[schema-req]` `[schema-ban]` `[jsonld-visible]` | §50.11 · §50.9 |
| `[price-sync]` `[count-sync]` `[concept-totals]` | «от X», `data-price`, `lowPrice`, YML, YRL — из `stats().minPrice`; «N в продаже» = `offerCount` = Число объявлений = офферов YRL; один `asOf`; `rooms` = `roomsLegal`; ВЛ = vl-1 |
| `[facet-min]` `[facet-text]` · `[ad-meta]` | §50.4 · `lint-ads` (08 §2.11) и `\d\s?%` в мете, `og:*`, JSON-LD, `llms.txt`, фидах (кроме `price`); цифр в мете T19, T20 нет |
| `feeds-assert --profile=yml\|realty` | XML, namespace, обязательные теги, `param` = `yml-sample.xml`; план первым; офферов = свободных; `url` и картинки есть в `dist`; в YML нет URL T08, признаковых T05, повтора `url`/`picture` в сете; описание кончается `feedDescription()` побуквенно; вне `prod` без координат |

**Vitest.** `routes.test.ts` — `url.*` → путь своего T; ≥ 60 URL матчатся (`k2-145`, `t3-12`, `2e-44m`, `sdacha-2027`, `/vladelcam/`), негативы (`5-komnatnye`, `shahmatka/k1/`, `/vladeltsam/`) и P1 — нет. `query.test.ts` — идемпотентность, Clean-param 182 и 165. **`seo.test.ts` (фаза 0, сгенерированный каталог):** title, H1, description 670 лотов уникальны; `fitTitle` (5 ЖК × шаблоны × 3 режима) ≤ 60, с ключом, ≠ H1; `fitDesc` 120–160, страницы без «Застройщик — …» — в отчёт; `botMeta` = §50.6; `ogImage` на каждый T. `landings.test.ts` — `published()` = `landings.json.pages`. `schema.test.ts`, `hosting.test.ts`; `feeds.test.ts` (data) — снапшоты YRL и YML. **e2e** `e2e/seo/pages-structure.spec.ts` — видимый H1 = `meta().h1` на эталонах `templates.json`.

## §50.15 MVP · P1 · P2

- **MVP:** всё §50.1–§50.14, кроме помеченного P1 и `[hod-min]`; фиды — без отправки.
- **P1:** `/novostroyki/*`, способы покупки P1, месяцы стройки, коммерция и паркинг ЖК, OG планировок (D62), YRL `direct`, `seo-lifecycle.mjs`, `LOT_INDEXING`, IndexNow (`open`/`prod`, ≤ 1 раза в сутки на URL, хеш данных — только здесь, D93), отправка фидов, 3 гайда, Вебмастер и GSC (§8).
- **P2:** Домклик, `campaign-feed`, план с отметкой этажа в фидах.

## §50.16 Критерии готовности

1. **Фаза 0 (core):** `routes.ts`, `query.ts` и их тесты; `landings.json`; `seo.test.ts` — уникальность 670 лотов; итог `is-crawlable` — в журнале SPEC.
2. **Фаза 1 (core, D79):** `published()`, `meta()`, `graph()`, sitemap, robots, `llms.txt`, `/karta-sayta/`, `ogImage()`; vitest зелёные; grep `/zhk/` вне `routes.ts` и тестов пуст.
3. `dist-audit` и `dist-closed`: коды §50.14 и `feeds-assert` — 0 ошибок; LH SEO = 100 на эталонах в `open` и на T01, T03, T08 в `closed`.
4. Тексты проходят `[words]`, `uniqueness`, `[kw-stuff]`, `lint-ads`, `lint-content`; посадочные = `landings.json`.
5. `published-urls.lock` — фаза 2, прибитая эпоха, в git. Деплой и смена `INDEXING_MODE` — после «ок» Антона.

## §50.17 Вопросы к ядру

Новых нет. Вопросы v1.0 закрыты: п. 1 — D94, п. 2 — D32, п. 3 — D7, п. 4 — D93, п. 5–6 — D101.

## Журнал ревью

Ревью 1.0 (`docs/reviews/spec-review-*.md`).

| № | P | Находка | | Что сделано · почему |
|---|---|---|---|---|
| 1 | P2 | PNG плана на каждый лот | ✅ | D92: копий нет; YRL — `/plans/{zhk}-{plan}{-m}.png`, YML — строки-планировки |
| 2 | P2 | `T16t` вне ядра | ✅ | `/taunhausy/` — строка T16 (D101) |
| 3 | P1 | H1 главной (DU-27) | ◐ | D97; `.rest` без числа ЖК — H1 не зависит от данных |
| 4 | P2 | H1 лота в 3 строки (DU-36) | ✅ | D90: `.main` «{nom} № {num}», остальное — `.rest` |
| 5 | P0 | Title и H1 лотов не уникальны | ✅ | D90: корпус и ЖК в H1, корпус в title и крошке; `seo.test.ts` в фазе 0 |
| 6 | P1 | H1 главной, T02–T25 | ✅ | §50.8 — единственный источник; счётчики вне H1; e2e `pages-structure` |
| 7 | P1 | Акции | ◐ | Гейт `end ≥ asOf − 30`, 301 через `lifecycle`, `seoTitle` в title и og. ❌ «% в H1 T20»: по D54 `title` без чисел и %, H1 = `title` |
| 8 | P1 | Тексты посадочных | ✅ | D94: один контракт, `landings.json` в фазе 0, строки T04, T15, T06 |
| 9 | P1 | YML: строки-лоты | ✅ | D92: строки-планировки, группы комнатные, `yml-sample.xml` |
| 10 | P1 | Малоценные страницы | ✅ | Минимумы D94 п. 5; T09k — n, при ≥ 1 свободной (D44) |
| 11 | P2 | `[h1-title]`, `[repeat]` | ◐ | `[dup]`/`[repeat]` разведены, `h1` обязателен. ❌ «последний вариант {H1}{B}»: «Сажень» сравнивает H1 с title без бренда; вместо этого `fitTitle()` пропускает варианты = H1 |
| 12 | P2 | Каннибализация T04/T06, T02 | ✅ | Как предложено; последний T04 — «…: цены» (≠ H1) |
| 13 | P2 | Г2 «Эскроу» = T18 | ✅ | D67: Г5. `s-otdelkoy` отсечёт `maxZhkShare` (ОЯ ≈ 0,97) — у Г5 запасные ссылки |
| 14 | P2 | `ItemList` на выдаче | ✅ | T04, T05, T05t, T15, T16 — без него |
| 15 | P2 | `og:url` на c | ✅ | D101 |
| 16 | P2 | Точность `link-graph` | ✅ | §50.12, §6.3 |
| 17 | P1 | «Под семейную ипотеку» | ✅ | D85 п. 5: без `[data-ad]`, description «до {cap} млн ₽…», строка про `[data-ad]` убрана |
| 18 | P1 | Фиды и `llms.txt` без ч. 7 | ✅ | D92: суффикс `feedDescription()`, сверка побуквенно |
| 19 | P2 | Title T18, застройщик в description | ◐ | Title — как предложено. «Застройщик — …» — первое необязательное во всех режимах (одна ветка); где не влезает (T03 ТЗ) — отчёт `seo.test.ts` [юрист] |

По ядру 1.1: один sitemap (D60), 10 OG (D62), YRL `direct` — P1, `FILES` (D92), `lastmod` (D93), `epoch.lock` (D7), `roomsLegal` (D21), `GRAMMAR` (§7.3 Б), `FAQPage` (D89), `taxID` (D32), `/vladelcam/` (D101), объём ≤ 60 КБ (§0 п. 4).
