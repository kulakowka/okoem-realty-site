// Ретушь при импорте (ревью r1 10.11 P1-1, P2-1): маски фигур, гармоническая заливка, зерно, клон, небо сверху.
import { describe, expect, it } from 'vitest';
import { rng } from './lib.ts';
import { srgbToLab } from './video.ts';
import {
  applyRetouch,
  extendSky,
  fillShapes,
  harmonicFill,
  labelBoxes,
  rasterize,
  retouchKey,
  ringSigma,
  shapesIn,
  type Raster,
} from './retouch.ts';

/** Кадр w × h, 3 канала: значение по (x, y) + шум σ */
function raster(w: number, h: number, f: (x: number, y: number) => number, sigma = 0, seed = 's'): Raster {
  const r = rng(seed);
  const data = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const g = sigma ? Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()) * sigma : 0;
      for (let k = 0; k < 3; k++) data[(y * w + x) * 3 + k] = f(x, y) + g;
    }
  return { data, w, h, ch: 3 };
}
const at = (img: Raster, x: number, y: number) => img.data[(y * img.w + x) * 3] ?? NaN;

describe('rasterize', () => {
  it('многоугольник, круг и линия с толщиной — метки 1…n в долях кадра', () => {
    const l = rasterize(
      [
        {
          poly: [
            [0.1, 0.1],
            [0.3, 0.1],
            [0.3, 0.3],
            [0.1, 0.3],
          ],
        },
        { circle: [0.7, 0.5], r: 0.05 },
        {
          line: [
            [0.1, 0.9],
            [0.9, 0.9],
          ],
          width: 0.02,
        },
      ],
      100,
      100,
    );
    expect([l[20 * 100 + 20], l[50 * 100 + 70], l[90 * 100 + 50], l[50 * 100 + 50]]).toEqual([1, 2, 3, 0]);
    expect(labelBoxes(l, 100, 3)).toEqual([
      [10, 10, 29, 29],
      [65, 45, 74, 54],
      [9, 89, 90, 90],
    ]);
  });
});

describe('harmonicFill', () => {
  it('в линейном градиенте дыра заливается тем же градиентом (решение Лапласа — линейное)', () => {
    const img = raster(120, 80, (x) => 40 + x);
    const mask = rasterize([{ circle: [0.5, 0.5], r: 0.15 }], 120, 80);
    for (let i = 0; i < mask.length; i++) if (mask[i]) for (let k = 0; k < 3; k++) img.data[i * 3 + k] = 255; // «светильник»
    harmonicFill(
      img,
      Uint8Array.from(mask, (v) => (v ? 1 : 0)),
    );
    for (const x of [45, 60, 75]) expect(at(img, x, 40)).toBeCloseTo(40 + x, 0);
  });
  it('пикселей вне маски не трогает', () => {
    const img = raster(40, 40, (x, y) => (x * 7 + y * 3) % 200);
    const before = Float32Array.from(img.data);
    const mask = new Uint8Array(40 * 40);
    mask[20 * 40 + 20] = 1;
    harmonicFill(img, mask);
    for (let i = 0; i < 40 * 40; i++) if (i !== 20 * 40 + 20) expect(img.data[i * 3]).toBe(before[i * 3]);
  });
});

describe('ringSigma и fillShapes', () => {
  it('σ зерна соседей — устойчивая: ребро стены рядом её не раздувает', () => {
    const img = raster(100, 100, (x) => (x < 50 ? 60 : 200), 2);
    const labels = rasterize([{ circle: [0.45, 0.5], r: 0.04 }], 100, 100);
    const box = labelBoxes(labels, 100, 1)[0]!;
    for (const s of ringSigma(img, labels, 1, box)) {
      expect(s).toBeGreaterThan(1.2);
      expect(s).toBeLessThan(3.2);
    }
  });
  it('заливка с зерном: среднее — тон стены, σ — как у соседей; детерминированно по seed', () => {
    const make = () => {
      const img = raster(160, 120, () => 180, 2, 'wall');
      const shapes = [
        {
          line: [
            [0.2, 0.5],
            [0.8, 0.5],
          ] as const,
          width: 0.05,
        },
      ];
      const l = rasterize(shapes, 160, 120);
      for (let i = 0; i < l.length; i++) if (l[i]) for (let k = 0; k < 3; k++) img.data[i * 3 + k] = 20; // тёмная щель
      fillShapes(img, shapes, 'vl-FIN-pre');
      return { img, l };
    };
    const { img, l } = make();
    const inside = [...l.keys()].filter((i) => l[i]).map((i) => img.data[i * 3] ?? 0);
    const mean = inside.reduce((a, b) => a + b, 0) / inside.length;
    const sd = Math.sqrt(inside.reduce((a, b) => a + (b - mean) ** 2, 0) / inside.length);
    expect(mean).toBeCloseTo(180, 0);
    expect(sd).toBeGreaterThan(1.2);
    expect(sd).toBeLessThan(3);
    expect(make().img.data).toEqual(img.data);
  });
  it('клон (`from`) копирует со сдвига: ребро у ручки двери остаётся резким', () => {
    const img = raster(100, 100, (x) => (x < 50 ? 230 : 60));
    for (let y = 48; y < 53; y++) for (let x = 49; x < 54; x++) for (let k = 0; k < 3; k++) img.data[(y * 100 + x) * 3 + k] = 150; // ручка на ребре
    fillShapes(
      img,
      [
        {
          poly: [
            [0.48, 0.47],
            [0.55, 0.47],
            [0.55, 0.54],
            [0.48, 0.54],
          ],
          from: [0, -0.2],
        },
      ],
      'x',
    );
    expect([at(img, 49, 50), at(img, 50, 50), at(img, 53, 50)]).toEqual([230, 60, 60]);
  });
});

describe('extendSky', () => {
  it('небо сверху: продолжает тон и наклон верхней полосы, зерно — как у неё, исходник — ниже без изменений', () => {
    const img = raster(200, 100, (x, y) => 200 + y * 0.2 + x * 0.1, 1, 'sky');
    const out = extendSky(img, 25, 'sl-EXT');
    expect([out.w, out.h]).toEqual([200, 125]);
    expect(out.data.subarray(25 * 200 * 3)).toEqual(img.data);
    // строка над исходником: ≈ тон верха (наклон вверх — темнее), без ступеньки больше 2 уровней
    const row = (im: Raster, y: number) => Array.from({ length: im.w }, (_, x) => at(im, x, y)).reduce((a, b) => a + b, 0) / im.w;
    expect(Math.abs(row(out, 24) - row(out, 25))).toBeLessThan(2);
    expect(row(out, 0)).toBeLessThan(row(out, 25));
  });
  it('без вертикальных полос: max ΔE76 средних столбцов через 32 px в достроенном ≤ в исходном небе (ревью r3 P2-1)', () => {
    // свечение слева снизу — изофоты дугой по диагонали, зерно σ 0,8; замер — как у ревью: синтез на 15–70 % своей
    // высоты, исходник — 30 % высоты под швом (rt1: 0,56 против 0,43 — полосы)
    const [w, h] = [960, 420];
    const glow = (x: number, y: number) => 210 + 40 * Math.exp(-(x ** 2 + (y - 1.3 * h) ** 2) / (2 * (0.55 * w) ** 2));
    const img = raster(w, h, glow, 0.8, 'glow');
    const rows = Math.round(0.1946 * h);
    const out = extendSky(img, rows, 'vl-EXT');
    const colDE = (im: Raster, y0: number, y1: number, gap = 32) => {
      const cols = Array.from({ length: im.w }, (_, x) => {
        const s = [0, 0, 0];
        for (let y = y0; y < y1; y++) for (let k = 0; k < 3; k++) s[k]! += im.data[(y * im.w + x) * 3 + k]! / (y1 - y0);
        return srgbToLab(...(s as [number, number, number]));
      });
      return Math.max(...cols.slice(gap).map((c, x) => Math.hypot(...c.map((v, k) => v - cols[x]![k]!))));
    };
    const synth = colDE(out, Math.round(0.15 * rows), Math.round(0.7 * rows));
    const orig = colDE(out, rows, rows + Math.round(0.3 * h));
    expect(synth).toBeGreaterThan(0); // градиент неба продолжается, а не заливается ровным тоном
    expect(synth).toBeLessThanOrEqual(orig);
  });
  it('верх кадра не небо (дерево касается края) — ошибка, достраивать нечего', () => {
    const img = raster(200, 100, (x, y) => (y < 10 && x > 100 ? 40 : 210), 1);
    expect(() => extendSky(img, 20, 'x')).toThrow(/не гладкое небо/);
  });
});

describe('applyRetouch / retouchKey', () => {
  it('без фигур и неба — тот же кадр; ключ меняется от любой правки', () => {
    const img = raster(20, 20, () => 100);
    expect(applyRetouch(img, {}, 'x')).toBe(img);
    expect(retouchKey(undefined)).toBe('');
    expect(retouchKey({ skyTop: 0.19 })).not.toBe(retouchKey({ skyTop: 0.2 }));
    expect(retouchKey({ skyTop: 0.19 })).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('shapesIn', () => {
  it('фигуры в долях мастера → в доли участка (заливка OG по боксу ~og)', () => {
    const b = { x: 100, y: 50, w: 200, h: 100 };
    const [poly, circle, line] = shapesIn(
      [
        {
          poly: [
            [0.25, 0.25],
            [0.5, 0.5],
          ],
          from: [-0.1, 0],
        },
        { circle: [0.25, 0.25], r: 0.05 },
        {
          line: [
            [0.25, 0.25],
            [0.5, 0.25],
          ],
          width: 0.01,
        },
      ],
      400,
      200,
      b,
    );
    expect(poly).toEqual({
      poly: [
        [0, 0],
        [0.5, 0.5],
      ],
      from: [-0.2, 0],
    });
    expect(circle).toEqual({ circle: [0, 0], r: 0.1 });
    expect(line).toEqual({
      line: [
        [0, 0],
        [0.5, 0],
      ],
      width: 0.02,
    });
  });
});
