// Маршруты и файлы сайта (SPEC §4, §7.3 Б, 50 §50.1). Единственный источник для страниц, меню, футера, /karta-sayta/,
// sitemap, robots, Clean-param и заголовков хостинга. Без импорта данных и алиасов: модуль читают голый Node
// (hosting.config.mjs, scripts/**) и тесты. URL руками не собираем — только `url.*`.

export const TIP = [
  'studii',
  '1-komnatnye',
  '2-komnatnye',
  '3-komnatnye',
  '4-komnatnye',
  'penthausy',
  's-terrasoy',
  's-otdelkoy',
  's-patio',
  'dvuhurovnevye',
] as const; // комнаты — roomsLegal (D21)
export const KV_FACET = [...TIP, 'gotovye', 'sdacha-{yyyy}', 'pod-semeynuyu-ipoteku', 's-vysokimi-potolkami'] as const;
export const WAYS = ['ipoteka', 'semeynaya-ipoteka', 'rassrochka', 'trade-in', 'eskrou', 'bronirovanie', 'distancionno'] as const;
export const COMPANY = [
  'o-kompanii',
  'o-proekte',
  'dokumenty',
  'kontakty',
  'zapis-na-prosmotr',
  'partneram',
  'vladelcam',
  'faq',
  'karta-sayta',
] as const;
export const LEGAL = ['politika', 'soglasie-pd', 'soglasie-reklama', 'cookies', 'dostupnost'] as const;
export const SERVICE = ['izbrannoe', 'sravnenie', 'spasibo'] as const;
export const SM = ['pages', 'zhk', 'planirovki', 'podborki', 'media'] as const; // группы; MVP — один /sitemap.xml (D60)
/** P1 (§4.2): держат URL-пространство, в MVP не собираются */
export const P1_WAYS = ['materinskiy-kapital', 'it-ipoteka', 'voennaya-ipoteka'] as const;
export const NOVOSTROYKI = ['zapad', 'u-vody', 'u-lesa', 'maloetazhnye'] as const;

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PLAN_RE = /^(studiya|[1-5]k|[2-6]e|penthaus|taunhaus|dom-na-kryshe|siti-villa)-\d{2,3}m(?:-[2-9])?$/; // D20
export const PARAM = {
  korpus: '\\d{1,2}',
  blok: '\\d{1,2}',
  nomer: '\\d{1,4}',
  k2: '[2-9]|1\\d',
  n: '[2-9]|[1-9]\\d+',
  month: '20\\d{2}-(?:0[1-9]|1[0-2])',
} as const;

export type Tip = (typeof TIP)[number];
export type Way = (typeof WAYS)[number];
export type CompanyPage = (typeof COMPANY)[number];
export type LegalDoc = (typeof LEGAL)[number];
export type ServicePage = (typeof SERVICE)[number];
export type Sitemap = (typeof SM)[number];
export type Ix = 'i' | 'c' | 'n'; // §4: индексируется · canonical на другую · noindex, follow
export type Gate =
  'zhk' | 'zhk-sale' | 'landing' | 'plan' | 'lot' | 'chess' | 'chess-k' | 'not-concept' | 'hod' | 'gallery' | 'offer' | 'news-page';

export interface Route {
  t: string;
  p: string;
  ix: Ix;
  sm?: Sitemap;
  gate?: Gate;
  parent?: string;
  prio?: 'P1';
}

/** Значения параметров-списков: `{yyyy}` в слаге — год 20xx */
const alt = (list: readonly string[]) =>
  list.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{yyyy\\}', '20\\d{2}')).join('|');
const LISTS: Record<string, readonly string[]> = { COMPANY, SERVICE, P1_WAYS, NOVOSTROYKI };
/** Регулярка значения параметра по имени. Верхний уровень модуля — с @__PURE__: клиентский чанк, которому нужен
 *  только lotPath() или списки, не тянет таблицу, regexp и compile (§7.3 Ж, ревью core r1 perf) */
const PARAM_RE: Record<string, string> = /* @__PURE__ */ (() => ({
  ...PARAM,
  zhk: SLUG_RE.source.slice(1, -1),
  slug: SLUG_RE.source.slice(1, -1),
  plan: PLAN_RE.source.slice(1, -1),
  tip: alt(TIP),
  facet: alt(KV_FACET),
  way: alt(WAYS),
  doc: alt(LEGAL),
}))();

/** Строки таблицы: `T p ix sm gate parent`, «-» — нет значения */
function rows(src: string): Route[] {
  return src
    .trim()
    .split('\n')
    .map((line) => {
      const [t, p, ix, sm, gate, parent] = line
        .trim()
        .split(/\s+/)
        .map((v) => (v === '-' ? undefined : v));
      if (!t || !p || !ix) throw new Error(`routes: строка «${line}»`);
      return { t, p, ix: ix as Ix, sm: sm as Sitemap | undefined, gate: gate as Gate | undefined, parent };
    });
}

const P1_PATHS = [
  '/zhk/:zhk/hod-stroitelstva/:month/',
  '/zhk/:zhk/kommercheskie-pomeshcheniya/',
  '/zhk/:zhk/kommercheskie-pomeshcheniya/k:korpus-p:nomer/',
  '/zhk/:zhk/parking/',
  '/zhk/:zhk/kladovye/',
  '/kak-kupit/:w(P1_WAYS)/',
  '/novostroyki/:s(NOVOSTROYKI)/',
  '/vakansii/',
  '/pravovaya-informaciya/:doc/redakciya-:n/',
];

// порядок важен: match() берёт первое совпадение
export const ROUTES: readonly Route[] = /* @__PURE__ */ (() => [
  ...rows(`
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
T29e /404.html n - - -`),
  ...P1_PATHS.map((p): Route => ({ t: 'P1', p, ix: 'i', prio: 'P1' })),
])();

/** Файлы и их заголовки (D92, 60 §60.11). ix: a — X-Robots-Tag: noindex всегда · o — только в closed · f — без заголовка */
export type FileIx = 'a' | 'o' | 'f';
/** `swr` — сутки + stale-while-revalidate неделя (D139 п. 12: файлы планов /plans/*.svg) */
export type CacheKind = 'imm' | 'day' | 'swr' | 'hour';
export type IndexingMode = 'closed' | 'open' | 'prod';
export interface FileRule {
  p: string; // глоб Firebase (picomatch, extglob)
  ix: FileIx;
  cache?: CacheKind;
  type?: string;
  modes?: readonly IndexingMode[];
}
export const FILES: readonly FileRule[] = [
  { p: '/robots.txt', ix: 'f', cache: 'hour' },
  { p: '/sitemap.xml', ix: 'f', cache: 'hour', modes: ['open', 'prod'] },
  { p: '/llms.txt', ix: 'f', cache: 'hour', type: 'text/plain; charset=utf-8', modes: ['open', 'prod'] },
  { p: '/feeds/*.xml', ix: 'a', cache: 'hour', type: 'application/xml; charset=utf-8' },
  { p: '/files/**', ix: 'a', cache: 'day' },
  { p: '/og/*.jpg', ix: 'a', cache: 'day' },
  { p: '/_astro/catalog.*.json', ix: 'a' },
  { p: '/plans/**', ix: 'o', cache: 'swr' },
  { p: '/video/*.mp4', ix: 'o', cache: 'imm' },
  { p: '/_astro/**/*.@(jpg|jpeg|png|avif|svg)', ix: 'o' },
  { p: '/_astro/**', ix: 'f', cache: 'imm' },
  { p: '/fonts/**', ix: 'f', cache: 'imm' },
  { p: '/@(favicon*|apple-touch-icon*|icon-*|site.webmanifest)', ix: 'f', cache: 'day' },
];

// ── Сопоставление пути с маршрутом ──

interface Compiled {
  route: Route;
  re: RegExp;
  keys: string[];
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `/zhk/:zhk/kvartira/k:korpus-:nomer/` → RegExp с именованными группами; `:s(COMPANY)` — значение из списка */
export function compile(pattern: string): { re: RegExp; keys: string[] } {
  const keys: string[] = [];
  let src = '';
  let rest = pattern;
  const token = /:([a-z][a-z0-9]*)(?:\(([A-Z0-9_]+)\))?/;
  for (let m = token.exec(rest); m; m = token.exec(rest)) {
    src += escape(rest.slice(0, m.index));
    const [whole, name, list] = m;
    const body = list ? alt(LISTS[list] ?? []) : PARAM_RE[name];
    if (!body) throw new Error(`routes: нет регулярки для «:${name}» в ${pattern}`);
    keys.push(name);
    src += `(?<${name}>${body})`;
    rest = rest.slice(m.index + whole.length);
  }
  return { re: new RegExp(`^${src}${escape(rest)}$`), keys };
}

let compiled: Compiled[] | undefined;
const table = () => (compiled ??= ROUTES.map((route) => ({ route, ...compile(route.p) })));

/** Маршрут пути (без query и hash). P1 — только с `withP1` */
export function match(path: string, o: { withP1?: boolean } = {}): { route: Route; params: Record<string, string> } | null {
  const clean = path.split(/[?#]/)[0] ?? '';
  for (const c of table()) {
    if (c.route.prio === 'P1' && !o.withP1) continue;
    const m = c.re.exec(clean);
    if (m) return { route: c.route, params: { ...m.groups } };
  }
  return null;
}

/** Маршрут по номеру шаблона (первая строка с этим `t`) */
export function route(t: string): Route {
  const r = ROUTES.find((x) => x.t === t);
  if (!r) throw new Error(`routes: нет шаблона ${t}`);
  return r;
}

/** Подстановка параметров в паттерн с проверкой результата тем же маршрутом */
export function build(pattern: string, params: Record<string, string | number> = {}): string {
  const out = pattern.replace(/:([a-z][a-z0-9]*)(?:\([A-Z0-9_]+\))?/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined || v === '') throw new Error(`routes: нет параметра «${name}» для ${pattern}`);
    return String(v);
  });
  if (!compile(pattern).re.test(out)) throw new Error(`routes: «${out}» не подходит к ${pattern}`);
  return out;
}

// ── Конструкторы URL ──

/** Ссылка на ЖК: слаг (`tihiy-zaton`) */
export interface ZhkRef {
  slug: string;
}
/** Лот: `zhk` — слаг ЖК, у ТХ `korpus` — номер блока */
export interface LotRef {
  zhk: string;
  kind: 'apartment' | 'townhouse';
  korpus: number;
  number: number;
}
/** Планировка ЖК: `zhk` — слаг ЖК, `slug` — слаг планировки (D20) */
export interface PlanRef {
  zhk: string;
  slug: string;
}

/** URL лота T08 / T08t (клиентские чанки выдачи — lotSlots() data, LotCard — импортируют только его) */
export const lotPath = (l: LotRef): string =>
  l.kind === 'townhouse' ? `/zhk/${l.zhk}/taunhaus/t${l.korpus}-${l.number}/` : `/zhk/${l.zhk}/kvartira/k${l.korpus}-${l.number}/`;

const zp = (zhk: ZhkRef, rest = '') => `/zhk/${zhk.slug}/${rest}`;

/**
 * Конструкторы URL — шаблонными строками, без ROUTES, compile() и build(): объект `url` в клиентском чанке ≈ 0,4 КБ br
 * вместо 2,1 (ревью r2, perf п. 4). Равенство с build(route(T).p, …) и match() → T по каждому конструктору и всем
 * значениям словарей — routes.test.ts; параметры проверяют типы (Tip, Way, CompanyPage, LegalDoc, ServicePage).
 */
export const url = {
  home: () => '/',
  zhkList: () => '/zhk/',
  zhk: (zhk: ZhkRef) => zp(zhk),
  catalog: (zhk: ZhkRef) => zp(zhk, 'kvartiry/'),
  tip: (zhk: ZhkRef, tip: Tip) => zp(zhk, `kvartiry/${tip}/`),
  townhouses: (zhk: ZhkRef) => zp(zhk, 'taunhausy/'),
  plans: (zhk: ZhkRef) => zp(zhk, 'planirovki/'),
  plan: (fp: PlanRef) => `/zhk/${fp.zhk}/planirovki/${fp.slug}/`,
  lot: lotPath,
  chess: (zhk: ZhkRef, k = 1) => zp(zhk, k === 1 ? 'shahmatka/' : `shahmatka/k${k}/`),
  genplan: (zhk: ZhkRef) => zp(zhk, 'genplan/'),
  hod: (zhk: ZhkRef) => zp(zhk, 'hod-stroitelstva/'),
  location: (zhk: ZhkRef) => zp(zhk, 'lokaciya/'),
  gallery: (zhk: ZhkRef) => zp(zhk, 'galereya/'),
  docs: (zhk: ZhkRef) => zp(zhk, 'dokumenty/'),
  kvartiry: () => '/kvartiry/',
  facet: (facet: string) => (facet === 'taunhausy' ? '/taunhausy/' : `/kvartiry/${facet}/`),
  kakKupit: () => '/kak-kupit/',
  way: (way: Way) => `/kak-kupit/${way}/`,
  akcii: () => '/akcii/',
  offer: (slug: string) => `/akcii/${slug}/`,
  news: (n = 1) => (n === 1 ? '/novosti/' : `/novosti/stranica-${n}/`),
  newsItem: (slug: string) => `/novosti/${slug}/`,
  journal: () => '/zhurnal/',
  article: (slug: string) => `/zhurnal/${slug}/`,
  hodHub: () => '/hod-stroitelstva/',
  commercial: () => '/kommercheskaya-nedvizhimost/',
  parking: () => '/parking-i-kladovye/',
  company: (s: CompanyPage) => `/${s}/`,
  legal: () => '/pravovaya-informaciya/',
  legalDoc: (doc: LegalDoc) => `/pravovaya-informaciya/${doc}/`,
  service: (s: ServicePage) => `/${s}/`,
} as const;
