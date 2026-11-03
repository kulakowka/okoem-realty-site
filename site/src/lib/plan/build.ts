// Компиляция спека (spec.ts) в PlanFile (10 §10.7): дерево → прямоугольные помещения, наружное по фасадам, проёмы
// по правилу (вход — в прихожую, двери — от прихожей и коридора обходом в ширину, окна — у жилых и кухни только на
// сторонах `win`), лестницы, габаритные размеры, мебель по стенам помещений. Координаты кратны 50 мм.
import type { Layout, PlanFile, PlanGeometry, RoomType } from '../../types/catalog.ts';
import {
  rectCenter,
  rectH,
  rectInside,
  rectPoly,
  rectsOverlap,
  rectW,
  round2,
  shoelace,
  type Rect,
  type Side,
  type XY,
} from './geometry.ts';
import { autoFurniture } from './furnish.ts';
import { isLeaf, PART, SNAP, WALL, type DoorSpec, type FurnSpec, type LevelSpec, type Node, type PlanSpec, type Split } from './spec.ts';
import { SYMBOLS, symbolRect, type Placed, type Rot } from './symbols.ts';

export type Opening = PlanGeometry['openings'][number];
export type Room = PlanGeometry['rooms'][number];

export interface Cell {
  id: string;
  type: RoomType | 'void';
  name: string;
  rect: Rect;
  target?: number;
}
export interface Built {
  file: PlanFile;
  /** ошибки и предупреждения компиляции (нет доступа, окна не влезли…) */
  issues: string[];
  cells: Cell[][];
}

/** Жилые типы → areaLiving, кухонные → areaKitchen (10 §10.7) */
export const LIVING_TYPES: ReadonlySet<string> = new Set(['living', 'bedroom', 'master', 'study', 'studio']);
export const KITCHEN_TYPES: ReadonlySet<string> = new Set(['kitchenLiving', 'kitchen']);
/** Помещения, которым нужно окно (СП 54) */
export const NEEDS_WINDOW: ReadonlySet<string> = new Set([...LIVING_TYPES, ...KITCHEN_TYPES]);

const DEFAULT_NAME: Readonly<Record<string, string>> = {
  kitchenLiving: 'Кухня-гостиная',
  kitchen: 'Кухня',
  living: 'Гостиная',
  bedroom: 'Спальня',
  master: 'Мастер-спальня',
  study: 'Кабинет',
  studio: 'Комната',
  bath: 'Санузел',
  wc: 'Туалет',
  hall: 'Прихожая',
  corridor: 'Коридор',
  storage: 'Кладовая',
  wardrobe: 'Гардеробная',
  laundry: 'Постирочная',
  stair: 'Лестница',
  technical: 'Техническое помещение',
  void: '',
};
export const defaultName = (t: string) => DEFAULT_NAME[t] ?? t;

// ── Дерево ──

export function layoutTree(root: Split, area: Rect): Cell[] {
  const out: Cell[] = [];
  const walk = (n: Node, r: Rect) => {
    if (isLeaf(n)) {
      out.push({ id: n.id, type: n.type, name: n.name ?? defaultName(n.type), rect: r, ...(n.target ? { target: n.target } : {}) });
      return;
    }
    const rows = n.dir === 'rows';
    const gap = n.gap ?? PART;
    const L = rows ? rectH(r) : rectW(r);
    const fixed = n.items.reduce((s, c) => s + (c.size ?? 0), 0);
    const flex = n.items.filter((c) => c.size === undefined).length;
    const rest = L - gap * (n.items.length - 1) - fixed;
    if (rest < 0 || (flex === 0 && rest !== 0))
      throw new Error(`plan: размеры не сходятся в «${n.id ?? n.dir}»: ${L} − ${gap * (n.items.length - 1)} − ${fixed} = ${rest}`);
    const each = flex ? Math.floor(rest / flex / SNAP) * SNAP : 0;
    let left = rest - each * flex; // остаток — последнему гибкому
    let p = rows ? r.y0 : r.x0;
    n.items.forEach((c) => {
      let s = c.size ?? each;
      if (c.size === undefined && left > 0 && c === [...n.items].reverse().find((x) => x.size === undefined)) {
        s += left;
        left = 0;
      }
      const cr = rows ? { x0: r.x0, x1: r.x1, y0: p, y1: p + s } : { x0: p, x1: p + s, y0: r.y0, y1: r.y1 };
      walk(c, cr);
      p += s + gap;
    });
  };
  walk(root, area);
  return out;
}

/** Узел дерева по id (лист или разрез) */
export function findNode(n: Node, id: string): Node | undefined {
  if ((isLeaf(n) ? n.id : n.id) === id) return n;
  if (isLeaf(n)) return undefined;
  for (const c of n.items) {
    const f = findNode(c, id);
    if (f) return f;
  }
  return undefined;
}

// ── Соседство и фасады ──

export interface Shared {
  axis: 'h' | 'v';
  /** линия оси перегородки */
  at: number;
  from: number;
  to: number;
  thick: number;
}
/** Общая перегородка двух прямоугольников (зазор ≤ 300) */
export function sharedWall(a: Rect, b: Rect): Shared | null {
  const ox0 = Math.max(a.x0, b.x0);
  const ox1 = Math.min(a.x1, b.x1);
  const oy0 = Math.max(a.y0, b.y0);
  const oy1 = Math.min(a.y1, b.y1);
  const near = (g: number) => g > 0 && g <= 300;
  if (ox1 > ox0) {
    if (near(b.y0 - a.y1)) return { axis: 'h', at: (a.y1 + b.y0) / 2, from: ox0, to: ox1, thick: b.y0 - a.y1 };
    if (near(a.y0 - b.y1)) return { axis: 'h', at: (b.y1 + a.y0) / 2, from: ox0, to: ox1, thick: a.y0 - b.y1 };
  }
  if (oy1 > oy0) {
    if (near(b.x0 - a.x1)) return { axis: 'v', at: (a.x1 + b.x0) / 2, from: oy0, to: oy1, thick: b.x0 - a.x1 };
    if (near(a.x0 - b.x1)) return { axis: 'v', at: (b.x1 + a.x0) / 2, from: oy0, to: oy1, thick: a.x0 - b.x1 };
  }
  return null;
}

export interface Facade {
  side: Side;
  axis: 'h' | 'v';
  at: number;
  from: number;
  to: number;
}
/** Стороны помещения на наружной стене (контур — прямоугольник W × D) */
export function facades(r: Rect, W: number, D: number): Facade[] {
  const out: Facade[] = [];
  if (r.y0 === WALL) out.push({ side: 'T', axis: 'h', at: WALL / 2, from: r.x0, to: r.x1 });
  if (r.x1 === W - WALL) out.push({ side: 'R', axis: 'v', at: W - WALL / 2, from: r.y0, to: r.y1 });
  if (r.y1 === D - WALL) out.push({ side: 'B', axis: 'h', at: D - WALL / 2, from: r.x0, to: r.x1 });
  if (r.x0 === WALL) out.push({ side: 'L', axis: 'v', at: WALL / 2, from: r.y0, to: r.y1 });
  return out;
}

const snap = (v: number) => Math.round(v / SNAP) * SNAP;
/** Центр проёма шириной w на пролёте [s0, s1]: pos 0…1 с полем m от краёв */
export function placeOnSpan(s0: number, s1: number, w: number, pos: number, m: number): number {
  const free = s1 - s0 - w - 2 * m;
  const mm = free < 0 ? Math.max(0, (s1 - s0 - w) / 2) : m;
  const f = Math.max(0, s1 - s0 - w - 2 * mm);
  return snap(s0 + mm + w / 2 + pos * f);
}

// ── Двери ──

/** Откуда входят в помещение: порядок предпочтения соседей по типу (D75 «двери по правилу») */
const ACCESS: Readonly<Record<string, readonly string[]>> = {
  corridor: ['hall', 'corridor'],
  kitchenLiving: ['hall', 'corridor'],
  living: ['hall', 'corridor', 'kitchenLiving', 'kitchen'],
  kitchen: ['hall', 'corridor', 'living', 'kitchenLiving'],
  studio: ['hall', 'corridor'],
  bedroom: ['corridor', 'hall', 'living', 'kitchenLiving'],
  master: ['corridor', 'hall', 'living', 'kitchenLiving'],
  study: ['corridor', 'hall', 'living', 'kitchenLiving'],
  stair: ['hall', 'corridor', 'living', 'kitchenLiving'],
  void: ['corridor', 'hall', 'living'],
  bath: ['hall', 'corridor', 'master', 'bedroom'],
  wc: ['hall', 'corridor'],
  storage: ['hall', 'corridor', 'kitchen', 'kitchenLiving'],
  wardrobe: ['master', 'bedroom', 'hall', 'corridor'],
  laundry: ['hall', 'corridor', 'kitchen', 'bath'],
  technical: ['hall', 'corridor', 'kitchen', 'laundry'],
};
/** Порядок обхода: сначала коридоры, затем комнаты, затем подсобные (санузел мастера увидит мастер-спальню) */
const PASS: readonly (readonly string[])[] = [
  ['corridor'],
  ['kitchenLiving', 'living', 'kitchen', 'studio', 'master', 'bedroom', 'study', 'stair', 'void'],
  ['bath', 'wc', 'storage', 'wardrobe', 'laundry', 'technical'],
];
const DOOR_W: Readonly<Record<string, number>> = {
  kitchenLiving: 900,
  living: 900,
  kitchen: 800,
  studio: 800,
  master: 800,
  bedroom: 800,
  study: 800,
  bath: 700,
  wc: 700,
  storage: 700,
  wardrobe: 700,
  laundry: 700,
  technical: 700,
  stair: 1000,
  void: 1000,
  corridor: 1000,
};
const DOORWAY: ReadonlySet<string> = new Set(['kitchenLiving', 'corridor', 'stair', 'void']);

export interface DoorPlan {
  room: string;
  from: string;
  wall: Shared;
  w: number;
  type: 'door' | 'doorway' | 'slide';
  pos?: number;
  hinge?: 'start' | 'end';
  into?: string;
}

/** Двери: явные из спека + по правилу обходом от прихожей; помещения без доступа — в issues */
export function planDoors(cells: Cell[], spec: LevelSpec, issues: string[]): DoorPlan[] {
  const byId = new Map(cells.map((c) => [c.id, c]));
  // обход — от прихожей; на верхнем уровне без прихожей — от коридора у лестницы
  const starts = cells.filter((c) => c.type === 'hall');
  const done = new Set<string>((starts.length ? starts : cells.filter((c) => c.type === 'corridor')).map((c) => c.id));
  const doors: DoorPlan[] = [];
  const explicit = new Map<string, DoorSpec[]>();
  for (const d of spec.doors ?? []) explicit.set(d.room, [...(explicit.get(d.room) ?? []), d]);
  const open = new Set(spec.open ?? []);
  const add = (d: DoorSpec) => {
    const a = byId.get(d.room);
    const b = byId.get(d.from);
    if (!a || !b) return void issues.push(`дверь ${d.from} → ${d.room}: нет помещения`);
    const wall = sharedWall(a.rect, b.rect);
    if (!wall) return void issues.push(`дверь ${d.from} → ${d.room}: нет общей стены`);
    const t = a.type;
    doors.push({
      room: d.room,
      from: d.from,
      wall,
      w: d.w ?? Math.min(DOOR_W[t] ?? 800, wall.to - wall.from - 200),
      type: d.type ?? (DOORWAY.has(t) ? 'doorway' : 'door'),
      ...(d.pos !== undefined ? { pos: d.pos } : {}),
      ...(d.hinge ? { hinge: d.hinge } : {}),
      ...(d.into ? { into: d.into } : {}),
    });
  };
  // явные двери — всегда; помещение с явной дверью считается доступным
  for (const [room, list] of explicit) {
    list.forEach(add);
    done.add(room);
  }
  for (const id of open) done.add(id);
  const pending = () => cells.filter((c) => !done.has(c.id) && c.type !== 'hall');
  for (const pass of PASS) {
    for (let guard = 0; guard < cells.length; guard++) {
      let moved = false;
      for (const c of pending()) {
        if (!pass.includes(c.type)) continue;
        const prefs = ACCESS[c.type] ?? ['hall', 'corridor'];
        const cand = cells
          .filter((n) => done.has(n.id) && n.id !== c.id)
          .map((n) => ({ n, wall: sharedWall(c.rect, n.rect), rank: prefs.indexOf(n.type) }))
          .filter((x) => x.wall && x.rank >= 0 && x.wall.to - x.wall.from >= Math.min(DOOR_W[c.type] ?? 800, 700) + 100)
          .sort(
            (p, q) =>
              p.rank - q.rank || (q.wall as Shared).to - (q.wall as Shared).from - ((p.wall as Shared).to - (p.wall as Shared).from),
          );
        const best = cand[0];
        if (!best) continue;
        add({ room: c.id, from: best.n.id });
        done.add(c.id);
        moved = true;
      }
      if (!moved) break;
    }
  }
  for (const c of pending()) issues.push(`нет доступа в ${c.id} (${c.type})`);
  return doors;
}

// ── Компиляция уровня ──

const WIN_W: Readonly<Record<string, number>> = {
  kitchenLiving: 3000,
  studio: 2400,
  living: 2400,
  kitchen: 1500,
  master: 1800,
  bedroom: 1500,
  study: 1200,
};
const PANORAMIC: ReadonlySet<string> = new Set(['kitchenLiving', 'studio', 'living']);

/** Наибольшая ширина ≤ w вдоль фасада, при которой глубина наружного (area / w) кратна 50 мм и ≥ 1 000 */
export function fitOutdoor(areaM2: number, w: number): { w: number; d: number } | null {
  const a = Math.round(areaM2 * 1e6);
  for (let x = Math.floor(w / SNAP) * SNAP; x >= 1000; x -= SNAP)
    if (a % x === 0 && (a / x) % SNAP === 0 && a / x >= 1000) return { w: x, d: a / x };
  return null;
}

export function buildPlan(spec: PlanSpec, layout: Layout): Built {
  const { w: W, d: D } = spec.outline;
  const issues: string[] = [];
  const interior: Rect = { x0: WALL, y0: WALL, x1: W - WALL, y1: D - WALL };
  const win = new Set(layout.win.split(''));
  const allCells: Cell[][] = [];
  const levels: PlanGeometry[] = spec.levels.map((lv, li) => {
    const cells = layoutTree(lv.tree, interior);
    allCells.push(cells);
    const byId = new Map(cells.map((c) => [c.id, c]));
    const rooms: Room[] = cells
      .filter((c) => c.type !== 'void')
      .map((c) => {
        const poly = rectPoly(c.rect);
        return { id: c.id, type: c.type as RoomType, name: c.name, poly, area: round2(shoelace(poly)) };
      });

    // наружное: площади — из LAYOUTS
    const outdoor: NonNullable<PlanGeometry['outdoor']> = [];
    (lv.outdoor ?? []).forEach((o, i) => {
      const meta = layout.outdoor[o.of ?? i];
      if (!meta) return void issues.push(`уровень ${li + 1}: наружного №${o.of ?? i} нет в LAYOUTS`);
      const host = o.host ? byId.get(o.host) : undefined;
      if (o.host && !host) return void issues.push(`наружное: нет помещения ${o.host}`);
      const along = o.side === 'T' || o.side === 'B';
      const inset = o.inset ?? (host ? PART : 0);
      const s0 = host ? (along ? host.rect.x0 : host.rect.y0) + inset : inset;
      const s1 = host ? (along ? host.rect.x1 : host.rect.y1) - inset : (along ? W : D) - inset;
      const fit = o.w ? { w: o.w, d: Math.round((meta.area * 1e6) / o.w) } : fitOutdoor(meta.area, s1 - s0);
      if (!fit) return void issues.push(`наружное ${meta.type} ${meta.area} м²: нет ширины с глубиной, кратной 50`);
      const a = s0 + (o.offset ?? 0);
      const b = a + fit.w;
      const r: Rect =
        o.side === 'T'
          ? { x0: a, x1: b, y0: -fit.d, y1: 0 }
          : o.side === 'B'
            ? { x0: a, x1: b, y0: D, y1: D + fit.d }
            : o.side === 'L'
              ? { x0: -fit.d, x1: 0, y0: a, y1: b }
              : { x0: W, x1: W + fit.d, y0: a, y1: b };
      const poly = rectPoly(r);
      outdoor.push({ type: meta.type, poly, area: round2(shoelace(poly)), k: meta.k });
    });

    const openings: Opening[] = [];
    const lineBusy = (axis: 'h' | 'v', at: number, c: number, w: number) =>
      openings.some(
        (o) =>
          o.axis === axis &&
          (axis === 'h' ? o.at[1] : o.at[0]) === at &&
          Math.abs((axis === 'h' ? o.at[0] : o.at[1]) - c) < (o.w + w) / 2 + 150,
      );
    const push = (o: Opening) => openings.push(o);
    const xy = (axis: 'h' | 'v', c: number, at: number): XY => (axis === 'h' ? [c, at] : [at, c]);

    // вход
    if (lv.entry) {
      const hall = byId.get(lv.entry.room);
      const f = hall && facades(hall.rect, W, D).find((x) => x.side === lv.entry?.side);
      if (!hall || !f) issues.push(`вход: ${lv.entry.room} не выходит на сторону ${lv.entry.side}`);
      else {
        const w = lv.entry.w ?? 900;
        const c = placeOnSpan(f.from, f.to, w, lv.entry.pos ?? 0.5, 150);
        push({ type: 'entry', at: xy(f.axis, c, f.at), axis: f.axis, w, into: hall.id });
      }
    }

    // двери
    for (const d of planDoors(cells, lv, issues)) {
      const { wall } = d;
      const target = byId.get(d.room) as Cell;
      const src = byId.get(d.from) as Cell;
      let c: number;
      if (d.pos !== undefined) c = placeOnSpan(wall.from, wall.to, d.w, d.pos, 100);
      else {
        // ближе к центру источника, с полем 150; не влезает — по центру
        const sc = wall.axis === 'h' ? rectCenter(src.rect)[0] : rectCenter(src.rect)[1];
        const ends = [placeOnSpan(wall.from, wall.to, d.w, 0, 150), placeOnSpan(wall.from, wall.to, d.w, 1, 150)];
        ends.sort((p, q) => Math.abs(p - sc) - Math.abs(q - sc));
        const mid = placeOnSpan(wall.from, wall.to, d.w, 0.5, 150);
        c = [...ends, mid].find((v) => !lineBusy(wall.axis, wall.at, v, d.w)) ?? mid;
      }
      const opening: Opening = { type: d.type, at: xy(wall.axis, c, wall.at), axis: wall.axis, w: d.w };
      if (d.type === 'door') {
        opening.hinge = d.hinge ?? (c < (wall.from + wall.to) / 2 ? 'start' : 'end');
        opening.into = d.into ?? target.id;
      } else if (target.type !== 'void') opening.into = target.id;
      push(opening);
    }

    // окна: явные из спека, остальным жилым и кухням — по правилу на сторонах win
    const explicitWin = new Set((lv.windows ?? []).map((x) => x.room));
    for (const ws of lv.windows ?? []) {
      const c = byId.get(ws.room);
      const f = c && facades(c.rect, W, D).find((x) => x.side === ws.side);
      if (!c || !f) {
        issues.push(`окно: ${ws.room} не выходит на ${ws.side}`);
        continue;
      }
      if (ws.w === 0) continue;
      const w = ws.w ?? Math.min(WIN_W[c.type] ?? 1200, f.to - f.from - 600);
      push({
        type: ws.type ?? 'window',
        at: xy(f.axis, placeOnSpan(f.from, f.to, w, ws.pos ?? 0.5, ws.margin ?? 150), f.at),
        axis: f.axis,
        w,
      });
    }
    for (const c of cells) {
      if (!NEEDS_WINDOW.has(c.type) || explicitWin.has(c.id)) continue;
      for (const f of facades(c.rect, W, D).filter((x) => win.has(x.side))) {
        const span = f.to - f.from;
        // наружное вдоль этой стены — выход (балконная дверь) + окно на остатке
        const o = outdoor.find((x) => {
          const r = bboxOf(x.poly);
          return f.side === 'T' ? r.y1 === 0 : f.side === 'B' ? r.y0 === D : f.side === 'L' ? r.x1 === 0 : r.x0 === W;
        });
        const or = o && bboxOf(o.poly);
        const ov =
          or && (f.axis === 'h' ? [Math.max(f.from, or.x0), Math.min(f.to, or.x1)] : [Math.max(f.from, or.y0), Math.min(f.to, or.y1)]);
        let s0 = f.from;
        let s1 = f.to;
        if (ov && ov[1] - ov[0] >= 1100) {
          const dc = snap(ov[0] + 100 + 450);
          push({ type: 'balconyDoor', at: xy(f.axis, dc, f.at), axis: f.axis, w: 900 });
          s0 = dc + 450 + 100;
          if (s1 - s0 < 900) continue;
        }
        const want = WIN_W[c.type] ?? 1200;
        const w = snap(Math.min(want, s1 - s0 - (s0 === f.from ? 600 : 300)));
        if (w < 600) {
          if (s0 === f.from) issues.push(`окно ${c.id}: стена ${f.side} ${span} мм — мало`);
          continue;
        }
        const type = PANORAMIC.has(c.type) && w >= 1800 ? 'panoramic' : 'window';
        push({ type, at: xy(f.axis, placeOnSpan(s0, s1, w, 0.5, s0 === f.from ? 300 : 150), f.at), axis: f.axis, w });
      }
    }

    // лестницы: комната stair и проём void — один марш 1 000 × 3 000 по длинной стороне
    const stairs: NonNullable<PlanGeometry['stairs']> = cells
      .filter((c) => c.type === 'stair' || c.type === 'void')
      .map((c) => ({ poly: rectPoly(c.rect), dir: li === 0 ? ('up' as const) : ('down' as const) }));

    const dims: NonNullable<PlanGeometry['dims']> =
      lv.dims === false
        ? []
        : [
            { a: [W, D], b: [0, D], off: 400 },
            { a: [0, D], b: [0, 0], off: 400 },
          ];

    const geom: PlanGeometry = {
      level: (li + 1) as 1 | 2 | 3,
      outline: rectPoly({ x0: 0, y0: 0, x1: W, y1: D }),
      rooms,
      openings,
      ...(outdoor.length ? { outdoor } : {}),
      ...(stairs.length ? { stairs } : {}),
      furniture: [],
      ...(dims.length ? { dims } : {}),
    };
    geom.furniture = lv.furniture ? placeFurniture(lv.furniture, cells, issues) : autoFurniture(geom, cells, layout);
    return geom;
  });
  return { file: { layoutId: spec.layoutId, levels }, issues, cells: allCells };
}

const bboxOf = (poly: readonly XY[]): Rect => ({
  x0: Math.min(...poly.map((p) => p[0])),
  y0: Math.min(...poly.map((p) => p[1])),
  x1: Math.max(...poly.map((p) => p[0])),
  y1: Math.max(...poly.map((p) => p[1])),
});

const WALL_ROT: Readonly<Record<Side, Rot>> = { T: 0, R: 90, B: 180, L: 270 };

/** Предмет у стены помещения: спиной к стене, вдоль неё — по доле свободного пролёта или отступу */
export function placeAt(f: FurnSpec, room: Rect): Placed {
  const s = SYMBOLS[f.sym];
  if (!s) throw new Error(`plan: нет символа «${f.sym}»`);
  if (!f.wall) {
    const [cx, cy] = rectCenter(room);
    return { sym: f.sym, x: snapFine(cx + (f.dx ?? 0)), y: snapFine(cy + (f.dy ?? 0)), ...(f.r ? { r: f.r } : {}) };
  }
  const r = f.r ?? WALL_ROT[f.wall];
  const turned = r === 90 || r === 270;
  const w = turned ? s.h : s.w; // габарит вдоль x
  const h = turned ? s.w : s.h;
  const gap = f.gap ?? 0;
  const along = f.wall === 'T' || f.wall === 'B';
  const len = along ? w : h;
  const s0 = along ? room.x0 : room.y0;
  const s1 = along ? room.x1 : room.y1;
  const c = f.at !== undefined ? s0 + f.at : s0 + len / 2 + (f.pos ?? 0.5) * (s1 - s0 - len);
  const x = along ? c : f.wall === 'L' ? room.x0 + gap + w / 2 : room.x1 - gap - w / 2;
  const y = along ? (f.wall === 'T' ? room.y0 + gap + h / 2 : room.y1 - gap - h / 2) : c;
  return { sym: f.sym, x: snapFine(x + (f.dx ?? 0)), y: snapFine(y + (f.dy ?? 0)), ...(r ? { r } : {}) };
}
const snapFine = (v: number) => Math.round(v);

function placeFurniture(list: FurnSpec[], cells: Cell[], issues: string[]): Placed[] {
  const byId = new Map(cells.map((c) => [c.id, c]));
  return list.flatMap((f) => {
    const c = byId.get(f.room);
    if (!c) {
      issues.push(`мебель ${f.sym}: нет помещения ${f.room}`);
      return [];
    }
    const p = placeAt(f, c.rect);
    if (!rectInside(symbolRect(p), c.rect)) issues.push(`мебель ${f.sym} в ${f.room} выходит за помещение`);
    return [p];
  });
}

/** Свободно ли место под предмет: внутри помещения и не на чужом */
export const fits = (r: Rect, room: Rect, taken: readonly Rect[]) => rectInside(r, room) && !taken.some((t) => rectsOverlap(t, r));
