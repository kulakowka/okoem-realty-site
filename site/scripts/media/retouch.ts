// Ретушь исходника при импорте (ревью media r1 10.11 P1-1, P2-1): заливка областей по краю и достройка неба сверху —
// без кредитов и без правки media/raw. Детерминированно (зерно — от id кадра), фигуры — доли кадра в паспорте
// `media/manifest.json` → `importRetouch` (`retouch` там — журнал правок АД исходника). Чистые функции над RGB Float32; ввод-вывод (sharp) — в import-media.mjs.
import { createHash } from 'node:crypto';
import { rng } from './lib.ts';

export type Pt = readonly [number, number];
/** Фигура маски в долях кадра (x — от ширины, y — от высоты); `r` и `width` — доли ширины */
export type Shape = ({ poly: readonly Pt[] } | { circle: Pt; r: number } | { line: readonly Pt[]; width: number }) & {
  /** Клон вместо заливки: пиксели берутся со сдвига [dx, dy] (доли кадра) — у ребра (угол стены) заливка его размыла бы */
  from?: Pt;
};
export interface Retouch {
  /** Области: гармоническая заливка по краю (свет и тон окружения) + зерно соседей */
  fill?: readonly Shape[];
  /** Небо сверху: число новых строк — доля исходной высоты; верхняя полоса кадра должна быть гладким небом */
  skyTop?: number;
}
/** Версия алгоритма — в метке импорта: смена ретуши перекодирует мастер */
export const RETOUCH_V = 'rt2';
export const retouchKey = (r: Retouch | undefined) =>
  r
    ? createHash('sha256')
        .update(`${RETOUCH_V}|${JSON.stringify(r)}`)
        .digest('hex')
        .slice(0, 8)
    : '';

export interface Raster {
  data: Float32Array;
  w: number;
  h: number;
  /** каналов (3 — RGB) */
  ch: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const distSeg = (px: number, py: number, [ax, ay]: Pt, [bx, by]: Pt) => {
  const [dx, dy] = [bx - ax, by - ay];
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

/** Метки фигур (1…n, 0 — вне) по кадру w × h: многоугольник — чёт-нечет, круг и линия — расстояние в px */
export function rasterize(shapes: readonly Shape[], w: number, h: number): Uint16Array {
  const labels = new Uint16Array(w * h);
  shapes.forEach((sh, i) => {
    const pts: Pt[] =
      'poly' in sh
        ? sh.poly.map(([x, y]) => [x * w, y * h])
        : 'circle' in sh
          ? [[sh.circle[0] * w, sh.circle[1] * h]]
          : sh.line.map(([x, y]) => [x * w, y * h]);
    const pad = 'circle' in sh ? sh.r * w : 'line' in sh ? (sh.width * w) / 2 : 0;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(...xs) - pad)), Math.min(w - 1, Math.ceil(Math.max(...xs) + pad))];
    const [y0, y1] = [Math.max(0, Math.floor(Math.min(...ys) - pad)), Math.min(h - 1, Math.ceil(Math.max(...ys) + pad))];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        let inside: boolean;
        if ('poly' in sh) {
          inside = false;
          for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
            const [ax, ay] = pts[a] as Pt;
            const [bx, by] = pts[b] as Pt;
            if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
          }
        } else if ('circle' in sh) inside = Math.hypot(px - (pts[0] as Pt)[0], py - (pts[0] as Pt)[1]) <= pad;
        else inside = pts.slice(1).some((p, k) => distSeg(px, py, pts[k] as Pt, p) <= pad);
        if (inside) labels[y * w + x] = i + 1;
      }
  });
  return labels;
}

/**
 * Гармоническая заливка (уравнение Лапласа внутри маски, значения — от края): пирамида 2× до малой дыры, на каждом
 * уровне — SOR по пикселям маски. Гладко сшивает свет и тон соседей; фактуру даёт `grain`.
 */
export function harmonicFill(img: Raster, mask: Uint8Array, iters = 60): void {
  const { data, w, h, ch } = img;
  const idx: number[] = [];
  for (let i = 0; i < w * h; i++) if (mask[i]) idx.push(i);
  if (!idx.length) return;
  if (w > 16 && h > 16) {
    // грубый уровень: пиксель известен, только если известны все 4 под ним
    const [cw, chh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    const c: Raster = { data: new Float32Array(cw * chh * ch), w: cw, h: chh, ch };
    const cm = new Uint8Array(cw * chh);
    for (let y = 0; y < chh; y++)
      for (let x = 0; x < cw; x++) {
        const j = y * cw + x;
        let n = 0;
        const sum = new Float64Array(ch);
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ] as const) {
          const [fx, fy] = [Math.min(2 * x + dx, w - 1), Math.min(2 * y + dy, h - 1)];
          const i = fy * w + fx;
          if (mask[i]) cm[j] = 1;
          else {
            n++;
            for (let k = 0; k < ch; k++) sum[k] = (sum[k] ?? 0) + (data[i * ch + k] ?? 0);
          }
        }
        if (!cm[j]) for (let k = 0; k < ch; k++) c.data[j * ch + k] = (sum[k] ?? 0) / n;
      }
    harmonicFill(c, cm, iters);
    for (const i of idx) {
      const j = Math.min(Math.floor((i % w) / 2), cw - 1) + Math.min(Math.floor(i / w / 2), chh - 1) * cw;
      for (let k = 0; k < ch; k++) data[i * ch + k] = c.data[j * ch + k] ?? 0;
    }
  } else {
    // самый грубый уровень: старт — среднее известных пикселей
    const mean = new Float64Array(ch);
    let n = 0;
    for (let i = 0; i < w * h; i++)
      if (!mask[i]) {
        n++;
        for (let k = 0; k < ch; k++) mean[k] = (mean[k] ?? 0) + (data[i * ch + k] ?? 0);
      }
    for (const i of idx) for (let k = 0; k < ch; k++) data[i * ch + k] = n ? (mean[k] ?? 0) / n : 128;
    iters *= 6;
  }
  const omega = 1.85;
  for (let t = 0; t < iters; t++)
    for (const i of idx) {
      const x = i % w;
      const y = (i - x) / w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1].filter((q) => q >= 0);
      for (let k = 0; k < ch; k++) {
        let s = 0;
        for (const q of nb) s += data[q * ch + k] ?? 0;
        const cur = data[i * ch + k] ?? 0;
        data[i * ch + k] = cur + omega * (s / nb.length - cur);
      }
    }
}

/** Рамка меток: [x0, y0, x1, y1] включительно для каждой метки 1…n (нет пикселей — null) */
export function labelBoxes(labels: Uint16Array, w: number, n: number): ([number, number, number, number] | null)[] {
  const out: ([number, number, number, number] | null)[] = Array.from({ length: n }, () => null);
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i] ?? 0;
    if (!l) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    const b = out[l - 1];
    out[l - 1] = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
  }
  return out;
}

/**
 * σ зерна соседей по каналам: остаток «пиксель − среднее 3 × 3» в кольце `ring` px вокруг метки `label` (пиксели без
 * меток), оценка устойчивая — 1,4826 × медиана |остатка|: рёбра (угол стены, рама) в кольце её не раздувают
 */
export function ringSigma(img: Raster, labels: Uint16Array, label: number, box: readonly number[], ring = 6): number[] {
  const { data, w, h, ch } = img;
  const res: number[][] = Array.from({ length: ch }, () => []);
  const [bx0, by0, bx1, by1] = [
    Math.max(1, (box[0] ?? 0) - ring),
    Math.max(1, (box[1] ?? 0) - ring),
    Math.min(w - 2, (box[2] ?? 0) + ring),
    Math.min(h - 2, (box[3] ?? 0) + ring),
  ];
  const near = (x: number, y: number) => {
    for (let dy = -ring; dy <= ring; dy += 2)
      for (let dx = -ring; dx <= ring; dx += 2) {
        const [qx, qy] = [x + dx, y + dy];
        if (qx >= 0 && qy >= 0 && qx < w && qy < h && labels[qy * w + qx] === label) return true;
      }
    return false;
  };
  for (let y = by0; y <= by1; y++)
    for (let x = bx0; x <= bx1; x++) {
      const i = y * w + x;
      if (labels[i] || !near(x, y)) continue;
      let clean = true;
      for (let dy = -1; dy <= 1 && clean; dy++) for (let dx = -1; dx <= 1; dx++) if (labels[i + dy * w + dx]) clean = false;
      if (!clean) continue;
      for (let k = 0; k < ch; k++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += data[(i + dy * w + dx) * ch + k] ?? 0;
        res[k]?.push(Math.abs((data[i * ch + k] ?? 0) - m / 9));
      }
    }
  // остаток от среднего 3 × 3 занижает σ шума в √(9/8) раза
  return res.map((r) => {
    if (!r.length) return 0;
    r.sort((a, b) => a - b);
    return 1.4826 * (r[r.length >> 1] ?? 0) * Math.sqrt(9 / 8);
  });
}

/** Зерно в метке: общий для каналов гауссов шум × σ канала (зерно кадра — в основном яркостное) */
export function grain(
  img: Raster,
  labels: Uint16Array,
  label: number,
  box: readonly number[],
  sigma: readonly number[],
  seed: string,
): void {
  const r = rng(seed);
  const { data, w, ch } = img;
  for (let y = box[1] ?? 0; y <= (box[3] ?? -1); y++)
    for (let x = box[0] ?? 0; x <= (box[2] ?? -1); x++) {
      const i = y * w + x;
      if (labels[i] !== label) continue;
      const g = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
      for (let k = 0; k < ch; k++) data[i * ch + k] = (data[i * ch + k] ?? 0) + g * (sigma[k] ?? 0);
    }
}

/**
 * Фигуры паспорта: клоны (`from`) — копия со сдвига; прочие — общая гармоническая заливка и своё зерно у каждой
 * (потолок и тёмный коридор шумят по-разному)
 */
export function fillShapes(img: Raster, shapes: readonly Shape[], seed: string): void {
  const { data, w, h, ch } = img;
  const labels = rasterize(shapes, w, h);
  const boxes = labelBoxes(labels, w, shapes.length);
  shapes.forEach((sh, s) => {
    const b = boxes[s];
    if (!sh.from || !b) return;
    const [dx, dy] = [Math.round(sh.from[0] * w), Math.round(sh.from[1] * h)];
    for (let y = b[1]; y <= b[3]; y++)
      for (let x = b[0]; x <= b[2]; x++) {
        const i = y * w + x;
        if (labels[i] !== s + 1) continue;
        const [qx, qy] = [clamp(x + dx, 0, w - 1), clamp(y + dy, 0, h - 1)];
        for (let k = 0; k < ch; k++) data[i * ch + k] = data[(qy * w + qx) * ch + k] ?? 0;
        labels[i] = 0; // клон — уже известный пиксель для заливки
      }
  });
  const sigmas = boxes.map((b, s) => (b && !shapes[s]?.from ? ringSigma(img, labels, s + 1, b) : []));
  harmonicFill(
    img,
    Uint8Array.from(labels, (l) => (l ? 1 : 0)),
  );
  boxes.forEach((b, s) => b && !shapes[s]?.from && grain(img, labels, s + 1, b, sigmas[s] ?? [], `${seed}#${s}`));
}

/**
 * Модель неба (ревью r3 P2-1): `band` — половина полосы модели (доля высоты исходника); σ сглаживания по x — `tone`
 * у тона и `slope` у наклона (доли ширины): каждый столбец, продолженный сам по себе, давал вертикальные полосы;
 * `fade` — доля контраста по x, которую небо теряет к верху достроенного (свечение слабеет вверх, изофоты идут дугой,
 * а не столбом); `dither` — ±уровня до округления в 8 бит: без него гладкий градиент ложится ступенями
 */
export const SKY = { band: 0.04, tone: 0.035, slope: 0.07, fade: 0.6, dither: 0.5 } as const;

/** Гаусс по x (столбцы × каналы), края — отражением */
function gaussX(a: Float64Array, w: number, ch: number, sigma: number): Float64Array {
  const R = Math.max(1, Math.ceil(3 * sigma));
  const kern = Float64Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma)));
  const out = new Float64Array(a.length);
  for (let x = 0; x < w; x++)
    for (let k = 0; k < ch; k++) {
      let s = 0;
      let n = 0;
      for (let d = -R; d <= R; d++) {
        let q = x + d;
        if (q < 0) q = -q - 1;
        if (q >= w) q = 2 * w - q - 1;
        q = clamp(q, 0, w - 1);
        const kw = kern[d + R] ?? 0;
        s += (a[q * ch + k] ?? 0) * kw;
        n += kw;
      }
      out[x * ch + k] = s / n;
    }
  return out;
}

/**
 * Небо сверху: `rows` новых строк. Модель — тон и наклон верхней полосы по столбцам, сглаженные по x (`SKY`); наклон
 * продолжается с затуханием, контраст по x гаснет к верху, плюс зерно полосы и дизеринг. Полоса не небо (σ остатка
 * ≥ `maxSigma`) — ошибка: достраивать нечего.
 */
export function extendSky(img: Raster, rows: number, seed: string, maxSigma = 6): Raster {
  const { data, w, h, ch } = img;
  const half = Math.max(4, Math.round(h * SKY.band));
  const band = 2 * half; // чётная: половины поровну
  const top = new Float64Array(w * ch);
  const low = new Float64Array(w * ch);
  for (let y = 0; y < band; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < ch; k++) {
        const v = data[(y * w + x) * ch + k] ?? 0;
        if (y < half) top[x * ch + k] = (top[x * ch + k] ?? 0) + v / half;
        else low[x * ch + k] = (low[x * ch + k] ?? 0) + v / half;
      }
  const [t, l] = [gaussX(top, w, ch, SKY.tone * w), gaussX(low, w, ch, SKY.tone * w)];
  const slope = gaussX(
    Float64Array.from(t, (v, i) => (v - (l[i] ?? 0)) / half),
    w,
    ch,
    SKY.slope * w,
  );
  // σ полосы относительно гладкой модели — небо ли это
  let sq = 0;
  for (let y = 0; y < band; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < ch; k++) {
        const model = (y < half ? t : l)[x * ch + k] ?? 0;
        sq += ((data[(y * w + x) * ch + k] ?? 0) - model) ** 2;
      }
  const bandSigma = Math.sqrt(sq / (band * w * ch));
  if (bandSigma >= maxSigma) throw new Error(`[retouch] skyTop: верх кадра не гладкое небо (σ ${bandSigma.toFixed(1)} ≥ ${maxSigma})`);
  // зерно — устойчивая σ остатка «пиксель − среднее 3 × 3» в полосе (как у заливки)
  const sigma = Array.from({ length: ch }, (_, k) => {
    const res: number[] = [];
    for (let y = 1; y < band - 1; y++)
      for (let x = 1; x < w - 1; x += 3) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += data[((y + dy) * w + x + dx) * ch + k] ?? 0;
        res.push(Math.abs((data[(y * w + x) * ch + k] ?? 0) - m / 9));
      }
    res.sort((a, b) => a - b);
    return 1.4826 * (res[res.length >> 1] ?? 0) * Math.sqrt(9 / 8);
  });
  const H = h + rows;
  const out = new Float32Array(w * H * ch);
  out.set(data, rows * w * ch);
  const r = rng(seed);
  const field = new Float64Array(w * ch);
  const mean = new Float64Array(ch);
  for (let y = 0; y < rows; y++) {
    const d = rows - y; // строк над исходным верхом
    const lift = half * (1 - Math.exp(-(d + half / 2) / half)); // наклон с затуханием: не уходит в пересвет
    const keep = 1 - SKY.fade * (d / rows); // доля контраста по x на этой высоте
    mean.fill(0);
    for (let i = 0; i < field.length; i++) {
      field[i] = (t[i] ?? 0) + (slope[i] ?? 0) * lift;
      mean[i % ch] = (mean[i % ch] ?? 0) + (field[i] ?? 0) / w;
    }
    for (let x = 0; x < w; x++) {
      const g = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
      for (let k = 0; k < ch; k++) {
        const m = mean[k] ?? 0;
        const v = m + ((field[x * ch + k] ?? 0) - m) * keep + g * (sigma[k] ?? 0) + (2 * r() - 1) * SKY.dither;
        out[(y * w + x) * ch + k] = clamp(v, 0, 255);
      }
    }
  }
  return { data: out, w, h: H, ch };
}

/** Ретушь паспорта по RGB: заливка, затем небо; `seed` — id кадра */
/**
 * Фигуры в долях мастера W × H → в доли его участка `b` (px мастера): заливка в OG режет участок, а паспорт
 * описывает фигуры по мастеру (make-og, `ogRetouch`)
 */
export function shapesIn(shapes: readonly Shape[], W: number, H: number, b: { x: number; y: number; w: number; h: number }): Shape[] {
  const pt = ([x, y]: Pt): Pt => [(x * W - b.x) / b.w, (y * H - b.y) / b.h];
  const from = (sh: Shape) => (sh.from ? { from: [(sh.from[0] * W) / b.w, (sh.from[1] * H) / b.h] as Pt } : {});
  return shapes.map((sh) =>
    'poly' in sh
      ? { poly: sh.poly.map(pt), ...from(sh) }
      : 'circle' in sh
        ? { circle: pt(sh.circle), r: (sh.r * W) / b.w, ...from(sh) }
        : { line: sh.line.map(pt), width: (sh.width * W) / b.w, ...from(sh) },
  );
}

export function applyRetouch(img: Raster, r: Retouch, seed: string): Raster {
  if (r.fill?.length) fillShapes(img, r.fill, seed);
  return r.skyTop ? extendSky(img, Math.round(r.skyTop * img.h), `${seed}#sky`) : img;
}
