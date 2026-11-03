// Индексы, выборки и проекции каталога (10 §10.26, §7.3 А2). Счётчики, «от» и диапазоны — только отсюда;
// компоненты читают проекции (LotView, ZhkView, PlanView, QueueLegal), сырые Lot/Project — нет. ВЛ на сайте — vl-1 (D82).
// Все функции принимают каталог последним аргументом (по умолчанию — каталог сборки).
import { FORMS, plural } from '../plural.ts';
import { NDASH, dateShort, dateText, formatNumber, fromMln, hoursText, quarterText } from '../format.ts';
import { TIP, url, type Tip } from '../routes.ts';
import { finishLabel, getCatalog, isUnit, type Catalog, type CatalogLot, type PhaseInfo, type Premises, type Unit } from './load.ts';
import { LEGEND, MORTGAGE_REF, priceSub } from './schema.ts';
import { isPublicState, projectSaleState, promoChip, unitTitle } from './status.ts';
import { MortgagePrograms } from '../../types/catalog.ts';
import type {
  Building,
  BuildingView,
  CompanyFacts,
  ConstructionView,
  DocumentItem,
  FloorPlan,
  Layout,
  LotStats,
  LotView,
  PlanView,
  Poi,
  PremisesView,
  Project,
  ProjectId,
  Promo,
  QueueLegal,
  ZhkFacts,
  ZhkView,
} from '../../types/catalog.ts';

// ── Индексы ──

interface Index {
  lot: Map<string, CatalogLot>;
  project: Map<ProjectId, Project>;
  phase: Map<string, PhaseInfo>;
  building: Map<string, Building>;
  floorPlan: Map<string, FloorPlan>;
  units: Unit[];
}
const memo = new WeakMap<Catalog, Index>();
/** Словари по id (`byId.lot.get('tz-k4-118')`) */
export function byId(cat: Catalog = getCatalog()): Index {
  let ix = memo.get(cat);
  if (!ix) {
    ix = {
      lot: new Map(cat.lots.map((l) => [l.id, l])),
      project: new Map(cat.projects.map((p) => [p.id, p])),
      phase: new Map(cat.phases.map((p) => [p.id, p])),
      building: new Map(cat.buildings.map((b) => [b.id, b])),
      floorPlan: new Map(cat.floorPlans.map((f) => [f.id, f])),
      units: cat.lots.filter(isUnit),
    };
    memo.set(cat, ix);
  }
  return ix;
}
const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`[catalog] нет ${what}`);
  return v;
};
const projectOf = (id: ProjectId, cat: Catalog) => need(byId(cat).project.get(id), `ЖК ${id}`);
const phaseOf = (id: string, cat: Catalog) => need(byId(cat).phase.get(id), `очереди ${id}`);
const buildingOf = (id: string, cat: Catalog) => need(byId(cat).building.get(id), `корпуса ${id}`);
/** Очереди ЖК на сайте — без concept (D82) */
const sitePhases = (zhk: ProjectId, cat: Catalog) => cat.phases.filter((p) => p.projectId === zhk && p.saleState !== 'concept');
const zhkRef = (p: Project) => ({ id: p.id, slug: p.slug, name: p.name });

// ── Посадочные: предикаты типов и подборок (50 §50.4, D21, D94) ──

/** Программы ипотеки: mortgage-programs.json (buy), без файла — эталон 10 §10.17 (тест programs сверяет одно с другим) */
let ref: MortgagePrograms | undefined;
export const mortgagePrograms = (cat: Catalog = getCatalog()): MortgagePrograms =>
  cat.mortgage ?? (ref ??= MortgagePrograms.parse(MORTGAGE_REF));

/** Порог подборки «под семейную ипотеку»: limit(2 детей) / (1 − minDownPct/100) = 15 000 000 / 0,8 = 18 750 000 */
export function familyLimitPrice(cat: Catalog = getCatalog()): number {
  const family = need(
    mortgagePrograms(cat).programs.find((p) => p.id === 'family'),
    'программы family',
  );
  const two = need(
    family.rates?.find((r) => r.children === 2),
    'ставки семейной на 2 детей',
  );
  return Math.round(two.limit / (1 - family.minDownPct / 100));
}

export const TIP_MATCH: Readonly<Record<Tip, (u: Unit) => boolean>> = {
  studii: (u) => u.studio,
  '1-komnatnye': (u) => !u.studio && u.roomsLegal === 1,
  '2-komnatnye': (u) => !u.studio && u.roomsLegal === 2,
  '3-komnatnye': (u) => !u.studio && u.roomsLegal === 3,
  '4-komnatnye': (u) => !u.studio && (u.roomsLegal ?? 0) >= 4,
  penthausy: (u) => u.format === 'penthouse',
  's-terrasoy': (u) => u.outdoor.some((o) => o.type === 'terrace'),
  's-otdelkoy': (u) => u.finish === 'final' || u.finish === 'design',
  's-patio': (u) => u.outdoor.some((o) => o.type === 'garden'),
  dvuhurovnevye: (u) => u.levels >= 2,
};
/** Подборка T16: TIP + gotovye, sdacha-{yyyy}, pod-semeynuyu-ipoteku, s-vysokimi-potolkami, taunhausy */
export function facetMatch(facet: string, cat: Catalog = getCatalog()): (u: Unit) => boolean {
  if (facet in TIP_MATCH) {
    const m = TIP_MATCH[facet as Tip];
    return (u) => u.kind === 'apartment' && m(u);
  }
  const year = /^sdacha-(20\d{2})$/.exec(facet)?.[1];
  if (year) return (u) => u.kind === 'apartment' && u.saleState === 'sale' && u.readyQuarter.startsWith(year);
  const ap = (f: (u: Unit) => boolean) => (u: Unit) => u.kind === 'apartment' && f(u);
  const special: Record<string, (u: Unit) => boolean> = {
    gotovye: ap((u) => u.saleState === 'built'),
    'pod-semeynuyu-ipoteku': ap((u) => u.price <= familyLimitPrice(cat)),
    's-vysokimi-potolkami': ap((u) => u.ceiling >= 3.3),
    taunhausy: (u) => u.kind === 'townhouse',
  };
  return need(special[facet], `подборки ${facet}`);
}

// ── Выборки и сводки ──

export interface LotQuery {
  projectId?: ProjectId;
  phaseId?: string;
  buildingId?: string;
  floorPlanId?: string;
  tip?: Tip;
  facet?: string;
  kind?: Unit['kind'];
  /** только в продаже (free в sale/built) — по умолчанию; `pages` — free и reserved; `all` — все */
  scope?: 'sale' | 'pages' | 'all';
}
/** Квартиры и ТХ по фильтру (коммерция — commercial()) */
export function lotsOf(q: LotQuery = {}, cat: Catalog = getCatalog()): Unit[] {
  const scope = q.scope ?? 'sale';
  const tip = q.tip ? TIP_MATCH[q.tip] : undefined;
  const facet = q.facet ? facetMatch(q.facet, cat) : undefined;
  return byId(cat).units.filter(
    (u) =>
      (scope === 'all' || (scope === 'sale' ? u.inSale : u.hasPage)) &&
      (!q.projectId || u.projectId === q.projectId) &&
      (!q.phaseId || u.phaseId === q.phaseId) &&
      (!q.buildingId || u.buildingId === q.buildingId) &&
      (!q.floorPlanId || u.floorPlanId === q.floorPlanId) &&
      (!q.kind || u.kind === q.kind) &&
      (!tip || (u.kind === 'apartment' && tip(u))) &&
      (!facet || facet(u)),
  );
}

/** {count, min, max, minPpm, maxPpm, Smin, Smax, plans, asOf} по набору */
export function lotStats(set: readonly Unit[], cat: Catalog = getCatalog()): LotStats {
  const min = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
  const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null);
  const price = set.map((l) => l.price);
  const ppm = set.map((l) => l.ppm);
  const area = set.map((l) => l.area);
  return {
    count: set.length,
    min: min(price),
    max: max(price),
    minPpm: min(ppm),
    maxPpm: max(ppm),
    Smin: min(area),
    Smax: max(area),
    plans: new Set(set.map((l) => l.floorPlanId)).size,
    asOf: cat.asOf,
  };
}

/** «от 19,5 млн ₽» = ceil(min/1e5)/10 */
export const fromLabel = (min: number) => fromMln(min);

/** Похожие: тот же ЖК, ± 15 % площади, ± 20 % цены, со страницей; ближе по цене — раньше */
export function similar(lot: Unit, n = 8, cat: Catalog = getCatalog()): Unit[] {
  return lotsOf({ projectId: lot.projectId, scope: 'pages' }, cat)
    .filter((u) => u.id !== lot.id && Math.abs(u.area / lot.area - 1) <= 0.15 && Math.abs(u.price / lot.price - 1) <= 0.2)
    .sort((a, b) => Math.abs(a.price - lot.price) - Math.abs(b.price - lot.price) || (a.id < b.id ? -1 : 1))
    .slice(0, n);
}

/** «Эта планировка на других этажах» — ≤ 8 строк по этажу */
export function sameLayoutOtherFloors(lot: Unit, cat: Catalog = getCatalog()): Unit[] {
  return lotsOf({ floorPlanId: lot.floorPlanId, scope: 'pages' }, cat)
    .filter((u) => u.id !== lot.id)
    .sort((a, b) => a.floor - b.floor || (a.id < b.id ? -1 : 1))
    .slice(0, 8);
}

/** Квантили P20…P80 цен свободных (до 20 млн — шаг 1 млн, дальше 5 млн) и порог VIP */
export function quizBuckets(cat: Catalog = getCatalog()): { edges: number[]; vipFrom: number } {
  const prices = lotsOf({}, cat)
    .map((u) => u.price)
    .sort((a, b) => a - b);
  const q = (p: number) => prices[Math.min(prices.length - 1, Math.floor(p * prices.length))] ?? 0;
  const round = (v: number) => (v < 20e6 ? Math.round(v / 1e6) * 1e6 : Math.round(v / 5e6) * 5e6);
  return { edges: [...new Set([0.2, 0.4, 0.6, 0.8].map((p) => round(q(p))))], vipFrom: cat.company.sales.vipThreshold };
}

/** Коммерческие помещения (T25): в продаже или все */
export const commercial = (o: { projectId?: ProjectId; all?: boolean } = {}, cat: Catalog = getCatalog()) =>
  cat.lots.filter((l): l is Premises => l.kind === 'commercial' && (o.all || l.inSale) && (!o.projectId || l.projectId === o.projectId));

type Agg = { count: number; free: number; priceFrom?: number; priceTo?: number; areaFrom?: number; areaTo?: number };
const aggregate = (rows: Agg[]): Agg => {
  const pick = (k: keyof Agg, f: (...x: number[]) => number) => {
    const xs = rows.map((r) => r[k]).filter((x): x is number => x !== undefined);
    return xs.length ? f(...xs) : undefined;
  };
  const out: Agg = { count: rows.reduce((s, r) => s + r.count, 0), free: rows.reduce((s, r) => s + r.free, 0) };
  for (const [k, f] of [
    ['priceFrom', Math.min],
    ['priceTo', Math.max],
    ['areaFrom', Math.min],
    ['areaTo', Math.max],
  ] as const) {
    const v = pick(k, f);
    if (v !== undefined) out[k] = v;
  }
  return out;
};
/** Очереди агрегата: ЖК без concept или одна очередь (`{phaseId}`, блок 7 лота, 20 §20.10.2) */
const aggPhases = (scope: ProjectId | { phaseId: string }, cat: Catalog) =>
  typeof scope === 'string' ? sitePhases(scope, cat) : [phaseOf(scope.phaseId, cat)];
/** Паркинг ЖК или очереди — агрегат (D25), цены с НДС */
export const parking = (scope: ProjectId | { phaseId: string }, cat: Catalog = getCatalog()) =>
  aggregate(aggPhases(scope, cat).map((p) => p.parking));
/** Кладовые ЖК или очереди — агрегат */
export const storage = (scope: ProjectId | { phaseId: string }, cat: Catalog = getCatalog()) =>
  aggregate(aggPhases(scope, cat).map((p) => p.storage));

/** Акции: идёт — start ≤ asOf ≤ end; опубликована (T20) — end ≥ asOf − 30 (D54) */
export const isActive = (o: Promo, asOf: string) => o.start <= asOf && asOf <= o.end;
export const activeOffers = (cat: Catalog = getCatalog()) => cat.offers.filter((o) => isActive(o, cat.asOf));
export function publishedOffers(cat: Catalog = getCatalog()): Promo[] {
  const limit = new Date(Date.parse(`${cat.asOf}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
  return cat.offers.filter((o) => o.end >= limit);
}

// ── Юридическая проекция очереди (§7.3 А2, 70 §70.3.2) ──

/** QueueLegal: у ddu поля ч. 7 ст. 28 обязательны; у dkp (built) — РВЭ, остальное null. ИНН и ОГРН не отдаём (D32) */
export function getQueueLegal(id: string, cat: Catalog = getCatalog()): QueueLegal {
  const ph = phaseOf(id, cat);
  if (ph.saleState === 'concept') throw new Error(`QueueLegal: у ${id} (concept) нет оговорки (D10)`);
  const p = projectOf(ph.projectId, cat);
  const d = ph.declaration;
  const built = ph.saleState === 'built';
  if (!built && !d) throw new Error(`QueueLegal: у ${id} нет декларации`);
  if (built && !ph.rve) throw new Error(`QueueLegal: у ${id} нет РВЭ`);
  return {
    id: ph.id,
    projectId: ph.projectId,
    n: ph.n,
    saleState: ph.saleState,
    developerName: ph.developerName,
    commercialName: d?.commercialName ?? p.name,
    rns: built || !d ? null : { number: d.rns.number, date: d.rns.date },
    declaration: built || !d ? null : { date: d.declaration.date, url: d.declaration.url },
    zos: built || !d ? null : { date: d.zos.date },
    land: built || !d ? null : { kind: d.land.kind, date: d.land.date },
    readyQuarter: ph.readyQuarter,
    ...(ph.keysByDdu ? { keysByDdu: ph.keysByDdu } : {}),
    ...(ph.rve ? { rve: { number: ph.rve.number, date: ph.rve.date } } : {}),
    contract: built ? 'dkp' : 'ddu',
    escrowBank: built || !d ? null : (d.escrowBank ?? cat.company.bank),
  };
}
/** Очереди ЖК на сайте, по порядку */
export const queuesOf = (zhk: ProjectId, cat: Catalog = getCatalog()) => sitePhases(zhk, cat).map((p) => getQueueLegal(p.id, cat));

/** Обычные пробелы и дефисы (50 §50.7: мета, JSON-LD, фиды, llms.txt — без U+00A0, U+202F, U+2011, U+2060) */
export const plainText = (s: string) =>
  s
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\u2011/g, '-')
    .replace(/\u2060/g, '');

/**
 * Концовка описаний фидов, групп и строки ЖК в llms.txt (D92, ч. 7 ст. 28) — `feeds-assert` сверяет побуквенно.
 * Простой текст: обычные пробелы (plainText), даты — «1 ноября 2026».
 */
export function feedDescription(target: Unit | ProjectId, o: { demo?: boolean } = {}, cat: Catalog = getCatalog()): string {
  return plainText(feedTail(target, o.demo ?? true, cat));
}
function feedTail(target: Unit | ProjectId, demoOn: boolean, cat: Catalog): string {
  const queues = typeof target === 'string' ? queuesOf(target, cat) : [getQueueLegal(target.phaseId, cat)];
  const built = queues.filter((q) => q.saleState === 'built');
  const demo = demoOn ? ' Демо-проект: компания вымышленная.' : '';
  const first = need(queues[0], 'очередей');
  if (built.length && built.length === queues.length) {
    const dates = built.map((q) => dateText(need(q.rve, 'РВЭ').date));
    const when =
      built.length === 1
        ? `Дом введён в эксплуатацию ${dates[0]}.`
        : `Дома введены в эксплуатацию: ${built.map((q, i) => `${q.n}-я очередь — ${dates[i]}`).join('; ')}.`;
    return `Продавец — ${first.developerName}. ${when}${demo}`;
  }
  return `Застройщик — ${first.developerName}. Проектная декларация — на наш.дом.рф. Изображения — визуализация. Цена на ${dateText(cat.asOf)}, не оферта.${demo}`;
}

// ── Факты (D100, 50 §50.13) ──

/** Факты компании — единственный источник чисел «О компании» и главной */
export function companyFacts(cat: Catalog = getCatalog()): CompanyFacts {
  const { units } = byId(cat);
  const builtPh = cat.phases.filter((p) => p.saleState === 'built');
  const inBuilt = units.filter((u) => builtPh.some((p) => p.id === u.phaseId));
  const building = units.filter((u) => {
    const ph = phaseOf(u.phaseId, cat);
    return ph.state === 'unfinished' && ph.saleState !== 'concept';
  });
  const sum = (xs: readonly { area: number }[]) => Math.round(xs.reduce((s, x) => s + x.area, 0));
  const earlyM2 = cat.early.reduce((s, q) => s + q.m2, 0);
  const earlyUnits = cat.early.reduce((s, q) => s + q.units, 0);
  const onTime = (q: { keysFact?: string; keysByDdu?: string }) => !!q.keysFact && !!q.keysByDdu && q.keysFact <= q.keysByDdu;
  const queues = [...cat.early, ...builtPh];
  const deliveredM2 = earlyM2 + sum(inBuilt);
  const buildingM2 = sum(building);
  return {
    deliveredM2,
    deliveredM2Floor: Math.floor(deliveredM2 / 5000) * 5000,
    keys: { onTime: queues.filter(onTime).length, total: queues.length },
    handedOver: earlyUnits + inBuilt.filter((u) => u.status === 'sold').length,
    buildingM2,
    buildingM2Floor: Math.floor(buildingM2 / 5000) * 5000,
    buildingUnits: building.length,
    floorsMax: Math.max(...cat.buildings.filter((b) => b.kind === 'house').map((b) => b.floors)),
    ceilingsMin: Math.min(...units.filter((u) => u.saleState !== 'concept').map((u) => u.ceiling)),
    landHa: cat.company.landHa,
    team: cat.company.team,
    founded: cat.company.founded,
    earlyUnits,
    earlyM2,
  };
}

const range = (xs: number[]): [number, number] => [Math.min(...xs), Math.max(...xs)];
/** Сайтовые квартиры и ТХ ЖК (без concept) */
const siteUnits = (zhk: ProjectId, cat: Catalog) => byId(cat).units.filter((u) => u.projectId === zhk && u.saleState !== 'concept');
/** Цена «от» ЖК: свободные sale/built, у presale — цена со старта продаж (все лоты очереди свободны) */
const priceSet = (zhk: ProjectId, cat: Catalog) => {
  const site = siteUnits(zhk, cat);
  const sale = site.filter((u) => u.inSale);
  return sale.length ? sale : site.filter((u) => u.saleState === 'presale' && u.status === 'free');
};

/** «Факты о ЖК» (10 чисел, 50 §50.13): ВЛ — только vl-1 (D82) */
export function zhkFacts(zhk: ProjectId, cat: Catalog = getCatalog()): ZhkFacts {
  const p = projectOf(zhk, cat);
  const phases = sitePhases(zhk, cat);
  const site = siteUnits(zhk, cat);
  const houses = cat.buildings.filter((b) => b.kind === 'house' && phases.some((ph) => ph.id === b.phaseId));
  const prices = priceSet(zhk, cat);
  const unfinished = phases.filter((ph) => ph.state === 'unfinished').map((ph) => ph.readyQuarter);
  return {
    buildings: houses.length,
    floors: range(houses.map((b) => b.floors)),
    units: site.filter((u) => u.kind === 'apartment').length,
    townhouses: site.filter((u) => u.kind === 'townhouse').length,
    penthouses: site.filter((u) => u.format === 'penthouse').length,
    roofHouses: site.filter((u) => u.format === 'roofHouse').length,
    cityVillas: site.filter((u) => u.format === 'cityVilla').length,
    free: site.filter((u) => u.inSale).length,
    priceFrom: prices.length ? Math.min(...prices.map((u) => u.price)) : null,
    ppmFrom: prices.length ? Math.min(...prices.map((u) => u.ppm)) : null,
    area: range(site.map((u) => u.area)),
    ceiling: range(site.map((u) => u.ceiling)),
    kmFromMkad: p.kmFromMkad,
    minsToMkad: { am: p.minsToMkad.am, pm: p.minsToMkad.pm },
    readyQuarter: unfinished.length ? unfinished.reduce((a, b) => (b < a ? b : a)) : null,
    builtDates: phases.flatMap((ph) => (ph.saleState === 'built' && ph.rve ? [ph.rve.date] : [])),
  };
}

// ── Проекции ──

const OFFICE_KIND = (id: string, showroom?: boolean) => (showroom ? 'showroom' : id === 'office-main' ? 'office' : 'pavilion');

/** ZhkView: счётчики и диапазоны — по очередям без concept (D82) */
export function zhkView(zhk: ProjectId, cat: Catalog = getCatalog()): ZhkView {
  const p = projectOf(zhk, cat);
  const phases = sitePhases(zhk, cat);
  const all = cat.phases.filter((ph) => ph.projectId === zhk);
  const site = siteUnits(zhk, cat);
  const prices = priceSet(zhk, cat);
  const sale = site.filter((u) => u.inSale);
  const unfinished = phases.filter((ph) => ph.state === 'unfinished');
  const min = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x).sort()[0] ?? null;
  const office = need(
    cat.company.salesOffices.find((o) => o.id === p.salesOfficeId),
    `офиса ${p.salesOfficeId}`,
  );
  const saleState = projectSaleState(all.map((ph) => ph.saleState));
  const unfinishedBuildings = new Set(cat.buildings.filter((b) => unfinished.some((ph) => ph.id === b.phaseId)).map((b) => b.id));
  return {
    ...zhkRef(p),
    url: url.zhk(p),
    class: p.class,
    formats: p.formats,
    format: p.formats.includes('midrise') ? 'midrise' : 'club',
    saleState,
    locality: p.locality,
    address: p.address,
    highway: p.highway,
    km: p.kmFromMkad,
    minsToMkad: { am: p.minsToMkad.am, pm: p.minsToMkad.pm },
    usp: p.usp,
    finish: p.finish.base,
    ceiling: range(site.map((u) => u.ceiling)),
    queues: phases.map((ph) => ph.id),
    conceptQueues: all.filter((ph) => ph.saleState === 'concept').map((ph) => ph.id),
    readyQuarter: min(unfinished.map((ph) => ph.readyQuarter)),
    keysQuarter: min(unfinished.map((ph) => ph.keysByDdu)),
    salesStart: min(phases.filter((ph) => ph.saleState === 'presale').map((ph) => ph.salesStart)),
    counts: {
      units: site.filter((u) => u.kind === 'apartment').length,
      townhouses: site.filter((u) => u.kind === 'townhouse').length,
      free: sale.length,
      reserved: site.filter((u) => u.hasPage && u.status === 'reserved').length,
      freeTownhouses: sale.filter((u) => u.kind === 'townhouse').length,
    },
    priceFrom: prices.length ? Math.min(...prices.map((u) => u.price)) : null,
    priceTo: prices.length ? Math.max(...prices.map((u) => u.price)) : null,
    ppmFrom: prices.length ? Math.min(...prices.map((u) => u.ppm)) : null,
    area: range(site.map((u) => u.area)),
    office: { kind: OFFICE_KIND(office.id, office.showroom), id: office.id },
    gates: {
      chess: saleState === 'sale' && p.formats.includes('midrise') && sale.length > 24,
      hod: p.construction.some((c) => c.progress.some((x) => unfinishedBuildings.has(x.buildingId))),
    },
    seo: p.seo,
    developerName: phaseOf(need(phases[0], `очередей ${zhk}`).id, cat).developerName,
  };
}

/** LotView (квартира или ТХ) для страниц, карточек и фидов */
export function lotView(lotOrId: Unit | string, cat: Catalog = getCatalog()): LotView {
  const l = typeof lotOrId === 'string' ? byId(cat).lot.get(lotOrId) : lotOrId;
  if (!l || !isUnit(l)) throw new Error(`lotView: нет квартиры или ТХ ${String(lotOrId)}`);
  const p = projectOf(l.projectId, cat);
  const ph = phaseOf(l.phaseId, cat);
  const b = buildingOf(l.buildingId, cat);
  const offer = l.promoIds.map((id) => cat.offers.find((o) => o.id === id)).find((o) => o && isActive(o, cat.asOf));
  const planFile = `/plans/${p.id}-${l.planSlug}${l.mirrored ? '-m' : ''}`;
  return {
    id: l.id,
    kind: l.kind,
    url: url.lot({ zhk: p.slug, kind: l.kind, korpus: b.n, number: l.number }),
    zhk: zhkRef(p),
    queue: { id: ph.id, n: ph.n, saleState: ph.saleState },
    building: { id: b.id, n: b.n, name: b.name, floors: b.floors, kind: b.kind },
    section: l.kind === 'apartment' ? Number(/-s(\d+)$/.exec(l.sectionId)?.[1]) : null,
    sectionId: l.kind === 'apartment' ? l.sectionId : null,
    pos: l.kind === 'apartment' ? l.pos : null,
    number: l.number,
    floor: l.floor,
    floorTo: l.floorTo ?? null,
    floors: b.floors,
    status: l.status,
    statusDate: l.statusDate,
    updatedAt: l.updatedAt,
    area: l.area,
    areaLiving: l.areaLiving,
    areaKitchen: l.areaKitchen,
    plotArea: l.kind === 'townhouse' ? l.plotArea : null,
    ppm: l.ppm,
    price: l.price,
    priceOld: l.priceOld ?? null,
    priceExVat: l.priceExVat,
    vatRate: l.vatRate,
    areaBasis: l.areaBasis,
    title: unitTitle(l, l.area),
    titleShort: unitTitle(l, l.area, true),
    rooms: l.rooms,
    bedrooms: l.bedrooms,
    roomsLegal: l.roomsLegal,
    euro: l.euro,
    studio: l.studio,
    levels: l.levels,
    format: l.format,
    kLayout: l.kLayout,
    features: l.features,
    outdoor: l.outdoor,
    bathrooms: l.bathrooms,
    ceiling: l.ceiling,
    finish: l.finish,
    finishOptions: l.finishOptions.map((f) => ({ ...f, label: finishLabel(f.id) })),
    upgrades: l.finishOptions.map((f) => ({ label: finishLabel(f.id), total: f.total })),
    plan: {
      floorPlanId: l.floorPlanId,
      slug: l.planSlug,
      layoutId: l.layoutId,
      url: url.plan({ zhk: p.slug, slug: l.planSlug }),
      mirrored: l.mirrored,
      rotationDeg: l.rotationDeg,
      svg: `${planFile}.svg`,
      png: `${planFile}.png`,
    },
    explication: l.explication,
    views: l.views,
    orientation: l.orientation,
    view: l.view,
    promo: offer ? { slug: offer.id, chip: promoChip(offer.chip, offer), end: offer.end } : null,
    readyQuarter: ph.readyQuarter,
    keysByDdu: ph.saleState === 'built' ? null : (ph.keysByDdu ?? null),
    hasPage: l.hasPage,
    inSale: l.inSale,
  };
}

/** PlanView: состояние sale · presale · soldout, «от» — по свободным (presale — со старта продаж, soldout — нет цены) */
export function planView(fpId: string, cat: Catalog = getCatalog()): PlanView {
  const fp = need(byId(cat).floorPlan.get(fpId), `планировки ${fpId}`);
  const p = projectOf(fp.projectId, cat);
  const lay: Layout = need(cat.layouts[fp.layoutId], `планировки ${fp.layoutId}`);
  const lots = byId(cat).units.filter((u) => u.floorPlanId === fp.id && u.saleState !== 'concept');
  const free = lots.filter((u) => u.inSale);
  const presale = lots.length > 0 && lots.every((u) => u.saleState === 'presale');
  const priced = presale ? lots.filter((u) => u.status === 'free') : free;
  const floorsOf = priced.length ? priced : lots;
  const d = cat.derived?.[fp.layoutId];
  const queues = [...new Set(lots.map((u) => u.phaseId))].sort();
  const houses = new Map(free.map((u) => [u.buildingId, buildingOf(u.buildingId, cat).n]));
  return {
    id: fp.id,
    slug: fp.slug,
    url: url.plan({ zhk: p.slug, slug: fp.slug }),
    zhk: zhkRef(p),
    layoutId: fp.layoutId,
    title: unitTitle(lay, lay.areaNominal),
    titleShort: unitTitle(lay, lay.areaNominal, true),
    areaNominal: lay.areaNominal,
    rooms: lay.rooms,
    bedrooms: lay.bedrooms,
    roomsLegal: lay.roomsLegal,
    euro: lay.euro,
    studio: lay.studio,
    levels: lay.levels,
    format: lay.format,
    kLayout: lay.kLayout,
    features: lay.features,
    outdoor: lay.outdoor,
    bathrooms: lay.bathrooms,
    state: presale ? 'presale' : free.length ? 'sale' : 'soldout',
    priceFrom: priced.length ? Math.min(...priced.map((u) => u.price)) : null,
    priceTo: priced.length ? Math.max(...priced.map((u) => u.price)) : null,
    freeCount: free.length,
    lotsCount: lots.length,
    floors: floorsOf.length ? range(floorsOf.map((u) => u.floor)) : null,
    area: lots.length ? range(lots.map((u) => u.area)) : [lay.areaNominal, lay.areaNominal],
    queues,
    buildings: [...houses].map(([id, n]) => ({ id, n })).sort((a, b) => a.n - b.n),
    salesStart: presale ? (queues.map((q) => phaseOf(q, cat).salesStart).find(Boolean) ?? null) : null,
    explication: d ? d.rooms.map((r) => ({ name: r.name, area: r.area })) : null,
    svg: `/plans/${p.id}-${fp.slug}.svg`,
    png: `/plans/${p.id}-${fp.slug}.png`,
  };
}
/** Планировки ЖК на сайте (T06, T07): есть лоты в очередях не concept */
export const plansOf = (zhk: ProjectId, cat: Catalog = getCatalog()) =>
  cat.floorPlans
    .filter((f) => f.projectId === zhk && f.status === 'active')
    .map((f) => planView(f.id, cat))
    .filter((v) => v.lotsCount > 0);

/** Похожие планировки T07 (20 §20.9 блок 6): тот же ЖК, ± 1 комната или ± 15 % площади; ближе по площади — раньше */
export function similarPlans(fpId: string, n = 4, cat: Catalog = getCatalog()): PlanView[] {
  const me = planView(fpId, cat);
  return plansOf(me.zhk.id, cat)
    .filter((v) => v.id !== me.id && (Math.abs(v.rooms - me.rooms) <= 1 || Math.abs(v.areaNominal / me.areaNominal - 1) <= 0.15))
    .sort((a, b) => Math.abs(a.areaNominal - me.areaNominal) - Math.abs(b.areaNominal - me.areaNominal) || (a.id < b.id ? -1 : 1))
    .slice(0, n);
}

// ── Корпуса, коммерция, стройка, документы, POI ──

const FINISH_ADJ: Readonly<Record<LotView['finish'], string>> = {
  none: 'без отделки',
  prefinish: 'отделка предчистовая',
  final: 'отделка чистовая',
  design: 'отделка дизайнерская',
};

/** BuildingView: «О корпусе» T09, строки T10; concept — ошибка (D10, D82) */
export function buildingView(id: string, cat: Catalog = getCatalog()): BuildingView {
  const b = buildingOf(id, cat);
  const ph = phaseOf(b.phaseId, cat);
  if (ph.saleState === 'concept') throw new Error(`buildingView: ${id} в очереди concept (D10)`);
  const p = projectOf(b.projectId, cat);
  const units = byId(cat).units.filter((u) => u.buildingId === b.id);
  const free = units.filter((u) => u.inSale);
  const count = (s: Unit['status']) => units.filter((u) => u.status === s).length;
  const z = zhkView(p.id, cat);
  const chess = z.gates.chess && b.kind === 'house' && (b.n === 1 || free.length > 0) ? url.chess(p, b.n) : null;
  return {
    id: b.id,
    n: b.n,
    name: b.name,
    kind: b.kind,
    zhk: zhkRef(p),
    queue: { id: ph.id, n: ph.n, saleState: ph.saleState },
    state: ph.state,
    floors: b.floors,
    ceiling: b.ceiling,
    sections: cat.sections
      .filter((s) => s.buildingId === b.id)
      .map((s) => {
        const mine = units.filter((u) => u.kind === 'apartment' && u.sectionId === s.id);
        return { id: s.id, n: s.n, total: mine.length, free: mine.filter((u) => u.inSale).length };
      }),
    counts: { total: units.length, free: free.length, reserved: count('reserved'), sold: count('sold'), closed: count('closed') },
    priceFrom: free.length ? Math.min(...free.map((u) => u.price)) : null,
    priceTo: free.length ? Math.max(...free.map((u) => u.price)) : null,
    readyQuarter: ph.readyQuarter,
    keysByDdu: ph.saleState === 'built' ? null : (ph.keysByDdu ?? null),
    builtDate: ph.saleState === 'built' ? (ph.rve?.date ?? null) : null,
    finish: p.finish.base,
    chess,
    genplanFile: b.kind === 'house' ? `/plans/genplan-${p.id}-k${b.n}.svg` : null,
  };
}
/** Корпуса и блоки ТХ ЖК на сайте (без concept), по порядку */
export const buildingsOf = (zhk: ProjectId, cat: Catalog = getCatalog()) => {
  const phases = new Set(sitePhases(zhk, cat).map((p) => p.id));
  return cat.buildings.filter((b) => b.projectId === zhk && phases.has(b.phaseId)).map((b) => buildingView(b.id, cat));
};

const SECTION_FORMS = ['секция', 'секции', 'секций'] as const;
/**
 * Строка фактов корпуса T09 (50 §50.13): «Корпус 4: 9 этажей, 2 секции, 53 из 146 в продаже, ввод II кв. 2027,
 * отделка предчистовая»; сданный — «дом введён в эксплуатацию 14 октября 2024». Обычные пробелы — набор у вёрстки.
 */
export function buildingLine(b: BuildingView): string {
  const parts = [
    plural(b.floors, FORMS.floor),
    ...(b.kind === 'house' ? [plural(b.sections.length, SECTION_FORMS)] : []),
    `${b.counts.free} из ${b.counts.total} в продаже`,
    b.builtDate ? `дом введён в эксплуатацию ${dateText(b.builtDate)}` : `ввод ${quarterText(b.readyQuarter)}`,
    FINISH_ADJ[b.finish],
  ];
  return plainText(`${b.name}: ${parts.join(', ')}`);
}

/** Коммерческое помещение T25 (D24): цена с НДС и без, характеристики */
export function premisesView(l: Premises, cat: Catalog = getCatalog()): PremisesView {
  const p = projectOf(l.projectId, cat);
  const ph = phaseOf(l.phaseId, cat);
  const b = buildingOf(l.buildingId, cat);
  return {
    id: l.id,
    zhk: zhkRef(p),
    queue: { id: ph.id, n: ph.n, saleState: ph.saleState },
    building: { id: b.id, n: b.n, name: b.name },
    number: l.number,
    floor: l.floor,
    status: l.status,
    area: l.area,
    price: l.price,
    priceExVat: l.priceExVat,
    vatRate: l.vatRate,
    ppm: l.ppm,
    ceiling: l.ceiling,
    entrance: l.entrance,
    wetPoint: l.wetPoint,
    hood: l.hood,
    powerKw: l.powerKw,
    glazingM: l.glazingM,
    purposes: l.purposes,
    inSale: l.inSale,
  };
}
/** Таблица T25: помещения в продаже (или все), ЖК → корпус → номер */
export const premisesOf = (o: { projectId?: ProjectId; all?: boolean } = {}, cat: Catalog = getCatalog()): PremisesView[] =>
  commercial(o, cat).map((l) => premisesView(l, cat));

/** Ход строительства T11 (ЖК) и T24 (все): месяцы от новых к старым; проценты и стадии — только отсюда (D47) */
export function constructionOf(zhk?: ProjectId, cat: Catalog = getCatalog()): ConstructionView[] {
  return cat.projects
    .filter((p) => !zhk || p.id === zhk)
    .flatMap((p) =>
      p.construction.map((c): ConstructionView => ({
        id: c.id,
        zhk: zhkRef(p),
        date: c.date,
        month: c.date.slice(0, 7),
        text: c.text,
        progress: c.progress.map((x) => {
          const b = buildingOf(x.buildingId, cat);
          return { building: { id: b.id, n: b.n, name: b.name }, stage: x.stage, pct: x.pct, floorsDone: x.floorsDone ?? null };
        }),
        media: c.media,
      })),
    )
    .sort((a, b) => (a.date === b.date ? (a.zhk.id < b.zhk.id ? -1 : 1) : a.date < b.date ? 1 : -1));
}

/** Документы (T14, `/dokumenty/`, блок 8 лота): ЖК (`null` — компании), очередь, типы; concept-очередей нет в данных */
export function documentsOf(
  q: { projectId?: ProjectId | null; phaseId?: string; types?: readonly DocumentItem['type'][] } = {},
  cat: Catalog = getCatalog(),
): DocumentItem[] {
  return cat.documents.filter(
    (d) =>
      (q.projectId === undefined || d.projectId === q.projectId) &&
      (!q.phaseId || d.phaseIds.includes(q.phaseId)) &&
      (!q.types || q.types.includes(d.type)),
  );
}

/** POI ЖК (T12, FAQ «школы и сады»): «Легенда демо-проекта», оценка, не замер */
export const poiOf = (zhk: ProjectId, cat: Catalog = getCatalog()): Poi[] => projectOf(zhk, cat).poi;

// ── Посадочные T05, T05t, T16 (D94, 50 §50.4) → site/seo/landings.json ──

export interface Landing {
  path: string;
  t: 'T05' | 'T05t' | 'T16';
  zhk?: ProjectId;
  facet: string;
  count: number;
  share: number;
  parentShare?: number;
  zhkShare?: number;
}
export interface NearLanding extends Landing {
  /** Почему не прошла: count, parentShare, zhks, share, zhkShare, buildings */
  fail: string[];
}
export const LANDING_RULES = {
  tipMin: 3,
  maxParentShare: 0.8,
  facetMin: 5,
  facetZhks: 2,
  maxShare: 0.8,
  maxZhkShare: 0.8,
  dateMin: 10,
  dateBuildings: 2,
  nearMin: 2,
} as const;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Посадочные на эпоху каталога: прошли пороги (pages) и «у порога» — не прошли, ≥ 2 лотов (near) */
export function landings(cat: Catalog = getCatalog()): { pages: Landing[]; near: NearLanding[] } {
  const R = LANDING_RULES;
  const free = lotsOf({}, cat);
  const pages: Landing[] = [];
  const near: NearLanding[] = [];
  const put = (row: Landing, fail: string[]) => {
    if (!fail.length) pages.push(row);
    else if (row.count >= R.nearMin) near.push({ ...row, fail });
  };
  for (const p of cat.projects.filter((x) => sitePhases(x.id, cat).some((ph) => isPublicState(ph.saleState)))) {
    const parent = free.filter((u) => u.projectId === p.id);
    const apartments = parent.filter((u) => u.kind === 'apartment');
    const rows: [Landing['t'], string, Unit[]][] = [
      ...TIP.map((tip): [Landing['t'], string, Unit[]] => ['T05', tip, apartments.filter(TIP_MATCH[tip])]),
      ['T05t', 'taunhausy', parent.filter((u) => u.kind === 'townhouse')],
    ];
    for (const [t, facet, set] of rows) {
      const parentShare = parent.length ? set.length / parent.length : 0;
      const fail = [...(set.length < R.tipMin ? ['count'] : []), ...(parentShare > R.maxParentShare ? ['parentShare'] : [])];
      const path = t === 'T05' ? url.tip(p, facet as Tip) : url.townhouses(p);
      put({ path, t, zhk: p.id, facet, count: set.length, share: r3(set.length / free.length), parentShare: r3(parentShare) }, fail);
    }
  }
  const years = [...new Set(cat.phases.filter((ph) => ph.saleState === 'sale').map((ph) => ph.readyQuarter.slice(0, 4)))].sort();
  const facets = [...TIP, 'gotovye', ...years.map((y) => `sdacha-${y}`), 'pod-semeynuyu-ipoteku', 's-vysokimi-potolkami', 'taunhausy'];
  for (const facet of facets) {
    const set = free.filter(facetMatch(facet, cat));
    const per = new Map<ProjectId, number>();
    for (const u of set) per.set(u.projectId, (per.get(u.projectId) ?? 0) + 1);
    const zhkShare = set.length ? Math.max(...per.values()) / set.length : 0;
    const share = set.length / free.length;
    const dated = facet === 'gotovye' || facet.startsWith('sdacha-');
    const fail = [
      ...(set.length < R.facetMin ? ['count'] : []),
      ...(per.size < R.facetZhks ? ['zhks'] : []),
      ...(share > R.maxShare ? ['share'] : []),
      ...(zhkShare > R.maxZhkShare ? ['zhkShare'] : []),
      ...(dated && (new Set(set.map((u) => u.buildingId)).size < R.dateBuildings || set.length < R.dateMin) ? ['buildings'] : []),
    ];
    put({ path: url.facet(facet), t: 'T16', facet, count: set.length, share: r3(share), zhkShare: r3(zhkShare) }, fail);
  }
  return { pages, near };
}

// ── Токены 70 → данные (10 §10.26, 70 §70.18): legalTokens() и подстановка {token} ──

/**
 * Значение токена с типом: формат выбирает суффикс `{name:fmt}` (70 §70.0): дата — `text` «1 ноября 2026 года»
 * (по умолчанию), `date` «01.11.2026», `iso`; квартал — `q` «II квартал 2027 года» (по умолчанию), `qs` «II кв. 2027»
 */
export type Token =
  | { kind: 'text'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'date'; value: string }
  | { kind: 'quarter'; value: string };
export type LegalTokens = ReadonlyMap<string, Token>;
export type TokenFormat = 'text' | 'date' | 'iso' | 'q' | 'qs';
/** Область токенов: `queue.*` — очередь (QueueLegal), `program.*` и `creditor.*` — программа ипотеки */
export interface TokenScope {
  queue?: string;
  program?: MortgagePrograms['programs'][number]['id'];
}

/** `{company.legal.name}`, `{queue.rve.date:text}`; не трогает `{{d …}}` легенды (D7) и `${…}` кода */
export const TOKEN_RE = /(?<![{$])\{([a-zA-Z][\w-]*(?:\.[\w-]+)+|asOf)(?::([a-z]+))?\}(?!\})/g;

const ISO_D = /^\d{4}-\d{2}-\d{2}$/;
const ISO_Q = /^\d{4}-Q[1-4]$/;
const ROMAN_Q = ['I', 'II', 'III', 'IV'] as const;
const LAND: Readonly<Record<string, string>> = { own: 'собственность', lease: 'аренда' };
const CONTRACT: Readonly<Record<string, string>> = { ddu: 'ДДУ', dkp: 'ДКП' };

/** Ключ элемента массива объектов: id, число детей (ставки семейной) или номер с 1 */
const keyOf = (x: unknown, i: number) => {
  const o = x as { id?: string; children?: number };
  return o.id ?? o.children ?? i + 1;
};
/** Плоский словарь: скаляры по путям, массивы скаляров — `.1`, `.2` и целиком через запятую, объекты с id — по id */
function flatten(out: Map<string, Token>, prefix: string, v: unknown): void {
  if (v === null || v === undefined) return;
  if (typeof v === 'number') out.set(prefix, { kind: 'number', value: v });
  else if (typeof v === 'string')
    out.set(
      prefix,
      ISO_D.test(v) ? { kind: 'date', value: v } : ISO_Q.test(v) ? { kind: 'quarter', value: v } : { kind: 'text', value: v },
    );
  else if (typeof v === 'boolean') return;
  else if (Array.isArray(v)) {
    if (!v.length) return;
    if (v.every((x) => typeof x === 'number' || typeof x === 'string')) {
      v.forEach((x, i) => flatten(out, `${prefix}.${i + 1}`, x));
      const words = v.map((x) => (typeof x === 'number' ? formatNumber(x, { group4: false }) : x));
      out.set(prefix, {
        kind: 'text',
        value: words.length > 1 ? `${words.slice(0, -1).join(', ')} и ${words.at(-1)}` : `${words[0] ?? ''}`,
      });
    } else v.forEach((x, i) => flatten(out, `${prefix}.${keyOf(x, i)}`, x));
  } else for (const [k, x] of Object.entries(v)) flatten(out, `${prefix}.${k}`, x);
}

/**
 * Токены юридических текстов, страниц и оговорок (10 §10.26): `company.*` (D96, без salesOffices), `warranty.*`
 * (= company.warranty, 70 §70.13), `facts.*` (companyFacts), `market.*`, `mortgagePrograms.*`, `asOf`; с областью —
 * `queue.*` (QueueLegal) и `program.*`, `creditor.*`. ИНН и ОГРН — только company.legal (видимы в #rekvizity, D32).
 */
export function legalTokens(scope: TokenScope = {}, cat: Catalog = getCatalog()): LegalTokens {
  const out = new Map<string, Token>();
  flatten(out, 'company', { ...cat.company, salesOffices: undefined }); // офисы — проекция zhkView().office
  out.set('company.hours', { kind: 'text', value: `${hoursText(cat.company.hours)} по Москве` });
  out.set('company.processors', { kind: 'text', value: cat.company.processors.map((x, i) => (i ? lc(x.role) : x.role)).join(', ') });
  for (const [zk, [a, b]] of Object.entries(cat.company.partner.commissionPct))
    out.set(`company.partner.commissionPct.${zk}`, { kind: 'text', value: `${formatNumber(a)}${NDASH}${formatNumber(b)}` });
  flatten(out, 'warranty', cat.company.warranty);
  flatten(out, 'facts', companyFacts(cat));
  flatten(out, 'market', cat.market);
  const mp = mortgagePrograms(cat);
  flatten(out, 'mortgagePrograms', { asOf: mp.asOf, insurance: mp.insurance });
  out.set('asOf', { kind: 'date', value: cat.asOf });
  if (scope.queue) {
    const q = getQueueLegal(scope.queue, cat);
    flatten(out, 'queue', { ...q, contract: CONTRACT[q.contract], land: q.land ? { kind: LAND[q.land.kind], date: q.land.date } : null });
  }
  if (scope.program) {
    const pr = need(
      mp.programs.find((p) => p.id === scope.program && p.status === 'active'),
      `программы ${scope.program} (active)`,
    );
    const rate = pr.rate === 'market' ? cat.market.marketRate.value : pr.rate;
    flatten(out, 'program', { ...pr, rate, subsidyYears: pr.subsidyMonths ? pr.subsidyMonths / 12 : undefined, source: undefined });
    flatten(
      out,
      'creditor',
      mp.creditors.find((c) => c.id === pr.creditorId),
    );
  }
  return out;
}
const lc = (s: string) => (/^[А-ЯЁ][а-яё]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);

/** Текст токена по формату; несовместимый формат — ошибка */
export function tokenText(t: Token, fmt?: string): string {
  const bad = () => {
    throw new Error(`[legal-tokens] формат «${fmt}» не подходит к ${t.kind}`);
  };
  switch (t.kind) {
    case 'text':
      return fmt && fmt !== 'text' ? bad() : t.value;
    case 'number':
      return fmt ? bad() : formatNumber(t.value, { group4: false });
    case 'date':
      if (!fmt || fmt === 'text') return `${dateText(t.value)} года`;
      if (fmt === 'date') return dateShort(t.value);
      return fmt === 'iso' ? t.value : bad();
    case 'quarter': {
      if (fmt === 'qs') return quarterText(t.value);
      if (fmt && fmt !== 'q' && fmt !== 'text') return bad();
      const [y, n] = t.value.split('-Q');
      return `${ROMAN_Q[Number(n) - 1]} квартал ${y} года`;
    }
  }
}

/** Подстановка всех `{token}` в тексте; неизвестный токен — ошибка сборки (legal-tokens.test ловит раньше) */
export function fillTokens(text: string, tokens: LegalTokens): string {
  return text.replace(TOKEN_RE, (_, name: string, fmt?: string) => {
    const t = tokens.get(name);
    if (!t) throw new Error(`[legal-tokens] нет токена «${name}»`);
    return tokenText(t, fmt);
  });
}

// ── [legend-sync]: данные = SPEC §2 (гейт qa-gates, тест data) ──

export function legendSync(cat: Catalog = getCatalog()): string[] {
  const e: string[] = [];
  const L = LEGEND;
  const { units } = byId(cat);
  const eq = (what: string, got: number, want: number) => got !== want && e.push(`${what}: ${got}, по SPEC §2 — ${want}`);
  eq('квартир в данных', units.filter((u) => u.kind === 'apartment').length, L.apartments);
  eq('ТХ в данных', units.filter((u) => u.kind === 'townhouse').length, L.townhouses);
  for (const p of cat.projects) {
    const mine = units.filter((u) => u.projectId === p.id);
    const [ap, th] = L.units[p.id];
    eq(`${p.id}: квартир`, mine.filter((u) => u.kind === 'apartment').length, ap);
    eq(`${p.id}: ТХ`, mine.filter((u) => u.kind === 'townhouse').length, th);
    const site = L.site[p.id];
    if (site) {
      const f = zhkFacts(p.id, cat);
      eq(`${p.id}: квартир на сайте`, f.units, site[0]);
      eq(`${p.id}: ТХ на сайте`, f.townhouses, site[1]);
    }
    const count = (st: 'free' | 'reserved', kind: Unit['kind']) =>
      mine.filter((u) => u.kind === kind && u.hasPage && u.status === st).length;
    eq(`${p.id}: свободно`, count('free', 'apartment'), L.free[p.id][0]);
    eq(`${p.id}: свободно ТХ`, count('free', 'townhouse'), L.free[p.id][1]);
    eq(`${p.id}: бронь`, count('reserved', 'apartment'), L.reserved[p.id][0]);
    eq(`${p.id}: бронь ТХ`, count('reserved', 'townhouse'), L.reserved[p.id][1]);
    const pk = parking(p.id, cat);
    const allPk = cat.phases.filter((ph) => ph.projectId === p.id).reduce((s, ph) => s + ph.parking.count, 0);
    eq(`${p.id}: машино-мест`, allPk, L.parking[p.id][0]);
    eq(`${p.id}: машино-мест в продаже`, pk.free, L.parking[p.id][1]);
    eq(`${p.id}: кладовых в продаже`, storage(p.id, cat).free, L.storageFree[p.id]);
    const com = L.commercial[p.id];
    if (com) {
      eq(`${p.id}: помещений`, commercial({ projectId: p.id, all: true }, cat).length, com[0]);
      eq(`${p.id}: помещений в продаже`, commercial({ projectId: p.id }, cat).length, com[1]);
    }
    for (const [sub, want] of Object.entries(L.corridor[p.id])) {
      const pr = sub === 'main' ? p.pricing : sub === 'roof' ? p.pricing.roof : p.pricing.townhouse;
      if (!pr || pr.corridor[0] !== want[0] || pr.corridor[1] !== want[1])
        e.push(`${p.id} ${sub}: коридор данных ≠ §2.2 ${want.join('–')}`);
      const ppm = units.filter((u) => u.projectId === p.id && priceSub(u) === sub).map((u) => u.ppm);
      if (ppm.length && (Math.min(...ppm) < want[0] || Math.max(...ppm) > want[1]))
        e.push(`${p.id} ${sub}: ppm не вложен в коридор §2.2 (D3)`);
    }
    eq(`${p.id}: планировок`, cat.floorPlans.filter((f) => f.projectId === p.id).length, L.floorPlans[p.id]);
  }
  const pages = units.filter((u) => u.hasPage);
  eq('в продаже', units.filter((u) => u.inSale).length, L.inSale);
  eq('в брони', pages.filter((u) => u.status === 'reserved').length, L.reservedTotal);
  eq('страниц лотов', pages.length, L.lotPages);
  eq('страниц ТХ', pages.filter((u) => u.kind === 'townhouse').length, L.townhousePages);
  for (const [key, want] of Object.entries(L.statuses)) {
    const [phaseId, th] = key.split(':');
    const set = units.filter((u) => u.phaseId === phaseId && (th ? u.kind === 'townhouse' : u.kind === 'apartment'));
    const got = (['free', 'reserved', 'closed', 'sold'] as const).map((s) => set.filter((u) => u.status === s).length);
    if (got.join('/') !== want.join('/')) e.push(`${key}: статусы ${got.join('/')}, по 02 §8 — ${want.join('/')}`);
  }
  const f = companyFacts(cat);
  eq('ключи в срок', f.keys.onTime, L.facts.onTime);
  eq('очередей', f.keys.total, L.facts.total);
  eq('передано', f.handedOver, L.facts.handedOver);
  eq('строится квартир и ТХ', f.buildingUnits, L.facts.buildingUnits);
  if (Math.abs(f.deliveredM2 / L.facts.deliveredM2 - 1) > 0.1) e.push(`сдано м²: ${f.deliveredM2} вне ± 10 %`);
  if (Math.abs(f.buildingM2 / L.facts.buildingM2 - 1) > 0.1) e.push(`строится м²: ${f.buildingM2} вне ± 10 %`);
  if (f.deliveredM2Floor !== 100_000 || f.buildingM2Floor !== 95_000)
    e.push(`формулировки D100: «более ${f.deliveredM2Floor}», «≈ ${f.buildingM2Floor}»`);
  eq('ранних очередей', cat.early.length, L.early.queues);
  eq('квартир ранних очередей', f.earlyUnits, L.early.units);
  eq('м² ранних очередей', f.earlyM2, L.early.m2);
  eq('документов', cat.documents.length, L.documents);
  const states = Object.fromEntries(cat.phases.map((ph) => [ph.id, ph.saleState]));
  const want = {
    'sg-1': 'built',
    'sg-2': 'built',
    'sl-1': 'built',
    'tz-1': 'sale',
    'tz-2': 'sale',
    'oy-1': 'sale',
    'oy-2': 'sale',
    'vl-1': 'presale',
    'vl-2': 'concept',
  };
  for (const [id, s] of Object.entries(want)) if (states[id] !== s) e.push(`${id}: статус ${states[id]}, по §2.2 — ${s}`);
  return e;
}
