// Загрузчик каталога (10 §10.26): данные §10.4–10.24 после сдвига легенды (D7), лоты с производными (§10.13),
// планировки ЖК (FloorPlan), инварианты (schema.ts) — иначе сборка падает. Мемо на эпоху. Читает файлы с диска:
// модуль работает и в голом Node (scripts/catalog/client.mjs), и в сборке Astro, где import.meta.url указывает на
// бандл, — тогда каталог данных берётся от cwd (site/), как seo/epoch.lock в lib/legend.ts.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { legend, type Legend } from '../legend.ts';
import { BUILDINGS, FLOOR_TEMPLATES, HIGH_CEILING_M, LAYOUTS } from '../../data/catalog.config.ts';
import { company as companyRaw } from '../../data/company.ts';
import { VAT_COMMERCIAL, finishOptions, outdoorPart, priceExVat, round2 } from '../pricing.ts';
import { hasPage, inSale, placement, planSlug, saleState } from './status.ts';
import { invariants } from './schema.ts';
import {
  CatalogFile,
  Company,
  Derived,
  Documents,
  FEATURES,
  Market,
  MortgagePrograms,
  Offers,
  PROJECT_IDS,
  Root,
  withLegend,
  type ApartmentLot,
  type Building,
  type CommercialLot,
  type Declaration,
  type Developer,
  type DocumentItem,
  type EarlyQueue,
  type Feature,
  type FinishId,
  type FloorPlan,
  type FloorTemplate,
  type Format,
  type KLayout,
  type Layout,
  type Outdoor,
  type Phase,
  type Project,
  type ProjectId,
  type Promo,
  type SaleState,
  type Section,
  type TownhouseLot,
  type ViewPassport,
} from '../../types/catalog.ts';

const here = fileURLToPath(new URL('../../data/', import.meta.url));
export const DATA_DIR = existsSync(join(here, 'projects.yaml')) ? here : join(process.env.OKOEM_SITE_DIR ?? process.cwd(), 'src', 'data');
const file = (name: string) => readFileSync(join(DATA_DIR, name), 'utf8');
const optional = (name: string) => (existsSync(join(DATA_DIR, name)) ? file(name) : undefined);

// ── Типы загруженного каталога ──

export interface PhaseInfo extends Phase {
  projectId: ProjectId;
  saleState: SaleState;
  declaration: Declaration | null;
  developerId: string;
  developerName: string;
}

/** Общие производные лота (10 §10.13) */
export interface LotDerived {
  projectId: ProjectId;
  saleState: SaleState;
  hasPage: boolean;
  inSale: boolean;
  areaBasis: 'project' | 'actual'; // ДДУ — по проекту, ДКП — фактическая
  vatRate: number;
  priceExVat: number;
  updatedAt: string; // D93: max(statusDate, шаг цены очереди, старт и конец + 1 акций лота ≤ asOf) — updatedAtOf()
  readyQuarter: string; // ввод очереди (сдвинутый)
}
/** Производные квартиры и ТХ от планировки и корпуса */
export interface UnitDerived {
  floorPlanId: string;
  planSlug: string;
  bedrooms: number;
  rooms: number;
  euro: boolean;
  studio: boolean;
  roomsLegal: number | null;
  levels: 1 | 2 | 3;
  format: Format;
  kLayout: KLayout;
  outdoor: Outdoor[];
  bathrooms: number;
  ceiling: number;
  features: Feature[];
  mirrored: boolean;
  rotationDeg: number;
  finish: FinishId;
  finishOptions: { id: FinishId; ppmAdd: number; total: number }[];
  /** Экспликация лота: Σ комнат + Σ outdoor·k = area (D90); без геометрии plans — null */
  explication: { name: string; area: number }[] | null;
  view: ViewPassport & { asOf: string };
}
export type Unit = (ApartmentLot | TownhouseLot) & LotDerived & UnitDerived;
export type Premises = CommercialLot & LotDerived;
export type CatalogLot = Unit | Premises;
export const isUnit = (l: CatalogLot): l is Unit => l.kind !== 'commercial';

export interface Catalog {
  legend: Legend;
  asOf: string;
  company: Company;
  market: Market;
  /** mortgage-programs.json (buy, не сдвигается); нет файла — null, расчёты берут эталон MORTGAGE_REF (schema.ts) */
  mortgage: MortgagePrograms | null;
  early: EarlyQueue[];
  developers: Developer[];
  declarations: Declaration[];
  projects: Project[];
  phases: PhaseInfo[];
  buildings: readonly Building[];
  sections: Section[];
  templates: readonly FloorTemplate[];
  layouts: Readonly<Record<string, Layout>>;
  floorPlans: FloorPlan[];
  lots: CatalogLot[];
  offers: Promo[];
  documents: DocumentItem[];
  derived: Derived | null;
}

const FINISH_LABEL: Readonly<Record<FinishId, string>> = {
  none: 'Без отделки',
  prefinish: 'Предчистовая отделка',
  final: 'Чистовая отделка',
  design: 'Дизайнерская отделка',
};
export const finishLabel = (f: FinishId) => FINISH_LABEL[f];

/** Год сдвинутой даты — в номер документа вместо `{Y}` (10 §10.3) */
const year = (n: string, date: string) => n.replace('{Y}', date.slice(0, 4));

// ── Загрузка ──

const cache = new Map<string, Catalog>();
/** Каталог сборки (эпоха — lib/legend.ts), мемо */
export const getCatalog = (): Catalog => loadCatalog(legend());

/** Каталог на заданной эпохе: тесты и prebuild передают легенду явно */
export function loadCatalog(l: Legend = legend()): Catalog {
  const hit = cache.get(l.epoch);
  if (hit) return hit;
  const cat = withLegend(l, () => build(l));
  const errors = invariants(cat);
  if (errors.length) throw new Error(`[catalog] инварианты (${l.epoch}):\n${errors.slice(0, 30).join('\n')}`);
  cache.set(l.epoch, cat);
  return cat;
}

function build(l: Legend): Catalog {
  const asOf = l.asOf();
  const root = Root.parse(parse(file('projects.yaml')));
  const offers = Offers.parse(parse(file('offers.yaml')));
  const documents = Documents.parse(JSON.parse(file('documents.json'))).map((d) => ({ ...d, number: year(d.number, d.date) }));
  const market = Market.parse(JSON.parse(file('market.json')));
  const mortgageRaw = optional('mortgage-programs.json');
  const mortgage = mortgageRaw ? MortgagePrograms.parse(JSON.parse(mortgageRaw)) : null;
  const company = Company.parse(companyRaw);
  const derivedRaw = optional('plans/derived.json');
  const derived = derivedRaw ? Derived.parse(JSON.parse(derivedRaw)) : null;

  const declarations = root.declarations.map((d) => ({ ...d, rns: { ...d.rns, number: year(d.rns.number, d.rns.date) } }));
  const early = root.early.queues.map((q) => ({ ...q, rve: { ...q.rve, number: year(q.rve.number, q.rve.date) } }));
  const projects = root.projects.map((p) => ({
    ...p,
    phases: p.phases.map((ph) => (ph.rve ? { ...ph, rve: { ...ph.rve, number: year(ph.rve.number, ph.rve.date) } } : ph)),
    construction: p.construction.map((c) => ({ ...c, id: `${p.id}-${c.date.slice(0, 7)}` })),
  }));
  const dev = new Map(root.developers.map((d) => [d.id, d]));
  const decl = new Map(declarations.map((d) => [d.id, d]));
  const phases: PhaseInfo[] = projects.flatMap((p) =>
    p.phases.map((ph) => {
      const declaration = ph.declarationId ? (decl.get(ph.declarationId) ?? null) : null;
      const developerId = declaration?.developerId ?? p.developerId;
      return {
        ...ph,
        projectId: p.id,
        saleState: saleState(ph, declaration ?? undefined, asOf),
        declaration,
        developerId,
        developerName: dev.get(developerId)?.legalName ?? '',
      };
    }),
  );
  const phaseById = new Map(phases.map((ph) => [ph.id, ph]));
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const buildingById = new Map(BUILDINGS.map((b) => [b.id, b]));
  const sections: Section[] = BUILDINGS.flatMap((b) =>
    b.sections.map((s, i) => ({ id: `${b.id}-s${i + 1}`, buildingId: b.id, n: i + 1, ...s })),
  );
  const layouts: Record<string, Layout> = Object.fromEntries(
    Object.entries(LAYOUTS).map(([id, lay]) => {
      const d = derived?.[id];
      return [id, d ? { ...lay, areaNominal: d.areaNominal, target: { living: d.areaLiving, kitchen: d.areaKitchen } } : lay];
    }),
  );

  const raw = PROJECT_IDS.flatMap((zk) => {
    const f = CatalogFile.parse(JSON.parse(file(`catalog/${zk}.json`)));
    if (f.projectId !== zk) throw new Error(`catalog/${zk}.json: projectId ${f.projectId}`);
    return f.lots;
  });

  // планировки ЖК (D20): слаг от комнат и площади, коллизия в ЖК — суффикс -2
  const floorPlans: FloorPlan[] = [];
  const fpOf = new Map<string, FloorPlan>();
  for (const zk of PROJECT_IDS) {
    const used = new Set<string>();
    const ids = [...new Set(raw.flatMap((x) => (x.kind !== 'commercial' && x.id.startsWith(`${zk}-`) ? [x.layoutId] : [])))].sort();
    for (const layoutId of ids) {
      const lay = layouts[layoutId] ?? fail(`планировки ${layoutId}`);
      const base = planSlug(lay);
      let slug = base;
      for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
      used.add(slug);
      const fp: FloorPlan = { id: `${zk}-${slug}`, projectId: zk, layoutId, slug, status: 'active' };
      floorPlans.push(fp);
      fpOf.set(`${zk}:${layoutId}`, fp);
    }
  }

  const lots: CatalogLot[] = raw.map((x) => {
    const ph = phaseById.get(x.phaseId) ?? fail(`очереди ${x.phaseId}`);
    const p = projectById.get(ph.projectId) ?? fail(ph.projectId);
    const updatedAt = updatedAtOf(x.statusDate, [...ph.priceSteps.map((s) => s.date), ...promoPriceDates(x.promoIds, offers)], asOf);
    const common: LotDerived = {
      projectId: p.id,
      saleState: ph.saleState,
      hasPage: hasPage(x, ph.saleState),
      inSale: inSale(x, ph.saleState),
      areaBasis: ph.contract === 'dkp' ? 'actual' : 'project',
      vatRate: x.kind === 'commercial' ? VAT_COMMERCIAL : 0,
      priceExVat: x.kind === 'commercial' ? priceExVat(x.price, VAT_COMMERCIAL) : x.price,
      updatedAt,
      readyQuarter: ph.readyQuarter,
    };
    if (x.kind === 'commercial') return { ...x, ...common };
    const lay = layouts[x.layoutId] ?? fail(`планировки ${x.layoutId}`);
    const b = buildingById.get(x.buildingId) ?? fail(`корпуса ${x.buildingId}`);
    const pl = placement(lay.win, x.at) ?? fail(`placement ${x.id}`);
    const fp = fpOf.get(`${p.id}:${x.layoutId}`) ?? fail(`FloorPlan ${p.id}:${x.layoutId}`);
    const ceiling = lay.ceiling ?? b.ceiling;
    const extra = new Set<Feature>([...lay.features]);
    if (lay.bathrooms >= 2) extra.add('twoBaths');
    if (lay.guestWc) extra.add('guestWc');
    if (ceiling >= HIGH_CEILING_M) extra.add('highCeiling');
    const unit: UnitDerived = {
      floorPlanId: fp.id,
      planSlug: fp.slug,
      bedrooms: lay.bedrooms,
      rooms: lay.rooms,
      euro: lay.euro,
      studio: lay.studio,
      roomsLegal: lay.roomsLegal,
      levels: lay.levels,
      format: lay.format,
      kLayout: lay.kLayout,
      outdoor: lay.outdoor,
      bathrooms: lay.bathrooms,
      ceiling,
      features: FEATURES.filter((f) => extra.has(f)),
      mirrored: pl.mirrored,
      rotationDeg: pl.rotationDeg,
      finish: p.finish.base,
      finishOptions: finishOptions(x.price, x.area, p.finish.upgrades),
      explication: explication(derived?.[x.layoutId]?.rooms, lay, x.area),
      view: { ...x.view, asOf },
    };
    return { ...x, ...common, ...unit };
  });

  return {
    legend: l,
    asOf,
    company,
    market,
    mortgage,
    early,
    developers: root.developers,
    declarations,
    projects,
    phases,
    buildings: BUILDINGS,
    sections,
    templates: FLOOR_TEMPLATES,
    layouts,
    floorPlans,
    lots,
    offers,
    documents,
    derived,
  };
}

/**
 * Даты смены цены от акций лота (ревью data r3, r1 10.11; уточнение D93 — у ядра): старт — цена падает, день после
 * конца — возвращается. Отбор ≤ asOf — в updatedAtOf(): у идущей в счёт старт, у закончившейся — конец + 1
 */
export function promoPriceDates(promoIds: readonly string[], offers: readonly { id: string; start: string; end: string }[]): string[] {
  return promoIds.flatMap((id) => {
    const o = offers.find((x) => x.id === id);
    return o ? [o.start, new Date(Date.parse(`${o.end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)] : [];
  });
}

/**
 * D93: дата последнего изменения лота — максимум `statusDate` и дат смены цены ≤ asOf (шаги цены очереди, старт
 * и конец + 1 акций лота); будущие даты не в счёт. → `lastmod` T08 и `last-update-date` YRL
 */
export function updatedAtOf(statusDate: string, priceChanges: readonly string[], asOf: string): string {
  return priceChanges.reduce((a, d) => (d <= asOf && d > a ? d : a), statusDate);
}

/**
 * Экспликация (D90 п. 2): комнаты номинала × k, k = (area − Σout)/(areaNominal − Σout), round2; последняя комната
 * добирает остаток, чтобы Σ комнат + Σ строк наружного = area точно. Σout — сумма уже округлённых строк
 * `outdoorPart()` (их и видит покупатель), не сырое Σ area·k. Без геометрии plans (derived.json) — null
 */
export function explication(rooms: readonly { name: string; area: number }[] | undefined, lay: Layout, area: number) {
  if (!rooms?.length) return null;
  const outK = lay.outdoor.reduce((s, o) => s + outdoorPart(o), 0);
  const k = (area - outK) / (lay.areaNominal - outK);
  const out = rooms.map((r) => ({ name: r.name, area: round2(r.area * k) }));
  const last = out[out.length - 1];
  if (last) last.area = round2(area - outK - out.slice(0, -1).reduce((s, r) => s + r.area, 0));
  return out;
}

function fail(what: string): never {
  throw new Error(`[catalog] нет ${what}`);
}
