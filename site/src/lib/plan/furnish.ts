// Мебель черновика по типу помещения (D75: агент потом правит её в оверрайде). Перебор мест у стен: предмет не
// заходит в зону открывания дверей и проходы, не занимает центр помещения под подпись, не загораживает выходы на
// лоджию и террасу; кровать и шкаф — не под окном. Порядок предметов — по важности, необязательные пропускаются.
import type { Layout, PlanGeometry } from '../../types/catalog.ts';
import { inflate, rectCenter, rectH, rectInside, rectsOverlap, rectW, type Rect, type Side } from './geometry.ts';
import { measure } from './fonts.ts';
import { inlineFs } from './scale.ts';
import { SYMBOLS, symbolRect, type Placed, type Rot } from './symbols.ts';
import type { Cell } from './build.ts';

const WALL_ROT: Readonly<Record<Side, Rot>> = { T: 0, R: 90, B: 180, L: 270 };
const OPP: Readonly<Record<Side, Side>> = { T: 'B', B: 'T', L: 'R', R: 'L' };
const SIDES: readonly Side[] = ['T', 'R', 'B', 'L'];

type WallPref = 'front' | 'back' | 'side' | 'any' | 'free';
interface Want {
  /** варианты по убыванию размера: берётся первый, что влез */
  sym: readonly string[];
  walls: readonly WallPref[];
  /** предпочтительное место вдоль стены: 0 — у фасада (или начала), 1 — у задней стены */
  pos?: readonly number[];
  /** нельзя под окном */
  solid?: boolean;
  optional?: boolean;
}

const RULES: Readonly<Record<string, readonly Want[]>> = {
  studio: [
    { sym: ['kitchen', 'kitchen18'], walls: ['side'], pos: [1, 0.5], solid: true },
    { sym: ['sofa'], walls: ['side', 'back'], pos: [0.3, 0.5] },
    { sym: ['table2'], walls: ['free'], optional: true },
  ],
  kitchenLiving: [
    { sym: ['kitchen3', 'kitchen', 'kitchen18'], walls: ['side', 'back'], pos: [1, 0.5], solid: true },
    { sym: ['fridge'], walls: ['side', 'back'], pos: [1, 0], solid: true, optional: true },
    { sym: ['sofa'], walls: ['side', 'back'], pos: [0.4, 0.5] },
    { sym: ['table', 'table2'], walls: ['free'], optional: true },
  ],
  kitchen: [
    { sym: ['kitchen3', 'kitchen', 'kitchen18'], walls: ['side', 'back'], pos: [1, 0.5], solid: true },
    { sym: ['fridge'], walls: ['side', 'back'], pos: [1, 0], solid: true, optional: true },
    { sym: ['table', 'table2'], walls: ['free'], optional: true },
  ],
  living: [
    { sym: ['sofaL', 'sofa'], walls: ['side', 'back'], pos: [0.5] },
    { sym: ['fireplace'], walls: ['side', 'back'], pos: [0.5], solid: true, optional: true },
    { sym: ['armchair'], walls: ['free'], optional: true },
  ],
  bedroom: [
    { sym: ['bed2', 'bed1'], walls: ['side', 'back'], pos: [0.5, 0.4, 0.6], solid: true },
    { sym: ['wardrobe18', 'wardrobe'], walls: ['back', 'side'], pos: [1, 0], solid: true, optional: true },
  ],
  master: [
    { sym: ['bed18', 'bed2'], walls: ['side', 'back'], pos: [0.5, 0.4, 0.6], solid: true },
    { sym: ['wardrobe24', 'wardrobe18', 'wardrobe'], walls: ['back', 'side'], pos: [1, 0], solid: true, optional: true },
  ],
  study: [
    { sym: ['desk'], walls: ['front', 'side'], pos: [0.5, 0.3] },
    { sym: ['shelf'], walls: ['back', 'side'], pos: [0.5], solid: true, optional: true },
  ],
  bath: [
    { sym: ['bath', 'shower'], walls: ['back', 'side', 'any'], pos: [0, 1, 0.5], solid: true },
    { sym: ['wc'], walls: ['side', 'back', 'any'], pos: [1, 0, 0.5], solid: true },
    { sym: ['sink'], walls: ['side', 'back', 'any'], pos: [0, 0.5, 1], solid: true },
    { sym: ['washer'], walls: ['any'], pos: [0, 1], solid: true, optional: true },
  ],
  wc: [
    { sym: ['wc'], walls: ['back', 'side', 'any'], pos: [0.5, 0, 1], solid: true },
    { sym: ['sink'], walls: ['side', 'any'], pos: [0, 1], solid: true, optional: true },
  ],
  hall: [{ sym: ['wardrobe18', 'wardrobe'], walls: ['any'], pos: [0, 1, 0.5], solid: true, optional: true }],
  storage: [{ sym: ['shelf'], walls: ['back', 'side', 'any'], pos: [0.5, 0, 1], solid: true, optional: true }],
  wardrobe: [
    { sym: ['wardrobe24', 'wardrobe18', 'wardrobe'], walls: ['back', 'side', 'any'], pos: [0.5, 0, 1], solid: true, optional: true },
    { sym: ['wardrobe18', 'wardrobe'], walls: ['side', 'any'], pos: [0.5, 0, 1], solid: true, optional: true },
  ],
  laundry: [
    { sym: ['washer'], walls: ['any'], pos: [0, 1], solid: true },
    { sym: ['washer'], walls: ['any'], pos: [0, 1], solid: true, optional: true },
    { sym: ['sink'], walls: ['any'], pos: [1, 0.5], solid: true, optional: true },
  ],
};

/** Зоны, куда мебель нельзя: открывание дверей, проходы у проёмов, выходы на наружное */
export function doorZones(g: PlanGeometry, room: Rect): Rect[] {
  const out: Rect[] = [];
  for (const o of g.openings) {
    const [x, y] = o.at;
    const half = o.w / 2;
    const h = o.axis === 'h';
    // проём на стене этого помещения: линия стены в пределах 300 мм от грани помещения
    const along = h ? x > room.x0 - half && x < room.x1 + half : y > room.y0 - half && y < room.y1 + half;
    if (!along) continue;
    const isWin = o.type === 'window' || o.type === 'panoramic';
    let side: Side | null = null;
    if (h && Math.abs(y - room.y0) <= 300 && y <= room.y0) side = 'T';
    else if (h && Math.abs(y - room.y1) <= 300 && y >= room.y1) side = 'B';
    else if (!h && Math.abs(x - room.x0) <= 300 && x <= room.x0) side = 'L';
    else if (!h && Math.abs(x - room.x1) <= 300 && x >= room.x1) side = 'R';
    if (!side || isWin) continue;
    const swingsIn = o.type !== 'doorway' && o.type !== 'slide';
    const depth = swingsIn ? o.w + 50 : 700;
    const lo = h ? x - half : y - half;
    const hi = h ? x + half : y + half;
    out.push(
      side === 'T'
        ? { x0: lo, x1: hi, y0: room.y0, y1: room.y0 + depth }
        : side === 'B'
          ? { x0: lo, x1: hi, y0: room.y1 - depth, y1: room.y1 }
          : side === 'L'
            ? { x0: room.x0, x1: room.x0 + depth, y0: lo, y1: hi }
            : { x0: room.x1 - depth, x1: room.x1, y0: lo, y1: hi },
    );
  }
  return out;
}

/** Окна помещения по сторонам: [сторона, отрезок вдоль стены] */
function windowSpans(g: PlanGeometry, room: Rect): { side: Side; lo: number; hi: number }[] {
  const out: { side: Side; lo: number; hi: number }[] = [];
  for (const o of g.openings) {
    if (o.type !== 'window' && o.type !== 'panoramic' && o.type !== 'balconyDoor') continue;
    const [x, y] = o.at;
    if (o.axis === 'h' && x > room.x0 && x < room.x1) {
      if (y < room.y0 && room.y0 - y <= 300) out.push({ side: 'T', lo: x - o.w / 2, hi: x + o.w / 2 });
      if (y > room.y1 && y - room.y1 <= 300) out.push({ side: 'B', lo: x - o.w / 2, hi: x + o.w / 2 });
    }
    if (o.axis === 'v' && y > room.y0 && y < room.y1) {
      if (x < room.x0 && room.x0 - x <= 300) out.push({ side: 'L', lo: y - o.w / 2, hi: y + o.w / 2 });
      if (x > room.x1 && x - room.x1 <= 300) out.push({ side: 'R', lo: y - o.w / 2, hi: y + o.w / 2 });
    }
  }
  return out;
}

function candidate(sym: string, wall: Side, t: number, room: Rect, front: Side): Placed {
  const s = SYMBOLS[sym] as (typeof SYMBOLS)[string];
  const r = WALL_ROT[wall];
  const turned = r === 90 || r === 270;
  const w = turned ? s.h : s.w;
  const h = turned ? s.w : s.h;
  const along = wall === 'T' || wall === 'B';
  const len = along ? w : h;
  // t — от фасада к задней стене; вдоль фасадной стены — от начала оси
  const flip = (along && front === 'R') || (!along && front === 'B');
  const tt = flip ? 1 - t : t;
  const s0 = along ? room.x0 : room.y0;
  const s1 = along ? room.x1 : room.y1;
  const c = s0 + len / 2 + tt * Math.max(0, s1 - s0 - len);
  const x = along ? c : wall === 'L' ? room.x0 + w / 2 : room.x1 - w / 2;
  const y = along ? (wall === 'T' ? room.y0 + h / 2 : room.y1 - h / 2) : c;
  return { sym, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, ...(r ? { r } : {}) };
}

/** Расстановка по правилам для всех помещений уровня */
export function autoFurniture(g: PlanGeometry, cells: Cell[], layout: Layout): Placed[] {
  const fs = inlineFs(g);
  const out: Placed[] = [];
  for (const c of cells) {
    let rules = RULES[c.type];
    if (!rules) continue;
    if (c.type === 'living' && !layout.features.includes('fireplace')) rules = rules.filter((w) => !w.sym.includes('fireplace'));
    const room = c.rect;
    const wins = windowSpans(g, room);
    const front: Side = wins[0]?.side ?? doorSideOf(g, room) ?? 'T';
    const back = OPP[front];
    const sides = SIDES.filter((s) => s !== front && s !== back);
    const taken: Rect[] = doorZones(g, room);
    // центр — под подпись, если она влезает строкой
    const m = measure(c.name, fs);
    const label = { w: m.w + fs * 0.8, h: m.cap + m.desc + fs * 0.8 };
    if (label.w < rectW(room) - 200 && label.h < rectH(room) - 200) {
      const [cx, cy] = rectCenter(room);
      taken.push({ x0: cx - label.w / 2, x1: cx + label.w / 2, y0: cy - label.h / 2, y1: cy + label.h / 2 });
    }
    for (const want of rules) {
      const walls: Side[] = want.walls.flatMap((p) =>
        p === 'front' ? [front] : p === 'back' ? [back] : p === 'side' ? sides : p === 'any' ? [...SIDES] : [],
      );
      const order = [...new Set(walls)];
      let placed: Placed | null = null;
      outer: for (const sym of want.sym) {
        if (want.walls.includes('free')) {
          placed = freeSpot(sym, room, front, taken);
          if (placed) break;
          continue;
        }
        for (const wall of order)
          for (const t of want.pos ?? [0.5]) {
            const p = candidate(sym, wall, t, room, front);
            const r = symbolRect(p);
            if (!rectInside(r, room) || taken.some((z) => rectsOverlap(z, r))) continue;
            if (want.solid && wins.some((w) => w.side === wall && spanOverlap(w, r, wall))) continue;
            placed = p;
            break outer;
          }
      }
      if (placed) {
        out.push(placed);
        taken.push(inflate(symbolRect(placed), 100));
      }
    }
  }
  return out;
}

const spanOverlap = (w: { lo: number; hi: number }, r: Rect, wall: Side) =>
  wall === 'T' || wall === 'B' ? w.lo < r.x1 && r.x0 < w.hi : w.lo < r.y1 && r.y0 < w.hi;

function doorSideOf(g: PlanGeometry, room: Rect): Side | null {
  const z = doorZones(g, room)[0];
  if (!z) return null;
  if (z.y0 === room.y0) return 'T';
  if (z.y1 === room.y1) return 'B';
  if (z.x0 === room.x0) return 'L';
  return 'R';
}

/** Свободное место ближе к фасаду: сетка 100 мм */
function freeSpot(sym: string, room: Rect, front: Side, taken: readonly Rect[]): Placed | null {
  const s = SYMBOLS[sym] as (typeof SYMBOLS)[string];
  let best: Placed | null = null;
  let bestScore = Infinity;
  for (const r of [0, 90] as const) {
    const w = r ? s.h : s.w;
    const h = r ? s.w : s.h;
    for (let x = room.x0 + w / 2 + 150; x <= room.x1 - w / 2 - 150; x += 100)
      for (let y = room.y0 + h / 2 + 150; y <= room.y1 - h / 2 - 150; y += 100) {
        const p: Placed = { sym, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, ...(r ? { r } : {}) };
        const rr = inflate(symbolRect(p), 50);
        if (taken.some((z) => rectsOverlap(z, rr))) continue;
        const dist = front === 'T' ? y - room.y0 : front === 'B' ? room.y1 - y : front === 'L' ? x - room.x0 : room.x1 - x;
        const [cx, cy] = rectCenter(room);
        const score = dist + 0.3 * Math.abs(front === 'T' || front === 'B' ? x - cx : y - cy);
        if (score < bestScore) {
          bestScore = score;
          best = p;
        }
      }
  }
  return best;
}
