// Масштабы плана (30 §30.14.1): подписи 12 px при боксе 328 × 224 (padding 16), миниатюра под бокс 240 (8:7),
// PNG 2000 px (поле 80, подписи 32 px, линии × 2,5). Из масштаба выводятся кегль и толщины в мм плана.
import type { PlanGeometry } from '../../types/catalog.ts';
import { bbox, union, type Rect, type XY } from './geometry.ts';

export const BOX = { w: 328, h: 224, pad: 16 } as const;
/**
 * Бокс миниатюры 240 × 210 (вид и толщины — под него); натуральный размер файла — вдвое меньше: вектор при
 * увеличении CSS не мылится, а LCP считает площадь картинки не больше натуральной — план в плитке выдачи не
 * перебивает H1 (просьба catalog, D113). <img width height> — по thumbSize() (бокс), не по натуральному.
 */
export const THUMB = { w: 240, h: 210, natural: 0.5 } as const;
export const PNG = { max: 2000, pad: 80, label: 32, line: 2.5 } as const;
export const LABEL_PX = 12;
/**
 * --plan-k по контейнеру .plan-box (content-box; 30 §30.14.1): < 290 → 1,16, 290–379 → 1, 380–479 → .8, 480–599 →
 * .62, 600–719 → .52, ≥ 720 → .45 — кегль 12–17,5 px во всех боксах. Первая ступень — бокс 288 на 320 px: 12 px ·
 * 256/296 = 10,4 px ниже 11,8 (ревью plans r1 P2-3), ×1,16 — 12 px; подписи, что при 1,16 не влезают, раньше уходят
 * в номер. Ступень .8 — бокс 412–511: при 1 подписи доходили до 18,5 px (ревью plans r1 P2-2 от 10.11). Ступень .52 —
 * iPad (бокс 704): при .62 подписи 16,9 px, план тесный (ревью plans r2 P2-7). Пороги — PLAN_K_FROM (plan.css)
 */
export const PLAN_K = [1.16, 1, 0.8, 0.62, 0.52, 0.45] as const;
export const PLAN_K_FROM = [0, 290, 380, 480, 600, 720] as const;

/**
 * Габарит чертежа без размеров: контур и наружное целиком. Только для мебели черновика (furnish: scaffold --check
 * воспроизводит файлы); рендер — по viewLevel() и planRect().
 */
export function drawingRect(g: PlanGeometry): Rect {
  let r = bbox(g.outline);
  for (const o of g.outdoor ?? []) r = union(r, bbox(o.poly));
  return r;
}

/**
 * Единичная нормаль размерной линии a→b: поворот направления против часовой (ось y вниз) — для ← вниз, для ↑
 * влево. Положительный `off` уводит размер наружу, если a→b идёт по контуру по часовой.
 */
export function dimNormal(a: readonly number[], b: readonly number[]): [number, number] {
  const dx = (b[0] as number) - (a[0] as number);
  const dy = (b[1] as number) - (a[1] as number);
  const len = Math.hypot(dx, dy) || 1;
  return [dy / len, -dx / len];
}

/** Отступ размерной линии и место под её число, мм (зависит от кегля) */
export const dimReach = (off: number, fs: number) => off + fs * 0.45;

/** Габарит с размерными линиями (инлайн): размеры скрыты переключателем, но место под них есть всегда */
export function inlineRect(g: PlanGeometry, fs: number): Rect {
  let r = drawingRect(g);
  for (const d of g.dims ?? []) {
    const [nx, ny] = dimNormal(d.a, d.b);
    const reach = dimReach(d.off, fs);
    r = union(r, bbox([d.a, d.b].map(([x, y]) => [x + nx * reach, y + ny * reach] as [number, number])));
  }
  return r;
}

// ── Чертёж лота (ревью plans r1 P1-1): наружное глубже OUT_CUT.min обрезано линией обрыва, один масштаб у уровней ──

/** Терраса, сад глубже min (мм) — по дальнему краю обрезаются до keep: площадь — в экспликации, на плане — обрыв */
export const OUT_CUT = { min: 3500, keep: 2000 } as const;
export type Side = 'T' | 'R' | 'B' | 'L';

/** Сторона контура, к которой примыкает наружное (у всех — прямоугольник по осям снаружи габарита), иначе null */
export function outdoorSide(poly: readonly XY[], outline: readonly XY[]): Side | null {
  const b = bbox(poly);
  const o = bbox(outline);
  if (b.y1 <= o.y0) return 'T';
  if (b.y0 >= o.y1) return 'B';
  if (b.x1 <= o.x0) return 'L';
  if (b.x0 >= o.x1) return 'R';
  return null;
}

export interface ViewLevel {
  g: PlanGeometry;
  /** по индексу g.outdoor: обрезано ли наружное */
  cut: boolean[];
}
/** Уровень для чертежа: глубокое наружное обрезано по дальнему краю (вершины — те же, порядок обхода сохранён) */
export function viewLevel(g: PlanGeometry): ViewLevel {
  const cut: boolean[] = [];
  const outdoor = (g.outdoor ?? []).map((od) => {
    const side = outdoorSide(od.poly, g.outline);
    const b = bbox(od.poly);
    const depth = side === 'T' || side === 'B' ? b.y1 - b.y0 : b.x1 - b.x0;
    if (!side || depth <= OUT_CUT.min) {
      cut.push(false);
      return od;
    }
    cut.push(true);
    const k = OUT_CUT.keep;
    const at = ([x, y]: XY): XY =>
      side === 'T'
        ? [x, y === b.y0 ? b.y1 - k : y]
        : side === 'B'
          ? [x, y === b.y1 ? b.y0 + k : y]
          : side === 'L'
            ? [x === b.x0 ? b.x1 - k : x, y]
            : [x === b.x1 ? b.x0 + k : x, y];
    return { ...od, poly: od.poly.map((p) => at(p as XY)) };
  });
  return { g: g.outdoor ? { ...g, outdoor } : g, cut };
}

/**
 * Габарит чертежа лота: объединение уровней — один viewBox и один масштаб у всех уровней. Инлайн и миниатюра — после
 * обрезки (cut), PNG — целиком: он идёт в фиды и JSON-LD без экспликации рядом (ревью plans r2 P1-1)
 */
export function planRect(levels: readonly PlanGeometry[], cut = true): Rect {
  return levels.map((g) => drawingRect(cut ? viewLevel(g).g : g)).reduce(union);
}
/** Уровень целиком, без обрезки наружного (PNG) */
export const fullLevel = (g: PlanGeometry): ViewLevel => ({ g, cut: (g.outdoor ?? []).map(() => false) });
/** То же с размерными линиями (инлайн) */
export function planInlineRect(levels: readonly PlanGeometry[], fs: number): Rect {
  return levels.map((g) => inlineRect(viewLevel(g).g, fs)).reduce(union);
}
/**
 * Габарит инлайна по центру чертежа (ревью сайта r1 desktop P2-19: размеры выключены по умолчанию, а место под них
 * слева и снизу сдвигало план — поля 52 и 17 px на 1440): поле размеров повторяется с другой стороны — по каждой оси,
 * насколько это не мельчит план в боксе 328 × 224 (кегль и раскладка подписей — те же); упёрлось — поле делится
 */
export function centerRect(r: Rect, core: Rect): Rect {
  const [bw, bh] = [BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad];
  const k = fit(r, bw, bh);
  const axis = (a0: number, a1: number, c0: number, c1: number, max: number): [number, number] => {
    const [lo, hi] = [c0 - a0, a1 - c1];
    const room = Math.max(0, max - (a1 - a0)); // запас длины оси без потери масштаба
    const add = Math.min(Math.abs(hi - lo), room);
    return lo < hi ? [a0 - add, a1] : [a0, a1 + add];
  };
  const [x0, x1] = axis(r.x0, r.x1, core.x0, core.x1, bw / k);
  const [y0, y1] = axis(r.y0, r.y1, core.y0, core.y1, bh / k);
  return { x0, x1, y0, y1 };
}
/** Кегль подписей инлайн, мм плана: 12 px в боксе 328 × 224 по габариту лота (planInlineRect) */
export function planFs(levels: readonly PlanGeometry[]): number {
  const [w, h] = [BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad];
  let fs = LABEL_PX / fit(planRect(levels), w, h);
  for (let i = 0; i < 3; i++) fs = LABEL_PX / fit(planInlineRect(levels, fs), w, h);
  return fs;
}

/** px на мм при вписывании прямоугольника в бокс */
export const fit = (r: Rect, w: number, h: number) => Math.min(w / (r.x1 - r.x0), h / (r.y1 - r.y0));

/**
 * Кегль уровня целиком (контур и наружное без обрезки) в боксе 328 × 224 — только мебель черновика (furnish).
 * Размерные линии сами зависят от кегля — две итерации сходятся (вклад числа размера в габарит мал).
 */
export function inlineFs(g: PlanGeometry): number {
  let fs = LABEL_PX / fit(drawingRect(g), BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad);
  for (let i = 0; i < 3; i++) fs = LABEL_PX / fit(inlineRect(g, fs), BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad);
  return fs;
}
