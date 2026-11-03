// Мебель и сантехника плана (10 §10.7 `sym`, вид — 30 §30.14.1): примитивы в мм, центр габарита в (0, 0),
// «спина» предмета — сверху (−y). r = 90 разворачивает спиной к правой стене, 180 — к нижней, 270 — к левой.
// Все предметы плана сливаются в один `path` (1 px stone-500).
import type { Rect, XY } from './geometry.ts';

export type Prim =
  | { k: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { k: 'circle'; x: number; y: number; r: number }
  | { k: 'ellipse'; x: number; y: number; rx: number; ry: number }
  | { k: 'line'; a: XY; b: XY };

export interface SymbolDef {
  w: number;
  h: number;
  prims: Prim[];
}

const rect = (x: number, y: number, w: number, h: number, r?: number): Prim => ({ k: 'rect', x, y, w, h, ...(r ? { r } : {}) });
const box = (w: number, h: number, r?: number): Prim => rect(-w / 2, -h / 2, w, h, r);
const line = (x1: number, y1: number, x2: number, y2: number): Prim => ({ k: 'line', a: [x1, y1], b: [x2, y2] });
const circle = (x: number, y: number, r: number): Prim => ({ k: 'circle', x, y, r });
const ellipse = (x: number, y: number, rx: number, ry: number): Prim => ({ k: 'ellipse', x, y, rx, ry });

function bed(w: number): SymbolDef {
  const pillows =
    w >= 1400
      ? [rect(-w / 2 + 90, -900, w / 2 - 135, 340, 70), rect(45, -900, w / 2 - 135, 340, 70)]
      : [rect(-w / 2 + 90, -900, w - 180, 340, 70)];
  return { w, h: 2000, prims: [box(w, 2000, 40), ...pillows, line(-w / 2, -420, w / 2, -420), line(-w / 2, -330, w / 2, -330)] };
}
function kitchen(w: number): SymbolDef {
  const sx = -w / 2 + 700;
  const hx = w / 2 - 650;
  return {
    w,
    h: 600,
    prims: [
      box(w, 600),
      rect(sx - 250, -200, 500, 400, 60),
      circle(hx - 140, -130, 95),
      circle(hx + 140, -130, 95),
      circle(hx - 140, 130, 95),
      circle(hx + 140, 130, 95),
    ],
  };
}
function wardrobe(w: number): SymbolDef {
  const ticks = Array.from({ length: Math.floor(w / 300) - 1 }, (_, i) => -w / 2 + 300 * (i + 1)).map((x) =>
    line(x - 60, -120, x + 60, 120),
  );
  return { w, h: 600, prims: [box(w, 600), line(-w / 2 + 60, 0, w / 2 - 60, 0), ...ticks] };
}
const chair = (x: number, y: number) => rect(x - 210, y - 180, 420, 360, 70);

export const SYMBOLS: Readonly<Record<string, SymbolDef>> = {
  bed2: bed(1600),
  bed1: bed(900),
  bed18: bed(1800),
  sofa: {
    w: 2200,
    h: 900,
    prims: [box(2200, 900, 80), rect(-900, -230, 1800, 680, 30), line(-300, -230, -300, 450), line(300, -230, 300, 450)],
  },
  sofaL: {
    w: 2800,
    h: 1700,
    prims: [
      rect(-1400, -850, 2800, 900, 80),
      rect(400, -850, 1000, 1700, 80),
      line(-1200, -630, 400, -630),
      line(600, -630, 600, 650),
      line(-400, -630, -400, 50),
    ],
  },
  armchair: { w: 850, h: 850, prims: [box(850, 850, 80), rect(-250, -220, 500, 520, 30)] },
  table: {
    w: 1400,
    h: 1560,
    prims: [box(1400, 800, 40), chair(-350, -600), chair(350, -600), chair(-350, 600), chair(350, 600)],
  },
  table2: { w: 800, h: 1560, prims: [box(800, 800, 40), chair(0, -600), chair(0, 600)] },
  kitchen: kitchen(2400),
  kitchen3: kitchen(3000),
  kitchen18: kitchen(1800),
  island: { w: 1800, h: 900, prims: [box(1800, 900, 40), line(-900, 0, 900, 0)] },
  fridge: { w: 700, h: 650, prims: [box(700, 650), line(-350, -175, 350, -175)] },
  bath: { w: 1700, h: 750, prims: [box(1700, 750, 40), rect(-770, -295, 1540, 590, 240), circle(560, 0, 40)] },
  shower: { w: 900, h: 900, prims: [box(900, 900), line(-450, -450, 450, 450), line(450, -450, -450, 450), circle(0, 0, 50)] },
  wc: { w: 400, h: 650, prims: [rect(-200, -325, 400, 170, 30), ellipse(0, 90, 170, 230)] },
  sink: { w: 600, h: 450, prims: [box(600, 450, 40), ellipse(0, 25, 210, 140)] },
  washer: { w: 600, h: 600, prims: [box(600, 600, 40), circle(0, 30, 210)] },
  wardrobe: wardrobe(1200),
  wardrobe18: wardrobe(1800),
  wardrobe24: wardrobe(2400),
  shelf: { w: 900, h: 400, prims: [box(900, 400), line(-450, 0, 450, 0)] },
  desk: { w: 1200, h: 1100, prims: [rect(-600, -550, 1200, 600), rect(-225, 100, 450, 420, 80)] },
  fireplace: { w: 1200, h: 450, prims: [box(1200, 450), rect(-400, -225, 800, 300, 20)] },
  tv: { w: 1600, h: 400, prims: [box(1600, 400)] },
  stair: {
    w: 1000,
    h: 3000,
    prims: [box(1000, 3000), ...Array.from({ length: 11 }, (_, i) => line(-500, -1500 + 250 * (i + 1), 500, -1500 + 250 * (i + 1)))],
  },
};
export type SymbolId = keyof typeof SYMBOLS;

export type Rot = 0 | 90 | 180 | 270;
export interface Placed {
  sym: string;
  x: number;
  y: number;
  r?: Rot;
}

/** Габарит предмета с поворотом, мм */
export function symbolRect(f: Placed): Rect {
  const s = SYMBOLS[f.sym];
  if (!s) throw new Error(`plan: нет символа «${f.sym}»`);
  const turned = f.r === 90 || f.r === 270;
  const w = turned ? s.h : s.w;
  const h = turned ? s.w : s.h;
  return { x0: f.x - w / 2, y0: f.y - h / 2, x1: f.x + w / 2, y1: f.y + h / 2 };
}

/** Поворот точки по часовой (ось y вниз) */
export function rotate([x, y]: XY, r: Rot = 0): XY {
  switch (r) {
    case 90:
      return [-y, x];
    case 180:
      return [-x, -y];
    case 270:
      return [y, -x];
    default:
      return [x, y];
  }
}

/** Примитивы предмета в координатах плана (поворот и перенос) */
export function placePrims(f: Placed): Prim[] {
  const s = SYMBOLS[f.sym];
  if (!s) throw new Error(`plan: нет символа «${f.sym}»`);
  const t = (p: XY): XY => {
    const [x, y] = rotate(p, f.r);
    return [x + f.x, y + f.y];
  };
  const turned = f.r === 90 || f.r === 270;
  return s.prims.map((p): Prim => {
    switch (p.k) {
      case 'rect': {
        const [ax, ay] = t([p.x, p.y]);
        const [bx, by] = t([p.x + p.w, p.y + p.h]);
        return {
          k: 'rect',
          x: Math.min(ax, bx),
          y: Math.min(ay, by),
          w: Math.abs(bx - ax),
          h: Math.abs(by - ay),
          ...(p.r ? { r: p.r } : {}),
        };
      }
      case 'circle': {
        const [x, y] = t([p.x, p.y]);
        return { k: 'circle', x, y, r: p.r };
      }
      case 'ellipse': {
        const [x, y] = t([p.x, p.y]);
        return { k: 'ellipse', x, y, rx: turned ? p.ry : p.rx, ry: turned ? p.rx : p.ry };
      }
      case 'line':
        return { k: 'line', a: t(p.a), b: t(p.b) };
    }
  });
}
