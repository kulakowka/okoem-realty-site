// Общее для схем-карт зоны plans (генплан, схема этажа, локация; 30 §30.14): повороты, отсечение рамкой, пути SVG,
// иконки «Место» путями (в файлах /plans/*.svg — только атрибуты, внешних ссылок нет), экранирование. Только сборка.
import { createRequire } from 'node:module';

export type XY = [number, number];

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Поворот по часовой (ось Y вниз) на deg вокруг начала координат */
export function rotate([x, y]: XY, deg: number): XY {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [x * c - y * s, x * s + y * c];
}

/** Азимут внешней нормали ребра a→b многоугольника (север вверху, по часовой; ось Y вниз), градусы 0…360 */
export function edgeBearing(a: XY, b: XY, inside: XY): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  let [nx, ny] = [dy, -dx];
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (nx * (inside[0] - mx) + ny * (inside[1] - my) > 0) [nx, ny] = [-nx, -ny];
  return ((((Math.atan2(nx, -ny) * 180) / Math.PI) % 360) + 360) % 360;
}
/** Разница азимутов по модулю 360, 0…180 */
export const bearingDiff = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

export const centroid = (poly: readonly XY[]): XY => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];

/** Площадь многоугольника (шнурование), со знаком отброшенным */
export function polyArea(poly: readonly XY[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i] as XY;
    const [x2, y2] = poly[(i + 1) % poly.length] as XY;
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export function boxOf(points: readonly XY[]): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
export const inBox = ([x, y]: XY, b: Box, eps = 0) => x >= b.x0 - eps && x <= b.x1 + eps && y >= b.y0 - eps && y <= b.y1 + eps;

/** Отсечение многоугольника прямоугольником (Сазерленд — Ходжмен) */
export function clipPoly(poly: readonly XY[], b: Box): XY[] {
  type Edge = (p: XY) => boolean;
  const edges: [Edge, (p: XY, q: XY) => XY][] = [
    [(p) => p[0] >= b.x0, (p, q) => at(p, q, (b.x0 - p[0]) / (q[0] - p[0]))],
    [(p) => p[0] <= b.x1, (p, q) => at(p, q, (b.x1 - p[0]) / (q[0] - p[0]))],
    [(p) => p[1] >= b.y0, (p, q) => at(p, q, (b.y0 - p[1]) / (q[1] - p[1]))],
    [(p) => p[1] <= b.y1, (p, q) => at(p, q, (b.y1 - p[1]) / (q[1] - p[1]))],
  ];
  let out: XY[] = [...poly];
  for (const [inside, cross] of edges) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i] as XY;
      const q = src[(i + 1) % src.length] as XY;
      if (inside(q)) {
        if (!inside(p)) out.push(cross(p, q));
        out.push(q);
      } else if (inside(p)) out.push(cross(p, q));
    }
    if (!out.length) return [];
  }
  return out;
}
const at = (p: XY, q: XY, t: number): XY => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

const cross = (a: XY, b: XY, p: XY) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** Отсечение многоугольника выпуклым окном любого обхода (Сазерленд — Ходжмен) */
export function clipConvex(poly: readonly XY[], win: readonly XY[]): XY[] {
  let s = 0;
  for (let i = 0; i < win.length; i++) s += cross([0, 0], win[i] as XY, win[(i + 1) % win.length] as XY);
  const sign = s > 0 ? 1 : -1;
  let out: XY[] = [...poly];
  for (let i = 0; i < win.length && out.length; i++) {
    const a = win[i] as XY;
    const b = win[(i + 1) % win.length] as XY;
    const inside = (p: XY) => sign * cross(a, b, p) >= -1e-9;
    const meet = (p: XY, q: XY): XY => {
      const [dp, dq] = [cross(a, b, p), cross(a, b, q)];
      return at(p, q, dp / (dp - dq));
    };
    const src = out;
    out = [];
    for (let j = 0; j < src.length; j++) {
      const p = src[j] as XY;
      const q = src[(j + 1) % src.length] as XY;
      if (inside(q)) {
        if (!inside(p)) out.push(meet(p, q));
        out.push(q);
      } else if (inside(p)) out.push(meet(p, q));
    }
  }
  return out;
}

/** Отсечение ломаной прямоугольником (Лианг — Барски по отрезкам); выход может распасться на куски */
export function clipLine(line: readonly XY[], b: Box): XY[][] {
  const out: XY[][] = [];
  let cur: XY[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const seg = clipSeg(line[i] as XY, line[i + 1] as XY, b);
    if (!seg) {
      if (cur.length > 1) out.push(cur);
      cur = [];
      continue;
    }
    const [p, q] = seg;
    const last = cur[cur.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) {
      if (cur.length > 1) out.push(cur);
      cur = [p];
    }
    cur.push(q);
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
function clipSeg(p: XY, q: XY, b: Box): [XY, XY] | null {
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  let [t0, t1] = [0, 1];
  const tests: [number, number][] = [
    [-dx, p[0] - b.x0],
    [dx, b.x1 - p[0]],
    [-dy, p[1] - b.y0],
    [dy, b.y1 - p[1]],
  ];
  for (const [pp, qq] of tests) {
    if (pp === 0) {
      if (qq < 0) return null;
      continue;
    }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [t0 === 0 ? p : at(p, q, t0), t1 === 1 ? q : at(p, q, t1)];
}

/** Округление точек (по умолчанию до целых единиц, 60 §60.9; участки — до 0,1) без повторов подряд */
export function roundPts(pts: readonly XY[], closed: boolean, digits = 0): XY[] {
  const k = 10 ** digits;
  const out: XY[] = [];
  for (const [x, y] of pts) {
    const p: XY = [Math.round(x * k) / k, Math.round(y * k) / k];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  if (closed && out.length > 1) {
    const [f, l] = [out[0] as XY, out[out.length - 1] as XY];
    if (f[0] === l[0] && f[1] === l[1]) out.pop();
  }
  return out;
}

// ── Пути ──

export const n1 = (v: number) => Math.round(v * 10) / 10;
const pt = ([x, y]: XY) => `${n1(x)} ${n1(y)}`;
/** Замкнутый многоугольник: H/V для осевых рёбер */
export function polyD(poly: readonly XY[]): string {
  if (!poly.length) return '';
  let d = `M${pt(poly[0] as XY)}`;
  for (let i = 1; i < poly.length; i++) {
    const [x, y] = poly[i] as XY;
    const [px, py] = poly[i - 1] as XY;
    d += n1(x) === n1(px) ? `V${n1(y)}` : n1(y) === n1(py) ? `H${n1(x)}` : `L${pt([x, y])}`;
  }
  return `${d}Z`;
}
/**
 * Сглаженный замкнутый контур природы (вода, лес, МКАД; ревью plans r1 P2-6): квадратичные кривые через середины рёбер
 * с вершинами-контрольными точками. Вершины на рамке кадра (frame) и контуры до 6 вершин (дворы, газоны) — без
 * сглаживания: край кадра остаётся прямым.
 */
export function smoothD(poly: readonly XY[], frame?: Box): string {
  const n = poly.length;
  if (n <= 6) return polyD(poly);
  const onFrame = ([x, y]: XY) => !!frame && (x <= frame.x0 || x >= frame.x1 || y <= frame.y0 || y >= frame.y1);
  const mid = (i: number): XY => {
    const [a, b] = [poly[i % n] as XY, poly[(i + 1) % n] as XY];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  let d = `M${pt(mid(n - 1))}`;
  for (let i = 0; i < n; i++) {
    const p = poly[i] as XY;
    d += onFrame(p) ? `L${pt(p)}L${pt(mid(i))}` : `Q${pt(p)} ${pt(mid(i))}`;
  }
  return `${d}Z`;
}
/** Ломаная */
export const lineD = (line: readonly XY[]) =>
  line.length
    ? `M${pt(line[0] as XY)}${line
        .slice(1)
        .map((p) => `L${pt(p)}`)
        .join('')}`
    : '';
/** Прямоугольник путём */
export const rectD = (x: number, y: number, w: number, h: number) => `M${n1(x)} ${n1(y)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`;
/** Окружность путём (две дуги) */
export const circleD = (cx: number, cy: number, r: number) =>
  `M${n1(cx - r)} ${n1(cy)}a${n1(r)} ${n1(r)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(r)} 0 1 0 ${n1(-2 * r)} 0Z`;

// ── Север и линейка инлайн-карт (классы — у вызывающего; .plan-m — масштаб в px, styles/plans/critical/map.css) ──

/**
 * Стрелка «С» в верхнем углу: x — край кадра в единицах карты (правый; left — левый), dy — сдвиг вниз в единицах,
 * отступ и размер — в px. Блок в px от угла: по x 14–30 от края, по y 10–45 (NORTH_PX)
 */
export const mapNorth = (cls: string, w: number, left = false, dy = 0) =>
  `<g class="${cls}" transform="translate(${w} ${dy})"><g class="plan-m"><g transform="translate(${left ? 22 : -22} 24)">` +
  `<path d="M0 -14L5 4L0 1L-5 4Z"/><text y="18">С</text></g></g></g>`;
export const NORTH_PX = { x0: 14, x1: 30, y0: 10, y1: 45 } as const;
/** Линейка в левом нижнем углу (x0 — левый край, единицы карты): длина len — в единицах карты, подпись — в px над ней */
export const mapBar = (cls: string, h: number, len: number, label: string, x0 = 30) =>
  `<g class="${cls}" transform="translate(${x0} ${h - 30})"><path d="M0 -5V0H${n1(len)}V-5"/>` +
  `<g transform="translate(${n1(len / 2)} 0)"><g class="plan-m"><text y="-7">${esc(label)}</text></g></g></g>`;

/** Строчная первая буква, дальше — как есть (имена собственные): «Блок Т2» → «блок Т2» (ревью plans r1 P2-8) */
export const lowerFirst = (s: string) => (s.length > 1 && /[а-яё]/.test(s[1] as string) ? (s[0] as string).toLowerCase() + s.slice(1) : s);

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ── Иконки «Место» (30 §30.15: Lucide ISC, lucide-static) — один path на иконку, viewBox 24 ──

type IconNode = [string, Record<string, string>][];
const NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`;
const LEAD_M = new RegExp(String.raw`^\s*m\s*(${NUM})[\s,]*(${NUM})\s*,?\s*(.*)$`, 's');
/** Первая команда элемента — абсолютная: при склейке путей относительный m отсчитывался бы от конца предыдущего;
 *  пары после m — неявный относительный lineto, его сохраняем явным l */
export function absMove(d: string): string {
  const m = LEAD_M.exec(d);
  if (!m) return d;
  const rest = m[3] ?? '';
  return `M${m[1]} ${m[2]}${/^[-+.\d]/.test(rest) ? `l${rest}` : rest}`;
}
let nodes: Record<string, IconNode> | undefined;
/** Имя набора (30 §30.15) → имя в lucide-static, где оно другое */
const LUCIDE_NAME: Readonly<Record<string, string>> = { waves: 'waves-horizontal' };
const icons = new Map<string, string>();

/** Путь иконки Lucide в единицах 24 × 24 (path, circle, rect, line, polyline, ellipse → d) */
export function iconD(name: string): string {
  const hit = icons.get(name);
  if (hit) return hit;
  nodes ??= createRequire(import.meta.url)('lucide-static/icon-nodes.json') as Record<string, IconNode>;
  const node = nodes[LUCIDE_NAME[name] ?? name];
  if (!node) throw new Error(`carto: нет иконки ${name} в lucide-static`);
  const num = (a: Record<string, string>, k: string, def = 0) => (a[k] === undefined ? def : Number(a[k]));
  const d = node
    .map(([tag, a]) => {
      switch (tag) {
        case 'path':
          return absMove(a.d ?? '');
        case 'circle':
          return circleD(num(a, 'cx'), num(a, 'cy'), num(a, 'r'));
        case 'ellipse': {
          const [cx, cy, rx, ry] = [num(a, 'cx'), num(a, 'cy'), num(a, 'rx'), num(a, 'ry')];
          return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
        }
        case 'rect': {
          const [x, y, w, h] = [num(a, 'x'), num(a, 'y'), num(a, 'width'), num(a, 'height')];
          const r = Math.min(num(a, 'rx', num(a, 'ry')), w / 2, h / 2);
          return r
            ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`
            : `M${x} ${y}h${w}v${h}h${-w}Z`;
        }
        case 'line':
          return `M${num(a, 'x1')} ${num(a, 'y1')}L${num(a, 'x2')} ${num(a, 'y2')}`;
        case 'polyline':
        case 'polygon': {
          const p = (a.points ?? '')
            .trim()
            .split(/[\s,]+/)
            .map(Number);
          let s = '';
          for (let i = 0; i + 1 < p.length; i += 2) s += `${i ? 'L' : 'M'}${p[i]} ${p[i + 1]}`;
          return tag === 'polygon' ? `${s}Z` : s;
        }
        default:
          throw new Error(`carto: элемент ${tag} иконки ${name} не поддержан`);
      }
    })
    .join('');
  icons.set(name, d);
  return d;
}
