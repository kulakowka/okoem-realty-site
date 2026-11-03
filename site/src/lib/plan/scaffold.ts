// Черновик планировки по мастеру kLayout (D75, 10 §10.7): программа помещений из LAYOUTS (спальни, кухня или
// кухня-гостиная, санузлы, гардеробная, постирочная, лестница), полосы «фасад — ядро» по `win`, контур из площади,
// снап 50 мм; подбор размеров (`solve`) добивает Σ комнат + Σ наружного·k до areaNominal и жилую с кухней до целей.
// Оверрайд `plans/overrides/{id}.json` заменяет поля мастера по уровням; итог компилирует build.ts.
import type { Layout, RoomType } from '../../types/catalog.ts';
import { layoutTree, findNode, KITCHEN_TYPES, LIVING_TYPES, type Built, buildPlan } from './build.ts';
import { rectH, rectW, round2 } from './geometry.ts';
import {
  isLeaf,
  PART,
  SNAP,
  WALL,
  type Leaf,
  type LevelSpec,
  type Node,
  type PlanOverride,
  type PlanSpec,
  type Split,
  type TuneKey,
} from './spec.ts';

/** Планировки фикстур цен: точная сумма ± 0,01 (D75) */
export const FIXTURES: ReadonlySet<string> = new Set(['L03', 'L05', 'L13', 'L24', 'L30', 'L31', 'L37', 'L39', 'T04']);
export const sumTolerance = (id: string) => (FIXTURES.has(id) ? 0.01 : 0.1);

// ── Программа помещений ──

interface Want {
  id: string;
  type: RoomType;
  name: string;
  /** целевая площадь, м² (жилые и кухня) */
  target?: number;
}
interface Program {
  living: Want[];
  kitchen: Want | null;
  baths: Want[];
  extras: Want[];
  corridor: boolean;
}

export function program(l: Layout): Program {
  const f = new Set(l.features);
  const tL = l.target.living;
  const tK = l.target.kitchen ?? 0;
  const separateLiving = !l.studio && !l.euro && (l.roomsLegal ?? 0) > l.bedrooms;
  const living: Want[] = [];
  let kitchen: Want | null = null;
  if (l.studio) living.push({ id: 'st', type: 'studio', name: 'Комната', target: tL });
  else {
    kitchen = separateLiving
      ? { id: 'kt', type: 'kitchen', name: tK >= 18 ? 'Кухня-столовая' : 'Кухня', target: tK }
      : { id: 'kg', type: 'kitchenLiving', name: 'Кухня-гостиная', target: tK };
    const beds: Want[] = [];
    for (let i = 0; i < l.bedrooms; i++) {
      const master = i === 0 && f.has('masterBedroom');
      const study = f.has('study') && i === l.bedrooms - 1;
      beds.push({
        id: master ? 'mb' : study ? 'cb' : `br${i + 1}`,
        type: master ? 'master' : study ? 'study' : 'bedroom',
        name: master ? 'Мастер-спальня' : study ? 'Кабинет' : 'Спальня',
      });
    }
    // веса: гостиная 1,8, мастер 1,3, кабинет 0,8, спальня 1
    const all = separateLiving ? [{ id: 'lv', type: 'living' as const, name: 'Гостиная' }, ...beds] : beds;
    const weight = (w: Want) => (w.type === 'living' ? 1.8 : w.type === 'master' ? 1.3 : w.type === 'study' ? 0.8 : 1);
    const total = all.reduce((s, w) => s + weight(w), 0);
    for (const w of all) living.push({ ...w, target: (tL * weight(w)) / total });
  }
  const baths: Want[] = [];
  for (let i = 0; i < l.bathrooms; i++)
    baths.push({ id: `ba${i + 1}`, type: 'bath', name: l.bathrooms > 1 && i > 0 ? 'Ванная' : 'Санузел' });
  if (l.guestWc) baths.push({ id: 'wc', type: 'wc', name: 'Гостевой санузел' });
  const extras: Want[] = [];
  if (f.has('walkInCloset')) extras.push({ id: 'wd', type: 'wardrobe', name: 'Гардеробная' });
  if (f.has('laundry')) extras.push({ id: 'lau', type: 'laundry', name: 'Постирочная' });
  if (!l.studio) extras.push({ id: 'sto', type: 'storage', name: 'Кладовая' });
  return { living, kitchen, baths, extras, corridor: living.length >= 3 };
}

const leaf = (w: Want, size?: number): Leaf => ({
  id: w.id,
  type: w.type,
  name: w.name,
  ...(size !== undefined ? { size } : {}),
  ...(w.target ? { target: Math.round(w.target * 100) / 100 } : {}),
});
const snap = (v: number) => Math.max(SNAP, Math.round(v / SNAP) * SNAP);
const BACK_W: Readonly<Partial<Record<RoomType, number>>> = {
  bath: 2200,
  wc: 1400,
  storage: 1400,
  wardrobe: 1600,
  laundry: 1700,
  technical: 1500,
};

// ── Мастера ──

interface Bands {
  facade: Want[];
  back: Want[];
  df: number;
}
/** Две полосы: фасад (жилые и кухня) и ядро (санузлы, прихожая, коридор, кладовые); прихожая — гибкая ячейка */
function twoBand(l: Layout, p: Program, b: Bands): PlanSpec {
  const facade = b.facade;
  const widths = facade.map((w) => snap(((w.target ?? 12) / (b.df / 1000)) * 1000));
  const W = widths.reduce((s, x) => s + x, 0) + PART * (facade.length - 1) + 2 * WALL;
  const backItems: Leaf[] = [];
  const backFixed = b.back.map((w) => BACK_W[w.type] ?? 1500);
  // прихожая — в середине ядра, у самой большой ячейки фасада (кухни-гостиной)
  const half = Math.ceil(b.back.length / 2);
  b.back.forEach((w, i) => {
    if (i === half) backItems.push({ id: 'hl', type: 'hall', name: 'Прихожая' });
    backItems.push(leaf(w, backFixed[i]));
  });
  if (b.back.length <= half) backItems.push({ id: 'hl', type: 'hall', name: 'Прихожая' });
  const areaBack = l.areaNominal - l.outdoor.reduce((s, o) => s + o.area * o.k, 0) - (p.kitchen?.target ?? 0) - l.target.living;
  const backLen = W - 2 * WALL - PART * (backItems.length - 1);
  const db = snap(Math.max(1500, (areaBack * 1e6) / backLen));
  const D = b.df + db + PART + 2 * WALL;
  const tree: Split = {
    dir: 'rows',
    items: [
      { id: 'F', dir: 'cols', size: b.df, items: facade.map((w, i) => leaf(w, i < facade.length - 1 ? widths[i] : undefined)) },
      { id: 'B', dir: 'cols', items: backItems },
    ],
  };
  return {
    layoutId: l.id,
    outline: { w: W, d: D },
    levels: [{ tree, entry: { room: 'hl', side: 'B' } }],
    tune: ['W', 'D', 'F', ...facade.slice(0, -1).map((w) => w.id)],
  };
}

/** Порядок по фасаду: спальни по краям, кухня-гостиная — ближе к середине */
function facadeOrder(p: Program): Want[] {
  const rooms = [...p.living];
  if (!p.kitchen) return rooms;
  const k = p.kitchen;
  const mid = Math.floor(rooms.length / 2);
  return [...rooms.slice(0, mid), k, ...rooms.slice(mid)];
}

function stdMaster(l: Layout, p: Program): PlanSpec {
  const df = l.areaNominal > 80 ? 4200 : l.areaNominal > 50 ? 3900 : 3600;
  const back = [...p.baths, ...p.extras];
  if (p.corridor) return withOutdoor(threeBand(l, facadeOrder(p), back, df), l);
  const spec = twoBand(l, p, { facade: facadeOrder(p), back, df });
  spec.depth = [5800, 6600];
  return withOutdoor(spec, l);
}

/**
 * Три и больше комнат: фасад — коридор во всю ширину — ядро (санузлы, прихожая со входом, кладовые). Каждая комната
 * и каждая ячейка ядра касаются коридора — доступ есть всегда; глубина 7–8 м вместо 5,8–6,6 (записано в plans.md).
 */
function threeBand(l: Layout, facade: Want[], back: Want[], df: number): PlanSpec {
  const widths = facade.map((w) => snap(((w.target ?? 12) * 1e6) / df));
  const W = widths.reduce((s, x) => s + x, 0) + PART * (facade.length - 1) + 2 * WALL;
  const half = Math.ceil(back.length / 2);
  const backItems: Leaf[] = [];
  back.forEach((w, i) => {
    if (i === half) backItems.push({ id: 'hl', type: 'hall', name: 'Прихожая', size: 2400 });
    backItems.push(leaf(w, i === back.length - 1 ? undefined : (BACK_W[w.type] ?? 1500)));
  });
  if (back.length <= half) backItems.push({ id: 'hl', type: 'hall', name: 'Прихожая' });
  const tree: Split = {
    dir: 'rows',
    items: [
      { id: 'F', dir: 'cols', size: df, items: facade.map((w, i) => leaf(w, i < facade.length - 1 ? widths[i] : undefined)) },
      { id: 'cor', type: 'corridor', name: 'Коридор', size: 1300 },
      { id: 'B', dir: 'cols', items: backItems },
    ],
  };
  return {
    layoutId: l.id,
    outline: { w: W, d: df + 1300 + 1800 + 2 * PART + 2 * WALL },
    levels: [{ tree, entry: { room: 'hl', side: 'B' } }],
    tune: ['W', 'D', 'F', ...facade.slice(0, -1).map((w) => w.id)],
    depth: [6800, 8200],
  };
}

function cornerMaster(l: Layout, p: Program): PlanSpec {
  // угловая: кухня-гостиная (или гостиная) на всю глубину у стороны R, слева — фасадные спальни над ядром
  const corner = p.kitchen ?? (p.living[0] as Want);
  const rest = p.living.filter((w) => w !== corner);
  const df = l.areaNominal > 80 ? 4200 : 3900;
  const back = [...p.baths, ...p.extras];
  const cw = snap(((corner.target ?? 18) * 1e6) / 5600);
  const left: Split = {
    id: 'Lp',
    dir: 'rows',
    items: [
      {
        id: 'F',
        dir: 'cols',
        size: df,
        items: rest.map((w, i) => leaf(w, i < rest.length - 1 ? snap(((w.target ?? 12) * 1e6) / df) : undefined)),
      },
      { id: 'B', dir: 'cols', items: [...back.map((w) => leaf(w, BACK_W[w.type] ?? 1500)), { id: 'hl', type: 'hall', name: 'Прихожая' }] },
    ],
  };
  const tree: Split = { dir: 'rows', items: [{ id: 'C', dir: 'cols', items: [left, leaf(corner, cw)] }] };
  const leftW = rest.reduce((s, w) => s + snap(((w.target ?? 12) * 1e6) / df), 0) + PART * Math.max(0, rest.length - 1);
  const W = leftW + PART + cw + 2 * WALL;
  const spec: PlanSpec = {
    layoutId: l.id,
    outline: { w: W, d: 6200 },
    levels: [{ tree, entry: { room: 'hl', side: 'B' } }],
    tune: ['W', 'D', 'F', corner.id, ...rest.slice(0, -1).map((w) => w.id)],
    depth: [5800, l.areaNominal > 80 ? 7800 : 6600],
  };
  return withOutdoor(spec, l);
}

function throughMaster(l: Layout, p: Program): PlanSpec {
  // сквозная: жилые по обоим фасадам (T и B), ядро посередине, вход сбоку (L)
  const rooms = facadeOrder(p);
  const top = rooms.filter((_, i) => i % 2 === 0);
  const bot = rooms.filter((_, i) => i % 2 === 1);
  const df = 4000;
  const row = (id: string, ws: Want[]): Split => ({
    id,
    dir: 'cols',
    size: df,
    items: ws.map((w, i) => leaf(w, i < ws.length - 1 ? snap(((w.target ?? 12) * 1e6) / df) : undefined)),
  });
  const core: Split = {
    id: 'M',
    dir: 'cols',
    items: [
      { id: 'hl', type: 'hall', name: 'Прихожая', size: 2400 },
      { id: 'cor', type: 'corridor', name: 'Коридор' },
      ...[...p.baths, ...p.extras].map((w) => leaf(w, BACK_W[w.type] ?? 1500)),
    ],
  };
  const widest = Math.max(
    ...[top, bot].map((ws) => ws.reduce((s, w) => s + snap(((w.target ?? 12) * 1e6) / df), 0) + PART * (ws.length - 1)),
  );
  const spec: PlanSpec = {
    layoutId: l.id,
    outline: { w: widest + 2 * WALL, d: 2 * df + 2000 + 2 * PART + 2 * WALL },
    levels: [
      {
        tree: { dir: 'rows', items: [row('F', top), core, row('F2', bot.length ? bot : top.slice(-1))] },
        entry: { room: 'hl', side: 'L' },
      },
    ],
    tune: ['W', 'D', 'F', 'F2', ...top.slice(0, -1).map((w) => w.id), ...bot.slice(0, -1).map((w) => w.id)],
    depth: [9000, 14000],
  };
  return withOutdoor(spec, l);
}

/**
 * Многоуровневые (ТХ, сити-вилла, пентхаус и дом на крыше в 2 уровня) — по схеме эталона T01: полосы R1 (фасад T),
 * R2 (лестница 1 000 × 3 000, холл, санузел, котельная), R3 (фасад B: прихожая со входом и кухня). Верхние уровни:
 * R1 — мастер-спальня и гардеробная (или спальни), R2 — проём лестницы, холл, санузел, R3 — спальни и постирочная.
 */
function houseMaster(l: Layout, p: Program): PlanSpec {
  const lv = p.living.find((w) => w.type === 'living');
  const beds = p.living.filter((w) => w !== lv);
  const k = p.kitchen as Want;
  const n = l.levels;
  const [r1, r2, r3] = [3800, 3000, 4300];
  const out = l.outdoor.reduce((t, o) => t + o.area * o.k, 0);
  const levelArea = ((l.areaNominal - out) * 1e6) / n;
  const kitchenW = snap(((k.target ?? 20) * 1e6) / r3);
  const Wi = Math.max(kitchenW + 2600, snap(levelArea / (r1 + r2 + r3 + 2 * PART)));
  const baths = [...p.baths];
  const wc = baths.find((b) => b.type === 'wc');
  const full = baths.filter((b) => b.type === 'bath');
  const extra = (t: RoomType) => p.extras.find((e) => e.type === t);
  const sized = (ws: Want[], depth: number): Leaf[] =>
    ws.map((w, i) => leaf(w, i < ws.length - 1 ? snap(((w.target ?? 14) * 1e6) / depth) : undefined));
  const levels: LevelSpec[] = [
    {
      tree: {
        dir: 'rows',
        items: [
          { id: 'R1', dir: 'cols', size: r1, items: sized([lv ?? (beds.shift() as Want)], r1) },
          {
            id: 'R2',
            dir: 'cols',
            size: r2,
            items: [
              { id: 'stl', type: 'stair', name: 'Лестница', size: 1000 },
              { id: 'hlm', type: 'hall', name: 'Холл' },
              leaf(wc ?? (full.shift() as Want), 1800),
              { id: 'tch', type: 'technical', name: 'Котельная', size: 1400 },
            ],
          },
          { id: 'R3', dir: 'cols', items: [{ id: 'hl', type: 'hall', name: 'Прихожая', size: 2800 }, leaf(k)] },
        ],
      },
      entry: { room: 'hl', side: 'B', pos: 0.6 },
    },
  ];
  // спальни по верхним уровням: мастер — в R1 второго уровня, остальные — по две в R3
  const master = beds.findIndex((w) => w.type === 'master');
  const first = master >= 0 ? (beds.splice(master, 1)[0] as Want) : (beds.shift() as Want);
  for (let lvl = 2; lvl <= n; lvl++) {
    const top: Want[] = lvl === 2 ? [first] : beds.splice(0, 1);
    const wd = lvl === 2 ? extra('wardrobe') : undefined;
    const lau = lvl === 2 ? extra('laundry') : undefined;
    const bot = beds.splice(0, lvl === n ? beds.length : 2);
    const bath = full.shift() ?? { id: `ba${lvl}`, type: 'bath' as const, name: 'Ванная' };
    levels.push({
      tree: {
        dir: 'rows',
        items: [
          {
            id: 'R1',
            dir: 'cols',
            size: r1,
            items: top.length
              ? [
                  ...sized(top, r1).map((x, i) => (i === top.length - 1 && wd ? { ...x, size: Wi - 1800 - 100 } : x)),
                  ...(wd ? [leaf(wd)] : []),
                ]
              : [{ id: `sto${lvl}`, type: 'storage', name: 'Кладовая' }],
          },
          {
            id: 'R2',
            dir: 'cols',
            size: r2,
            items: [{ id: `void${lvl}`, type: 'void', size: 1000 }, { id: `cor${lvl}`, type: 'hall', name: 'Холл' }, leaf(bath, 2200)],
          },
          {
            id: 'R3',
            dir: 'cols',
            items: [
              ...(lau ? [leaf(lau, 2000)] : []),
              ...(bot.length ? sized(bot, r3) : [{ id: `sto${lvl}b`, type: 'storage' as const, name: 'Кладовая' }]),
            ],
          },
        ],
      },
    });
  }
  const spec: PlanSpec = {
    layoutId: l.id,
    outline: { w: Wi + 2 * WALL, d: r1 + r2 + r3 + 2 * PART + 2 * WALL },
    levels,
    tune: ['W', 'D', 'R1'],
    depth: [9000, 16000],
  };
  // ТХ: участок не рисуем (Layout.plot); пентхаус и дом на крыше — терраса, сити-вилла — сад
  return l.outdoor.length ? withOutdoor(spec, l) : spec;
}

/** Наружное по `kLayout`: лоджия — у первой жилой фасада T; терраса, сад, патио — во весь фасад T */
function withOutdoor(spec: PlanSpec, l: Layout): PlanSpec {
  const lv = spec.levels[0] as LevelSpec;
  const o = l.outdoor[0];
  if (!o) return spec;
  if (o.type === 'loggia' || o.type === 'balcony') {
    const host = firstLeaf(lv.tree, (n) => LIVING_TYPES.has(n.type) || KITCHEN_TYPES.has(n.type));
    lv.outdoor = [{ side: 'T', ...(host ? { host: host.id } : {}) }];
  } else lv.outdoor = [{ side: 'T', inset: 0 }];
  return spec;
}
function firstLeaf(n: Node, pred: (l: Leaf) => boolean): Leaf | undefined {
  if (isLeaf(n)) return pred(n) ? n : undefined;
  for (const c of n.items) {
    const f = firstLeaf(c, pred);
    if (f) return f;
  }
  return undefined;
}

export function master(l: Layout): PlanSpec {
  const p = program(l);
  // многоуровневые (ph2, roofCorner, villa, ТХ) — мастер дома: лестница в одном месте на всех уровнях
  if (l.levels > 1) return houseMaster(l, p);
  switch (l.kLayout) {
    case 'corner':
      return cornerMaster(l, p);
    case 'through':
    case 'ph':
    case 'ph2':
    case 'roof':
    case 'roofCorner':
      return throughMaster(l, p);
    case 'th':
    case 'thEnd':
    case 'villa':
      return houseMaster(l, p);
    default:
      return stdMaster(l, p);
  }
}

// ── Оверрайд ──

export function applyOverride(spec: PlanSpec, o: PlanOverride | null): PlanSpec {
  if (!o) return spec;
  const levels = [...spec.levels];
  (o.levels ?? []).forEach((lv, i) => {
    levels[i] = { ...(levels[i] ?? { tree: lv.tree as Split }), ...lv } as LevelSpec;
  });
  return {
    ...spec,
    outline: { ...spec.outline, ...o.outline },
    levels,
    ...(o.tune ? { tune: o.tune } : {}),
    ...(o.depth ? { depth: o.depth } : {}),
  };
}

// ── Подбор размеров ──

export interface Areas {
  sum: number;
  living: number;
  kitchen: number;
}
/** Площади по дереву без проёмов (быстро): Σ комнат по 0,01 + Σ наружного·k (оно точное по LAYOUTS) */
export function treeAreas(spec: PlanSpec, l: Layout): Areas | null {
  return measureTree(spec, l)?.areas ?? null;
}

/** Минимальные стороны помещений, мм (черновик не должен уходить в щели) */
const MIN_SIDE: Readonly<Partial<Record<string, number>>> = {
  bath: 1500,
  wc: 900,
  hall: 1300,
  corridor: 1100,
  storage: 800,
  wardrobe: 1000,
  laundry: 1200,
  bedroom: 2700,
  master: 3000,
  study: 2400,
  living: 3200,
  kitchen: 2600,
  kitchenLiving: 3000,
  studio: 3000,
};

function measureTree(spec: PlanSpec, l: Layout): { areas: Areas; short: number; off: number } | null {
  const interior = { x0: WALL, y0: WALL, x1: spec.outline.w - WALL, y1: spec.outline.d - WALL };
  let sum = 0;
  let living = 0;
  let kitchen = 0;
  let short = 0;
  let off = 0;
  try {
    for (const lv of spec.levels)
      for (const c of layoutTree(lv.tree, interior)) {
        const w = rectW(c.rect);
        const h = rectH(c.rect);
        const m = MIN_SIDE[c.type];
        if (m && Math.min(w, h) < m) short += m - Math.min(w, h);
        if (c.type === 'void') continue;
        const a = round2((w * h) / 1e6);
        // отклонение помещения от своей цели (доля) и вытянутость: сторона короче 0,45 длинной
        if (c.target) off += Math.abs(a - c.target) / c.target;
        if (LIVING_TYPES.has(c.type) || KITCHEN_TYPES.has(c.type)) off += Math.max(0, 0.45 - Math.min(w, h) / Math.max(w, h));
        sum += a;
        if (LIVING_TYPES.has(c.type)) living += a;
        if (KITCHEN_TYPES.has(c.type)) kitchen += a;
      }
  } catch {
    return null;
  }
  let outK = 0;
  for (const lv of spec.levels)
    (lv.outdoor ?? []).forEach((o, j) => (outK += (l.outdoor[o.of ?? j]?.area ?? 0) * (l.outdoor[o.of ?? j]?.k ?? 0)));
  return { areas: { sum: round2(sum + outK), living: round2(living), kitchen: round2(kitchen) }, short, off };
}

function cost(spec: PlanSpec, l: Layout, base: Map<string, number>, keys: TuneKey[]): number {
  const m = measureTree(spec, l);
  if (!m) return Infinity;
  const a = m.areas;
  let c = Math.max(0, Math.abs(a.sum - l.areaNominal) - 0.005) * 1e4;
  // [plan-target] — такой же жёсткий гейт, как сумма: 1 % сверх 2 % стоит как 0,03 м² суммы
  const eL = Math.abs(a.living - l.target.living) / l.target.living;
  c += Math.max(0, eL - 0.02) * 3e4 + eL * 200;
  if (l.target.kitchen) {
    const eK = Math.abs(a.kitchen - l.target.kitchen) / l.target.kitchen;
    c += Math.max(0, eK - 0.02) * 3e4 + eK * 200;
  }
  if (spec.depth) {
    const [lo, hi] = spec.depth;
    c += (Math.max(0, lo - spec.outline.d) + Math.max(0, spec.outline.d - hi)) * 0.05;
  }
  c += m.short * 0.02 + m.off * 40;
  for (const k of keys) c += Math.abs(get(spec, k.key) - (base.get(k.key) ?? 0)) * 1e-5;
  return c;
}

function get(spec: PlanSpec, key: string): number {
  if (key === 'W') return spec.outline.w;
  if (key === 'D') return spec.outline.d;
  for (const lv of spec.levels) {
    const n = findNode(lv.tree, key);
    if (n?.size !== undefined) return n.size;
  }
  return NaN;
}
/** Копия спека и сеттеры параметров подбора (меняют копию на месте — без клонирования на каждой пробе) */
function bind(spec: PlanSpec, keys: readonly TuneKey[]) {
  const s: PlanSpec = structuredClone(spec);
  const setters = keys.map((k): ((v: number) => void) => {
    if (k.key === 'W') return (v) => void (s.outline.w = v);
    if (k.key === 'D') return (v) => void (s.outline.d = v);
    const nodes: Node[] = [];
    const visit = (n: Node) => {
      if ((isLeaf(n) ? n.id : n.id) === k.key && n.size !== undefined) nodes.push(n);
      if (!isLeaf(n)) n.items.forEach(visit);
    };
    s.levels.forEach((lv) => visit(lv.tree));
    return (v) => nodes.forEach((n) => void (n.size = v));
  });
  return { s, apply: (vec: readonly number[]) => vec.forEach((v, i) => setters[i]?.(v)) };
}

/**
 * Подбор размеров по сетке 50 мм. Мало параметров (перебор ≤ 250 000) — полный перебор в диапазонах (по умолчанию
 * ± 600 мм): точная сумма у фикстур находится наверняка. Иначе — локальный спуск одиночными шагами и парами.
 * Детерминирован: при равной цене побеждает первый вектор.
 */
export function solve(spec: PlanSpec, l: Layout): PlanSpec {
  const keys: TuneKey[] = (spec.tune ?? [])
    .map((k) => (typeof k === 'string' ? { key: k } : k))
    .filter((k) => Number.isFinite(get(spec, k.key)));
  if (!keys.length) return spec;
  const base = new Map(keys.map((k) => [k.key, get(spec, k.key)]));
  const b0 = keys.map((k) => base.get(k.key) as number);
  const { s, apply } = bind(spec, keys);
  const evalAt = (vec: readonly number[]) => {
    apply(vec);
    return cost(s, l, base, keys);
  };
  const lo = keys.map((k, i) => Math.max(SNAP, k.min ?? (b0[i] as number) - 600));
  const hi = keys.map((k, i) => k.max ?? (b0[i] as number) + 600);
  const counts = keys.map((_, i) => Math.floor(((hi[i] as number) - (lo[i] as number)) / SNAP) + 1);
  let best = [...b0];
  let bestCost = evalAt(best);
  if (counts.reduce((p, c) => p * c, 1) <= 250_000) {
    const vec = [...lo];
    const walk = (i: number) => {
      if (i === keys.length) {
        const c = evalAt(vec);
        if (c < bestCost - 1e-9) {
          bestCost = c;
          best = [...vec];
        }
        return;
      }
      for (let v = lo[i] as number; v <= (hi[i] as number); v += SNAP) {
        vec[i] = v;
        walk(i + 1);
      }
    };
    walk(0);
  } else {
    const ok = (i: number, v: number) => v >= (lo[i] as number) - 1400 && v <= (hi[i] as number) + 1400 && v >= SNAP;
    for (let iter = 0; iter < 400; iter++) {
      let moved = false;
      const tryVec = (v: number[]) => {
        const c = evalAt(v);
        if (c < bestCost - 1e-9) {
          bestCost = c;
          best = v;
          moved = true;
        }
      };
      const cur = best;
      for (let i = 0; i < keys.length; i++)
        for (const st of [50, 100, 200, 500, 1000])
          for (const sg of [-1, 1]) {
            const v = (cur[i] as number) + sg * st;
            if (ok(i, v)) tryVec(cur.map((x, j) => (j === i ? v : x)));
          }
      if (!moved)
        for (let i = 0; i < keys.length; i++)
          for (let j = i + 1; j < keys.length; j++)
            for (const a of [-50, 50])
              for (const b of [-50, 50]) {
                const vi = (cur[i] as number) + a;
                const vj = (cur[j] as number) + b;
                if (ok(i, vi) && ok(j, vj)) tryVec(cur.map((x, k) => (k === i ? vi : k === j ? vj : x)));
              }
      if (!moved) break;
    }
  }
  apply(best);
  return s;
}

export interface Draft extends Built {
  spec: PlanSpec;
  areas: Areas | null;
}
/** Черновик: мастер → оверрайд → подбор размеров → компиляция */
export function scaffold(l: Layout, o: PlanOverride | null = null): Draft {
  let spec = applyOverride(master(l), o);
  if (o?.solve !== false) spec = solve(spec, l);
  const built = buildPlan(spec, l);
  return { ...built, spec, areas: treeAreas(spec, l) };
}
