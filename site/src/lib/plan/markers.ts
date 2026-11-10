// Раскладка пинов и подписей схем-карт (генплан T10, локация T12; ревью plans r1 P1-6, P2-8, P2-9). Метка —
// прямоугольник w × h px с центром в at + s·off: at — единицы viewBox (ширина 1000), off — px внутри группы .plan-m,
// s — --map-s ступени контейнера (MAP_STEPS = map.css). Метки ставятся по порядку: у каждой — кандидат с наименьшей
// ценой на всех ступенях своего режима (пины — < 600 px, подписи — ≥ 600): пересечение с прежними метками, выход за
// кадр и наезд на фигуры чужих ссылок (ревью plans r2 P1-2: плашка «Т2» не закрывает дом Т3-1) — жёстко, наезд на
// свою фигуру — средне (P2-6), на чужие корпуса и препятствия — мягко, плюс собственная цена кандидата.
import { clipPoly, polyArea, type Box, type XY } from './carto.ts';

/** Ступень масштаба: контейнер ≥ min px → s единиц viewBox на px; s = 1000 / min — кегль 13 не меньше 13 px */
export interface MapStep {
  min: number;
  s: number;
}
/** Ступени --map-s (map.css; тест сверяет): 13 px на нижней границе ступени, до 15 px — на верхней */
export const MAP_STEPS: readonly MapStep[] = [
  { min: 0, s: 3.48 },
  { min: 328, s: 3.05 },
  { min: 360, s: 2.78 },
  { min: 420, s: 2.39 },
  { min: 480, s: 2.09 },
  { min: 540, s: 1.86 },
  { min: 600, s: 1.67 },
  { min: 700, s: 1.43 },
  { min: 800, s: 1.25 },
  { min: 920, s: 1.09 },
  { min: 1024, s: 0.98 },
  { min: 1200, s: 0.84 },
];
/** С этой ширины контейнера — подписи, ниже — пины (30 §30.14) */
export const LABELS_FROM = 600;
export const PIN_STEPS = MAP_STEPS.filter((x) => x.min < LABELS_FROM).map((x) => x.s);
export const LABEL_STEPS = MAP_STEPS.filter((x) => x.min >= LABELS_FROM).map((x) => x.s);
/** Наименьшая ширина ступени (для min 0 — бокс 288 на 320 px) */
export const stepWidth = (st: MapStep) => st.min || 288;

export interface Cand {
  at: XY;
  /** центр метки от at, px */
  off: XY;
  /** выноска: отрезок от at до lead, px */
  lead?: XY;
  /** предпочтение, 0 — лучший */
  cost: number;
}
export interface MarkSpec {
  /** габарит метки, px */
  w: number;
  h: number;
  cands: readonly Cand[];
  /** мягкие препятствия в единицах viewBox (чужие корпуса, линии) */
  avoid?: readonly Box[];
  /** жёсткие препятствия — многоугольники (фигуры чужих ссылок: тап по ним не должен попадать в эту метку) */
  block?: readonly (readonly XY[])[];
  /** своя фигура: метка на ней прячет корпус — средняя цена (ownW, по умолчанию 200 — плашка; пину хватает 60) */
  own?: readonly XY[];
  ownW?: number;
  /**
   * Метка ближе к своей фигуре, чем к чужим (block): иначе номер читается подписью соседа — дорого (превью-файл СГ:
   * «Д7» под домом Д8, ревью plans r1 P1-4)
   */
  nearest?: boolean;
  /**
   * Линии карты (шоссе, ж/д, МКАД, берега) — ломаные в единицах viewBox: отрезок через блок метки — lineW (по
   * умолчанию LINE_W), выноска через линию — LINE_LEAD_W (ревью plans r3 P1-1: шоссе резало подписи POI)
   */
  lines?: readonly (readonly XY[])[];
  lineW?: number;
}
export const LINE_W = 300;
const LINE_LEAD_W = 40;
export interface Placed {
  at: XY;
  off: XY;
  lead?: XY;
  w: number;
  h: number;
}

/** Прямоугольник метки на ступени s, единицы viewBox */
export function markBox(m: Placed, s: number): Box {
  const [cx, cy] = [m.at[0] + s * m.off[0], m.at[1] + s * m.off[1]];
  return { x0: cx - (m.w * s) / 2, x1: cx + (m.w * s) / 2, y0: cy - (m.h * s) / 2, y1: cy + (m.h * s) / 2 };
}
export const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const outside = (a: Box, v: Box) =>
  Math.max(0, v.x0 - a.x0) + Math.max(0, a.x1 - v.x1) + Math.max(0, v.y0 - a.y0) + Math.max(0, a.y1 - v.y1);

/** Выноска метки на ступени s: отрезок at → at + s·lead, единицы viewBox */
const leadSeg = (m: Placed, s: number): [XY, XY] | null => (m.lead ? [m.at, [m.at[0] + s * m.lead[0], m.at[1] + s * m.lead[1]]] : null);
/** Точка в прямоугольнике: выноска из-под метки (POI под пином ЖК) обязана её пересечь — не штраф */
const inside = ([x, y]: XY, b: Box) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
/** Отрезок a–b пересекает прямоугольник (Лианг — Барски) */
export function segHitsBox([a, b]: readonly [XY, XY], r: Box): boolean {
  let [t0, t1] = [0, 1];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [
    [-dx, a[0] - r.x0],
    [dx, r.x1 - a[0]],
    [-dy, a[1] - r.y0],
    [dy, r.y1 - a[1]],
  ] as const) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** Отрезок a–b пересекает многоугольник: ребро или конец внутри (выноска через чужой корпус читается как его) */
export function segHitsPoly([a, b]: readonly [XY, XY], poly: readonly XY[]): boolean {
  const cross = (o: XY, p: XY, q: XY) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [p, q] = [poly[i] as XY, poly[j] as XY];
    if (p[1] > b[1] !== q[1] > b[1] && b[0] < ((q[0] - p[0]) * (b[1] - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside;
    if (cross(a, b, p) * cross(a, b, q) < 0 && cross(p, q, a) * cross(p, q, b) < 0) return true;
  }
  return inside;
}

/** Отрезки ломаных, что проходят через прямоугольник */
export const lineHits = (lines: readonly (readonly XY[])[], b: Box) =>
  lines.reduce((n, l) => n + l.slice(1).filter((p, i) => segHitsBox([l[i] as XY, p], b)).length, 0);
/** Отрезки пересекаются (касание концом — нет) */
function segsCross([a, b]: readonly [XY, XY], [c, d]: readonly [XY, XY]): boolean {
  const o = (p: XY, q: XY, r: XY) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** Расстояние от точки до многоугольника (внутри — 0) */
export function distToPoly(p: XY, poly: readonly XY[]): number {
  let inside = false;
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[j] as XY, poly[i] as XY];
    if (b[1] > p[1] !== a[1] > p[1] && p[0] < ((a[0] - b[0]) * (p[1] - b[1])) / (a[1] - b[1]) + b[0]) inside = !inside;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return inside ? 0 : d;
}

/** Площадь многоугольника внутри прямоугольника (b — его габарит, для быстрого отсева) */
export function polyInBox(poly: readonly XY[], pb: Box, b: Box): number {
  if (pb.x1 <= b.x0 || b.x1 <= pb.x0 || pb.y1 <= b.y0 || b.y1 <= pb.y0) return 0;
  return polyArea(clipPoly(poly, b));
}
const boxOfPoly = (p: readonly XY[]): Box => ({
  x0: Math.min(...p.map((q) => q[0])),
  x1: Math.max(...p.map((q) => q[0])),
  y0: Math.min(...p.map((q) => q[1])),
  y1: Math.max(...p.map((q) => q[1])),
});

/**
 * Раскладка меток: жадно по порядку, затем до 6 проходов улучшения — каждая метка заново выбирает кандидата при всех
 * прочих на местах (координатный спуск). fixed — уже стоящие метки (подписи природы, север, линейка). Цена кандидата:
 * Σ по ступеням (перекрытие с метками / площадь × 1000 + с чужими фигурами 500 + / площадь × 5000 + выноска через
 * чужую фигуру 300 + выход за кадр / √площади × 1000 + выноска через метку 40 + наезд на свою фигуру / площадь × ownW +
 * на препятствия / площадь × 20 + линия карты через метку × lineW, через выноску × 40) + cand.cost.
 */
export function layoutMarks(
  marks: readonly MarkSpec[],
  steps: readonly number[],
  view: Box | ((s: number) => Box),
  fixed: readonly Placed[] = [],
): Placed[] {
  const viewAt = typeof view === 'function' ? view : () => view;
  const out: (Placed | null)[] = marks.map(() => null);
  const polys = marks.map((m) => ({
    block: (m.block ?? []).map((p) => ({ p, b: boxOfPoly(p) })),
    own: m.own ? { p: m.own, b: boxOfPoly(m.own) } : null,
  }));
  const priceOf = (m: MarkSpec, c: Cand, self: number): [Placed, number] => {
    const p: Placed = { at: c.at, off: c.off, ...(c.lead ? { lead: c.lead } : {}), w: m.w, h: m.h };
    let cost = c.cost;
    // выноска через метку читается как зачёркнутая строка; у подписи карты (lines) — как линия карты (ревью plans r3
    // P1-1: выноска «Пирса» резала «Набережную»)
    const leadX = m.lines ? (m.lineW ?? LINE_W) : 40;
    // у подписи карты (lines) любое наложение на метку — дороже линии через неё: строка на строке не читается
    const onMark = (o: number, area: number) => (1000 * o) / area + (m.lines && o > 0.5 ? 2 * LINE_W : 0);
    for (const s of steps) {
      const b = markBox(p, s);
      const area = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
      const own = leadSeg(p, s);
      for (const q of fixed) {
        cost += onMark(overlap(b, markBox(q, s)), area);
        const ql = leadSeg(q, s);
        if (ql && !inside(ql[0], b) && segHitsBox(ql, b)) cost += leadX;
      }
      out.forEach((q, j) => {
        if (!q || j === self) return;
        const qb = markBox(q, s);
        cost += onMark(overlap(b, qb), area);
        const ql = leadSeg(q, s);
        if (ql && !inside(ql[0], b) && segHitsBox(ql, b)) cost += leadX;
        if (own && !inside(own[0], qb) && segHitsBox(own, qb)) cost += 40;
      });
      const off = outside(b, viewAt(s));
      // подпись карты за кадром обрезана — дороже линии через неё
      cost += (1000 * off) / Math.sqrt(area) + (m.lines && off > 0.5 ? 2 * LINE_W : 0);
      for (const a of m.avoid ?? []) cost += (20 * overlap(b, a)) / area;
      const pp = polys[self] as (typeof polys)[number];
      for (const q of pp.block) {
        const hit = polyInBox(q.p, q.b, b);
        if (hit > 0.01) cost += 500 + (5000 * hit) / area; // любое касание чужой фигуры — жёстко
        if (own && segHitsPoly(own, q.p)) cost += 300; // выноска через чужую фигуру
      }
      if (pp.own) cost += ((m.ownW ?? 200) * polyInBox(pp.own.p, pp.own.b, b)) / area;
      if (m.lines) {
        cost += (m.lineW ?? LINE_W) * lineHits(m.lines, b);
        if (own) cost += LINE_LEAD_W * m.lines.reduce((n, l) => n + l.slice(1).filter((q, i) => segsCross(own, [l[i] as XY, q])).length, 0);
      }
      if (m.nearest && pp.own) {
        const c: XY = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
        const mine = distToPoly(c, pp.own.p);
        if (pp.block.some((q) => distToPoly(c, q.p) < mine)) cost += 200;
      }
    }
    return [p, cost];
  };
  const pick = (i: number): number => {
    const m = marks[i] as MarkSpec;
    let best: [Placed, number] | null = null;
    for (const c of m.cands) {
      const r = priceOf(m, c, i);
      if (!best || r[1] < best[1] - 1e-9) best = r;
    }
    if (!best) throw new Error('markers: у метки нет кандидатов');
    out[i] = best[0];
    return best[1];
  };
  marks.forEach((_, i) => pick(i));
  for (let pass = 0; pass < 6; pass++) {
    const before = out.slice();
    marks.forEach((_, i) => pick(i));
    if (out.every((p, i) => p === before[i] || JSON.stringify(p) === JSON.stringify(before[i]))) break;
  }
  return out as Placed[];
}

/** Пересечения меток (жёсткие) на ступенях: пары с перекрытием > eps единиц по обеим осям */
export function collisions(marks: readonly Placed[], steps: readonly number[], eps = 0.5): { s: number; i: number; j: number }[] {
  const out: { s: number; i: number; j: number }[] = [];
  for (const s of steps)
    for (let i = 0; i < marks.length; i++)
      for (let j = i + 1; j < marks.length; j++) {
        const a = markBox(marks[i] as Placed, s);
        const b = markBox(marks[j] as Placed, s);
        if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > eps && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > eps) out.push({ s, i, j });
      }
  return out;
}

/** Ось вытянутого многоугольника (корпус, блок): центр, единичный вектор вдоль длинной стороны и полудлина */
export function axisOf(poly: readonly XY[]): { c: XY; u: XY; half: number; n: XY; halfW: number } {
  const c: XY = [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
  let best: XY = [1, 0];
  let len = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as XY;
    const b = poly[(i + 1) % poly.length] as XY;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > len) [len, best] = [l, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]];
  }
  const n: XY = [-best[1], best[0]];
  const proj = (v: XY) => poly.map((p) => (p[0] - c[0]) * v[0] + (p[1] - c[1]) * v[1]);
  return { c, u: best, half: Math.max(...proj(best).map(Math.abs)), n, halfW: Math.max(...proj(n).map(Math.abs)) };
}
