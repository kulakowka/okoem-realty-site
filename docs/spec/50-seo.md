# 50-seo — маршруты, индексация, мета, разметка, фиды

> **Модуль, версия 1.0, 01.11.2026.** Детализирует ядро (D20–D33, D60–D62, §3 п. 6 и 19, §4, §6.4), не меняет его. «Почему» — 06 (весь), 03 §2, 02 §9 и §11, 08 §2.4, §2.11, §7, §9.1, 08b §1.
> **Код** (`src/`): core — `lib/{routes,query,morph,seo}.ts`, `lib/schema/`, `components/seo/{Head,JsonLd}.astro`, `pages/{robots.txt,llms.txt,sitemap-*}.ts`, `pages/karta-sayta/`, `site/seo/`; data — `pages/feeds/`; qa — `scripts/{seo-assert,uniqueness,link-graph,feeds-assert,seo-lock}.mjs`. `site/seo/**` и `seo-lock.mjs` — дописать в `scripts/zones.json` (60-tech).
> **Принципы.** URL, шаблоны и пороги — только `routes.ts` и `published()`; путь руками не собираем (`url.*`). Мета — один вызов `meta(t, ctx)`, разметка — `graph(t, ctx)`; H1 страница берёт из `meta()`. Числа в мете, JSON-LD, фидах, `llms.txt` — из `zhkFacts()`/`lotStats()` (§50.13). Всё режимное — через `mode()`. **Вопросы к ядру — §50.17**; трактовки ядра помечены «(§50.17)».

## §50.1 `lib/routes.ts` — нормативный листинг

```ts
// src/lib/routes.ts · без импорта данных (его читают robots, hosting.config, тесты)
export const TIP = ['studii','1-komnatnye','2-komnatnye','3-komnatnye','4-komnatnye','penthausy',
  's-terrasoy','s-otdelkoy','s-patio','dvuhurovnevye'] as const;                                     // T05 и T16
export const KV_EXTRA = ['gotovye','sdacha-{yyyy}','pod-semeynuyu-ipoteku','s-vysokimi-potolkami'] as const; // только T16
export const WAYS = ['ipoteka','semeynaya-ipoteka','rassrochka','trade-in','eskrou','bronirovanie','distancionno'] as const;
export const WAYS_P1 = ['materinskiy-kapital','it-ipoteka','voennaya-ipoteka'] as const;
export const NOV_FACET = ['zapad','u-vody','u-lesa','maloetazhnye'] as const;                       // P1, D68
export const COMPANY = ['o-kompanii','o-proekte','dokumenty','kontakty','zapis-na-prosmotr','partneram','vladeltsam','faq','karta-sayta'] as const;
export const LEGAL = ['politika','soglasie-pd','soglasie-reklama','cookies','dostupnost'] as const;
export const SERVICE = ['izbrannoe','sravnenie','spasibo'] as const;
export const SITEMAPS = ['pages','zhk','planirovki','podborki','media'] as const;                    // D60
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLAN_RE = /^(studiya|[1-5]k|[2-6]e|penthaus|taunhaus|dom-na-kryshe|siti-villa)-\d{2,3}m(?:-[2-9])?$/;   // D20
const alt = (xs: readonly string[]) => xs.map(x => x.replace('{yyyy}', '20\\d{2}')).join('|');
const inner = (re: RegExp) => re.source.slice(1, -1);
export const PARAM: Record<string, string> = {   // regex параметра по имени; ':s(a|b)' несёт свой
  zhk: inner(SLUG_RE), slug: inner(SLUG_RE), plan: inner(PLAN_RE), tip: alt(TIP), facet: alt([...TIP, ...KV_EXTRA]),
  way: alt(WAYS), doc: alt(LEGAL), korpus: '\\d{1,2}', blok: '\\d{1,2}', nomer: '\\d{1,4}', k2: '[2-9]|1\\d', n: '[2-9]|[1-9]\\d+' };

export type Ix = 'i' | 'c' | 'n';      // SPEC §4: index · 200 + canonical на другую · noindex, follow
export interface Route { t: string; p: string; ix: Ix; sm?: typeof SITEMAPS[number]; gate?: string /* §50.3 */; parent?: string; prio?: 'P1' }
export const ROUTES: Route[] = [        // порядок важен: match() берёт первое совпадение
  { t:'T01', p:'/', ix:'i', sm:'pages' },
  { t:'T02', p:'/zhk/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T03', p:'/zhk/:zhk/', ix:'i', sm:'zhk', gate:'zhk', parent:'T02' },
  { t:'T04', p:'/zhk/:zhk/kvartiry/', ix:'i', sm:'podborki', gate:'zhk-sale', parent:'T03' },
  { t:'T05', p:'/zhk/:zhk/kvartiry/:tip/', ix:'i', sm:'podborki', gate:'landing-zhk', parent:'T04' },
  { t:'T05t', p:'/zhk/:zhk/taunhausy/', ix:'i', sm:'podborki', gate:'landing-zhk-th', parent:'T04' },
  { t:'T06', p:'/zhk/:zhk/planirovki/', ix:'i', sm:'planirovki', gate:'zhk', parent:'T03' },
  { t:'T07', p:'/zhk/:zhk/planirovki/:plan/', ix:'i', sm:'planirovki', gate:'plan', parent:'T06' },
  { t:'T08', p:'/zhk/:zhk/kvartira/k:korpus-:nomer/', ix:'c', gate:'lot', parent:'T07' },
  { t:'T08t', p:'/zhk/:zhk/taunhaus/t:blok-:nomer/', ix:'c', gate:'lot', parent:'T07' },
  { t:'T09', p:'/zhk/:zhk/shahmatka/', ix:'i', sm:'zhk', gate:'chess', parent:'T03' },               // корпус 1, D30
  { t:'T09k', p:'/zhk/:zhk/shahmatka/k:k2/', ix:'i', sm:'zhk', gate:'chess-k', parent:'T09' },
  { t:'T10', p:'/zhk/:zhk/genplan/', ix:'i', sm:'zhk', gate:'not-concept', parent:'T03' },
  { t:'T11', p:'/zhk/:zhk/hod-stroitelstva/', ix:'i', sm:'media', gate:'hod', parent:'T03' },
  { t:'T12', p:'/zhk/:zhk/lokaciya/', ix:'i', sm:'zhk', gate:'zhk', parent:'T03' },
  { t:'T13', p:'/zhk/:zhk/galereya/', ix:'i', sm:'media', gate:'gallery', parent:'T03' },
  { t:'T14', p:'/zhk/:zhk/dokumenty/', ix:'i', sm:'zhk', gate:'zhk', parent:'T03' },
  { t:'T15', p:'/kvartiry/', ix:'i', sm:'podborki', parent:'T01' },
  { t:'T16', p:'/kvartiry/:facet/', ix:'i', sm:'podborki', gate:'landing', parent:'T15' },
  { t:'T16t', p:'/taunhausy/', ix:'i', sm:'podborki', gate:'landing-th', parent:'T01' },
  { t:'T17', p:'/kak-kupit/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T18', p:'/kak-kupit/:way/', ix:'i', sm:'pages', parent:'T17' },
  { t:'T19', p:'/akcii/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T20', p:'/akcii/:slug/', ix:'i', sm:'pages', gate:'offer', parent:'T19' },
  { t:'T21p', p:'/novosti/stranica-:n/', ix:'i', gate:'news-page', parent:'T21' },                    // раньше T22, вне sitemap
  { t:'T21', p:'/novosti/', ix:'i', sm:'media', parent:'T01' },
  { t:'T22', p:'/novosti/:slug/', ix:'i', sm:'media', parent:'T21' },
  { t:'T23', p:'/zhurnal/', ix:'i', sm:'media', parent:'T01' },
  { t:'T23a', p:'/zhurnal/:slug/', ix:'i', sm:'media', parent:'T23' },
  { t:'T24', p:'/hod-stroitelstva/', ix:'i', sm:'media', parent:'T01' },
  { t:'T25', p:'/kommercheskaya-nedvizhimost/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T26', p:'/parking-i-kladovye/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T27', p:`/:s(${COMPANY.join('|')})/`, ix:'i', sm:'pages', parent:'T01' },
  { t:'T28', p:'/pravovaya-informaciya/', ix:'i', sm:'pages', parent:'T01' },
  { t:'T28d', p:'/pravovaya-informaciya/:doc/', ix:'n', parent:'T28' },
  { t:'T29', p:`/:s(${SERVICE.join('|')})/`, ix:'n', parent:'T01' },
  { t:'T29e', p:'/404.html', ix:'n' },                                                                 // без canonical и og:url
  // P1 (SPEC §4.2): prio:'P1', в сборку не попадают, держат URL-пространство; свои T — при включении
  ...['/zhk/:zhk/hod-stroitelstva/:ym(20\\d{2}-\\d{2})/', '/zhk/:zhk/:s(kommercheskie-pomeshcheniya|parking|kladovye)/',
      '/zhk/:zhk/kommercheskie-pomeshcheniya/k:korpus-p:nomer/', `/kak-kupit/:s(${WAYS_P1.join('|')})/`,
      `/novostroyki/:s(${NOV_FACET.join('|')})/`, '/vakansii/'].map(p => ({ t:'P1', p, ix:'i' as Ix, prio:'P1' as const })),
];
// a — X-Robots-Tag: noindex всегда · o — noindex только в closed · f — без заголовка
export const FILES = [
  { p:'/robots.txt', ix:'f' }, { p:'/llms.txt', ix:'f', modes:['open','prod'] },
  { p:'/sitemap-index.xml', ix:'f', modes:['open','prod'] }, { p:`/sitemap-:s(${SITEMAPS.join('|')}).xml`, ix:'f', modes:['open','prod'] },
  { p:'/feeds/**', ix:'a' }, { p:'/files/**', ix:'a' }, { p:'/og/**', ix:'a' }, { p:'/_astro/*.json', ix:'a' },
  { p:'/plans/**', ix:'o' }, { p:'/_astro/**/*.@(jpg|jpeg|png|avif|svg)', ix:'o' },
  { p:'/@(favicon*|apple-touch-icon*|icon-*|site.webmanifest)', ix:'f' },          // имена — 30-design
] as const;

type Z = { slug: string };
export const url = {   // путь = паттерн ROUTES с подстановкой: zhk, zhkSub, zhkTip, plan, facet, way, offer, newsItem, guide, page, legal; неочевидные —
  lot: (z: Z, l: { kind: 'apartment'|'townhouse'; korpus: number; number: number }) =>   // у ТХ korpus = блок
    `/zhk/${z.slug}/${l.kind === 'townhouse' ? 'taunhaus/t' : 'kvartira/k'}${l.korpus}-${l.number}/`,
  chess: (z: Z, n: number, first: number) => `/zhk/${z.slug}/shahmatka/${n === first ? '' : `k${n}/`}`,
  news: (n = 1) => n === 1 ? '/novosti/' : `/novosti/stranica-${n}/`,
  /* … */ } as const;
export function match(path: string, o?: { withP1?: boolean }): { route: Route; params: Record<string, string> } | null;
```

`hosting.config.mjs` строит `headers` Firebase из `FILES` по режиму сборки; на HTML `X-Robots-Tag` — никогда (роняет LH SEO, 06 §3.7).

**Слаги.**
- `slugify()` — транслит «Сажени» (`х→h`, `й→y`, `ц→c`, `щ→shch`, `ё→e`, `ъ/ь` — пусто), `[^a-z0-9]+` → `-`, ≤ 60 знаков по слову; литерал `vladeltsam` — исключение ядра (§50.17 п. 5). Слаги ЖК — D31, поле `slug` в `projects.yaml`.
- `planSlug(layout)` (D20, D21): префикс по приоритету — `format` `penthouse` → `penthaus`, `roofHouse` → `dom-na-kryshe`, `cityVilla` → `siti-villa`, ТХ → `taunhaus`; иначе `studio` → `studiya`; иначе `euro` → `{rooms}e`, иначе `{rooms}k`; затем `-{round(areaNominal)}m`. Коллизия в ЖК: сортировка `(areaNominal, layoutId)`, первый без суффикса, далее `-2`, `-3`. Зеркальная — та же страница; 7 общих планировок ОЯ и ТЗ — свой URL в каждом ЖК.
- Лот — `k{Building.n}-{Lot.number}` (номер по ДДУ), ТХ — `t{блок}-{номер}` (D22). Первый корпус шахматки — минимальный `Building.n` среди корпусов с шахматкой.
- Новость, статья, акция — `slug` во frontmatter / `offers.yaml`, `SLUG_RE`, ≤ 6 слов, после публикации не меняется (`[url-lock]`).

## §50.2 `lib/query.ts`

```ts
// 03 §2.2 с ключом etazh (D28). Порядок массива = порядок нормализации.
export const QUERY_KEYS = ['zhk','korpus','bedrooms','rooms','euro','price','area','plot','pay','down','term',
  'prog','children','etazh','ready','finish','view','feat','kind','levels','status','promo','sort','mode','cell','ids','note'] as const;
export const AD_KEYS = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_referrer','yclid',
  'ysclid','gclid','_gl','cm_id','yadclid','yadordid','_openstat','from','roistat','etext','erid','rb_clickid','_ym_debug'] as const;
const list = (v: string) => new RegExp(`^(?:${v})(?:,(?:${v}))*$`);
const range = (n: string) => new RegExp(`^(?:(?:${n})-(?:${n})?|-(?:${n}))$`);     // 15.5-30 · 40- · -25.8
const N1 = '\\d{1,3}(?:\\.\\d)?';
export const GRAMMAR: Record<QueryKey, RegExp> = {
  zhk: list('[a-z]{2}') /* id ЖК, не слаг */, korpus: list('k\\d{1,2}'), bedrooms: list('[0-4]'),
  rooms: list('[0-4]') /* 0 — студия, 4 — «4 и больше», D21 */, euro: /^1$/,
  price: range(N1) /* млн ₽ */, area: range('\\d{2,3}') /* м² */, plot: range(N1) /* сотки */,
  pay: /^\d{2,4}$/ /* тыс. ₽/мес */, down: /^[1-9]\d?$/ /* % */, term: /^(?:[3-9]|[12]\d|30)$/ /* D17 */,
  prog: /^(?:market|family|it|combo)$/, children: /^[1-5]$/, etazh: list('\\d{1,2}-\\d{1,2}|not-first|not-last'),
  ready: list('built|20\\d{2}'), finish: list('none|prefinish|final|design'),
  view: list('water|valley|forest|ravine|park|meadow|yard|street|far') /* far — дальше 5 км, D66 */,
  feat: list('[a-z][a-z0-9-]{1,23}'), kind: /^(?:flat|townhouse)$/, levels: list('[1-3]'), status: /^reserved$/,
  promo: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, sort: /^(?:price-asc|price-desc|area-asc|area-desc|ppm-asc|floor-desc|ready-asc|plan)$/,
  mode: /^(?:list|tile|table)$/, cell: /^(?:price|area|num|ppm)$/,
  ids: list('[a-z]{2}\\/[kt]\\d{1,2}-\\d{1,4}') /* ≤ 20, только /izbrannoe/ */, note: /^[^<>]{1,140}$/ };
export const DEFAULTS = { kind: 'flat', mode: 'tile', cell: 'price' } as const;
export function parse(search: string): Partial<Record<QueryKey, string>>;     // неизвестное, невалидное и AD_KEYS — отброшены
export function normalize(q: Partial<Record<QueryKey, string>>, ctx?: { sort?: string; preset?: Partial<Record<QueryKey, string>> }): string;
// '' | '?k=v&…': порядок QUERY_KEYS; списки без дублей, числа ↑, строки по алфавиту; DEFAULTS, ctx.sort (умолчание шаблона, 03 §2.0)
// и ctx.preset (фасет посадочной) выкидываются; normalize(parse(normalize(x))) === normalize(x)
export const cleanParam = () => [AD_KEYS, QUERY_KEYS].map(k => `Clean-param: ${k.join('&')}`);     // 182 и 165 знаков, ≤ 500
export const HASH = { calc: ['prog','children','down','term','pay'] as const,     // #prog=family&children=2&down=20&term=30
  genplan: /^k(\d{1,2})(?:-e(\d{1,2}))?$/ };                                        // #k2, #k2-e7 (D29)
```

1. `<a href>` с `?` в HTML нет (`[param-href]`): чипы и пресеты — `<a>` на чистый путь, query дописывает JS; «Покажу квартиры до X» (D50) и `?ids=` строит JS.
2. Фильтры — `replaceState` (debounce 300 мс) строкой `normalize()`, шторка и вьюер — `pushState`, «Показано N» — в `history.state`; AD_KEYS выкидываются при первом `replaceState` (их снял `lib/attr.ts`).
3. **Пресет посадочной:** на T05/T16 ключ фасета в query не пишется; смена его значения — `location.assign` на посадочную нового значения из `published()`, иначе на родителя с query. Иначе H1 «2-комнатные» встанет над трёшками.
4. `pay`, `down`, `term`, `prog`, `children` — только у компонентов внутри `[data-ad]` (D12).

## §50.3 Реестр `published()`

Один список URL для `getStaticPaths`, sitemap, `/karta-sayta/`, меню и футера, `llms.txt`, `templates.json` и гейтов (как `lib/published.ts` «Сажени»).

```ts
export interface Pub { path: string; t: string; ix: Ix; sm?: Sitemap; canonical: string; label: string /* крошки, карта */;
  parent?: string; lastmod?: string /* YYYY-MM-DD */; ctx: Ctx /* zhk, tip, plan, lot, korpus, offer, entry… */ }
export function published(): Pub[];    // мемо на сборку
// страница: getStaticPaths = () => published().filter(u => u.t === 'T05').map(u => ({ params: …, props: u.ctx }))
```

| Gate | Условие (на `asOf` после `legend.ts`) |
|---|---|
| `zhk` · `zhk-sale` | у ЖК есть очередь `presale`/`sale`/`built` (vl-2 своей страницы нет, D10) · есть `sale`/`built` (D9) |
| `landing-*` | §50.4 |
| `plan` | `FloorPlan.status = active` (в `presale` — тоже); `archived` — §50.5 |
| `lot` | очередь `sale`/`built` и (`free`/`reserved` или путь в `published-urls.lock`) |
| `chess` · `chess-k` | D44: ЖК `sale`, `midrise`, свободных > 24 — страница на каждый корпус; `shahmatka/` — первый, `k{n}/` — остальные |
| `not-concept` · `hod` | статус ЖК ≠ `concept` · ≥ 1 `ConstructionUpdate` у очереди `unfinished` |
| `gallery` | ≥ 6 кадров ЖК в `media-manifest.json` (до медиа — позиции шот-листа `mvp: true`) |
| `offer` · `news-page` | акция в `offers.yaml`, `start ≤ asOf` · новостей > 12 × (n − 1) |

Объём на epoch — SPEC §5; список посадочных — снапшот `landings.test.ts`.

## §50.4 Программные посадочные

Считаем **только свободные** лоты очередей `sale`/`built` (SPEC §4); бронь и `presale` не в счёт.

| Ключ | Лот попадает, если | Где |
|---|---|---|
| `studii` · `{n}-komnatnye` | `studio` · `!studio && rooms = n` (рыночные, евро-2 — в `2-komnatnye`, D21), у `4` — `rooms ≥ 4` | T05, T16 |
| `penthausy` · `dvuhurovnevye` · `s-terrasoy` · `s-patio` | `format = penthouse` · `Layout.levels ≥ 2` · `outdoor` ∋ `terrace` · ∋ `garden` | T05, T16 |
| `s-otdelkoy` | `Finish(finishId).kind ∈ {final, design}` | T05, T16 |
| `taunhausy` | `kind = townhouse` | T05t, T16t |
| `gotovye` · `sdacha-{yyyy}` · `s-vysokimi-potolkami` | `saleState = built` · `sale` и год `readyQuarter` = yyyy · `ceiling ≥ 3,3` | T16 |
| `pod-semeynuyu-ipoteku` | `price ≤ family.limit(children = 2) / (1 − family.downMin)` из `mortgage-programs.json` (15 / 0,8 = 18,75 млн ₽) | T16 |

| Страница | Публикуем, если | И ещё (`LANDING_RULES`) |
|---|---|---|
| T05 · T05t | ≥ 3 лотов (ТХ) в ЖК | доля от свободных ЖК ≤ 0,8 (§50.17 п. 1); абзац `landings.{tip}` ≥ 80 слов в `content/zhk/{slug}.md` |
| T16: TIP, `pod-semeynuyu-ipoteku`, `s-vysokimi-potolkami` · T16t | ≥ 5 лотов (ТХ) в ≥ 2 ЖК | доля от всех свободных ≤ 0,8; `content/pages/kvartiry/{facet}.md` ≥ 150 слов |
| T16: `gotovye`, `sdacha-{yyyy}` | ≥ 2 корпусов и ≥ 10 лотов | текст ≥ 150 слов (`sdacha.md` один, токен `{year}`) |
| Тройки, площадь, этаж, цена, вид | никогда — фильтр | — |

- Порог прошёл, текста нет — ошибка `[facet-text]`. Ожидаемо не проходят: `/taunhausy/` (ТХ в продаже только у СГ), `s-vysokimi-potolkami` (≥ 3,3 м — только СЛ), T05t.
- **`pod-semeynuyu-ipoteku`** (06 §3.3): H1 и абзац без условий кредита; условия, «Полностью в лимит при взносе 20 %», поле «Мой взнос, ₽» и калькулятор — в `section[data-ad="mortgage"]` с `<Disclaimer kind="mortgage">` (70-legal).
- **P1:** `/novostroyki/*` (D68): `zapad` — западные шоссе, `u-vody`/`u-lesa` — `views` ∋ `water`/`forest`, `maloetazhnye` — дома ≤ 5 этажей; порог ≥ 2 ЖК не `concept`, Wordstat ≥ 200/мес, текст 400–700 слов. `it-ipoteka`, `voennaya-ipoteka` — ≥ 10 лотов в лимите.

## §50.5 Жизненный цикл URL

| Событие | Страница | Потом |
|---|---|---|
| Лот продан | 200, «Продана», 8 похожих, ссылка на планировку; из фидов уходит, в шахматке `<span>` | 200 навсегда (D23), canonical — планировка или её 301-цель |
| Планировка распродана | 200, «Сейчас нет в продаже», похожие, «Сообщить, когда появится» | +60 дней — 301 на T05 типа, иначе на T04 |
| T05/T16 ниже порога | 200, плашка, ссылки на родителя и соседей | +60 дней — 301 на T04 / T15 |
| ЖК распродан 60 дней | — | маска `/zhk/{zhk}/@(kvartiry\|kvartira\|taunhaus\|taunhausy\|planirovki)/**` → `/zhk/{zhk}/` |
| Акция завершена | 200, «Завершена», действующие | +30 дней — 301 на `/akcii/` |

- `site/seo/published-urls.lock`: `путь<TAB>первая публикация`, лоты включены; пишет `seo-lock.mjs` в конце фазы 2 и при деплое после «ок» Антона; в git.
- `site/seo/lifecycle.json`: `{v:1, below:[{path, since}], redirects:[{from, to, since, why}]}`, правится PR, в MVP пуст; `hosting.config.mjs` пишет `redirects` в `firebase.json` (301 сразу на итоговую цель).
- `[url-lock]`: путь из lock — 200 в `dist` или источник 301. Гоняем на `LEGEND_EPOCH=2026-11-01` (годы `sdacha-*` сдвигаются с легендой, §50.17 п. 3).
- **P1:** `seo-lifecycle.mjs` сам ведёт `below` и переносит в `redirects` через 60/30 дней; неканонических лотов в GSC/Вебмастере > 10 % — `LOT_INDEXING = 'noindex'` (bot-meta без canonical, 06 §8).

## §50.6 Режимы индексации

`INDEXING_MODE = closed | open | prod`, по умолчанию `closed` (D32), переключает только Антон. CI собирает `dist-audit` (`open`) и `dist-closed` (`closed`) целиком.

| Что | `closed` | `open` | `prod` |
|---|---|---|---|
| bot-meta `yandex`, `googlebot`, `bingbot` на i и c | `noindex, nofollow` | — | — |
| bot-meta на n (T28d, T29, 404) | `noindex, nofollow` | `noindex, follow` | `noindex, follow` |
| `<meta name="robots">` | — | `max-image-preview:large` на i | то же |
| `X-Robots-Tag: noindex` | файлы `a` и `o`; HTML — никогда | файлы `a` | файлы `a` |
| ИИ-боты `Disallow: /` в robots.txt | да | — | — |
| sitemap · `llms.txt` | нет · нет (404) | да · демо-шапка | да · полный |
| title | база ≤ 60 | база ≤ 53 + « · демо» (D33) | база ≤ 60 |
| description | «Демо-проект.» первым, пока `site.demo` | то же | то же |
| JSON-LD `taxID`, `geo`, `sameAs`, `contactPoint`; координаты в фидах | — | — | да |
| verification-мета | — | при env | при env |

- Видимые реквизиты из нулей «(демо)» — во всех режимах (70-legal); режим выключает только машинные `taxID` (§50.17 п. 2).
- LH в `closed`: `is-crawlable` проходит с предупреждением (открыты общий агент, DuckDuckBot, archive.org_bot; 06 §3.7) — подтверждает спайк фазы 0 на T01, T03, T08; не подтвердит — решает Антон.

## §50.7 `<head>`

`Head.astro` (вход — `meta()` и `graph()`), порядок: `charset`, `viewport` (`width=device-width, initial-scale=1, viewport-fit=cover`), CSP и `boot`, `<title>`, `description`, `canonical`, bot-meta и `robots`, preload и `<style>` (60-tech), `og:type` (`article` на T22, T23a, иначе `website`), `og:locale` ru_RU, `og:site_name` Окоём, `og:url`, `og:title`, `og:description`, `og:image` + `width` 1200 + `height` 630 + `alt`, `twitter:card` summary_large_image, `article:published_time`/`modified_time` (T22, T23a), verification (§50.6), фавиконы и manifest (30-design), JSON-LD.

- **canonical** = `PUBLIC_SITE_URL` + путь: https, без `www`, со слэшем, без query и hash; self на i и n, у c — `canonicalOf(lot)`; на 404 нет canonical и `og:url`.
- **og:title** = title без « | Окоём» и « · демо».
- **`ogImage()`** (D62, файлы — 30-design): T03–T14 → `/og/zhk-{slug}.jpg`; T07, T08, T08t → `/og/plan-{zhk}-{plan}.jpg` (нет файла — ЖК); T15–T16t → `razdel-kvartiry`; T17, T18 → `razdel-kak-kupit`; T11, T24 → `razdel-hod-stroitelstva`; T27 → `razdel-o-kompanii`; T22, T23a — обложка JPEG 1440w из манифеста; иначе `/og/default.jpg`.
- **`tpMeta()`** в мете, JSON-LD и фидах: обычные пробелы и дефисы, без U+00A0, U+2011, мнемоник (`[nbsp]`). В видимом H1 неразрывные ставит обычный типограф (03 §13).

## §50.8 Title, description, H1

**Правила.**
1. Title ≤ 60 графем после `tpMeta`, в `open` — база ≤ 53 + « · демо». `fitTitle(variants, limit)` — первый влезший; последний вариант ≤ 53 на всех 5 ЖК (проверено скриптом).
2. Ключ `INTENT[t]` есть в любом варианте (`[intent-kw]`); порядок — ключ → объект → место → «от застройщика» → бренд (06 §4). « | Окоём» — на общих страницах; у ЖК и статей бренда нет.
3. В title, og и H1 нет цены, %, ₽/мес, ставки, взноса, срока кредита (D12; 08 §9.1 — сниппет живёт неделями без даты). «От X млн ₽» — только в description, с «на {asOf}».
4. Description 120–160, первым «Демо-проект. », пока `site.demo`. `fitDesc(req, opt, fill)`: обязательное + необязательное по порядку до 160; < 120 — филлеры «Планировки, цены и бесплатная бронь.», «Не является офертой.»; не набралось — `[desc-all]`.
5. H1 один, объект без хвоста; `meta()` отдаёт `h1: {main, rest?}` (разбивка — 20-pages). Title, description, H1 уникальны среди i и c; нет `{`, `undefined`, `NaN`, «г. о.», латиницы в H1; год сборки — «в {год} году».

**Токены** (`lib/format.ts`): `{min}` = `ceil(lowPrice / 100 000) / 10` млн ₽ — вверх, чтобы «от» не было ниже минимума («11,8», без «,0»); `{price}` лота — «19 452 300 ₽»; `{asOf}` — «1 ноября 2026»; `{ready}` — «II кв. 2027»; `{S}` — «43,8 м²» (планировка — `areaNominal`, лот — `area`); счётные — `plural()`; `{Z}` — «ЖК «{n}»»; `{B}` — « | Окоём».

**`lib/morph.ts`.** `TYPE[префикс слага]` = nom · gen · short: `studiya` — Квартира-студия · квартиры-студии · Студия; `{n}k` — {n}-комнатная квартира · {n}-комнатной квартиры · {n}-комнатная; `2e`, `3e` — Евродвушка, Евротрёшка · евродвушки, евротрёшки; `4e`–`6e` — {n}-комнатная квартира евроформата · …квартиры евроформата · Евро-{n}; `penthaus`, `taunhaus`, `dom-na-kryshe`, `siti-villa` — Пентхаус, Таунхаус, Дом на крыше, Сити-вилла · пентхауса, таунхауса, дома на крыше, сити-виллы (short = nom, кроме студии и `k`, `4e`+).
`FACET[ключ]` = h1 (crumb): `studii` Квартиры-студии (Студии); `{n}-komnatnye` {n}-комнатные квартиры ({n}-комнатные; у `4` лид «4 комнаты и больше»); `penthausy` Пентхаусы; `s-terrasoy`, `s-otdelkoy`, `s-patio` Квартиры с террасой, с отделкой, с патио (С террасой…); `dvuhurovnevye` Двухуровневые квартиры (Двухуровневые); `gotovye` Готовые квартиры (Готовые); `sdacha-{yyyy}` Новостройки со сдачей в {yyyy} году (Сдача в {yyyy}); `pod-semeynuyu-ipoteku` Квартиры под семейную ипотеку (Под семейную ипотеку); `s-vysokimi-potolkami` Квартиры с высокими потолками (Высокие потолки); `taunhausy` Таунхаусы. `kw` — корень отличительного слова h1 (`студи`, `{n}-комнатн`, `террас`, `сдачей в 20\d{2} году`, `семейную ипотеку`…); `count` — 3 формы `plural()` («квартира / квартиры / квартир с террасой»).
**Место ЖК — в данных** (просьба к 10-data): `projects.yaml` → `seo.place = {prep ≤ 20, text}`: СГ «на Новорижском шоссе» / «у соснового бора на Новорижском шоссе»; СЛ «на Рублёвке» / «у липового парка на Рублёво-Успенском шоссе»; ТЗ «на Дмитровском шоссе» / «у Пестовского водохранилища»; ОЯ «в Апрелевке» / «у лесного оврага в Апрелевке»; ВЛ «в Звенигороде» / «на берегу Москвы-реки в Звенигороде». Имя ЖК в мете не склоняется.

**Title и H1.** `→` — следующий вариант, `…` — повтор начала предыдущего. T01–T26 — `TITLES`/`DESCS` в `lib/seo.ts`; T22, T23a, T27, T28 — frontmatter (zod: `title` ≤ 60, `description` 107–147 без префикса, `h1`).

| T | Title | H1 (`.main` · `.rest`) |
|---|---|---|
| T01 | Окоём — новостройки бизнес- и премиум-класса в Подмосковье → Окоём — новостройки у леса и воды в Подмосковье | Новостройки у леса и воды в Подмосковье · {N} жилых комплексов |
| T02 | Жилые комплексы в Подмосковье от застройщика {B} → Жилые комплексы в Подмосковье {B} | Жилые комплексы Окоёма |
| T03 | {Z} {prep} — официальный сайт застройщика → {Z} {prep} — сайт застройщика → {Z} — официальный сайт застройщика → {Z} — сайт застройщика | {Z} |
| T04 | Квартиры в {Z}: цены и планировки от застройщика → …: цены и планировки → Квартиры в {Z}; есть ТХ в продаже — «Квартиры и таунхаусы в {Z}…» | Квартиры в {Z} · {N} в продаже |
| T05, T05t | {h1} в {Z}: цены и планировки → …: цены → {h1} в {Z} | {h1} · в {Z} |
| T06 | Планировки квартир в {Z} с ценами → Планировки квартир в {Z} | Планировки {Z} |
| T07 | {short} {S} в {Z}: планировка и цена → …: планировка → Планировка: {short} {S}, {Z} | Планировка {gen} {S} · {Z}; у евро — «спальня и кухня-гостиная» |
| T08 · T08t | {short} № {num}, {S}, {floor}-й этаж — {Z} → {short} № {num}, {S} — {Z} · Таунхаус № {num}, {S}, участок {plot} сот. — {Z} → Таунхаус № {num}, {S} — {Z} | {nom} № {num}, {S} |
| T09 · T09k | Шахматка {Z}: свободные квартиры по корпусам → …: свободные квартиры → Шахматка {Z} · Шахматка {Z}, корпус {k}: свободные квартиры → Шахматка {Z}, корпус {k} | Шахматка {Z} · Корпус {k} |
| T10 | Генплан {Z}: корпуса и свободные квартиры → …: корпуса и квартиры; `presale` — Генплан {Z}: дома, двор и благоустройство → Генплан {Z} | Генплан {Z} |
| T11 | Ход строительства {Z}: этапы и сроки по корпусам → Ход строительства {Z} по корпусам | Ход строительства {Z} · Обновлено {date} |
| T12 · T13 | {Z} на карте: дорога, школы и природа рядом → …: дорога и инфраструктура → {Z} на карте · Галерея {Z}: двор, холлы и квартиры → Галерея {Z} | Расположение {Z} · Галерея {Z} |
| T14 | Документы {Z}: разрешение и проектная декларация → …: разрешение и декларация → Документы {Z}; `built` — …: разрешение на ввод и договор → Документы {Z} | Документы {Z} |
| T15 | Квартиры в новостройках Подмосковья от застройщика {B} → Квартиры в новостройках Подмосковья {B} | Квартиры в новостройках Подмосковья · {N} в продаже в {M} ЖК |
| T16 | {h1} в новостройках Подмосковья {B} → {h1} в Подмосковье {B} → {h1} в Подмосковье; `gotovye` — Готовые квартиры от застройщика в Подмосковье {B} → Готовые квартиры в Подмосковье {B}; `sdacha-*`, `pod-semeynuyu-ipoteku`, `s-vysokimi-potolkami` — {h1} в Подмосковье {B} → {h1} {B} | {h1} · в новостройках Подмосковья |
| T16t · T17 | Таунхаусы в Подмосковье от застройщика {B} → Таунхаусы в Подмосковье {B} · Как купить квартиру у застройщика: способы оплаты {B} → Как купить квартиру у застройщика {B} | Таунхаусы в Подмосковье · Как купить квартиру |
| T19 · T20 | Акции на квартиры в новостройках Подмосковья {B} → Акции на квартиры в новостройках {B} · {offer.titleShort} — {Z} → {offer.titleShort} | Акции · {offer.title} |
| T21 · T23 · T24 | Новости застройщика Окоём (T21p — « — страница {n}») · Журнал Окоёма: как выбрать и купить квартиру · Ход строительства жилых комплексов Окоём | Новости · Журнал · Ход строительства |
| T22, T23a | `entry.title` (≤ 60, без бренда) | `entry.h1 ?? entry.title` |
| T25 · T26 | Коммерческие помещения от застройщика в Подмосковье {B} → … в Подмосковье {B} · Машино-места и кладовые в ЖК от застройщика {B} → Машино-места и кладовые {B} | Коммерческая недвижимость · Паркинг и кладовые |
| T28, T29 | `legal.title` («Политика обработки персональных данных {B}») · «Избранные квартиры», «Сравнение квартир», «Заявка отправлена», «Страница не найдена» + {B} | название документа · то же без бренда |

**T18** (H1 — 08b §2): `ipoteka` — Ипотека на квартиру в новостройке от застройщика {B} → … в новостройке {B}; `semeynaya-ipoteka` — Семейная ипотека на новостройку в Подмосковье {B} → Семейная ипотека на новостройку {B}; `rassrochka` — Рассрочка на квартиру от застройщика {B}; `trade-in` — Обмен квартиры на новостройку (трейд-ин) {B} → Обмен квартиры на новостройку {B}; `eskrou` — Эскроу-счёт при покупке квартиры в новостройке {B} → Эскроу-счёт при покупке новостройки {B}; `bronirovanie` — Бесплатная бронь квартиры: условия и сроки {B}; `distancionno` — Покупка квартиры дистанционно, без визита в офис {B} → Покупка квартиры дистанционно {B}.
**T27** (H1 — 08b §4, D57): `o-kompanii` — О компании Окоём — застройщик в Подмосковье с {founded} года; `o-proekte` — О проекте: демо-сайт застройщика Окоём (H1 «Это демо-сайт»); `dokumenty` — Документы застройщика Окоём по всем ЖК; `kontakty` — Контакты отдела продаж Окоём: офис и часы работы; `zapis-na-prosmotr` — Запись на показ квартиры {B}; `partneram` — Агентам и брокерам: условия работы с Окоём; `vladeltsam` — Владельцам квартир: управляющая компания и гарантия; `faq` — Вопросы и ответы о покупке квартиры {B}; `karta-sayta` — Карта сайта {B}.
**`INTENT[t]`**: T03 `ЖК «`, T04 `Квартиры( и таунхаусы)? в ЖК`, T05/T16 `FACET.kw`, T07 `[Пп]ланировка`, T08 `№ \d+`, T12 `на карте`, T18 — первое слово H1; прочие — первые 1–2 слова V1 без бренда (`новостройк`, `Шахматка`…); у T20, T22, T23a, T27–T29 ключа нет.

**Description** = `D` («Демо-проект. ») + объект с фактами + «{count} от {min} млн ₽ на {asOf}.» + […] необязательное + филлеры. Шаблоны:
- T01 — «{N} жилых комплексов бизнес- и премиум-класса у леса и воды в Подмосковье: квартиры и таунхаусы от {min} млн ₽ на {asOf}.»; T02 — «{N} жилых комплексов в Подмосковье: {built} сданы, {sale} строятся[, у {presale} старт продаж {salesStart}]. {free} квартир от {min} млн ₽ на {asOf}.»
- T03 — «{Z} {place.text}: {buildings}, {floors} этажей. {free} квартир от {min} млн ₽ на {asOf}.» [«Ввод — {ready} по декларации.»] [«Потолки {ceil} м.»]; `built` — «Дом сдан, …» [«Ключи сразу после сделки.»]; `presale` — «…: {buildings} и таунхаусы. Старт продаж — {salesStart}, цены от {min} млн ₽ на {asOf}.»
- T04 — «{free} квартир в {Z} {prep}: {Smin}–{Smax} м², от {min} млн ₽ на {asOf}.»; T05 — «{count} в {Z}: {plans} планировок {Smin}–{Smax} м², от {min} млн ₽ на {asOf}.» [«Среди них {e} евродвушек.»]; T15/T16 — то же «в {M} ЖК Подмосковья»; `pod-semeynuyu-ipoteku` — «{count} в {M} ЖК, которые полностью укладываются в лимит семейной ипотеки. Условия и расчёт — на странице, цены на {asOf}.»
- T07 — «Планировка {gen} {S} в {Z}: {комнаты}.» [«{free} квартир от {min} млн ₽ на {asOf}.»]; без свободных — «Сейчас нет в продаже — сообщим, когда появится.»; `presale` — «Цена со старта продаж — от {min} млн ₽.»
- T08 — «{short} № {num}, {S}, {floor}-й этаж из {floors}, корпус {k}, {Z}. {price} на {asOf}, {сдача {ready} | дом сдан}.» [«План, вид из окна, бронь.»]; ТХ — «участок {plot} сот.» вместо этажа; продана — «Продана. Похожие квартиры и планировка — на странице.»
- T06, T09–T14 — «{H1}: 2–3 факта из `zhkFacts`/`lotStats`.» [цена]; T12 — «{Z} {place.text}, {km} км от МКАД: утром {am} минут, вечером {pm}.»; T13 — с «Изображения созданы с помощью ИИ.»
- T17–T29 — фиксированные строки без %, ₽/мес, взноса, срока (`[ad-meta]`); `semeynaya-ipoteka` — «Кому доступна семейная ипотека с {family.since}, лимиты по числу детей, что будет после льготного периода и как проверить своё право.»; акции — без «%»: «Скидка на квартиры с террасой в {Z} до {end}. Организатор — {organizer}.»

## §50.9 Schema.org

1. Один `@graph` на страницу из тех же данных, что текст (schema-dts 2.1); цены — целые рубли, даты — ISO.
2. `@id`: `{s}/#org`, `#website`, `#sz-{slug}`, `/kontakty/#office`, `/zhk/{slug}/#zhk`, `{planUrl}#plan`, `{u}#webpage|lot|breadcrumbs|list|faq|article`. Узел чужой страницы — заглушка `{@type, @id, url}` в том же графе (`[jsonld-id]`). Полные `Organization` и `WebSite` — на T01 и T27 (`o-kompanii`, `kontakty`).
3. **JSON-LD = видимому** (`[jsonld-visible]`): `lowPrice` = `data-price` первого `[data-price]` в `<main>` (сводка 1Э), `offerCount` = `<data value>` внутри него; `ApartmentComplex.name` и `headline` = H1; FAQ = видимые вопросы и ответы; `datePublished` = `<time datetime>`.
4. **Не ставим** (`[schema-ban]`): `Product`, `Offer` на лотах, `Review`, `AggregateRating`, `Person`, `SearchAction`, `Event`, `FinancialProduct`, `LoanOrCredit`. У `presale` — без `offers` и `RealEstateListing`; у `concept` — ни одного `Offer`.
5. `prod` добавляет `taxID`, `geo`, `sameAs` (без Meta), `contactPoint` (`areaServed: ['RU-MOW','RU-MOS']`); пока `site.demo`, `Organization.description` = «Вымышленная компания, демонстрационный сайт».

| T | Узлы (+ заглушки `#org`, `#sz-*`, крошки) | Обязательно (`[schema-req]`) |
|---|---|---|
| T01 | `WebSite`, `Organization#org`, `WebPage` | name, alternateName `["Окоем","Okoem"]`, legalName, url, logo `/icon-512.png`, foundingDate, address, telephone, email, description |
| T03 `sale`/`built` | `RealEstateListing#webpage` (`datePosted` = min `salesStart`, `about` → `#zhk`, `AggregateOffer`), `ApartmentComplex#zhk`, `Organization#sz-{slug}`, `FAQPage` | `AggregateOffer`: priceCurrency, lowPrice, highPrice, offerCount, businessFunction Sell, seller; `ApartmentComplex`: name, url, address, numberOfAccommodationUnits (без `concept`), numberOfAvailableAccommodationUnits, image 1–3 JPEG |
| T03 `presale` | `WebPage`, `ApartmentComplex#zhk` (без «доступно»), `FAQPage` | без `offers` |
| T02, T04–T06, T15, T16, T16t, T21, T23 | `CollectionPage` + `ItemList#list`: ≤ 20 URL планировок выдачи SSR (T02 — 5 ЖК, T06 — все планировки, T21/T23 — статьи), без `Offer`, ≤ 3 КБ | `ListItem`: position, url, name |
| T07 | `RealEstateListing#webpage` (`about` → `#plan`, `AggregateOffer` по свободным; нет свободных или `presale` — `WebPage` без `offers`), `FloorPlan#plan`, заглушка `#zhk` | `FloorPlan`: name, floorSize `MTK`, numberOfRooms = `roomsLegal`, numberOfBedrooms, numberOfBathroomsTotal, layoutImage `/plans/…png` |
| T08, T08t | `Apartment#lot` / `SingleFamilyResidence#lot`, заглушки `{"@type":"FloorPlan","@id":"{planUrl}#plan","url":…}` и `#zhk`; **без offers** | floorLevel, floorSize, numberOfRooms = `roomsLegal`, numberOfBedrooms, accommodationFloorPlan, containedInPlace; ТХ — `additionalProperty` «Участок, сот.» |
| T22 · T23a | `NewsArticle` · `Article`, `WebPage` | headline, datePublished, dateModified, author и publisher → `#org`, image — 3 JPEG 16x9, 4x3, 1x1 ≥ 1200 px (кропы по `focus`, 90-media), не OG |
| T27 `kontakty` · `faq` | `ContactPage`, `RealEstateAgent#office`, `Organization#org` · `FAQPage` (39) | address, telephone, email, openingHoursSpecification Mo–Su 10:00–21:00, parentOrganization |
| T17, T18 | `WebPage`, `FAQPage`, если FAQ на странице | — |
| прочие | `WebPage` (T13 — `ImageGallery`, `o-kompanii`/`o-proekte` — `AboutPage`) | name, url, breadcrumb |

`BreadcrumbList` — везде, кроме T01 и 404, из `crumbs()`; последний элемент без `item`.

Сверочный образец графа T03 — 06 §5 (цены — из `zhkFacts()`).

## §50.10 Фиды

Строим всегда, не отправляем (SPEC §3 п. 19); `PUBLIC_FEEDS` — список строящихся (по умолчанию все); данные — `zhkFacts()`/`lotStats()`; дата — `LEGEND_EPOCH` 00:05 МСК. **Офферы YRL** — свободные квартиры и ТХ `sale`/`built` (≈ 627), без брони, `presale` (D9), `concept`, коммерции и паркинга (P1).

**YML «Квартиры в ЖК»** `/feeds/yml-realty.xml` — главный рычаг Яндекса (06 §6), формат справки Вебмастера «Недвижимость»: `yml_catalog` → `shop` (`name` Окоём, `company`, `url`, `currencies` RUR) → `categories`, `sets`, `offers`.

| Элемент | Правило |
|---|---|
| `categories` · `sets` | `101` Жилой комплекс, `1` Квартира, `10`–`14` Студия…4-комнатная и больше (`parentId="1"`), `2` Таунхаус · `zhk` (`/zhk/`) + сет на ЖК `sale`/`built` (`id` ЖК, «ЖК «{n}»», T03) |
| оффер ЖК | `id="zhk-{id}"`, `url` T03, `categoryId` 101, `set-ids` `zhk`, `price from="true"` = lowPrice, ≥ 4 `picture` JPEG; `param`: Конверсия, Тип предложения = Продажа, Рынок жилья = Первичный, Класс жилья (Бизнес / Премиум), Адрес, Число этажей, Сайт застройщика, Отделка (`final` Чистовая, `design` Под ключ, `none` Черновая); `prod` — Широта, Долгота |
| строка-группа | на каждую опубликованную T05: `id="{id}-{tip}"`, `url` T05, `name` «{h1} в ЖК «{n}»», `set-ids` = id ЖК, `price from="true"`; Число комнат (0 — студия), Площадь (мин.), Число объявлений, Конверсия, Тип предложения; `picture` — план самого дешёвого лота |
| строка-лот | у ЖК < 20 свободных (СГ, СЛ) или у типа < 3: `id` lot.id, `url` T08, `price`, Число комнат, Площадь, Этаж, `picture` `/feeds/img/{lotId}-plan.png` (копия PNG планировки под своим именем: запрещён повтор ссылки, не картинки) |
| нельзя | «Минимальная ипотека», ставки, платежи (`[ad-meta]`); повтор `url` и ссылки `picture` в сете. Конверсия — `1.0` (P1 — из Метрики) |

**YRL — один генератор `yrl(profile)`**, профили `realty` (`/feeds/yrl-realty.xml`, Недвижимость) и `direct` (`/feeds/yrl-direct.xml`, Директ):

| Тег | `realty` | `direct` |
|---|---|---|
| корень | `realty-feed xmlns="http://webmaster.yandex.ru/schemas/feed/realty/2010-06"` | `…/schemas/feed/metarealty/2024-12`, `generation-date` до `offer` |
| тип | `internal-id` = lot.id; `type` продажа; `property-type` жилая; `category` `квартира` (ДнК, сити-вилла — тоже) или `таунхаус` | без `property-type`; ТХ — `дом с участком` + `house-type` таунхаус |
| даты | `creation-date` = `phase.salesStart`T10:00:00+03:00 (P1 — из lock), `last-update-date` = `lot.updatedAt` | `creation-time`, `update-time` |
| `location` | `country` Россия, `region` Московская область, `locality-name` (округ), `address`, `direction` (шоссе), `distance` (км); `prod` — `latitude`, `longitude` | `address`; `prod` — координаты |
| продавец · сделка | `sales-agent`: `phone` +74950000000, `category` застройщик, `organization` = СЗ очереди, `url`, `email`; `deal-status`: ДДУ → `214ФЗ`, ДКП → `продажа от застройщика`; `price` (`value` целое, `currency` RUB) | `sales-agent`: `phone`, `category`, `name`; остальное — так же |
| объект | `area` (точка, `кв. м`), `living-space`, `kitchen-space`, ТХ — `lot-area` (`сотка`); `rooms` = `roomsLegal` (D21, у студии нет), `studio`; `floor`, `floors-total`, `building-name` (без «ЖК»), `building-section` «корпус {k}», `building-phase` «очередь {n}», `ceiling-height`, `built-year`, `ready-quarter`, `new-flat` да, `renovation` (без отделки / предчистовая / чистовая / под ключ) | без `building-section`, `building-phase`, `new-flat` |
| дом | `yandex-building-id`, `yandex-house-id` из `projects.yaml` → `feed.*` (в демо — нули); `building-state`: `unfinished`, `constructed` → `built`, `commissioned` или прошедший `readyQuarter` → `hand-over` (02 §11) | то же |
| `image` · `description` | первым `<image tag="plan">` — PNG планировки ≥ 1200 px, затем 2–4 JPEG ЖК 1440w без надписей · ≤ 1000 знаков, `lint-ads` | план первым без `tag` · то же |

**P1/P2:** отправка фидов (YML — P0 при реальном запуске), `newbuildings.tsv` вместо нулей, коммерция в YRL; ЦИАН, Авито (P1), Домклик (P2) — профили `_profiles.ts`.

## §50.11 Sitemap, robots.txt, llms.txt

**Sitemap** — только `open`/`prod`, файл = `sm` в `ROUTES` (D60); вне — T08, T08t, T21p, T28d, T29, 404, источники 301, `lifecycle.below`. `sitemap-index.xml` → 5 файлов, `lastmod` = максимум; без `changefreq`, `priority`. До 10 `<image:image>` JPEG 1440w (AVIF Яндекс не индексирует): T03, T13 — кадры, T07 — PNG плана, T22/T23a — обложка. `loc` = `published()` с `ix = 'i'`, каждый — 200, self-canonical, без noindex (`[sitemap]`).

**`lastmod`** — максимум дат источников после `legend.ts`, ≤ epoch, без даты сборки и `asOf` (§50.17 п. 4): страницы ЖК — `updatedAt` лотов, `ConstructionUpdate.date`, `updatedDate` текста, даты документов; посадочные, T07 — `updatedAt` лотов выдачи + `updatedDate` текста; T11, T24 — последний `ConstructionUpdate`; T18 — `mortgage-programs.json` → `asOf`; T20 — `start`; T22, T23a — `updatedDate ?? date`; прочие — `updatedDate`.

**robots.txt**, `closed` — группа ИИ-ботов (каждый `User-agent:` отдельной строкой: GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, CCBot, Google-Extended, Applebot-Extended, YandexAdditional, YandexAdditionalBot) с `Disallow: /`, затем:

```text
User-agent: *
Disallow:
Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&utm_referrer&yclid&ysclid&gclid&_gl&cm_id&yadclid&yadordid&_openstat&from&roistat&etext&erid&rb_clickid&_ym_debug
Clean-param: zhk&korpus&bedrooms&rooms&euro&price&area&plot&pay&down&term&prog&children&etazh&ready&finish&view&feat&kind&levels&status&promo&sort&mode&cell&ids&note
```

`open`/`prod` — без группы ИИ-ботов, плюс `Sitemap: {PUBLIC_SITE_URL}/sitemap-index.xml`. Общему агенту ничего не закрываем (робот должен видеть noindex); `Host`, `Crawl-delay` не пишем. Тот же список ключей — в «GET-параметрах» Вебмастера при запуске.

**llms.txt** (`open`/`prod`): `text/plain; charset=utf-8`, ≤ 4 КБ, из `published()` и `zhkFacts()`, под `lint-ads` и `[ad-meta]`. Строки: `# Окоём`; `> Демо-проект: компания, ЖК и цены вымышлены.` (в `prod` — описание компании); «Цены на {asOf}, не оферта.»; `## Жилые комплексы` — по строке на ЖК: `- [ЖК «Тихий затон»]({s}/zhk/tihiy-zaton/): Мытищинский городской округ, 26 км от МКАД; бизнес-класс; 6 корпусов 7–9 этажей; 236 квартир в продаже от 11,8 млн ₽; ввод II кв. 2027 по декларации`; затем `## Квартиры` (T15, T16), `## Покупка` (T17, T18), `## Компания` (`o-kompanii`, `dokumenty`, `kontakty`).

## §50.12 Перелинковка и крошки

**Крошки** — `crumbs()` по цепочке `parent`, видимые = `BreadcrumbList`; подписи — `Pub.label`: статические («Главная», «Проекты», «Квартиры», «Планировки», «Шахматка»…), T03 «ЖК «{n}»», T05/T16 `FACET.crumb`, T07 «{short} {S}», T08 «Кв. {num}», T08t «Таунхаус № {num}», T09k «Корпус {k}», T18 — H1. Лот: Главная › Проекты › ЖК › Планировки › {планировка} › Кв. {num}.

| Откуда | Обязательные ссылки (`link-graph`) |
|---|---|
| шапка, меню, футер | из `published()`: T02, 5 × T03, T15, до 6 T16, T17, 7 × T18, T19, T24–T28, `/karta-sayta/` |
| T01 · T03 | 5 × T03, T15, ≥ 4 T16, T17, T24, T19, 3 последние T22 · подменю (T04, T06, T09–T14), «В продаже по типам» → T05 (нет — T04), 2–3 других T03 того же класса, T18 `semeynaya-ipoteka`, `rassrochka` |
| T04 · T05 | все T05, T05t, T06, T09/T10, 24 лота (СГ, СЛ — все) · T07 типа, соседние T05, T05 типа в других ЖК, T16 фасета, 24 лота |
| T06 · T07 · T08 | все T07 · T06, T05 типа, свободные лоты (> 24 — 24 + T09 корпуса), 4 похожих T07 · T07, T09 корпуса, T10, 8 похожих, T03, T14 |
| T09 · T10 | ячейки `free`/`reserved` → T08 (проданные — `<span>`), другие корпуса, T10, T03 · корпуса → T09/T09k (D29) |
| T15 · T16 | все T16, T04 каждого ЖК, 24 лота · 24 лота, T05 фасета по ЖК (нет — T04), соседние T16 |
| T17, T18 · T22, T23a | друг друга, `semeynaya-ipoteka` → `pod-semeynuyu-ipoteku`, T15 · ≥ 2 коммерческих (T03–T07, T15, T16, T18; `[money-links]`) |
| `/karta-sayta/` | все i из `published()`, кроме T21p; планировки — под ЖК; без лотов |

- **Глубина** от T01: T03 — 1; T05, T09 — 2; T07 и лот через шахматку — 3; лот через T05 → T07 — 4 (`[depth]`: ≤ 3, лот ≤ 4). Сирот нет (`[orphan]`).
- **Анкоры** — с объектом; запрещены целиком (`[link-text]`): Подробнее, Здесь, Тут, Далее, Читать, Читать далее, Узнать больше, Смотреть, Перейти, Ещё. Нет ссылок на 301, 404 и с `?`, нет внутреннего `nofollow`.

## §50.13 Текст и контент

**Объём** — слова видимого `<main>` без `nav`, `form`, `dialog`, `template`, крошек, шахматки и карточек. **Уникальность** — `uniqueness.mjs` «Сажени»: шинглы по 5 слов, `1 − |A∩B|/|A|` против страниц группы и родителя; шинглы ≥ 75 % группы или > ½ сайта не считаются.

| Шаблон | Слов | Рукописных | Уник. | Обязательно |
|---|---|---|---|---|
| T03 | 900–1500, не в `<details>` | ≥ 500 | ≥ 0,8 | «Факты о ЖК», «Квартиры в ЖК» по типам, 6–8 FAQ, документы |
| T05, T05t | 250–500 | ≥ 80 | ≥ 0,6 | сводка, планировки, 3–4 FAQ |
| T16, T16t | 400–700 | ≥ 150 | ≥ 0,6 | критерии отбора, сравнение ЖК |
| T07 | 120–250 | 0 (из данных) | ≥ 0,4 | экспликация, ≥ 3 особенности `Layout.features` |
| T22 · T23a | 250–600 · 1200–2500 | всё | — · ≥ 0,8 | источник у каждого числа; у статьи ≥ 2 коммерческих ссылки |

Ниже минимума у T03, T05, T16, T23a — `[words]`, выше максимума — предупреждение.

**Одна правда.** `zhkFacts(zhk)` (`lib/catalog/indexes.ts`, data) — 10 чисел `<dl>` «Факты о ЖК» (класс, этажность, квартир + ТХ, в продаже или «Старт продаж», цена от, ₽/м², потолки, ввод или «Сдан {date}», до МКАД, отделка); `lotStats(set)` = `{count, min, max, Smin, Smax, plans}`. Их читают страницы, мета, JSON-LD, фиды, `llms.txt`. Первый абзац под H2 «Квартиры в ЖК» — цифрами, без ипотеки (Алиса, 06 §7).

**FAQ ЖК** — 6 шаблонов на токенах (компонент complex, `lint-ads`), имя ЖК в каждом вопросе (`[question]`): «Когда сдача {Z}?» (по стадии), «Сколько стоят квартиры в {Z}?» (от–до на {asOf}, ₽/м², «одна цена при любом способе оплаты»), «Какая отделка в {Z}?», «Сколько ехать от {Z} до МКАД?» («оценка, не гарантия»), «Какие школы и детские сады рядом с {Z}?» (2–4 `Poi`), «Как купить квартиру в {Z}?» (способы без чисел + T18); до 2 своих — `faq` во frontmatter.

**Frontmatter** (просьба к content): `content/zhk/{slug}.md` — `updatedDate`, `lead` ≤ 320 знаков, `landings.{tip}` ≥ 80 слов, `faq?`, тело ≥ 500 слов блоками H2; `content/pages/kvartiry/{facet}.md` — `updatedDate`, `lead`, тело ≥ 150 слов; `news`/`guides` — `slug`, `date`, `updatedDate`, `title` ≤ 60, `h1?`, `description` 107–147, `projectIds`, `cover`, `money[]` (у гайда ≥ 2), `sources[]`. Числа легенды — токены (08 §9.2).

**Контент-план MVP** (D67). Даты от `anchor` (сдвигает `legend.ts`), ≤ `asOf`, без противоречий данным.

| # | Слаг · дата | Title | Ссылки |
|---|---|---|---|
| Н1 | `razreshenie-na-stroitelstvo-vysokiy-lug` · 02.10 | Получено разрешение на строительство «Высокого луга» | T03, T14 `vl` |
| Н2 | `gotovye-kvartiry-sosnovaya-gryada-starye-lipy` · 20.10 | В продаже готовые квартиры в «Сосновой гряде» и «Старых липах» | T16 `gotovye`, T03 `sg`, `sl` |
| Н3, Н4 | `hod-stroitelstva-{tihiy-zaton,olhovyy-yar}-oktyabr-2026` · 28.10 | Ход строительства «Тихого затона» / «Ольхового яра»: октябрь 2026 | T11, T04 ЖК |
| Н5 | `start-prodazh-vysokiy-lug` · 30.10 | Старт продаж «Высокого луга» — 14 ноября | T03, T06 `vl`, T20 `vl-pervye-20` |
| Н6 | `skidka-na-kvartiry-s-terrasoy-tihiy-zaton` · 01.11 | Скидка на квартиры с террасой в «Тихом затоне» | T20 `tz-terrasy-5`, T05 `s-terrasoy` |
| Г1 | `semeynaya-ipoteka-s-1-oktyabrya-2026` | Семейная ипотека с 1 октября 2026 года: что изменилось | T18, T16 `pod-semeynuyu-ipoteku` |
| Г2 | `eskrou-schet-kak-zashchishcheny-dengi` | Эскроу-счёт: как защищены деньги покупателя новостройки | T18 `eskrou`, T03 `tz`, `oy` |
| Г4 | `klassy-zhilya-komfort-biznes-premium-elitnyy` | Классы жилья: комфорт, бизнес, премиум, элитный | T02, 5 × T03 |

Ставки в Г1 — только в `[data-ad="mortgage"]` (70-legal); «элитный» в Г4 — термин, не о наших ЖК (исключение `article[data-kind="guide"]` решает 70-legal). **P1:** гайды № 3 «Терраса зимой», № 11 «Пентхаус», № 13 «Евро-2» (06 §10); ежемесячно — страница месяца стройки (≥ 150 рукописных слов, ≥ 6 фото, `[hod-min]`, `Article` + `VideoObject`) и 1–2 новости; «₽/м² по корпусам за 6 месяцев» из `priceHistory` на T03.

## §50.14 SEO-гейты

`npm run verify` (qa) собирает `dist-audit` (`open`, `LEGEND_EPOCH=2026-11-01`) и `dist-closed` (общий кеш картинок), поднимает их через `scripts/qa/h2.mjs` (заголовки прода) и гоняет скрипты. Ошибка — exit 1 и строка `[код] url: суть` в `dist-report/verify.{json,md}`. `seo-assert.mjs` переносим из «Сажени» со всеми правилами; ниже — дополнения. (обе) — на обеих сборках, иначе на `dist-audit`.

| Код | Проверка | Скрипт |
|---|---|---|
| `[h1]` `[len]` `[desc-all]` | один H1; title ≤ 60; description 120–160 на каждой 200, «Демо-проект.» первым (обе) | seo-assert |
| `[intent-kw]` `[morph]` `[year]` `[nbsp]` | §50.8; в мете, JSON-LD, фидах нет U+00A0, U+2011, `&nbsp;` | seo-assert |
| `[repeat]` `[question]` `[words]` `[text]` | уникальность title, description, H1 (i + c) и Question.name; объём и уникальность текста §50.13 | uniqueness |
| `[canonical]` `[canonical-target]` `[404]` `[og]` | §50.7; цель canonical — 200, self, не источник 301; 404 — статус 404 без canonical и `og:url`; `og:image` есть, 1200×630, ≤ 120 КБ | seo-assert |
| `[mode]` `[robots]` `[clean-param-sync]` `[llms]` `[asset-noindex]` `[favicon]` | матрица §50.6, robots и `llms.txt` по режиму, Clean-param = `cleanParam()`, заголовки по `FILES`, фавиконы 200 (обе) | seo-assert, vitest |
| `[route-contract]` | HTML, файлы и внутренние `<a href>` матчатся на `ROUTES`/`FILES` без P1; меню, футер, карта, sitemap ⊆ `published()` | seo-assert |
| `[param-href]` `[link-text]` `[orphan]` `[depth]` `[money-links]` | §50.2, §50.12 | link-graph |
| `[url-lock]` `[redirect-chain]` | §50.5; через h2.mjs: без слэша → один 301, регистр → 404, источник 301 → цель 200 одним шагом, несуществующий → 404, `/zhk/index.html` → 200 с canonical на `/zhk/` | seo-assert |
| `[sitemap]` `[lastmod]` `[imgloc]` · `[jsonld-id]` `[schema-req]` `[schema-ban]` `[jsonld-visible]` | §50.11 · §50.9 | seo-assert |
| `[price-sync]` `[count-sync]` | «от X млн ₽», `data-price`, `lowPrice`, YML `price from`, min YRL — из одного `lotStats().min`; «N в продаже» = `offerCount` = Число объявлений = офферов YRL; один `asOf`; `rooms` = `numberOfRooms` = YRL `rooms`; `building-state` = статусу очереди | seo-assert, feeds-assert |
| `[facet-min]` `[facet-text]` | §50.4 на данных сборки: ни одна прошедшая не пропущена, текст есть | seo-assert |
| `[ad-meta]` | регулярка `lint-ads` (08 §2.11) и `\d\s?%` в title, description, `og:*`, JSON-LD, `llms.txt`, фидах (кроме `price`) | seo-assert |
| `--profile=yml\|realty\|direct` | well-formed, namespace, обязательные теги и словари, план первым, офферов = свободных `sale`/`built`, `url` и картинки есть в `dist`; YML — уникальные `url`, ≤ 10 `picture`, без повтора ссылок в сете, у ЖК ≥ 4; вне `prod` без координат; ID из нулей — только при `site.demo` | feeds-assert |

**Vitest:** `routes.test.ts` — `url.*` → путь своего T; фикстура ≥ 60 URL (1–3 на строку SPEC §4.1: `k2-145`, `t3-12`, `2e-44m`, `sdacha-2027`, `shahmatka/k4/`) матчится, негативы (`…/kvartiry/5-komnatnye/`, `/kvartiry/u-lesa/`, `…/shahmatka/k1/`, `/sposoby-pokupki/`) и P1 — нет; `planSlug` уникален в ЖК. `query.test.ts` — идемпотентность `normalize`, умолчания и пресет выкинуты, Clean-param 182 и 165. `seo.test.ts` — `fitTitle` (5 ЖК × шаблоны × 3 режима) ≤ 60 с ключом, `fitDesc` 120–160 на фикстурах 02 §4.1, `botMeta` = §50.6, `ogImage` на каждый T. `landings.test.ts` — снапшот посадочных на epoch. `schema.test.ts` — `@id`, обязательные поля, запреты. `feeds.test.ts` — снапшоты офферов (ДДУ, ДКП, ТХ) обоих профилей и строк YML.

## §50.15 MVP · P1 · P2

- **MVP:** код §50.1–§50.3; посадочные §50.4; lock, `lifecycle.json`, `[url-lock]`, редиректы; режимы §50.6; `Head`, OG; мета всех шаблонов; JSON-LD; 3 фида без отправки; sitemap, robots.txt, `llms.txt`; перелинковка, `/karta-sayta/`; тексты §50.13 (5 ЖК, ≈ 16 T05, ≈ 10 T16, 6 новостей, 3 гайда); гейты §50.14, кроме `[hod-min]`.
- **P1:** `/novostroyki/*`, `/kak-kupit/{materinskiy-kapital,it-ipoteka,voennaya-ipoteka}/`, месяцы стройки + `VideoObject`, коммерция, паркинг и кладовые ЖК; `seo-lifecycle.mjs`; `LOT_INDEXING`; IndexNow в `prod` (diff: цена ± ≥ 1 %, статус, «N в продаже», текст; ≤ 1 раза в сутки на URL); отправка фидов; 3 гайда; история цен; Вебмастер и GSC.
- **P2:** ЦИАН, Авито, Домклик; `campaign-feed`; план с отметкой этажа в фидах.

## §50.16 Критерии готовности модуля

1. Код §50.1–§50.9 написан, vitest §50.14 зелёный; пути — только `url.*` (grep `/zhk/` вне `routes.ts` и тестов пуст); все потребители читают `published()`.
2. На `dist-audit` и `dist-closed` все коды §50.14 и `feeds-assert` трёх профилей — 0 ошибок.
3. LH SEO = 100 на шаблонах SPEC §6.1 в `open` и на T01, T03, T08 в `closed`; итог спайка `is-crawlable` — в журнале SPEC.
4. Посадочные = снапшот `landings.test.ts`, объём ≈ SPEC §5.
5. Тексты §50.13 проходят `[words]`, `uniqueness`, `lint-ads`, `lint-content`.
6. `published-urls.lock` сгенерирован в конце интеграции и закоммичен.
7. Деплой и смена `INDEXING_MODE` — только после «ок» Антона.

## §50.17 Вопросы к ядру

1. **Анти-дубль посадочных.** У ОЯ и СГ отделка в цене у всех лотов: `/zhk/olhovyy-yar/kvartiry/s-otdelkoy/` = копия T04. Предлагаю дописать к T05 и T16 в SPEC §4.1 «доля от родителя ≤ 0,8». Модуль применяет `maxParentShare = 0.8`; не примете — ставим `1`.
2. **ИНН в `closed`.** D32 «без ИНН» расходится с §2.1, §6.5, §8.9 (ИНН из нулей виден в демо). Модуль читает D32 как «нет `taxID`/ИНН в разметке и фидах», видимые реквизиты — по 70-legal. Прошу уточнить D32.
3. **Эпоха и URL.** При `LEGEND_EPOCH` = дата сборки годы `sdacha-{yyyy}` раз в год сдвигаются (D7) — `[url-lock]` упадёт на деплое. Модуль гоняет его на прибитой эпохе 2026-11-01; в `closed` безопасно. Для `open` нужно решение: так или `sdacha-*` не писать в lock.
4. **`lastmod`.** SPEC §6.4 «хеш данных без `asOf`» — хеш не дата. Модуль берёт максимум дат источников (§50.11), хеш — только для IndexNow (P1).
5. **`vladeltsam`.** По транслиту `ц → c` (`informaciya`, `akcii`) — `vladelcam`. Предлагаю переименовать до `contracts-v1` (после lock это 301); пока держим литерал ядра.
6. **Canonical на n.** SPEC §4.1 (T29) и 06 §3.0 — без canonical, SPEC §6.4 — на всех. Модуль ставит self-canonical на n, кроме 404 (LH не мешает). Прошу подтвердить.
