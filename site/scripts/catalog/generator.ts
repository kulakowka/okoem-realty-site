// Генератор каталога (10 §10.10): легенда + catalog.config.ts + plans/derived.json → лоты всех ЖК. Чистая функция от
// входа: время — только anchor легенды, случайность — только rng(ключ). Обход: ЖК → корпус (порядок config) → секция ↑ →
// этаж ↑ (first, typ, sb, top, roof) → pos ↑; ТХ — по units блока; коммерция — по корпусам. Корректора квот нет:
// штуки — вывод шаблонов, проверка — assertCapacity (до генерации) и инварианты (generate.test.ts, load.ts).
import { createHash } from 'node:crypto';
import { rng } from './rng.mjs';
import {
  BUILDINGS,
  COMMERCIAL,
  COMMERCIAL_PURPOSES,
  FLOOR_TEMPLATES,
  LAYOUTS,
  MIX_GROUPS,
  MIX_TARGET,
  SEED,
  UNITS_PER_BUILDING,
  mixGroup,
  type MixGroup,
} from '../../src/data/catalog.config.ts';
import {
  K_LAYOUT,
  K_VIEW,
  discounted,
  kArea,
  kFloor,
  kView,
  noise,
  ppmFrom,
  priceOf,
  round1,
  round100,
  round2,
} from '../../src/lib/pricing.ts';
import { isActive } from '../../src/lib/catalog/schema.ts';
import { SIDE_OFFSET, bandOf, horizonOf, noteOf, placement, rumb, saleState, sectorOf, sunHours } from '../../src/lib/catalog/status.ts';
import {
  PROJECT_IDS,
  type Building,
  type CatalogFileInput,
  type CatalogManifest,
  type Counts,
  type Derived,
  type FloorTemplate,
  type Layout,
  type LotInput,
  type Phase,
  type Project,
  type ProjectId,
  type Promo,
  type Root,
  type SaleState,
  type Side,
  type ViewId,
  type ViewPassport,
} from '../../src/types/catalog.ts';

export interface GenConfig {
  layouts: Readonly<Record<string, Layout>>;
  templates: readonly FloorTemplate[];
  buildings: readonly Building[];
}
export interface GenInput {
  /** projects.yaml, разобран без сдвига (`withLegend(IDENTITY, …)`) */
  root: Root;
  /** offers.yaml, без сдвига */
  offers: readonly Promo[];
  /** plans/derived.json — площади из геометрии (D75); нет файла — номинал и цели catalog.config.ts */
  derived?: Derived;
  /** sha256 входных файлов — в manifest.json */
  configSha256: string;
  config?: GenConfig;
  /** false — без assertCapacity (тест «удаление корпуса не меняет чужие лоты») */
  strict?: boolean;
}
export interface GenResult {
  lots: Readonly<Record<ProjectId, LotInput[]>>;
  manifest: CatalogManifest;
  /** Имя файла в src/data/catalog → содержимое */
  files: Readonly<Record<string, string>>;
}

type FloorKind = 'first' | 'typ' | 'sb' | 'top' | 'roof';
/** Позиция квартиры: шаблон этажа × этаж × pos */
export interface Slot {
  projectId: ProjectId;
  phaseId: string;
  buildingId: string;
  sectionId: string;
  kSection: number;
  floor: number;
  floorKind: FloorKind;
  pos: number;
  layoutId: string;
  at: string;
  /** стороны окон для score статуса, если у шаблона есть `statusAs` (D137 п. 5); нет — `at` */
  statusAt?: string;
}

const ALLOWED: Readonly<Record<Layout['kLayout'], readonly FloorKind[]>> = {
  std: ['first', 'typ', 'sb', 'top'],
  corner: ['first', 'typ', 'sb', 'top'],
  through: ['first', 'typ', 'sb', 'top'],
  garden: ['first'],
  villa: ['first'],
  terrace: ['top', 'sb'],
  ph: ['top'],
  ph2: ['top'],
  roof: ['roof'],
  roofCorner: ['roof'],
  th: [],
  thEnd: [],
};
const GROUP_ORDER = [...MIX_GROUPS, 'th'] as const;
type Group = MixGroup | 'th';
const POPULARITY: Readonly<Record<Group, number>> = {
  studio: 0.9,
  '1': 1.0,
  '2': 0.9,
  '3': 0.6,
  '4': 0.4,
  garden: 0.4,
  terrace: 0.3,
  ph: 0.2,
  th: 0.5,
};

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const addDays = (iso: string, n: number) => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY);
const lerp = ([a, b]: readonly [number, number], u: number) => a + (b - a) * u;
const parseStack = (s: string | undefined) =>
  (s ?? '')
    .split(' ')
    .filter(Boolean)
    .map((p) => {
      const m = /^([LT]\d{2})([TRBL]+)$/.exec(p);
      if (!m?.[1] || !m[2]) throw new Error(`шаблон этажей: позиция «${p}»`);
      return { layoutId: m[1], at: m[2] };
    });

/** Этажи секции: first — 1; typ — 2…n−1 (при sb — 2…n−2); sb — n−1; top — n; roof — n+1 (ДнК) */
export function floorsOf(t: FloorTemplate, floors: number): [FloorKind, number][] {
  const out: [FloorKind, number][] = [['first', 1]];
  for (let f = 2; f <= (t.sb ? floors - 2 : floors - 1); f++) out.push(['typ', f]);
  if (t.sb) out.push(['sb', floors - 1]);
  out.push(['top', floors]);
  if (t.roof) out.push(['roof', floors + 1]);
  return out;
}

/** Позиции всех квартир (без ТХ и коммерции) в порядке обхода */
export function slotsOf(cfg: GenConfig, projects: readonly Project[]): Slot[] {
  const tpl = new Map(cfg.templates.map((t) => [t.id, t]));
  const slots: Slot[] = [];
  for (const p of projects)
    for (const b of cfg.buildings.filter((x) => x.projectId === p.id && x.kind === 'house'))
      b.sections.forEach((s, si) => {
        const t = tpl.get(s.templateId);
        if (!t) throw new Error(`${b.id}: нет шаблона ${s.templateId}`);
        const sectionId = `${b.id}-s${si + 1}`;
        for (const [floorKind, floor] of floorsOf(t, b.floors)) {
          const row = parseStack(t[floorKind]);
          const was = t.statusAs?.[floorKind];
          const sold = was ? parseStack(was) : undefined;
          if (sold && (sold.length !== row.length || sold.some((x, i) => x.layoutId !== row[i]?.layoutId)))
            throw new Error(`шаблон ${t.id}: statusAs.${floorKind} — другие планировки по pos, чем ${floorKind}`);
          row.forEach(({ layoutId, at }, i) =>
            slots.push({
              projectId: p.id,
              phaseId: b.phaseId,
              buildingId: b.id,
              sectionId,
              kSection: s.kSection,
              floor,
              floorKind,
              pos: i + 1,
              layoutId,
              at,
              ...(sold && sold[i]!.at !== at ? { statusAt: sold[i]!.at } : {}),
            }),
          );
        }
      });
  return slots;
}

/**
 * Ёмкость до генерации (10 §10.8): размещение по kLayout, placement(), квартир в корпусе = §10.5, доли ± 2 п. п.,
 * все 50 FloorPlan. Возвращает ошибки вида «tz-k4-s3 top L22: garden не на этаже 1».
 */
export function assertCapacity(cfg: GenConfig, root: Root): string[] {
  const errors: string[] = [];
  const slots = slotsOf(cfg, root.projects);
  const where: Readonly<Record<string, string>> = {
    garden: 'на этаже 1',
    villa: 'на этаже 1',
    terrace: 'на top/sb',
    ph: 'на top',
    ph2: 'на top',
    roof: 'на кровле',
    roofCorner: 'на кровле',
  };
  for (const s of slots) {
    const l = cfg.layouts[s.layoutId];
    if (!l) {
      errors.push(`${s.sectionId} ${s.floorKind} ${s.layoutId}: нет планировки`);
      continue;
    }
    if (!ALLOWED[l.kLayout].includes(s.floorKind))
      errors.push(`${s.sectionId} ${s.floorKind} ${s.layoutId}: ${l.kLayout} не ${where[l.kLayout] ?? 'в квартире'}`);
    if (!placement(l.win, s.at)) errors.push(`${s.sectionId} ${s.floorKind} ${s.layoutId} ${s.at}: нет placement для win ${l.win}`);
  }
  const per = new Map<string, number>();
  for (const s of slots) per.set(s.buildingId, (per.get(s.buildingId) ?? 0) + 1);
  for (const [b, n] of Object.entries(UNITS_PER_BUILDING))
    if (per.get(b) !== n) errors.push(`${b}: квартир ${per.get(b) ?? 0}, нужно ${n}`);
  for (const b of cfg.buildings.filter((x) => x.kind === 'townhouseBlock'))
    for (const [i, u] of (b.units ?? []).entries()) {
      const l = cfg.layouts[u];
      if (!l || (l.kLayout !== 'th' && l.kLayout !== 'thEnd')) errors.push(`${b.id}-${i + 1}: ${u} — не ТХ`);
      else if (!placement(l.win, thAt(l, i))) errors.push(`${b.id}-${i + 1}: нет placement ${u}`);
    }
  // доли — от квартир ЖК на сайте (ВЛ — без concept, D82)
  const concept = new Set(
    root.projects.flatMap((p) => p.phases.filter((ph) => !ph.declarationId && ph.state !== 'commissioned').map((ph) => ph.id)),
  );
  for (const p of root.projects) {
    const site = slots.filter((s) => s.projectId === p.id && !concept.has(s.phaseId));
    const got = new Map<MixGroup, number>();
    for (const s of site) {
      const g = mixGroup(cfg.layouts[s.layoutId] ?? fail(s.layoutId));
      got.set(g, (got.get(g) ?? 0) + 1);
    }
    const target = MIX_TARGET[p.id];
    for (const g of MIX_GROUPS) {
      const share = (100 * (got.get(g) ?? 0)) / site.length;
      const t = target[g];
      if (t === undefined ? share > 0 : Math.abs(share - t) > 2)
        errors.push(`${p.id} ${g}: доля ${share.toFixed(1)} %, цель ${t ?? 0} % ± 2 п. п.`);
    }
  }
  const plans = new Set(slots.map((s) => `${s.projectId}:${s.layoutId}`));
  for (const b of cfg.buildings) for (const u of b.units ?? []) plans.add(`${b.projectId}:${u}`);
  if (plans.size !== 50) errors.push(`FloorPlan: ${plans.size}, нужно 50`);
  return errors;
}
function fail(what: string): never {
  throw new Error(`генератор: нет ${what}`);
}

/** Фасады ТХ: торцы TLB (первый) и TRB (последний), рядовые TB */
const thAt = (l: Layout, i: number) => (l.kLayout === 'thEnd' ? (i === 0 ? 'TLB' : 'TRB') : 'TB');

/** Сторона по букве: переопределение корпуса (в т. ч. [ниже, с этажа N, выше]) или сторона ЖК */
function viewAt(p: Project, b: Building, side: Side, floor: number): ViewId {
  const o = b.views?.[side];
  if (o === undefined) return p.views.sides[side];
  if (typeof o === 'string') return o;
  const [below, from, above] = o;
  return floor >= from ? above : below;
}

interface Work {
  lot: LotInput;
  group: Group;
  score: number;
  uDate: number;
  ppmBase: number;
}

/** Генерация: детерминированно, повтор — тот же sha256 */
export function generate(input: GenInput): GenResult {
  const cfg: GenConfig = input.config ?? { layouts: LAYOUTS, templates: FLOOR_TEMPLATES, buildings: BUILDINGS };
  const { root } = input;
  const anchor = root.legend.anchor;
  const errors = input.strict === false ? [] : assertCapacity(cfg, root);
  if (errors.length) throw new Error(`assertCapacity:\n${errors.join('\n')}`);

  const decl = new Map(root.declarations.map((d) => [d.id, d]));
  const phaseOf = new Map(root.projects.flatMap((p) => p.phases.map((ph) => [ph.id, ph] as const)));
  const stateOf = (ph: Phase): SaleState => saleState(ph, ph.declarationId ? decl.get(ph.declarationId) : undefined, anchor);
  const layoutOf = (id: string) => {
    const l = cfg.layouts[id] ?? fail(`планировки ${id}`);
    const d = input.derived?.[id];
    return d ? { ...l, areaNominal: d.areaNominal, target: { living: d.areaLiving, kitchen: d.areaKitchen } } : l;
  };
  const tplById = new Map(cfg.templates.map((t) => [t.id, t]));

  const work: Work[] = [];
  for (const p of root.projects) {
    const houses = cfg.buildings.filter((b) => b.projectId === p.id && b.kind === 'house');
    const hasMid = houses.some((b) => b.floors >= 7);
    const hasRoof = houses.some((b) => b.sections.some((s) => tplById.get(s.templateId)?.roof));
    const passport = (b: Building, at: string, floor: number, views: ViewId[], roof: boolean, ph: boolean): ViewPassport => {
      // лучшая сторона по K_view, при равенстве — первая по буквам at; ДнК — долина
      const side = roof ? 'valley' : views.reduce((best, v) => (K_VIEW[v] > K_VIEW[best] ? v : best));
      const band = bandOf(floor, b.floors, roof || ph);
      const list = p.views.horizonKm[side] ?? fail(`horizonKm.${side} у ${p.id}`);
      const horizonKm = horizonOf(list, band, { hasMid, hasRoof });
      const az = b.azimuthDeg ?? p.views.azimuthDeg;
      return {
        side,
        band,
        horizonKm,
        openSectorDeg: sectorOf(side, band, b.floors, p.views.sectorDeg),
        sunHoursMarch: sunHours(
          [...at].map((s) => az + (SIDE_OFFSET[s] ?? 0)),
          band,
        ),
        note: noteOf(side, horizonKm, p.views.near),
      };
    };
    const unitAreas = (l: Layout, delta: number) => {
      const area = round1(l.areaNominal + (Math.floor(5 * delta) - 2) * 0.1);
      const outK = l.outdoor.reduce((s, o) => s + o.area * o.k, 0);
      const k = (area - outK) / (l.areaNominal - outK);
      return {
        area,
        areaLiving: round2(l.target.living * k),
        areaKitchen: l.target.kitchen === null ? null : round2(l.target.kitchen * k),
      };
    };
    const orientationOf = (b: Building, at: string) =>
      [...at].map((s) => rumb((b.azimuthDeg ?? p.views.azimuthDeg) + (SIDE_OFFSET[s] ?? 0)));

    // квартиры: номер сквозной в корпусе — секции ↑, этажи снизу вверх (кровля последней), pos ↑
    const byBuilding = new Map<string, number>();
    for (const s of slotsOf(cfg, [p])) {
      const b = cfg.buildings.find((x) => x.id === s.buildingId) ?? fail(s.buildingId);
      const l = layoutOf(s.layoutId);
      const number = (byBuilding.get(b.id) ?? 0) + 1;
      byBuilding.set(b.id, number);
      const r = rng(`lot:${s.sectionId}:${s.floor}:${s.pos}`);
      const [delta, u2, uStatus, uDate] = [r(), r(), r(), r()];
      const u1 = rng(`riser:${s.sectionId}:${s.pos}`)();
      const roof = s.floorKind === 'roof';
      const views = [...new Set([...s.at].map((c) => viewAt(p, b, c as Side, s.floor)))];
      const pr = roof ? (p.pricing.roof ?? fail(`pricing.roof у ${p.id}`)) : p.pricing;
      const kv = roof ? K_VIEW.valley : kView(views);
      const ka = roof ? 1 : kArea(l.areaNominal, p.pricing.areaAnchor, p.pricing.areaSlope);
      const ppmBase = ppmFrom(pr.base, pr.lambda, [
        roof ? 1 : kFloor(s.floor, b.floors),
        kv,
        K_LAYOUT[l.kLayout],
        ka,
        s.kSection,
        noise(u1, u2),
      ]);
      const areas = unitAreas(l, delta);
      const lot: LotInput = {
        id: `${b.id}-${number}`,
        kind: 'apartment',
        phaseId: b.phaseId,
        buildingId: b.id,
        number,
        floor: s.floor,
        status: 'free',
        statusDate: anchor,
        ppm: ppmBase,
        price: priceOf(areas.area, ppmBase),
        promoIds: [],
        area: areas.area,
        sectionId: s.sectionId,
        pos: s.pos,
        ...(l.levels > 1 ? { floorTo: s.floor + l.levels - 1 } : {}),
        layoutId: l.id,
        at: s.at,
        areaLiving: areas.areaLiving,
        areaKitchen: areas.areaKitchen,
        views,
        orientation: orientationOf(b, s.at),
        view: passport(b, s.at, s.floor, views, roof, l.format === 'penthouse'),
      };
      const floorNorm = Math.min(1, (s.floor - 1) / (b.floors - 1));
      const group = mixGroup(l);
      // статус — по раскладке продаж (statusAs, D137 п. 5), вид и цена — по нынешней
      const kvStatus = s.statusAt ? kView([...new Set([...s.statusAt].map((c) => viewAt(p, b, c as Side, s.floor)))]) : kv;
      work.push({ lot, group, score: score(floorNorm, kvStatus, group, uStatus), uDate, ppmBase });
    }

    // таунхаусы: номер в блоке
    for (const b of cfg.buildings.filter((x) => x.projectId === p.id && x.kind === 'townhouseBlock'))
      for (const [i, u] of (b.units ?? []).entries()) {
        const l = layoutOf(u);
        const n = i + 1;
        const at = thAt(l, i);
        const r = rng(`th:${b.id}:${n}`);
        const [delta, u2, uStatus, uDate, uPlot] = [r(), r(), r(), r(), r()];
        const u1 = rng(`riser:${b.id}:${n}`)();
        const views = [...new Set([...at].map((c) => viewAt(p, b, c as Side, 1)))];
        const pr = p.pricing.townhouse ?? fail(`pricing.townhouse у ${p.id}`);
        const kv = kView(views);
        const ppmBase = ppmFrom(pr.base, pr.lambda, [1, kv, K_LAYOUT[l.kLayout], 1, 1, noise(u1, u2)]);
        const areas = unitAreas(l, delta);
        const lot: LotInput = {
          id: `${b.id}-${n}`,
          kind: 'townhouse',
          phaseId: b.phaseId,
          buildingId: b.id,
          number: n,
          floor: 1,
          status: 'free',
          statusDate: anchor,
          ppm: ppmBase,
          price: priceOf(areas.area, ppmBase),
          promoIds: [],
          area: areas.area,
          ...(l.levels > 1 ? { floorTo: l.levels } : {}),
          layoutId: l.id,
          at,
          areaLiving: areas.areaLiving,
          areaKitchen: areas.areaKitchen,
          views,
          orientation: orientationOf(b, at),
          view: passport(b, at, 1, views, false, false),
          plotArea: (l.plot ?? fail(`участок ${l.id}`)) + Math.floor(5 * uPlot) * 4,
        };
        work.push({ lot, group: 'th', score: score(0, kv, 'th', uStatus), uDate, ppmBase });
      }
  }

  assignStatuses(work, (id) => phaseOf.get(id) ?? fail(`очереди ${id}`));
  for (const w of work)
    w.lot.statusDate = statusDate(
      w.lot.status,
      stateOf(phaseOf.get(w.lot.phaseId) ?? fail(w.lot.phaseId)),
      phaseOf.get(w.lot.phaseId)?.salesStart,
      anchor,
      w.uDate,
    );
  applyPromos(work, input.offers, anchor, (id) => layoutOf(id));

  const commercial = commercialLots(cfg, root, anchor, stateOf, (id) => phaseOf.get(id) ?? fail(id));
  const lots = Object.fromEntries(
    PROJECT_IDS.map((zk) => [
      zk,
      [...work.filter((w) => w.lot.id.startsWith(`${zk}-`)).map((w) => w.lot), ...commercial.filter((c) => c.id.startsWith(`${zk}-`))],
    ]),
  ) as Record<ProjectId, LotInput[]>;
  return { lots, ...serialize(lots, input.configSha256) };
}

/** score = 0,35·этаж + 0,25·вид + 0,20·спрос группы + 0,20·u (10 §10.10 п. 4) */
const score = (floorNorm: number, kv: number, g: Group, u: number) =>
  0.35 * floorNorm + 0.25 * ((kv - 0.96) / 0.12) + 0.2 * POPULARITY[g] + 0.2 * u;

/** Наибольший остаток: квота q по группам пропорционально размеру; равенство — порядок групп */
export function largestRemainder(q: number, sizes: readonly (readonly [string, number])[]): Map<string, number> {
  const total = sizes.reduce((s, [, n]) => s + n, 0);
  const raw = sizes.map(([g, n], i) => ({ g, x: total ? (q * n) / total : 0, i }));
  const out = new Map(raw.map(({ g, x }) => [g, Math.floor(x)]));
  const rest = q - [...out.values()].reduce((a, b) => a + b, 0);
  const order = [...raw].sort((a, b) => b.x - Math.floor(b.x) - (a.x - Math.floor(a.x)) || a.i - b.i);
  for (let i = 0; i < rest; i++) {
    const g = order[i]?.g;
    if (g !== undefined) out.set(g, (out.get(g) ?? 0) + 1);
  }
  return out;
}

/** Статусы по квотам очереди, отдельно квартиры и ТХ: в группе по score ↓, id ↑ — sold, closed, reserved, остальные free */
function assignStatuses(work: Work[], phase: (id: string) => Phase) {
  const queues = new Map<string, Work[]>();
  for (const w of work) {
    const key = `${w.lot.phaseId}${w.lot.kind === 'townhouse' ? ':th' : ''}`;
    queues.set(key, [...(queues.get(key) ?? []), w]);
  }
  for (const [key, arr] of queues) {
    const [phaseId = '', th] = key.split(':');
    const ph = phase(phaseId);
    const quota = th ? (ph.salesTh ?? fail(`salesTh у ${phaseId}`)) : ph.sales;
    const groups = new Map<Group, Work[]>();
    for (const w of arr) groups.set(w.group, [...(groups.get(w.group) ?? []), w]);
    const sizes = GROUP_ORDER.filter((g) => groups.has(g)).map((g) => [g, groups.get(g)?.length ?? 0] as const);
    const F = largestRemainder(quota.free, sizes);
    const R = largestRemainder(quota.reserved, sizes);
    const C = largestRemainder(quota.closed, sizes);
    for (const [g, n] of sizes) {
      const f = F.get(g) ?? 0;
      const rs = R.get(g) ?? 0;
      const c = C.get(g) ?? 0;
      const sold = n - f - rs - c;
      if (sold < 0) throw new Error(`${key} ${g}: квоты больше лотов`);
      const items = [...(groups.get(g) ?? [])].sort((a, b) => b.score - a.score || (a.lot.id < b.lot.id ? -1 : 1));
      items.forEach((w, i) => {
        w.lot.status = i < sold ? 'sold' : i < sold + c ? 'closed' : i < sold + c + rs ? 'reserved' : 'free';
      });
    }
  }
}

/** Дата статуса (D93, ≤ anchor): free — max(старт, anchor − ⌊u·365⌋); бронь — ≤ 72 ч; sold — между стартом и anchor */
function statusDate(status: LotInput['status'], state: SaleState, salesStart: string | undefined, anchor: string, u: number): string {
  if (state === 'presale' || state === 'concept' || !salesStart) return anchor;
  if (status === 'free') {
    const d = addDays(anchor, -Math.floor(u * 365));
    return d > salesStart ? d : salesStart;
  }
  if (status === 'reserved') return addDays(anchor, -Math.floor(u * 3));
  if (status === 'sold') return addDays(salesStart, Math.floor(u * daysBetween(salesStart, anchor)));
  return salesStart;
}

/** Акции, активные на anchor, — лотам free/reserved под appliesTo; одна акция на лот; limit — первые по (price ↑, id ↑) */
function applyPromos(work: Work[], offers: readonly Promo[], anchor: string, layout: (id: string) => Layout) {
  const taken = new Set<string>();
  for (const o of offers) {
    if (!isActive(o, anchor)) continue;
    const a = o.appliesTo;
    let hit = work.filter(({ lot }) => {
      if (taken.has(lot.id) || (lot.status !== 'free' && lot.status !== 'reserved') || lot.kind === 'commercial') return false;
      if (!a.projectIds.some((zk) => lot.id.startsWith(`${zk}-`)) || !(a.kinds as readonly string[]).includes(lot.kind)) return false;
      const l = layout(lot.layoutId);
      return (a.features ?? []).every((f) => l.features.includes(f)) && (!a.formats || (a.formats as readonly string[]).includes(l.format));
    });
    if (o.limit) hit = [...hit].sort((x, y) => x.lot.price - y.lot.price || (x.lot.id < y.lot.id ? -1 : 1)).slice(0, o.limit);
    for (const w of hit) {
      const d = discounted(w.lot.area, w.ppmBase, o.discount.value);
      Object.assign(w.lot, { ppm: d.ppm, price: d.price, priceOld: d.priceOld, promoIds: [o.id] });
      taken.add(w.lot.id);
    }
  }
  // ключи в порядке схемы: priceOld — сразу после price
  for (const w of work) if (w.lot.priceOld !== undefined) w.lot = reorder(w.lot);
}
const reorder = (lot: LotInput): LotInput => {
  const { priceOld, promoIds, ...rest } = lot as LotInput & { priceOld?: number };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    out[k] = v;
    if (k === 'price') Object.assign(out, { priceOld, promoIds });
  }
  return out as LotInput;
};

/** Коммерция (10 §10.15): r = rng(`com:{корпус}:{n}`) → площадь, ppm, мощность, вход, мокрая точка, вытяжка, порядок продаж, дата */
function commercialLots(
  cfg: GenConfig,
  root: Root,
  anchor: string,
  stateOf: (ph: Phase) => SaleState,
  phase: (id: string) => Phase,
): LotInput[] {
  const out: LotInput[] = [];
  for (const p of root.projects) {
    const spec = COMMERCIAL[p.id];
    if (!spec) continue;
    const items: { lot: LotInput; u7: number; u8: number }[] = [];
    let k = 0;
    for (const b of cfg.buildings.filter((x) => x.projectId === p.id))
      for (let n = 1; n <= (spec.perBuilding[b.id] ?? 0); n++) {
        const r = rng(`com:${b.id}:${n}`);
        const u = Array.from({ length: 8 }, () => r());
        const [u1 = 0, u2 = 0, u3 = 0, u4 = 0, u5 = 0, u6 = 0, u7 = 0, u8 = 0] = u;
        const area = round1(lerp(spec.area, u1));
        const ppm = round100(lerp(spec.ppm, u2));
        items.push({
          lot: {
            id: `${b.id}-p${n}`,
            kind: 'commercial',
            phaseId: b.phaseId,
            buildingId: b.id,
            number: n,
            floor: 1,
            status: 'free',
            statusDate: anchor,
            ppm,
            price: priceOf(area, ppm),
            promoIds: [],
            area,
            ceiling: spec.ceiling,
            entrance: u4 >= 0.5 ? 'street+yard' : 'street',
            wetPoint: u5 >= 0.3,
            hood: u6 >= 0.6,
            powerKw: Math.round(lerp(spec.powerKw, u3)),
            glazingM: round1(area / 12),
            purposes: [...(COMMERCIAL_PURPOSES[k++ % COMMERCIAL_PURPOSES.length] ?? [])],
          },
          u7,
          u8,
        });
      }
    const sold = new Set(
      [...items]
        .sort((a, b) => b.u7 - a.u7 || (a.lot.id < b.lot.id ? -1 : 1))
        .slice(0, items.length - spec.free)
        .map((x) => x.lot.id),
    );
    for (const it of items) {
      it.lot.status = sold.has(it.lot.id) ? 'sold' : 'free';
      const ph = phase(it.lot.phaseId);
      it.lot.statusDate = statusDate(it.lot.status, stateOf(ph), ph.salesStart, anchor, it.u8);
      out.push(it.lot);
    }
  }
  return out;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Файлы: лот на строку, ключи в порядке схемы; manifest — sha256 файлов и счётчики очередей */
function serialize(lots: Record<ProjectId, LotInput[]>, configSha256: string): Pick<GenResult, 'manifest' | 'files'> {
  const files: Record<string, string> = {};
  for (const zk of PROJECT_IDS) {
    const head: Omit<CatalogFileInput, 'lots'> = { v: 1, projectId: zk };
    files[`${zk}.json`] = `${JSON.stringify(head).slice(0, -1)},"lots":[\n${lots[zk].map((l) => JSON.stringify(l)).join(',\n')}\n]}\n`;
  }
  const counts: Record<string, Counts> = {};
  for (const l of PROJECT_IDS.flatMap((zk) => lots[zk])) {
    const key = `${l.phaseId}${l.kind === 'townhouse' ? ':th' : l.kind === 'commercial' ? ':commercial' : ''}`;
    const c = (counts[key] ??= { total: 0, free: 0, reserved: 0, closed: 0, sold: 0 });
    c.total++;
    c[l.status]++;
  }
  const manifest: CatalogManifest = {
    seed: SEED,
    configSha256,
    files: Object.fromEntries(Object.keys(files).map((f) => [f, sha256(files[f] ?? '')])),
    counts: Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
  files['manifest.json'] = `${JSON.stringify(manifest, null, 2)}\n`;
  return { manifest, files };
}
