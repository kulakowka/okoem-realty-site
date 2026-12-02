// Реестр опубликованного (D79, 50 §50.3; порт lib/published «Сажени» 🔧): один список для getStaticPaths, sitemap,
// /karta-sayta/, меню, футера, llms.txt, templates.json и гейтов. Публикацию решают гейты маршрута на asOf, а не
// наличие файла страницы: `[route-contract]` сверяет dist с этим списком. Источники — lib/catalog через адаптер
// каркаса (ЖК, очереди, гейты, планировки, лоты, корпуса, акции), seo/landings.json (T05, T05t, T16),
// content collections (T21p, T22, T23a), seo/lifecycle.json (below — в 200, источники 301 — вне), lock URL (D23).
// Контекст страницы для meta() и graph() (D120) — pageCtx(): проекции data по подписи Pub.
// Голый Node (скрипты гейтов): относительные импорты с .ts, без алиасов.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { GALLERY_MIN, ZHK, galleryCount, zhkById } from '../components/layout/chrome-data.ts';
import { DATA_DIR, getCatalog, type Unit } from './catalog/load.ts';
import { LANDING_RULES, commercial, lotStats, lotView, lotsOf, planView, plansOf, publishedOffers, zhkFacts } from './catalog/indexes.ts';
import {
  GuideItem,
  NewsItem,
  type LotStats,
  type LotView,
  type PlanView,
  type ProjectId,
  type Promo,
  type ZhkFacts,
  type ZhkView,
} from '../types/catalog.ts';
import {
  COMPANY,
  KV_FACET,
  LEGAL,
  SERVICE,
  WAYS,
  match,
  route,
  url,
  type CompanyPage,
  type Ix,
  type LegalDoc,
  type ServicePage,
  type Sitemap,
  type Tip,
  type Way,
} from './routes.ts';
import { facetForms, isTip, typeForms } from './morph.ts';
import { area } from './format.ts';
import { expand, legend } from './legend.ts';

/** Подпись страницы в реестре: id сущностей, по которым pageCtx() достаёт проекции */
export interface PubCtx {
  zhk?: ProjectId;
  facet?: string;
  plan?: string;
  lot?: string;
  korpus?: number;
  offer?: string;
  news?: string;
  article?: string;
  n?: number;
}
export interface Pub {
  path: string;
  t: string;
  ix: Ix;
  sm?: Sitemap;
  /** Путь canonical: у i и n — свой, у c — планировка или её 301-цель */
  canonical: string;
  /** Подпись в меню, крошках и /karta-sayta/ */
  label: string;
  parent?: string;
  /** Максимум дат источников страницы (D93), ≤ эпохи; нет источника — нет lastmod */
  lastmod?: string;
  /** Ниже порога (seo/lifecycle.json below): 200 с плашкой, вне sitemap (50 §50.5) */
  below?: string;
  ctx: PubCtx;
}

export const LABELS = {
  T01: 'Главная',
  T02: 'Жилые комплексы',
  T15: 'Квартиры',
  T17: 'Как купить',
  T19: 'Акции',
  T21: 'Новости',
  T23: 'Журнал',
  T24: 'Ход строительства',
  T25: 'Коммерческая недвижимость',
  T26: 'Паркинг и кладовые',
  T28: 'Правовая информация',
} as const;
export const COMPANY_LABELS: Record<CompanyPage, string> = {
  'o-kompanii': 'О компании',
  'o-proekte': 'О проекте',
  dokumenty: 'Документы',
  kontakty: 'Контакты',
  'zapis-na-prosmotr': 'Запись на показ',
  partneram: 'Агентам и брокерам',
  vladelcam: 'Владельцам',
  faq: 'Вопросы и ответы',
  'karta-sayta': 'Карта сайта',
};
export const WAY_LABELS: Record<Way, string> = {
  ipoteka: 'Ипотека',
  'semeynaya-ipoteka': 'Семейная ипотека',
  rassrochka: 'Рассрочка',
  'trade-in': 'Обмен квартиры (трейд-ин)',
  eskrou: 'Эскроу',
  bronirovanie: 'Бронирование',
  distancionno: 'Купить дистанционно',
};
export const LEGAL_LABELS: Record<LegalDoc, string> = {
  politika: 'Политика обработки персональных данных',
  'soglasie-pd': 'Согласие на обработку персональных данных',
  'soglasie-reklama': 'Согласие на получение рекламы',
  cookies: 'Файлы cookie',
  dostupnost: 'Доступность',
};
export const SERVICE_LABELS: Record<ServicePage, string> = { izbrannoe: 'Избранное', sravnenie: 'Сравнение', spasibo: 'Заявка принята' };
/** Подборки T05, T05t, T16: подписи меню и /karta-sayta/ (H1 и крошки — morph.ts FACET, 50 §50.8) */
export const FACET_LABELS: Record<string, string> = {
  studii: 'Студии',
  '1-komnatnye': '1-комнатные квартиры',
  '2-komnatnye': '2-комнатные квартиры',
  '3-komnatnye': '3-комнатные квартиры',
  '4-komnatnye': '4-комнатные квартиры',
  penthausy: 'Пентхаусы',
  's-terrasoy': 'Квартиры с террасой',
  's-otdelkoy': 'Квартиры с отделкой',
  's-patio': 'Квартиры с патио',
  dvuhurovnevye: 'Двухуровневые квартиры',
  gotovye: 'Готовые квартиры',
  'pod-semeynuyu-ipoteku': 'Квартиры под семейную ипотеку',
  's-vysokimi-potolkami': 'Квартиры с высокими потолками',
  taunhausy: 'Таунхаусы',
};
export const facetLabel = (facet: string) =>
  FACET_LABELS[facet] ?? (/^sdacha-(\d{4})$/.exec(facet) ? `Сдача в ${facet.slice(7)} году` : facet);
/** Порядок подборок — KV_FACET (TIP → готовые → сдача → семейная → потолки), затем таунхаусы; не по алфавиту пути */
const FACET_ORDER = [...KV_FACET, 'taunhausy'] as readonly string[];
export const facetRank = (facet = ''): number => {
  const i = FACET_ORDER.indexOf(/^sdacha-\d{4}$/.test(facet) ? 'sdacha-{yyyy}' : facet);
  return i < 0 ? FACET_ORDER.length : i;
};
/** Сортировка подборок по facetRank, внутри — по пути (sdacha-2027 раньше sdacha-2028) */
export const byFacet = (a: Pick<Pub, 'path' | 'ctx'>, b: Pick<Pub, 'path' | 'ctx'>) =>
  facetRank(a.ctx.facet) - facetRank(b.ctx.facet) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** Разделы ЖК: подписи подменю (20 §20.2.5) */
export const ZHK_SECTION_LABELS = {
  T03: 'Обзор',
  T04: 'Квартиры',
  T06: 'Планировки',
  T09: 'Шахматка',
  T10: 'Генплан',
  T11: 'Стройка',
  T12: 'Локация',
  T13: 'Галерея',
  T14: 'Документы',
} as const;

/** Новостей на странице ленты T21 (§4.1: пагинация при > 12) */
export const NEWS_PAGE = 12;

function pub(t: string, path: string, label: string, ctx: PubCtx = {}, parent?: string): Pub {
  const r = route(t);
  return { path, t, ix: r.ix, sm: r.sm, canonical: path, label, parent: parent ?? r.parent, ctx };
}

// ── Файлы site/seo/ и src/content/ ──
// Путь — от import.meta.url; в бандле Astro (там он указывает на чанк) — от cwd site/, как lib/catalog/load.ts
const SITE_DIR = (() => {
  const here = fileURLToPath(new URL('../../', import.meta.url));
  return existsSync(join(here, 'seo', 'lifecycle.json')) ? here : (process.env.OKOEM_SITE_DIR ?? process.cwd());
})();
const SEO_DIR = join(SITE_DIR, 'seo');
const CONTENT_DIR = join(DATA_DIR, '..', 'content');
const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

/** Посадочные D94 на эталонной эпохе — seo/landings.json (data, D108) */
interface LandingRow {
  path: string;
  t: 'T05' | 'T05t' | 'T16';
  zhk?: ProjectId;
  facet: string;
}
export const landingRows = (): LandingRow[] => readJson<{ pages: LandingRow[] }>(join(SEO_DIR, 'landings.json')).pages;
/**
 * Лоты строки landings.json на эпохе сборки — гейт landing на asOf (50 §50.3): строка без лотов не публикуется
 * (sdacha-{год}, ушедшая с эпохой; 301 — re-anchor). Одно правило для T05, T05t и T16
 */
/**
 * Порог D94 строки по числу лотов (D136): T05, T05t — tipMin; T16 — facetMin, датированные (gotovye, sdacha-*) — dateMin.
 * На эпохе сборки строка с лотами меньше порога (и без лотов) не публикуется — как гейт landing data на эпохе lock
 */
export const landingMin = (r: Pick<LandingRow, 't' | 'facet'>) =>
  r.t !== 'T16'
    ? LANDING_RULES.tipMin
    : r.facet === 'gotovye' || r.facet.startsWith('sdacha-')
      ? LANDING_RULES.dateMin
      : LANDING_RULES.facetMin;
export const landingLots = (r: Pick<LandingRow, 't' | 'zhk' | 'facet'>) =>
  r.t === 'T16'
    ? lotsOf({ facet: r.facet })
    : r.t === 'T05t'
      ? lotsOf({ projectId: r.zhk, kind: 'townhouse' })
      : lotsOf({ projectId: r.zhk, tip: r.facet as Tip });

/** seo/lifecycle.json (§7.3 А7, 50 §50.5): below — 200 с плашкой, redirects — 301 сразу на итоговую цель */
export interface Lifecycle {
  v: 1;
  below: { path: string; since: string }[];
  redirects: { from: string; to: string; since: string; why: string }[];
}
export const lifecycle = (): Lifecycle => readJson<Lifecycle>(join(SEO_DIR, 'lifecycle.json'));

/** seo/published-urls.lock (qa-gates пишет на прибитой эпохе, D79): `путь<TAB>первая публикация` */
let lockCache: Map<string, string> | undefined;
/** Первая публикация пути по lock (YRL creation-date, D93); нет lock или пути — undefined */
export const firstSeen = (path: string): string | undefined => (lockCache ??= lockedUrls()).get(path) || undefined;
/** Строки lock → путь → дата: `#` — комментарий, пустые — пропуск */
export function parseLock(text: string): Map<string, string> {
  const rows = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('\t') as [string, string?]);
  return new Map(rows.map(([p, d]) => [p, d ?? '']));
}
export function lockedUrls(): Map<string, string> {
  const file = join(SEO_DIR, 'published-urls.lock');
  return existsSync(file) ? parseLock(readFileSync(file, 'utf8')) : new Map();
}

/** Frontmatter .md коллекции content (zod-схема data, даты — со сдвигом легенды) */
function frontmatter<T>(dir: string, schema: { parse(v: unknown): T }): T[] {
  const abs = join(CONTENT_DIR, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const m = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(abs, f), 'utf8'));
      if (!m?.[1]) throw new Error(`[published] нет frontmatter в content/${dir}/${f}`);
      return schema.parse(parseYaml(m[1]));
    });
}
let newsCache: NewsItem[] | undefined;
let guidesCache: GuideItem[] | undefined;
/** Новости (T22) — свежие первыми; дата ≤ asOf (контент-план D67) */
export const newsItems = (): readonly NewsItem[] =>
  (newsCache ??= frontmatter('news', NewsItem).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug < b.slug ? -1 : 1)));
/** Статьи журнала (T23a) */
export const guideItems = (): readonly GuideItem[] => (guidesCache ??= frontmatter('guides', GuideItem));

// ── lastmod (D93): максимум дат источников, будущие — до эпохи, без даты сборки и asOf ──

const maxDate = (dates: readonly (string | null | undefined)[], cap: string): string | undefined => {
  const xs = dates.filter((d): d is string => !!d).map((d) => (d.slice(0, 10) > cap ? cap : d.slice(0, 10)));
  return xs.length ? xs.reduce((a, b) => (b > a ? b : a)) : undefined;
};
/**
 * `updatedDate` текста content (frontmatter .md, дата от ANCHOR — со сдвигом легенды); нет файла или поля — undefined.
 * Пути — как в правиле 50 §50.11 и его копии у гейта `[lastmod]` (qa-gates): `zhk/{slug}.md`, `pages/kvartiry/*.md`, `pages/{путь}.md`
 */
export function textDate(rel: string, dir = CONTENT_DIR): string | undefined {
  const file = join(dir, rel);
  if (!existsSync(file)) return undefined;
  const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
  const v = /^updatedDate:\s*['"]?(\d{4}-\d{2}-\d{2})/m.exec(fm)?.[1];
  return v ? legend().d(v) : undefined;
}
/** Текст страницы «прочих» шаблонов: `pages/{путь}.md`, главная — `pages/index.md` */
export const pageText = (path: string) => `pages/${path.split('/').filter(Boolean).join('/') || 'index'}.md`;
/** Шаблоны со своим правилом lastmod (50 §50.11); у прочих — только updatedDate текста */
const OWN_LASTMOD = new Set([
  'T03',
  'T04',
  'T05',
  'T05t',
  'T07',
  'T08',
  'T08t',
  'T11',
  'T15',
  'T16',
  'T18',
  'T19',
  'T20',
  'T22',
  'T23a',
  'T24',
]);
/** Даты источников страниц ЖК: лоты, стройка, документы, текст ЖК */
function zhkDates(z: ZhkView): (string | undefined)[] {
  const cat = getCatalog();
  const p = cat.projects.find((x) => x.id === z.id);
  return [
    ...lotsOf({ projectId: z.id, scope: 'pages' }).map((u) => u.updatedAt),
    ...(p?.construction.map((c) => c.date) ?? []),
    ...cat.documents.filter((d) => d.projectId === z.id).map((d) => d.date),
    textDate(`zhk/${z.slug}.md`),
  ];
}
const updatedAts = (set: readonly Unit[]) => set.map((u) => u.updatedAt);
/** Последний ConstructionUpdate ЖК (или всех ЖК — T24) */
function constructionDates(z?: ProjectId): string[] {
  return getCatalog()
    .projects.filter((p) => !z || p.id === z)
    .flatMap((p) => p.construction.map((c) => c.date));
}
/** mortgage-programs.json (buy): asOf программ — lastmod T18 */
function mortgageAsOf(): string | undefined {
  const file = join(DATA_DIR, 'mortgage-programs.json');
  return existsSync(file) ? readJson<{ asOf?: string }>(file).asOf : undefined;
}

/** Страницы ЖК по гейтам 50 §50.3 (на сайте ВЛ = vl-1, D82) */
function zhkPages(z: ZhkView, rows: readonly LandingRow[], lock: ReadonlyMap<string, string>, cap: string): Pub[] {
  const ref = { slug: z.slug };
  const ctx = { zhk: z.id };
  const L = ZHK_SECTION_LABELS;
  const sale = z.saleState === 'sale' || z.saleState === 'built';
  const text = textDate(`zhk/${z.slug}.md`); // выдачи ЖК (T04, T05, T05t) — лоты + updatedDate текста ЖК
  const out: Pub[] = [{ ...pub('T03', url.zhk(ref), `ЖК «${z.name}»`, ctx), lastmod: maxDate(zhkDates(z), cap) }];
  if (sale)
    out.push({ ...pub('T04', url.catalog(ref), L.T04, ctx), lastmod: maxDate([...updatedAts(lotsOf({ projectId: z.id })), text], cap) });
  for (const r of rows.filter((x) => x.zhk === z.id)) {
    const set = landingLots(r);
    if (set.length < landingMin(r)) continue; // гейт landing на asOf (50 §50.3, D136): ниже порога D94 — не публикуется
    out.push({ ...pub(r.t, r.path, facetLabel(r.facet), { ...ctx, facet: r.facet }), lastmod: maxDate([...updatedAts(set), text], cap) });
  }
  out.push(pub('T06', url.plans(ref), L.T06, ctx));
  for (const p of plansOf(z.id)) {
    const set = lotsOf({ floorPlanId: p.id, scope: 'all' }).filter((u) => u.saleState !== 'concept'); // presale — лоты старта
    out.push({ ...pub('T07', p.url, p.titleShort, { ...ctx, plan: p.id }), lastmod: maxDate(updatedAts(set), cap) });
  }
  if (sale)
    for (const u of lotsOf({ projectId: z.id, scope: 'all' }).filter((x) => x.hasPage || lock.has(lotView(x).url))) {
      const v = lotView(u);
      const th = v.kind === 'townhouse';
      const label = th ? `Таунхаус № ${v.number}, блок ${v.building.n}` : `Кв. ${v.number}, корп. ${v.building.n}`;
      out.push({
        ...pub(th ? 'T08t' : 'T08', v.url, label, { ...ctx, lot: v.id }),
        canonical: v.plan.url,
        lastmod: maxDate([v.updatedAt], cap),
      });
    }
  if (z.gates.chess) {
    out.push(pub('T09', url.chess(ref), L.T09, ctx));
    const houses = getCatalog().buildings.filter((b) => b.projectId === z.id && b.kind === 'house' && b.n >= 2);
    for (const b of houses)
      if (lotsOf({ buildingId: b.id }).length) out.push(pub('T09k', url.chess(ref, b.n), `Корпус ${b.n}`, { ...ctx, korpus: b.n }));
  }
  out.push(pub('T10', url.genplan(ref), L.T10, ctx)); // not-concept: ЖК без concept-статуса (vl — presale)
  if (z.gates.hod) out.push({ ...pub('T11', url.hod(ref), L.T11, ctx), lastmod: maxDate(constructionDates(z.id), cap) });
  out.push(pub('T12', url.location(ref), L.T12, ctx));
  if (galleryCount(z.id) >= GALLERY_MIN) out.push(pub('T13', url.gallery(ref), L.T13, ctx));
  out.push(pub('T14', url.docs(ref), L.T14, ctx));
  return out;
}

/** Новости и статьи (content): T21p — страницы ленты сверх первой */
function contentPages(cap: string): Pub[] {
  const news = newsItems().filter((n) => n.date <= cap);
  const pages = Math.ceil(news.length / NEWS_PAGE);
  return [
    ...news.map((n) => ({
      ...pub('T22', url.newsItem(n.slug), expand(n.title), { news: n.slug }),
      lastmod: maxDate([n.updatedDate ?? n.date], cap),
    })),
    ...Array.from({ length: Math.max(0, pages - 1) }, (_, i) => pub('T21p', url.news(i + 2), `Новости, страница ${i + 2}`, { n: i + 2 })),
    ...guideItems()
      .filter((g) => g.date <= cap)
      .map((g) => ({
        ...pub('T23a', url.article(g.slug), expand(g.title), { article: g.slug }),
        lastmod: maxDate([g.updatedDate ?? g.date], cap),
      })),
  ];
}

function compute(): Pub[] {
  const cat = getCatalog();
  const cap = cat.asOf;
  const rows = landingRows();
  const lock = lockedUrls();
  const life = lifecycle();
  const offers = publishedOffers();
  const free = lotsOf();
  const out: Pub[] = [
    pub('T01', url.home(), LABELS.T01),
    pub('T02', url.zhkList(), LABELS.T02),
    ...ZHK.flatMap((z) => zhkPages(z, rows, lock, cap)),
    { ...pub('T15', url.kvartiry(), LABELS.T15), lastmod: maxDate([...updatedAts(free), textDate('pages/kvartiry/index.md')], cap) },
    ...rows
      .filter((r) => r.t === 'T16')
      .map((r) => [r, landingLots(r)] as const)
      .filter(([r, set]) => set.length >= landingMin(r)) // гейт landing на asOf (D136): ниже порога D94 — без страницы (301 — re-anchor)
      .map(([r, set]) => ({
        ...pub('T16', r.path, facetLabel(r.facet), { facet: r.facet }),
        // текст подборки сдачи — один на все годы: pages/kvartiry/sdacha.md
        lastmod: maxDate([...updatedAts(set), textDate(`pages/kvartiry/${/^sdacha-\d{4}$/.test(r.facet) ? 'sdacha' : r.facet}.md`)], cap),
      })),
    pub('T17', url.kakKupit(), LABELS.T17),
    ...WAYS.map((w) => ({ ...pub('T18', url.way(w), WAY_LABELS[w]), lastmod: maxDate([mortgageAsOf()], cap) })),
    {
      ...pub('T19', url.akcii(), LABELS.T19),
      lastmod: maxDate(
        offers.map((o) => o.start),
        cap,
      ),
    },
    ...offers.map((o) => ({ ...pub('T20', url.offer(o.id), o.title, { offer: o.id }), lastmod: maxDate([o.start], cap) })),
    pub('T21', url.news(), LABELS.T21),
    pub('T23', url.journal(), LABELS.T23),
    ...contentPages(cap),
    { ...pub('T24', url.hodHub(), LABELS.T24), lastmod: maxDate(constructionDates(), cap) },
    pub('T25', url.commercial(), LABELS.T25),
    pub('T26', url.parking(), LABELS.T26),
    ...COMPANY.map((s) => pub('T27', url.company(s), COMPANY_LABELS[s])),
    pub('T28', url.legal(), LABELS.T28),
    ...LEGAL.map((d) => pub('T28d', url.legalDoc(d), LEGAL_LABELS[d])),
    ...SERVICE.map((s) => pub('T29', url.service(s), SERVICE_LABELS[s])),
  ];
  // прочие шаблоны (50 §50.11): updatedDate текста pages/{путь}.md, нет — lastmod не пишем
  for (const p of out) {
    const d = OWN_LASTMOD.has(p.t) ? undefined : maxDate([textDate(pageText(p.path))], cap);
    if (d) p.lastmod = d;
  }
  return applyLifecycle(out, life);
}

/**
 * seo/lifecycle.json поверх реестра (50 §50.5): источники 301 — вне реестра (ссылок и sitemap на них нет); below —
 * в 200 с пометкой (страница ниже порога остаётся, вне sitemap); canonical c на источник 301 — на его цель
 * (50 §50.7 «у c — планировка или её 301-цель»; redirects ведут сразу на итоговую цель). Порядок — по пути.
 */
export function applyLifecycle(list: readonly Pub[], life: Pick<Lifecycle, 'below' | 'redirects'>): Pub[] {
  const moved = new Map(life.redirects.map((r) => [r.from, r.to]));
  const gone = new Set(moved.keys());
  const below = new Map(life.below.map((b) => [b.path, b.since]));
  const out = list.map((p) => {
    const to = p.canonical !== p.path ? moved.get(p.canonical) : undefined;
    const q = to ? { ...p, canonical: to } : p;
    return below.has(p.path) ? { ...q, below: below.get(p.path) } : q;
  });
  const have = new Set(out.map((p) => p.path));
  for (const [path, since] of below) {
    if (have.has(path)) continue;
    const m = match(path);
    if (!m) throw new Error(`[lifecycle] below: «${path}» не из ROUTES`);
    out.push({ ...pub(m.route.t, path, belowLabel(m.route.t, m.params), belowCtx(m.params)), below: since });
  }
  for (const r of life.redirects) if (below.has(r.from)) throw new Error(`[lifecycle] ${r.from}: и below, и 301`);
  return out.filter((p) => !gone.has(p.path)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
/** Подпись и контекст страницы из below по параметрам пути (T05, T05t, T16) */
const belowLabel = (t: string, params: Record<string, string>) =>
  facetLabel(params.tip ?? params.facet ?? (t === 'T05t' ? 'taunhausy' : t));
function belowCtx(params: Record<string, string>): PubCtx {
  const z = params.zhk ? ZHK.find((x) => x.slug === params.zhk) : undefined;
  const facet = params.tip ?? params.facet;
  return { ...(z ? { zhk: z.id } : {}), ...(facet ? { facet } : {}) };
}

let cache: Pub[] | undefined;
/** Все опубликованные страницы (i, c, n), мемо на сборку */
export const published = (): readonly Pub[] => (cache ??= compute());
let index: Map<string, Pub> | undefined;
const byPath = () => (index ??= new Map(published().map((p) => [p.path, p])));
export const isPublished = (path: string) => byPath().has(path.split(/[?#]/)[0] ?? '');
export const pubOf = (path: string) => byPath().get(path.split(/[?#]/)[0] ?? '');
/** Ссылка только на опубликованное: иначе undefined (пункт меню не рисуем) */
export const ifPublished = (path: string) => (isPublished(path) ? path : undefined);
/** Индексируемая 200 для sitemap (D60, 50 §50.11): i с группой sitemap (вне — T21p), self-canonical, не below */
export const isIndexable = (p: Pick<Pub, 'ix' | 'sm' | 'path' | 'canonical' | 'below'>) =>
  p.ix === 'i' && !!p.sm && p.canonical === p.path && !p.below;
export const indexable = () => published().filter(isIndexable);

/** Родитель по цепочке canonical (крошки, 50 §50.12): лот → его планировка, прочие — страница шаблона parent того же ЖК */
export function parentOf(p: Pub): Pub | undefined {
  if (p.t === 'T08' || p.t === 'T08t') return pubOf(p.canonical);
  if (!p.parent) return undefined;
  return published().find((x) => x.t === p.parent && (!p.ctx.zhk || x.ctx.zhk === p.ctx.zhk || !x.ctx.zhk));
}

// ── Контекст страницы для meta() и graph() (D120) ──

/** Frontmatter страницы content (T22, T23a, T27, T28, T28d): title ≤ 60, h1 ≠ title, description без «Демо-проект.» */
export interface PageEntry {
  title: string;
  /** H1 `.main`; `h1Rest` — `.rest` (полный H1 = «{h1} {h1Rest}», он же name JSON-LD) */
  h1: string;
  h1Rest?: string;
  description: string;
  date?: string;
  updatedDate?: string;
}
/** Вопрос FAQ (FAQPage — только /faq/ и T03, D89 п. 5) */
export interface FaqItem {
  q: string;
  a: string;
}
/** Frontmatter новости или статьи → PageEntry (даты — уже со сдвигом легенды) */
const entryOf = (e: NewsItem | GuideItem): PageEntry => ({
  title: e.title,
  h1: e.h1,
  description: e.description,
  date: e.date,
  ...(e.updatedDate ? { updatedDate: e.updatedDate } : {}),
});
/**
 * Frontmatter `pages/{id}.md` (T27, T28) → PageEntry: мета по пути без страницы (`meta(t, {path})` гейтов и e2e, llms.txt,
 * карта) = мета страницы content (`pageMeta()`), иначе H1 по умолчанию 50 §50.8 без `.rest` и кавычек расходился с
 * видимым (интеграция r1, e2e T27, T28 × 10). Токены — `{{d …}}` легенды и `{company.<поле>}` (значение поля компании);
 * неизвестный токен — ошибка сборки, как у `fill()` content. Нет файла или полей — undefined (значения по умолчанию)
 */
export function pageEntry(id: string): PageEntry | undefined {
  const file = join(CONTENT_DIR, 'pages', `${id}.md`);
  if (!existsSync(file)) return undefined;
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))?.[1];
  const d = (fm ? parseYaml(fm) : null) as Partial<Record<'title' | 'h1' | 'h1Rest' | 'description', unknown>> | null;
  if (!d || typeof d.title !== 'string' || typeof d.h1 !== 'string' || typeof d.description !== 'string') return undefined;
  const co = getCatalog().company as unknown as Record<string, unknown>;
  const x = (s: string) =>
    expand(s).replace(/\{company\.([A-Za-z0-9.]+)\}/g, (all, k: string) => {
      const v = k.split('.').reduce<unknown>((o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined), co);
      if (typeof v !== 'string' && typeof v !== 'number') throw new Error(`[published] pages/${id}.md: токен ${all} — нет поля компании`);
      return String(v);
    });
  return {
    title: x(d.title),
    h1: x(d.h1),
    ...(typeof d.h1Rest === 'string' ? { h1Rest: x(d.h1Rest) } : {}),
    description: x(d.description),
  };
}
/** Страница content шаблона T27, T28 по пути: слаг T27, правовой хаб T28 */
const pageEntryId = (t: string, page?: string) => (t === 'T27' ? page : t === 'T28' ? 'pravovaya-informaciya' : undefined);

/** Контекст meta(t, ctx) и graph(t, ctx): подпись Pub + проекции data; страница может дополнить своим */
export interface PageCtx {
  path?: string;
  t?: string;
  label?: string;
  zhk?: ZhkView;
  facts?: ZhkFacts;
  plan?: PlanView;
  lot?: LotView;
  facet?: string;
  korpus?: number;
  offer?: Promo;
  /** Организатор акции — developerName СЗ (D54) */
  organizerName?: string;
  way?: Way;
  /** Слаг T27, T29 или документ T28d */
  page?: string;
  /** Номер страницы ленты T21p */
  n?: number;
  /** Сводка выдачи страницы: «{count} от {min} млн ₽», `offerCount` и `lowPrice` (50 §50.13) */
  stats?: LotStats;
  /** В выдаче есть евроформаты — хвост H1 подборки (D21) */
  euro?: boolean;
  /** ЖК в выдаче */
  zhkCount?: number;
  /** Свободных таунхаусов в выдаче (T04: «Квартиры и таунхаусы») */
  townhouses?: number;
  entry?: PageEntry;
  faq?: FaqItem[];
  /** JPEG 1440w кадров для JSON-LD (страница отдаёт из lib/images, D95): ЖК — EXT, AER, YARD; статья — обложка */
  images?: string[];
  /** Кадры галереи T13 для `ImageGallery.image` (ревью r1 seo № 11): JPEG 1440w (jpeg() lib/images) и подпись — alt кадра */
  gallery?: { url: string; caption: string }[];
  /** Пункты ItemList (T02, T06, T21, T23): url и name */
  items?: { url: string; name: string }[];
}

const zhkOf = (id?: ProjectId) => (id ? zhkById(id) : undefined);
const statsOf = (set: readonly Unit[]) => ({
  stats: lotStats(set),
  euro: set.some((u) => u.euro),
  zhkCount: new Set(set.map((u) => u.projectId)).size,
  townhouses: set.filter((u) => u.kind === 'townhouse').length,
});
/** Выдача шаблона: свободные лоты страницы (T09 — ЖК, T09k — корпус) */
function setOf(t: string, c: PubCtx): Unit[] | undefined {
  const z = c.zhk;
  switch (t) {
    case 'T01':
    case 'T02':
    case 'T15':
      return lotsOf();
    case 'T04':
    case 'T06':
    case 'T09':
    case 'T10':
      return z ? lotsOf({ projectId: z }) : undefined;
    case 'T05':
      return z && c.facet && isTip(c.facet) ? lotsOf({ projectId: z, tip: c.facet }) : undefined;
    case 'T05t':
      return z ? lotsOf({ projectId: z, kind: 'townhouse' }) : undefined;
    case 'T09k': {
      const b = getCatalog().buildings.find((x) => x.projectId === z && x.kind === 'house' && x.n === c.korpus);
      return b ? lotsOf({ buildingId: b.id }) : undefined;
    }
    case 'T16':
      return c.facet ? lotsOf({ facet: c.facet }) : undefined;
    default:
      return undefined;
  }
}

/**
 * Контекст страницы по пути: Pub (или маршрут, если страницы нет в реестре — 404, витрины) + проекции data.
 * Поля `extra` страницы (entry, faq, images, items) идут поверх.
 */
export function pageCtx(path: string, extra: Partial<PageCtx> = {}): PageCtx & { t: string } {
  const p = pubOf(path);
  const m = match(path);
  const t = extra.t ?? p?.t ?? m?.route.t ?? 'T29e';
  const c: PubCtx = p?.ctx ?? {};
  const params = m?.params ?? {};
  const zhkId = c.zhk ?? (params.zhk ? ZHK.find((z) => z.slug === params.zhk)?.id : undefined);
  const zhk = extra.zhk ?? zhkOf(zhkId);
  const offer = extra.offer ?? (c.offer ? getCatalog().offers.find((o) => o.id === c.offer) : undefined);
  const set = setOf(t, { ...c, zhk: zhk?.id });
  const entry = c.news
    ? newsItems().find((n) => n.slug === c.news)
    : c.article
      ? guideItems().find((g) => g.slug === c.article)
      : undefined;
  const pid = pageEntryId(t, params.s);
  const pe = pid ? pageEntry(pid) : undefined;
  const out: PageCtx & { t: string } = {
    path,
    t,
    label: p?.label,
    ...(zhk ? { zhk } : {}),
    ...(zhk && t === 'T03' ? { facts: zhkFacts(zhk.id) } : {}),
    ...(c.plan ? { plan: planView(c.plan) } : {}),
    ...(c.lot ? { lot: lotView(c.lot) } : {}),
    ...(c.facet ? { facet: c.facet } : {}),
    ...(c.korpus ? { korpus: c.korpus } : {}),
    ...(offer ? { offer, organizerName: getCatalog().developers.find((d) => d.id === offer.organizer)?.legalName } : {}),
    ...(params.way ? { way: params.way as Way } : {}),
    ...(params.s || params.doc ? { page: params.s ?? params.doc } : {}),
    ...(c.n ? { n: c.n } : {}),
    ...(set ? statsOf(set) : {}),
    // T22, T23a: frontmatter — мета по пути и без страницы (allMeta, гейты); страница может передать свой entry
    ...(entry ? { entry: entryOf(entry) } : pe ? { entry: pe } : {}),
    ...extra,
  };
  return out;
}

/** Подборки T16 по весу: комнатность (студии — 3-комнатные) впереди, дальше — по объёму выдачи (меню, футер, llms.txt) */
export function facetsByWeight(): Pub[] {
  const rooms = new Set(['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye']);
  const room = (p: Pub) => Number(rooms.has(p.ctx.facet ?? ''));
  const count = new Map(
    published()
      .filter((p) => p.t === 'T16')
      .map((p) => [p.path, lotsOf({ facet: p.ctx.facet }).length]),
  );
  return published()
    .filter((p) => p.t === 'T16' && !p.below)
    .sort((a, b) => room(b) - room(a) || (count.get(b.path) ?? 0) - (count.get(a.path) ?? 0) || byFacet(a, b));
}
/** T16 ≤ max для мега-меню и футера (20 §20.2.3, §20.2.8): по весу, вывод — в порядке KV_FACET */
export const topFacets = (max = 6): Pub[] => facetsByWeight().slice(0, max).sort(byFacet);

/** Коммерция T25: «{n} в продаже от {min}» — цены с НДС (D24) */
export function commercialStats(): { count: number; min: number | null; zhkCount: number } {
  const set = commercial();
  return {
    count: set.length,
    min: set.length ? Math.min(...set.map((l) => l.price)) : null,
    zhkCount: new Set(set.map((l) => l.projectId)).size,
  };
}

// ── /karta-sayta/ (50 §50.12, 20 §20.19): все i, кроме T21p; планировки — под ЖК; без лотов и T09k ──

export interface MapLink {
  path: string;
  label: string;
}
export interface MapZhk {
  zhk: ZhkView;
  overview: MapLink;
  sections: MapLink[];
  facets: MapLink[];
  plans: MapLink[];
}
export interface SiteMap {
  sections: MapLink[];
  zhk: MapZhk[];
  facets: MapLink[];
  ways: MapLink[];
  offers: MapLink[];
  media: MapLink[];
  company: MapLink[];
  /** Ссылок на карте всего */
  total: number;
}
/** Подпись планировки на карте: «Евродвушка 43,8 м²» (= крошка T07, 50 §50.12) */
const planLabel = (p: PlanView) => `${typeForms(p.slug, p.roomsLegal).short} ${area(p.areaNominal)}`;

/** Состав карты сайта из published(): только i, self-canonical, не below; сама карта — без ссылки на себя */
export function siteMap(self = url.company('karta-sayta')): SiteMap {
  const pages = published().filter((p) => p.ix === 'i' && p.canonical === p.path && !p.below && p.t !== 'T21p' && p.path !== self);
  /** Страницы шаблонов в порядке перечисления шаблонов (внутри шаблона — по пути) */
  const of = (...ts: string[]) => ts.flatMap((t) => pages.filter((p) => p.t === t));
  const link = (p: Pub, label = p.label): MapLink => ({ path: p.path, label });
  const zhk: MapZhk[] = ZHK.flatMap((z) => {
    const mine = pages.filter((p) => p.ctx.zhk === z.id);
    const overview = mine.find((p) => p.t === 'T03');
    if (!overview) return [];
    const order = (Object.keys(ZHK_SECTION_LABELS) as (keyof typeof ZHK_SECTION_LABELS)[]).filter((t) => t !== 'T03'); // обзор — заголовок
    return [
      {
        zhk: z,
        overview: link(overview, `ЖК «${z.name}»`),
        sections: order.flatMap((t) => mine.filter((p) => p.t === t).map((p) => link(p, ZHK_SECTION_LABELS[t]))),
        facets: mine
          .filter((p) => p.t === 'T05' || p.t === 'T05t')
          .sort(byFacet)
          .map((p) => link(p, facetForms(p.ctx.facet ?? 'taunhausy').crumb)),
        plans: mine
          .filter((p) => p.t === 'T07' && p.ctx.plan)
          .map((p) => planView(p.ctx.plan as string))
          .sort((a, b) => a.areaNominal - b.areaNominal || (a.slug < b.slug ? -1 : 1))
          .map((v) => ({ path: v.url, label: planLabel(v) })),
      },
    ];
  });
  const map: Omit<SiteMap, 'total'> = {
    sections: of('T01', 'T02', 'T15', 'T17', 'T19', 'T21', 'T23', 'T24', 'T25', 'T26').map((p) => link(p)),
    zhk,
    facets: of('T16')
      .sort(byFacet)
      .map((p) => link(p)),
    ways: of('T18')
      .sort((a, b) => WAYS.indexOf(a.path.split('/')[2] as Way) - WAYS.indexOf(b.path.split('/')[2] as Way))
      .map((p) => link(p)),
    offers: of('T20').map((p) => link(p)),
    media: of('T22', 'T23a').map((p) => link(p)),
    company: [
      ...of('T27').sort(
        (a, b) => COMPANY.indexOf(a.path.slice(1, -1) as CompanyPage) - COMPANY.indexOf(b.path.slice(1, -1) as CompanyPage),
      ),
      ...of('T28'),
    ].map((p) => link(p)),
  };
  const total =
    map.sections.length +
    map.facets.length +
    map.ways.length +
    map.offers.length +
    map.media.length +
    map.company.length +
    zhk.reduce((s, z) => s + 1 + z.sections.length + z.facets.length + z.plans.length, 0);
  return { ...map, total };
}
