// Геометрия планов (10 §10.7): мм, ось Y вниз, прямые углы. Чистые функции без зависимостей — их берут scaffold,
// derive, рендер и тесты. Области (стены, проёмы) считаются на сжатой сетке координат: у прямоугольных полигонов
// ячейка между соседними координатами целиком внутри или снаружи, поэтому проверка по центру ячейки точна.

export type XY = [number, number];
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type Axis = 'h' | 'v';
export type Side = 'T' | 'R' | 'B' | 'L';

/** Площадь полигона, м² (шнурование), без округления */
export function shoelace(poly: readonly XY[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i] as XY;
    const [x2, y2] = poly[(i + 1) % poly.length] as XY;
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2 / 1e6;
}

/** Округление до 0,01 без хвостов float */
export const round2 = (n: number) => Math.round(n * 100 + Math.sign(n) * 1e-9) / 100;
export const round1 = (n: number) => Math.round(n * 10 + Math.sign(n) * 1e-9) / 10;

export function bbox(points: readonly XY[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}
export const rectPoly = (r: Rect): XY[] => [
  [r.x0, r.y0],
  [r.x1, r.y0],
  [r.x1, r.y1],
  [r.x0, r.y1],
];
export const rectW = (r: Rect) => r.x1 - r.x0;
export const rectH = (r: Rect) => r.y1 - r.y0;
export const rectCenter = (r: Rect): XY => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
export const union = (a: Rect, b: Rect): Rect => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});
export const inflate = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, y0: r.y0 - d, x1: r.x1 + d, y1: r.y1 + d });
/** Пересечение с положительной площадью (касание — не пересечение) */
export const rectsOverlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
export const rectInside = (inner: Rect, outer: Rect, eps = 0) =>
  inner.x0 >= outer.x0 - eps && inner.y0 >= outer.y0 - eps && inner.x1 <= outer.x1 + eps && inner.y1 <= outer.y1 + eps;

/** Все рёбра — горизонтальные или вертикальные, вершин ≥ 4 */
export function isRectilinear(poly: readonly XY[]): boolean {
  if (poly.length < 4) return false;
  return poly.every(([x1, y1], i) => {
    const [x2, y2] = poly[(i + 1) % poly.length] as XY;
    return (x1 === x2) !== (y1 === y2);
  });
}

/** Точка строго внутри (луч вправо); на границе результат не определён — центры ячеек на неё не попадают */
export function pointInPoly([px, py]: XY, poly: readonly XY[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as XY;
    const [xj, yj] = poly[j] as XY;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ── Сжатая сетка ──

export interface Grid {
  xs: number[];
  ys: number[];
  /** ячейка (i, j) = [xs[i], xs[i+1]] × [ys[j], ys[j+1]], индекс j * nx + i */
  on: Uint8Array;
  nx: number;
  ny: number;
}
const uniq = (v: number[]) => [...new Set(v)].sort((a, b) => a - b);

export function makeGrid(xs: number[], ys: number[], fill: (c: XY) => boolean): Grid {
  const X = uniq(xs);
  const Y = uniq(ys);
  const nx = X.length - 1;
  const ny = Y.length - 1;
  const on = new Uint8Array(Math.max(0, nx * ny));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      on[j * nx + i] = fill([((X[i] as number) + (X[i + 1] as number)) / 2, ((Y[j] as number) + (Y[j + 1] as number)) / 2]) ? 1 : 0;
  return { xs: X, ys: Y, on, nx, ny };
}
const coordsOf = (polys: readonly (readonly XY[])[]) => ({
  xs: polys.flatMap((p) => p.map((q) => q[0])),
  ys: polys.flatMap((p) => p.map((q) => q[1])),
});

/** Площадь заполненных ячеек, м² */
export function gridArea(g: Grid): number {
  let s = 0;
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++)
      if (g.on[j * g.nx + i]) s += ((g.xs[i + 1] as number) - (g.xs[i] as number)) * ((g.ys[j + 1] as number) - (g.ys[j] as number));
  return s / 1e6;
}

/**
 * Контуры заполненной области: замкнутые ломаные, заливка справа по ходу (по часовой на экране для внешних
 * контуров, против — для дыр), коллинеарные вершины слиты. Подходит для `fill-rule` nonzero и evenodd.
 */
export function traceGrid(g: Grid): XY[][] {
  const { xs, ys, nx, ny, on } = g;
  const filled = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && on[j * nx + i] === 1;
  type Edge = { a: XY; b: XY; used: boolean };
  const edges: Edge[] = [];
  const from = new Map<string, Edge[]>();
  const key = (p: XY) => `${p[0]},${p[1]}`;
  const add = (a: XY, b: XY) => {
    const e = { a, b, used: false };
    edges.push(e);
    const k = key(a);
    from.set(k, [...(from.get(k) ?? []), e]);
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (!filled(i, j)) continue;
      const x0 = xs[i] as number;
      const x1 = xs[i + 1] as number;
      const y0 = ys[j] as number;
      const y1 = ys[j + 1] as number;
      if (!filled(i, j - 1)) add([x0, y0], [x1, y0]); // верх →
      if (!filled(i + 1, j)) add([x1, y0], [x1, y1]); // право ↓
      if (!filled(i, j + 1)) add([x1, y1], [x0, y1]); // низ ←
      if (!filled(i - 1, j)) add([x0, y1], [x0, y0]); // лево ↑
    }
  const loops: XY[][] = [];
  for (const start of edges) {
    if (start.used) continue;
    const pts: XY[] = [];
    let e: Edge = start;
    for (;;) {
      e.used = true;
      pts.push(e.a);
      const next: Edge[] = (from.get(key(e.b)) ?? []).filter((n) => !n.used);
      if (!next.length) break;
      // в «шахматной» вершине — самый правый поворот: контуры не пересекаются
      const d = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
      next.sort((p, q) => turn(d, p) - turn(d, q));
      e = next[0] as Edge;
    }
    loops.push(simplify(pts));
  }
  return loops.filter((l) => l.length >= 4);
}
function turn(d: number[], e: { a: XY; b: XY }): number {
  const n = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
  const cross = Math.sign((d[0] as number) * (n[1] as number) - (d[1] as number) * (n[0] as number));
  return cross > 0 ? 0 : cross === 0 ? 1 : 2; // y вниз: cross > 0 — поворот направо
}
/** Убирает вершины на прямой */
export function simplify(pts: readonly XY[]): XY[] {
  const out: XY[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n] as XY;
    const c = pts[i] as XY;
    const q = pts[(i + 1) % n] as XY;
    const collinear = (p[0] === c[0] && c[0] === q[0]) || (p[1] === c[1] && c[1] === q[1]);
    if (!collinear) out.push(c);
  }
  return out;
}

// ── Отношения полигонов ──

/** Пересечение внутренностей двух прямоугольных полигонов */
export function polysOverlap(a: readonly XY[], b: readonly XY[]): boolean {
  const ra = bbox(a);
  const rb = bbox(b);
  if (!rectsOverlap(ra, rb)) return false;
  const { xs, ys } = coordsOf([a, b]);
  const g = makeGrid(xs, ys, (c) => pointInPoly(c, a) && pointInPoly(c, b));
  return g.on.some((v) => v === 1);
}
/** `inner` целиком внутри `outer` */
export function polyInside(inner: readonly XY[], outer: readonly XY[]): boolean {
  const { xs, ys } = coordsOf([inner, outer]);
  const g = makeGrid(xs, ys, (c) => pointInPoly(c, inner) && !pointInPoly(c, outer));
  return !g.on.some((v) => v === 1);
}

/** Наибольший осевой прямоугольник внутри прямоугольного полигона (место подписи) */
export function largestRect(poly: readonly XY[]): Rect {
  const { xs, ys } = coordsOf([poly]);
  const g = makeGrid(xs, ys, (c) => pointInPoly(c, poly));
  const { nx, ny } = g;
  // префиксные суммы пустых ячеек
  const P = new Int32Array((nx + 1) * (ny + 1));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      P[(j + 1) * (nx + 1) + i + 1] =
        (g.on[j * nx + i] ? 0 : 1) +
        (P[j * (nx + 1) + i + 1] as number) +
        (P[(j + 1) * (nx + 1) + i] as number) -
        (P[j * (nx + 1) + i] as number);
  const empty = (i0: number, j0: number, i1: number, j1: number) =>
    (P[j1 * (nx + 1) + i1] as number) -
    (P[j0 * (nx + 1) + i1] as number) -
    (P[j1 * (nx + 1) + i0] as number) +
    (P[j0 * (nx + 1) + i0] as number);
  let best: Rect = bbox(poly);
  let bestA = -1;
  for (let i0 = 0; i0 < nx; i0++)
    for (let i1 = i0 + 1; i1 <= nx; i1++)
      for (let j0 = 0; j0 < ny; j0++)
        for (let j1 = j0 + 1; j1 <= ny; j1++) {
          if (empty(i0, j0, i1, j1) > 0) break;
          const r = { x0: g.xs[i0] as number, y0: g.ys[j0] as number, x1: g.xs[i1] as number, y1: g.ys[j1] as number };
          const a = rectW(r) * rectH(r);
          if (a > bestA) {
            bestA = a;
            best = r;
          }
        }
  return best;
}

/** Рёбра полигона как отрезки: горизонтальные (y, x0..x1) и вертикальные (x, y0..y1) */
export interface Seg {
  axis: Axis;
  /** координата линии: y для 'h', x для 'v' */
  at: number;
  from: number;
  to: number;
}
export function segments(poly: readonly XY[]): Seg[] {
  return poly.map(([x1, y1], i) => {
    const [x2, y2] = poly[(i + 1) % poly.length] as XY;
    return y1 === y2
      ? { axis: 'h' as const, at: y1, from: Math.min(x1, x2), to: Math.max(x1, x2) }
      : { axis: 'v' as const, at: x1, from: Math.min(y1, y2), to: Math.max(y1, y2) };
  });
}

/** Сторона прямоугольного контура, на которой лежит отрезок наружной стены: по внешней нормали */
export function outlineSide(outline: readonly XY[], s: Seg): Side | null {
  const mid = (s.from + s.to) / 2;
  const eps = 1;
  if (s.axis === 'h') {
    const above = pointInPoly([mid, s.at - eps], outline);
    const below = pointInPoly([mid, s.at + eps], outline);
    if (above === below) return null;
    return below ? 'T' : 'B';
  }
  const left = pointInPoly([s.at - eps, mid], outline);
  const right = pointInPoly([s.at + eps, mid], outline);
  if (left === right) return null;
  return right ? 'L' : 'R';
}
