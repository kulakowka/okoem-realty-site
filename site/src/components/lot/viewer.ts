// Математика вьюера плана (40 §40.7.3, D45): масштаб s ∈ [1, 4], сдвиг (x, y) — от центра холста, px.
// План вписан (contain) в w × h при s = 1; холст W × H. Чистые функции — для острова <plan-viewer> и тестов.

export interface Zoom {
  s: number;
  x: number;
  y: number;
}
/** Холст и вписанный план при s = 1 */
export interface Frame {
  W: number;
  H: number;
  w: number;
  h: number;
}

export const MIN = 1;
export const MAX = 4;
/** Шаг кнопок [+] [−] */
export const STEP = 1.5;
/** Двойной тап: к 2,5×, если масштаб меньше 1,75, иначе — сброс */
export const TAP = 2.5;
/** Сдвиг стрелками, px */
export const ARROW = 48;
export const ZERO: Zoom = { s: 1, x: 0, y: 0 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Вписанный план (contain) по пропорции viewBox w/h */
export function fit(W: number, H: number, aspect: number): Frame {
  const w = Math.min(W, H * aspect);
  return { W, H, w, h: w / aspect };
}

/** Границы сдвига: |x| ≤ max(0, (s·w − W)/2), |y| — так же; при s = 1 план стоит в центре */
export function bound(z: Zoom, f: Frame): Zoom {
  const mx = Math.max(0, (z.s * f.w - f.W) / 2);
  const my = Math.max(0, (z.s * f.h - f.H) / 2);
  return { s: z.s, x: clamp(z.x, -mx, mx) || 0, y: clamp(z.y, -my, my) || 0 };
}

/** Масштаб в k раз вокруг точки P (от центра холста): s' = clamp(s·k), t' = P − (P − t)·s'/s */
export function zoomAt(z: Zoom, k: number, px = 0, py = 0): Zoom {
  const s = clamp(z.s * k, MIN, MAX);
  const r = s / z.s;
  return { s, x: px - (px - z.x) * r, y: py - (py - z.y) * r };
}

export const pan = (z: Zoom, dx: number, dy: number): Zoom => ({ s: z.s, x: z.x + dx, y: z.y + dy });

/** Двойной тап или клик в точке P */
export const tap2 = (z: Zoom, px: number, py: number): Zoom => (z.s < 1.75 ? zoomAt(z, TAP / z.s, px, py) : ZERO);

/** Колесо: k = exp(−deltaY × 0,002) */
export const wheelK = (deltaY: number) => Math.exp(-deltaY * 0.002);

/** Пинч: масштаб по расстоянию между пальцами и сдвиг середины */
export function pinch(z: Zoom, a0: P, b0: P, a1: P, b1: P): Zoom {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
  const m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
  return pan(zoomAt(z, d1 / d0, m0.x, m0.y), m1.x - m0.x, m1.y - m0.y);
}
/** Точка от центра холста */
export interface P {
  x: number;
  y: number;
}

/** Подпись <output>: «Масштаб 150 %» */
export const zoomText = (s: number) => `Масштаб ${Math.round(s * 100)} %`;
