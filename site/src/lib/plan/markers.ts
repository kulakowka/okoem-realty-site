// Раскладка пинов и подписей схем-карт (генплан T10, локация T12; ревью plans r1 P1-6, P2-8, P2-9). Метка —
// прямоугольник w × h px с центром в at + s·off: at — единицы viewBox (ширина 1000), off — px внутри группы .plan-m,
// s — --map-s ступени контейнера (MAP_STEPS = map.css). Метки ставятся по порядку: у каждой — кандидат с наименьшей
// ценой на всех ступенях своего режима (пины — < 600 px, подписи — ≥ 600): пересечение с прежними метками и выход за
// кадр — жёстко, наезд на чужие корпуса и препятствия — мягко, плюс собственная цена кандидата (предпочтение).
import type { Box, XY } from './carto.ts';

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
}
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

/**
 * Раскладка меток: жадно по порядку, затем до 6 проходов улучшения — каждая метка заново выбирает кандидата при всех
 * прочих на местах (координатный спуск). fixed — уже стоящие метки (подписи природы, север, линейка). Цена кандидата:
 * Σ по ступеням (перекрытие с метками / площадь × 1000 + выход за кадр / √площади × 1000 + наезд на препятствия /
 * площадь × 20) + cand.cost.
 */
export function layoutMarks(marks: readonly MarkSpec[], steps: readonly number[], view: Box, fixed: readonly Placed[] = []): Placed[] {
  const out: (Placed | null)[] = marks.map(() => null);
  const priceOf = (m: MarkSpec, c: Cand, self: number): [Placed, number] => {
    const p: Placed = { at: c.at, off: c.off, ...(c.lead ? { lead: c.lead } : {}), w: m.w, h: m.h };
    let cost = c.cost;
    for (const s of steps) {
      const b = markBox(p, s);
      const area = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
      for (const q of fixed) cost += (1000 * overlap(b, markBox(q, s))) / area;
      out.forEach((q, j) => {
        if (q && j !== self) cost += (1000 * overlap(b, markBox(q, s))) / area;
      });
      cost += (1000 * outside(b, view)) / Math.sqrt(area);
      for (const a of m.avoid ?? []) cost += (20 * overlap(b, a)) / area;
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
