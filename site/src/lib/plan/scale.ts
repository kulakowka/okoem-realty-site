// Масштабы плана (30 §30.14.1): подписи 12 px при боксе 328 × 224 (padding 16), миниатюра под бокс 240 (8:7),
// PNG 2000 px (поле 80, подписи 32 px, линии × 2,5). Из масштаба выводятся кегль и толщины в мм плана.
import type { PlanGeometry } from '../../types/catalog.ts';
import { bbox, union, type Rect } from './geometry.ts';

export const BOX = { w: 328, h: 224, pad: 16 } as const;
/**
 * Бокс миниатюры 240 × 210 (вид и толщины — под него); натуральный размер файла — вдвое меньше: вектор при
 * увеличении CSS не мылится, а LCP считает площадь картинки не больше натуральной — план в плитке выдачи не
 * перебивает H1 (просьба catalog, D113). <img width height> — по thumbSize() (бокс), не по натуральному.
 */
export const THUMB = { w: 240, h: 210, natural: 0.5 } as const;
export const PNG = { max: 2000, pad: 80, label: 32, line: 2.5 } as const;
export const LABEL_PX = 12;
/** --plan-k по контейнеру (30 §30.14.1): < 480 → 1, 480–719 → .62, ≥ 720 → .45 */
export const PLAN_K = [1, 0.62, 0.45] as const;

/** Габарит чертежа без размеров: контур, наружное, лестницы */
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

/** px на мм при вписывании прямоугольника в бокс */
export const fit = (r: Rect, w: number, h: number) => Math.min(w / (r.x1 - r.x0), h / (r.y1 - r.y0));

/**
 * Кегль подписей инлайн, мм плана: 12 px в боксе 328 × 224. Размерные линии сами зависят от кегля — две итерации
 * сходятся (вклад числа размера в габарит мал).
 */
export function inlineFs(g: PlanGeometry): number {
  let fs = LABEL_PX / fit(drawingRect(g), BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad);
  for (let i = 0; i < 3; i++) fs = LABEL_PX / fit(inlineRect(g, fs), BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad);
  return fs;
}
/** px на мм в боксе 328 × 224 */
export const inlineScale = (g: PlanGeometry) => LABEL_PX / inlineFs(g);
