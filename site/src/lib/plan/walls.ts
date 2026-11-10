// Стены и проёмы уровня: пролёт стены у проёма, помещения по обе стороны, контур стен (контур минус помещения,
// лестницы и проёмы), зоны открывания дверей. Общая часть рендера, проверок и подписей.
import type { PlanGeometry } from '../../types/catalog.ts';
import { makeGrid, pointInPoly, segments, traceGrid, type Rect, type XY } from './geometry.ts';

export type Opening = PlanGeometry['openings'][number];

/** Пролёт стены поперёк проёма: ближайшие грани помещений, лестниц или контура по обе стороны от `at` */
export function wallSpan(g: PlanGeometry, o: { at: XY; axis: 'h' | 'v' }): [number, number] {
  const [x, y] = o.at;
  const along = o.axis === 'h' ? x : y;
  const across = o.axis === 'h' ? y : x;
  const polys = [g.outline, ...g.rooms.map((r) => r.poly), ...(g.stairs ?? []).map((s) => s.poly)];
  let lo = -Infinity;
  let hi = Infinity;
  for (const poly of polys)
    for (const s of segments(poly)) {
      if (s.axis !== o.axis || along <= s.from || along >= s.to) continue;
      if (s.at <= across && s.at > lo) lo = s.at;
      if (s.at >= across && s.at < hi) hi = s.at;
    }
  return [lo, hi];
}

/** Помещение (или null — улица, лестничный проём) по сторону стены проёма: −1 — к меньшей координате */
export function sideRoom(g: PlanGeometry, o: { at: XY; axis: 'h' | 'v' }, sign: -1 | 1): string | null {
  const [lo, hi] = wallSpan(g, o);
  const p: XY = o.axis === 'h' ? [o.at[0], sign < 0 ? lo - 1 : hi + 1] : [sign < 0 ? lo - 1 : hi + 1, o.at[1]];
  return g.rooms.find((r) => pointInPoly(p, r.poly))?.id ?? null;
}

/** Сторона открывания двери: к помещению `into`; без него — внутрь квартиры */
export function doorSide(g: PlanGeometry, o: Opening): -1 | 1 {
  const before = sideRoom(g, o, -1);
  const after = sideRoom(g, o, 1);
  if (o.into === before) return -1;
  if (o.into === after) return 1;
  if (before && !after) return -1;
  return 1;
}

export function gapRect(g: PlanGeometry, o: Opening): Rect {
  const [lo, hi] = wallSpan(g, o);
  const [x, y] = o.at;
  return o.axis === 'h' ? { x0: x - o.w / 2, x1: x + o.w / 2, y0: lo, y1: hi } : { x0: lo, x1: hi, y0: y - o.w / 2, y1: y + o.w / 2 };
}

/** Стены одним контуром: контур минус помещения, лестницы и проёмы, плюс колонны */
export function wallLoops(g: PlanGeometry): XY[][] {
  const holes = [...g.rooms.map((r) => r.poly), ...(g.stairs ?? []).map((s) => s.poly)];
  const gaps = g.openings.map((o) => gapRect(g, o));
  const cols: Rect[] = (g.columns ?? []).map(([x, y, w, h]) => ({ x0: x, y0: y, x1: x + w, y1: y + h }));
  const rects = [...gaps, ...cols];
  const pts = [...g.outline, ...holes.flat()];
  const xs = pts.map((p) => p[0]).concat(rects.flatMap((r) => [r.x0, r.x1]));
  const ys = pts.map((p) => p[1]).concat(rects.flatMap((r) => [r.y0, r.y1]));
  const inR = (c: XY, r: Rect) => c[0] > r.x0 && c[0] < r.x1 && c[1] > r.y0 && c[1] < r.y1;
  const grid = makeGrid(xs, ys, (c) => {
    if (cols.some((r) => inR(c, r))) return true;
    return pointInPoly(c, g.outline) && !holes.some((h) => pointInPoly(c, h)) && !gaps.some((r) => inR(c, r));
  });
  return traceGrid(grid);
}

/**
 * Полотно двери, открытое на 90° в сторону открывания: петля H, конец полотна tip, второй откос O; дуга — от tip к O
 * с центром в H (рендер и подписи). Не дверь — null
 */
export function doorLeaf(g: PlanGeometry, o: Opening): { H: XY; tip: XY; O: XY } | null {
  if (o.type !== 'door' && o.type !== 'entry' && o.type !== 'balconyDoor') return null;
  const [lo, hi] = wallSpan(g, o);
  const side = doorSide(g, o);
  const face = side < 0 ? lo : hi;
  const c = o.axis === 'h' ? o.at[0] : o.at[1];
  const [a, b] = [c - o.w / 2, c + o.w / 2];
  const hs = (o.hinge ?? 'start') === 'start' ? a : b;
  const P = (s: number, t: number): XY => (o.axis === 'h' ? [s, t] : [t, s]); // s — вдоль стены, t — поперёк
  return { H: P(hs, face), tip: P(hs, face + side * o.w), O: P(hs === a ? b : a, face) };
}

/** Точки линий дверей (полотно и дуга) с шагом ≈ step, мм: сколько линий закрывает круг номера над дверью */
export function doorPoints(g: PlanGeometry, step: number): XY[] {
  const out: XY[] = [];
  for (const o of g.openings) {
    const d = doorLeaf(g, o);
    if (!d) continue;
    const n = Math.max(2, Math.ceil(o.w / step));
    const [u, v]: XY[] = [d.tip, d.O].map((p) => [(p[0] - d.H[0]) / o.w, (p[1] - d.H[1]) / o.w] as XY);
    for (let i = 0; i <= n; i++) {
      out.push([d.H[0] + (d.tip[0] - d.H[0]) * (i / n), d.H[1] + (d.tip[1] - d.H[1]) * (i / n)]);
      const t = ((i / n) * Math.PI) / 2;
      const [cu, sv] = [Math.cos(t) * o.w, Math.sin(t) * o.w];
      out.push([d.H[0] + cu * (u as XY)[0] + sv * (v as XY)[0], d.H[1] + cu * (u as XY)[1] + sv * (v as XY)[1]]);
    }
  }
  return out;
}

/** Квадраты открывания дверей (w × w со стороны открывания) — подписи и мебель их обходят */
export function swingRects(g: PlanGeometry): Rect[] {
  const out: Rect[] = [];
  for (const o of g.openings) {
    if (o.type !== 'door' && o.type !== 'entry' && o.type !== 'balconyDoor') continue;
    const [lo, hi] = wallSpan(g, o);
    const side = doorSide(g, o);
    const face = side < 0 ? lo : hi;
    const c = o.axis === 'h' ? o.at[0] : o.at[1];
    const a = c - o.w / 2;
    const b = c + o.w / 2;
    const t0 = Math.min(face, face + side * o.w);
    const t1 = Math.max(face, face + side * o.w);
    out.push(o.axis === 'h' ? { x0: a, x1: b, y0: t0, y1: t1 } : { x0: t0, x1: t1, y0: a, y1: b });
  }
  return out;
}
