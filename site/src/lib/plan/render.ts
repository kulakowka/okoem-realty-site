// Рендер плана в SVG на сборке (SPEC §3 п. 10, D77, D90; вид — 30 §30.14.1). Три режима:
//   inline — инлайн 1Э T07/T08: классы plan-* (CSS — src/styles/plans/**), подписи <text> Onest, мебель и размеры
//            слоями (переключатели — :has() у .plan-box), роза при известной ориентации;
//   thumb  — файл /plans/{zhk}-{plan}{-m}.svg для <img> и <use href="…#plan">: только атрибуты, рисунок — <symbol
//            id="plan">; стены, окна, двери и заливки, толщины под бокс 240 (натуральный размер — вдвое меньше,
//            THUMB.natural), без текста, мебели, размеров и розы;
//   png    — исходник PNG 2000 px (resvg): атрибуты, фон chalk-0, поле 80, названия 32 px Onest 500, линии × 2,5.
// Координаты — целые в единицах 10 мм; стены, окна, полотна дверей, дуги, мебель — по одному path (§60.9).
import type { PlanFile, PlanGeometry } from '../../types/catalog.ts';
import { bbox, inflate, rectH, rectW, type Rect, type XY } from './geometry.ts';
import { measure } from './fonts.ts';
import { color } from './files.ts';
import { layoutLabels, LEANS, OUTDOOR_NAME, showClass, textBox, type LabelLayout, type Lean } from './labels.ts';
import {
  BOX,
  PNG,
  PLAN_K,
  THUMB,
  dimNormal,
  fit,
  fullLevel,
  LABEL_PX,
  outdoorSide,
  planFs,
  planInlineRect,
  centerRect,
  planRect,
  viewLevel,
} from './scale.ts';
import { doorLeaf, doorSide, wallLoops, wallSpan } from './walls.ts';
import { placePrims, type Prim } from './symbols.ts';

export type PlanMode = 'inline' | 'thumb' | 'png';
/** Точка на конце выноски номера: радиус, px подписи */
export const LEAD_DOT_PX = 1.5;
export interface RenderOptions {
  mode: PlanMode;
  level?: number;
  mirrored?: boolean;
  /** поворот стрелки «С» по часовой от верха плана, градусы (roseAngle); нет — розы нет */
  north?: number;
  /** <title> инлайн-плана */
  title?: string;
}
/** Бюджет узлов инлайн-плана (D77) */
export const PLAN_NODES = 120;

/**
 * Угол розы (10 §10.7, ревью plans r1 P1-1): −(azimuthDeg + rotationDeg) у прямой и у зеркальной. Чертёж -m уже
 * отзеркален, а placement() зеркалит до поворота: верх обоих чертежей смотрит на az + rot. Третий аргумент — ради
 * вызова lot (`roseAngle(az, rot, mirrored)`), на угол не влияет.
 */
export const roseAngle = (azimuthDeg: number, rotationDeg: number, _mirrored?: boolean) =>
  ((-(azimuthDeg + rotationDeg) % 360) + 360) % 360;

// ── Преобразование ──

const U = 10; // мм в единице SVG
const u = (v: number) => Math.round(v / U);

type Mx = (x: number) => number;
const mirrorOf = (g: PlanGeometry, on: boolean): Mx => {
  if (!on) return (x) => x;
  const b = bbox(g.outline);
  return (x) => b.x0 + b.x1 - x;
};

/** Зеркальная копия уровня: L ↔ R, петли дверей на горизонтальных стенах меняются местами */
export function mirrorGeometry(g: PlanGeometry, on: boolean): PlanGeometry {
  if (!on) return g;
  const m = mirrorOf(g, true);
  const p = (poly: readonly XY[]): XY[] => poly.map(([x, y]) => [m(x), y] as XY).reverse();
  return {
    ...g,
    outline: p(g.outline),
    rooms: g.rooms.map((r) => ({ ...r, poly: p(r.poly) })),
    openings: g.openings.map((o) => ({
      ...o,
      at: [m(o.at[0]), o.at[1]] as XY,
      ...(o.hinge && o.axis === 'h' ? { hinge: o.hinge === 'start' ? ('end' as const) : ('start' as const) } : {}),
    })),
    ...(g.outdoor ? { outdoor: g.outdoor.map((o) => ({ ...o, poly: p(o.poly) })) } : {}),
    ...(g.stairs ? { stairs: g.stairs.map((s) => ({ ...s, poly: p(s.poly) })) } : {}),
    ...(g.columns ? { columns: g.columns.map(([x, y, w, h]) => [m(x + w), y, w, h] as [number, number, number, number]) } : {}),
    furniture: g.furniture.map((f) => ({ ...f, x: m(f.x) })),
    ...(g.dims ? { dims: g.dims.map((d) => ({ a: [m(d.b[0]), d.b[1]] as XY, b: [m(d.a[0]), d.a[1]] as XY, off: d.off })) } : {}),
  };
}

// ── path ──

const loopD = (loop: readonly XY[], mx: Mx) => {
  const pts = loop.map(([x, y]) => [u(mx(x)), u(y)] as XY);
  let d = `M${pts[0]?.[0]} ${pts[0]?.[1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i] as XY;
    const [px, py] = pts[i - 1] as XY;
    d += x === px ? `V${y}` : y === py ? `H${x}` : `L${x} ${y}`;
  }
  return `${d}Z`;
};
const polyD = (poly: readonly XY[], mx: Mx = (x) => x) => loopD(poly, mx);
const lineD = (a: XY, b: XY) => {
  const [x1, y1, x2, y2] = [u(a[0]), u(a[1]), u(b[0]), u(b[1])];
  return x1 === x2 ? `M${x1} ${y1}V${y2}` : y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}L${x2} ${y2}`;
};

function primD(p: Prim, mx: Mx): string {
  switch (p.k) {
    case 'rect': {
      const x0 = Math.min(mx(p.x), mx(p.x + p.w));
      const [X, Y, W, H] = [u(x0), u(p.y), u(p.w), u(p.h)];
      const r = p.r ? Math.min(u(p.r), Math.floor(W / 2), Math.floor(H / 2)) : 0;
      if (!r) return `M${X} ${Y}h${W}v${H}h${-W}Z`;
      return `M${X + r} ${Y}h${W - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${H - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(W - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(H - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
    }
    case 'circle': {
      const r = Math.max(1, u(p.r));
      return `M${u(mx(p.x)) - r} ${u(p.y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    }
    case 'ellipse': {
      const rx = Math.max(1, u(p.rx));
      const ry = Math.max(1, u(p.ry));
      return `M${u(mx(p.x)) - rx} ${u(p.y)}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0`;
    }
    case 'line':
      return lineD([mx(p.a[0]), p.a[1]], [mx(p.b[0]), p.b[1]]);
  }
}

interface OpeningPaths {
  win: string;
  leaf: string;
  arc: string;
}
/** Окна (3 линии), раздвижные (2 полотна), двери: полотно открыто на 90° в сторону `into`, дуга — от полотна к проёму */
function openingPaths(g: PlanGeometry): OpeningPaths {
  let win = '';
  let leaf = '';
  let arc = '';
  for (const o of g.openings) {
    const [lo, hi] = wallSpan(g, o);
    const h = o.axis === 'h';
    const [x, y] = o.at;
    const c = h ? x : y;
    const a = c - o.w / 2;
    const b = c + o.w / 2;
    const P = (s: number, t: number): XY => (h ? [s, t] : [t, s]); // s — вдоль стены, t — поперёк
    if (o.type === 'window' || o.type === 'panoramic') {
      for (const t of [lo, (lo + hi) / 2, hi]) win += lineD(P(a, t), P(b, t));
      continue;
    }
    if (o.type === 'slide') {
      const m = (lo + hi) / 2;
      win += lineD(P(a, m - 20), P(c + 50, m - 20)) + lineD(P(c - 50, m + 20), P(b, m + 20));
      continue;
    }
    if (o.type === 'doorway') continue;
    // door, entry, balconyDoor: полотно в сторону открывания (doorLeaf — то же у номеров над дверью)
    const d = doorLeaf(g, o);
    if (!d) continue;
    const { H, tip, O } = d;
    leaf += lineD(H, tip);
    const v1 = [tip[0] - H[0], tip[1] - H[1]];
    const v2 = [O[0] - H[0], O[1] - H[1]];
    const sweep = (v1[0] as number) * (v2[1] as number) - (v1[1] as number) * (v2[0] as number) > 0 ? 1 : 0;
    const r = u(o.w);
    arc += `M${u(tip[0])} ${u(tip[1])}A${r} ${r} 0 0 ${sweep} ${u(O[0])} ${u(O[1])}`;
    if (o.type === 'balconyDoor') {
      const outer = doorSide(g, o) < 0 ? hi : lo;
      win += lineD(P(a, outer), P(b, outer));
    }
  }
  return { win, leaf, arc };
}
function stairD(g: PlanGeometry): string {
  let d = '';
  for (const s of g.stairs ?? []) {
    const r = bbox(s.poly);
    const vertical = rectH(r) >= rectW(r);
    const len = vertical ? rectH(r) : rectW(r);
    const n = Math.max(2, Math.round(len / 250));
    for (let i = 1; i < n; i++) {
      const t = (vertical ? r.y0 : r.x0) + (len * i) / n;
      d += vertical ? lineD([r.x0, t], [r.x1, t]) : lineD([t, r.y0], [t, r.y1]);
    }
    // марш: стрелка по оси от начала к концу (вверх — от нижнего края)
    const mid = vertical ? (r.x0 + r.x1) / 2 : (r.y0 + r.y1) / 2;
    const from = vertical ? r.y1 - 150 : r.x0 + 150;
    const to = vertical ? r.y0 + 200 : r.x1 - 200;
    const [p0, p1]: XY[] = vertical
      ? [
          [mid, s.dir === 'up' ? from : to],
          [mid, s.dir === 'up' ? to : from],
        ]
      : [
          [s.dir === 'up' ? from : to, mid],
          [s.dir === 'up' ? to : from, mid],
        ];
    d += lineD(p0, p1);
    const dirv = vertical ? Math.sign(p1[1] - p0[1]) : Math.sign(p1[0] - p0[0]);
    const k = 150;
    d += vertical
      ? lineD([p1[0] - k, p1[1] - dirv * k], p1) + lineD([p1[0] + k, p1[1] - dirv * k], p1)
      : lineD([p1[0] - dirv * k, p1[1] - k], p1) + lineD([p1[0] - dirv * k, p1[1] + k], p1);
  }
  return d;
}

// ── Подписи и размеры ──

const ROOM_KIND: Readonly<Record<string, string>> = {
  living: 'room',
  bedroom: 'room',
  master: 'room',
  study: 'room',
  studio: 'room',
  kitchenLiving: 'kitchen',
  kitchen: 'kitchen',
  bath: 'wet',
  wc: 'wet',
  laundry: 'wet',
  storage: 'store',
  wardrobe: 'store',
  technical: 'store',
  hall: 'hall',
  corridor: 'hall',
  stair: 'hall',
};
export const roomKind = (t: string) => ROOM_KIND[t] ?? 'hall';
const KIND_TOKEN: Readonly<Record<string, string>> = {
  room: 'plan-room',
  kitchen: 'plan-kitchen',
  wet: 'plan-wet',
  store: 'plan-store',
  hall: 'plan-hall',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtLen = (mm: number) => `${(Math.round(mm / 10) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м`;

interface DimOut {
  d: string;
  texts: { x: number; y: number; text: string; rot: number }[];
}
function dimsOf(g: PlanGeometry, fs: number): DimOut {
  let d = '';
  const texts: DimOut['texts'] = [];
  const tick = fs * 0.35;
  for (const dm of g.dims ?? []) {
    const [nx, ny] = dimNormal(dm.a, dm.b);
    const A: XY = [dm.a[0] + nx * dm.off, dm.a[1] + ny * dm.off];
    const B: XY = [dm.b[0] + nx * dm.off, dm.b[1] + ny * dm.off];
    const ext = dm.off + tick;
    d += lineD([dm.a[0] + nx * 100, dm.a[1] + ny * 100], [dm.a[0] + nx * ext, dm.a[1] + ny * ext]);
    d += lineD([dm.b[0] + nx * 100, dm.b[1] + ny * 100], [dm.b[0] + nx * ext, dm.b[1] + ny * ext]);
    d += lineD(A, B);
    for (const P of [A, B]) d += `M${u(P[0] - tick)} ${u(P[1] + tick)}L${u(P[0] + tick)} ${u(P[1] - tick)}`;
    const len = Math.hypot(dm.b[0] - dm.a[0], dm.b[1] - dm.a[1]);
    // число — на размерной линии, разрыв даёт подложка цвета фона (paint-order: stroke)
    const mx = (A[0] + B[0]) / 2;
    const my = (A[1] + B[1]) / 2;
    const vertical = dm.a[0] === dm.b[0];
    texts.push({ x: mx, y: my, text: fmtLen(len), rot: vertical ? -90 : 0 });
  }
  return { d, texts };
}

// ── Сборка уровня ──

interface Stroke {
  win: number;
  leaf: number;
  arc: number;
  furn: number;
  out: number;
  hatch: number;
  hatchStep: number;
  stair: number;
}
/** Толщины в мм плана при масштабе k px/мм и множителе m (PNG — × 2,5) */
const strokes = (k: number, m = 1): Stroke => ({
  win: (1 * m) / k,
  leaf: (1.5 * m) / k,
  arc: (0.75 * m) / k,
  furn: (1 * m) / k,
  out: (1 * m) / k,
  hatch: (1 * m) / k,
  hatchStep: (6 * m) / k,
  stair: (1 * m) / k,
});

const n2 = (v: number) => Math.round(v * 100) / 100;

interface LevelParts {
  defs: string;
  body: string;
  rect: Rect;
}

/**
 * Штриховка «/» (как <pattern> rotate(45) инлайна и PNG) линиями x + y = c внутри прямоугольника b; step — мм между
 * линиями по горизонтали (перпендикулярно — step / √2)
 */
export function hatchD(b: Rect, step: number): string {
  let d = '';
  for (let c = b.x0 + b.y0 + step / 2; c < b.x1 + b.y1; c += step) {
    const xa = Math.max(b.x0, c - b.y1);
    const xb = Math.min(b.x1, c - b.y0);
    if (xb - xa > 1) d += `M${u(xa)} ${u(c - xa)}L${u(xb)} ${u(c - xb)}`;
  }
  return d;
}

/**
 * Контур наружного: прямоугольник целиком; у обрезанного (OUT_CUT) — три стороны и линия обрыва во всю дальнюю
 * кромку: зубцы внутрь на amp с шагом step, мм (ревью plans r2 P2-6: одиночный излом ≈ 6 px на 755 не читался)
 */
function outdoorLineD(g: PlanGeometry, cut: readonly boolean[], amp: number, step: number): string {
  return (g.outdoor ?? [])
    .map((od, i) => {
      if (!cut[i]) return polyD(od.poly);
      const b = bbox(od.poly);
      const side = outdoorSide(od.poly, g.outline);
      // t — вдоль дальнего края, n — поперёк; обход: ближний край → дальний (зубцами) → ближний
      const h = side === 'T' || side === 'B';
      const far = side === 'T' ? b.y0 : side === 'B' ? b.y1 : side === 'L' ? b.x0 : b.x1;
      const near = side === 'T' ? b.y1 : side === 'B' ? b.y0 : side === 'L' ? b.x1 : b.x0;
      const inward = Math.sign(near - far) * amp;
      const [t0, t1] = h ? [b.x0, b.x1] : [b.y0, b.y1];
      const P = (t: number, n: number): XY => (h ? [t, n] : [n, t]);
      const teeth = Math.max(2, Math.round((t1 - t0) / step));
      const pts: XY[] = [P(t0, near), P(t0, far)];
      for (let k = 0; k < teeth; k++) {
        const a = t0 + ((t1 - t0) * k) / teeth;
        pts.push(P(a + (t1 - t0) / teeth / 2, far + inward), P(a + (t1 - t0) / teeth, far));
      }
      pts.push(P(t1, near));
      return `M${pts.map(([x, y]) => `${u(x)} ${u(y)}`).join('L')}`;
    })
    .join('');
}

function levelParts(
  src: PlanGeometry,
  o: RenderOptions & { id: string; scale: number; fs: number; rect: Rect; levels?: readonly PlanGeometry[]; lean?: Lean },
): LevelParts {
  const inline = o.mode === 'inline';
  const png = o.mode === 'png';
  // PNG — наружное целиком: файл идёт в фиды и layoutImage без экспликации (ревью plans r2 P1-1)
  const view = png ? fullLevel(src) : viewLevel(src);
  const g = mirrorGeometry(view.g, !!o.mirrored);
  const mxSrc = mirrorOf(src, !!o.mirrored);
  const sw = strokes(o.scale, png ? PNG.line : 1);
  const attr = (name: string, v: string | number) => (inline ? '' : ` ${name}="${v}"`);
  let defs = '';
  let body = '';

  // наружное: штриховка 45° «/»; в миниатюре — линиями, не <pattern>: внешний <use href="…#plan"> в Safari узор не
  // рисует. Контур — отдельным путём: у обрезанного дальний край — линия обрыва (ревью plans r1 P1-1)
  if (g.outdoor?.length) {
    const fills = g.outdoor.map((od) => polyD(od.poly)).join('');
    if (o.mode === 'thumb') {
      const hatch = g.outdoor.map((od) => hatchD(inflate(bbox(od.poly), -sw.out / 2), sw.hatchStep * Math.SQRT2)).join('');
      body += `<path d="${fills}" fill="${color('chalk-0')}"/>`;
      if (hatch) body += `<path d="${hatch}" fill="none" stroke="${color('chalk-300')}" stroke-width="${n2(sw.hatch / U)}"/>`;
    } else {
      // шаг 6 px при боксе 328 (чётный — у мелкой сетки середина тоже целая); инлайн ≥ 480 px — вдвое мельче и тоньше
      // (plan-hatch--f по container query): в боксе 755 шаг ≈ 7 px, а не 18,6 (ревью plans r2 P2-8)
      const s = 2 * Math.max(1, Math.round(sw.hatchStep / U / 2));
      const hw = n2(sw.hatch / U);
      // инлайн (бюджет узлов, D77): фон клетки — заливка квадрата шире клетки в том же пути, что линии (его обводка
      // за клеткой, узор её обрезает); <pattern> — без <defs>
      const bg = `M${-s} ${-s}H${2 * s}V${2 * s}H${-s}Z`;
      defs += inline
        ? `<pattern id="${o.id}-h" patternUnits="userSpaceOnUse" width="${s}" height="${s}" patternTransform="rotate(45)">` +
          `<path class="plan-hatch" d="${bg}M0 0V${s}" stroke-width="${hw}"/>` +
          `<path class="plan-hatch plan-hatch--f" d="${bg}M0 0V${s}M${s / 2} 0V${s}" stroke-width="${n2(sw.hatch / U / 2)}"/></pattern>`
        : `<pattern id="${o.id}-h" patternUnits="userSpaceOnUse" width="${s}" height="${s}" patternTransform="rotate(45)">` +
          `<rect width="${s}" height="${s}" fill="${color('chalk-0')}"/>` +
          `<path d="M0 0V${s}" stroke-width="${hw}" stroke="${color('chalk-300')}"/></pattern>`;
      // plan-r--out — область наружного для подписей plan-label--out (e2e qa: центр подписи в path.plan-r--{вид})
      body += `<path${inline ? ' class="plan-out plan-r--out"' : ''} d="${fills}" fill="url(#${o.id}-h)"/>`;
    }
    // зубец 3 × 9 px в своём боксе (инлайн — 328, в боксе 755 ≈ 7 × 21 px; миниатюра — 240)
    const lines = outdoorLineD(g, view.cut, 3 / o.scale, 9 / o.scale);
    body += `<path${inline ? ' class="plan-out-l"' : ''} d="${lines}"${attr('fill', 'none')}${attr('stroke', color('stone-600'))}${attr('stroke-width', n2(sw.out / U))}/>`;
  }
  // помещения — один путь на вид заливки (узлов меньше, бюджет инлайна 120 — D77; e2e qa ищет точку в любом
  // path.plan-r--{вид})
  const byKind = new Map<string, string>();
  for (const r of g.rooms) {
    const kind = roomKind(r.type);
    byKind.set(kind, (byKind.get(kind) ?? '') + polyD(r.poly));
  }
  for (const [kind, d] of byKind)
    body += `<path${inline ? ` class="plan-r plan-r--${kind}"` : ''} d="${d}"${attr('fill', color(KIND_TOKEN[kind] as string))}/>`;
  // мебель (не в миниатюре)
  if (o.mode !== 'thumb' && g.furniture.length) {
    const d = src.furniture.flatMap((f) => placePrims(f).map((p) => primD(p, mxSrc))).join('');
    body += `<path${inline ? ' class="plan-furn"' : ''} d="${d}"${attr('fill', 'none')}${attr('stroke', color('stone-500'))}${attr('stroke-width', n2(sw.furn / U))}/>`;
  }
  const st = stairD(g);
  if (st)
    body += `<path${inline ? ' class="plan-stair"' : ''} d="${st}"${attr('fill', 'none')}${attr('stroke', color('stone-600'))}${attr('stroke-width', n2(sw.stair / U))}/>`;
  // стены
  const walls = wallLoops(g)
    .map((l) => loopD(l, (x) => x))
    .join('');
  body += `<path${inline ? ' class="plan-wall"' : ''} d="${walls}"${attr('fill', color('ink-800'))}/>`;
  const op = openingPaths(g);
  if (op.win)
    body += `<path${inline ? ' class="plan-win"' : ''} d="${op.win}"${attr('fill', 'none')}${attr('stroke', color('stone-700'))}${attr('stroke-width', n2(sw.win / U))}/>`;
  if (op.leaf)
    body += `<path${inline ? ' class="plan-leaf"' : ''} d="${op.leaf}"${attr('fill', 'none')}${attr('stroke', color('ink-800'))}${attr('stroke-width', n2(sw.leaf / U))}/>`;
  if (op.arc)
    body += `<path${inline ? ' class="plan-arc"' : ''} d="${op.arc}"${attr('fill', 'none')}${attr('stroke', color('stone-500'))}${attr('stroke-width', n2(sw.arc / U))}/>`;

  if (o.mode === 'thumb') return { defs, body, rect: o.rect };

  // размеры (только инлайн, слой скрыт по умолчанию)
  if (inline && g.dims?.length) {
    const dm = dimsOf(g, o.fs);
    // центр прописных — в начале группы translate (x, y), у вертикального — с поворотом; CSS-масштаб (--plan-k) на
    // <text> — вокруг начала группы: WebKit не знает transform-box: fill-box у <text> (ревью plans r1 P0-1)
    const half = u(textBox('0', o.fs, 0, 0).base);
    body +=
      `<g class="plan-dims" font-size="${n2(o.fs / U)}"><path d="${dm.d}"/>` +
      dm.texts
        .map(
          (t) =>
            `<g transform="translate(${u(t.x)} ${u(t.y)})${t.rot ? ` rotate(${t.rot})` : ''}"><text y="${half}">${esc(t.text)}</text></g>`,
        )
        .join('') +
      '</g>';
  }

  // подписи помещений и наружного
  const lab: LabelLayout = layoutLabels(g, {
    fs: o.fs,
    scale: o.scale,
    outdoorNames: OUTDOOR_NAME,
    ...(png ? { padPx: 10, fallback: 'fit' as const } : {}),
    ...(o.lean ? { lean: o.lean } : {}),
  });
  const kindOf = new Map(g.rooms.map((r) => [r.id, roomKind(r.type)]));
  const fsU = n2(o.fs / U);
  const textAttrs = inline
    ? ''
    : ` font-family="Onest" font-weight="500" font-size="${fsU}" fill="${color('ink-800')}" text-anchor="middle"`;
  // подложка подписи PNG — цвет помещения (на штриховке наружного — chalk-0), как plan-label в инлайне: PNG идёт в
  // карточку портала без экспликации, подпись на мебели должна читаться (ревью plans r1 P2-1; paint-order — у resvg)
  const halo = (token: string, fs: number) =>
    ` stroke="${color(token)}" stroke-width="${n2((fs * 0.25) / U)}" stroke-linejoin="round" paint-order="stroke"`;
  let labels = '';
  const vis = (show: number) => {
    const c = showClass(show);
    return c ? ` ${c}` : '';
  };
  // выноски номеров — первыми, под подписями и кругами (ревью plans r2 P1 от 10.11): линия 1 px от круга в своё
  // помещение и точка на конце (подпуть-круг: у линии площади нет, заливка красит только точку); путь на диапазон
  if (inline) {
    const leads = new Map<string, string>();
    for (const m of lab.markers) {
      if (!m.lead) continue;
      const kMax = Math.max(...PLAN_K.filter((_, i) => m.show & (1 << i)));
      const r = Math.max(1, Math.round((LEAD_DOT_PX * kMax) / o.scale / U));
      const [x, y] = [u(m.lead[0]), u(m.lead[1])];
      const d = `${lineD(m.lead, [m.x, m.y])}M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
      leads.set(vis(m.show), (leads.get(vis(m.show)) ?? '') + d);
    }
    for (const [v, d] of leads) labels += `<path class="plan-lead${v}" d="${d}"/>`;
  }
  for (const l of lab.labels) {
    const kind = kindOf.get(l.room) ?? 'out';
    if (inline) {
      // группа с началом в центре CSS-масштаба (l.origin), строки — от него (ревью plans r1 P0-1)
      const [ox, oy] = [u(l.origin[0]), u(l.origin[1])];
      const ys = l.bases.map((b) => u(b) - oy);
      const text = l.lines.length === 1 ? esc(l.text) : l.lines.map((line, i) => `<tspan x="0" y="${ys[i]}">${esc(line)}</tspan>`).join('');
      const t = `<text class="plan-label plan-label--${kind}${vis(l.show)}" y="${ys[0]}">${text}</text>`;
      // сдвинутая мебелью: группа стоит на месте без мебели, внутренний translate возвращает её к мебели; слой
      // «Мебель» выключен — plan.css снимает его (ревью plans r2 P2-4)
      const [fx, fy] = l.free ? [u(l.free[0]), u(l.free[1])] : [0, 0];
      labels +=
        fx || fy
          ? `<g transform="translate(${ox + fx} ${oy + fy})"><g class="plan-lf" transform="translate(${-fx} ${-fy})">${t}</g></g>`
          : `<g transform="translate(${ox} ${oy})${l.rot ? ' rotate(-90)' : ''}">${t}</g>`;
      continue;
    }
    const attrs =
      (l.fs ? textAttrs.replace(`font-size="${fsU}"`, `font-size="${n2(l.fs / U)}"`) : textAttrs) +
      halo(kind === 'out' ? 'chalk-0' : (KIND_TOKEN[kind] as string), l.fs ?? o.fs);
    const rot = l.rot ? ` transform="rotate(-90 ${u(l.rot.cx)} ${u(l.rot.cy)})"` : '';
    const x = u(l.x);
    const text =
      l.lines.length === 1
        ? esc(l.text)
        : l.lines.map((line, i) => `<tspan x="${x}" y="${u(l.bases[i] as number)}">${esc(line)}</tspan>`).join('');
    labels += `<text${attrs} x="${x}" y="${u(l.bases[0] as number)}"${rot}>${text}</text>`;
  }
  for (const m of lab.markers) {
    if (m.plain) {
      // номер без круга (последний вариант, кладовая или санузел в тесноте) — как подпись: группа в центре, масштаб
      // <text> вокруг неё (WebKit), подложка цвета помещения
      if (inline) {
        const [ox, oy] = [u(m.x), u(m.y)];
        labels += `<g transform="translate(${ox} ${oy})"><text class="plan-num plan-num--${kindOf.get(m.room) ?? 'hall'}${vis(m.show)}" y="${u(m.base) - oy}">${m.n}</text></g>`;
      }
      continue;
    }
    const circle = inline
      ? `<circle cx="${u(m.x)}" cy="${u(m.y)}" r="${u(m.r)}"/>`
      : `<circle cx="${u(m.x)}" cy="${u(m.y)}" r="${u(m.r)}" fill="${color('chalk-0')}" stroke="${color('ink-800')}" stroke-width="${n2(sw.out / U)}"/>`;
    const num = inline
      ? `<text x="${u(m.x)}" y="${u(m.base)}">${m.n}</text>`
      : `<text x="${u(m.x)}" y="${u(m.base)}" font-family="Onest" font-weight="600" font-size="${fsU}" fill="${color('ink-800')}" text-anchor="middle">${m.n}</text>`;
    labels += inline ? `<g class="plan-mark${vis(m.show)}">${circle}${num}</g>` : circle + num;
  }
  // кегль подписей и номеров — атрибутом корня svg (renderLevel): без обёртки-группы, узлов меньше (D77)
  body += labels;

  // роза: место — по всем уровням лота (один viewBox у уровней)
  let rect = o.rect;
  if (inline && o.north !== undefined) {
    const all = (o.levels ?? [src]).map((l) => mirrorGeometry(viewLevel(l).g, !!o.mirrored));
    const spot = roseSpot(all, o.rect, o.scale, o.north);
    rect = spot.view;
    body += rose(spot.cx, spot.cy, o.scale, o.north);
  }
  return { defs, body, rect };
}

/**
 * Роза (30 §30.14.1, ревью фундамента P2-16): игла 24 px — северная половина залита, южная контуром — и «С» над
 * остриём, буква не поворачивается. Размеры — px при --plan-k 1, от центра поворота.
 */
export const ROSE = { half: 12, w: 3.5, gap: 2, fs: 10, margin: 2 } as const;
const turn = (deg: number) => {
  const a = (Math.round(deg) * Math.PI) / 180;
  return ([x, y]: readonly [number, number]): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};
/** Центр буквы «С» (px от центра иглы) и её полугабарит */
function roseLetter(north: number): { at: [number, number]; hw: number; hh: number } {
  const m = measure('С', ROSE.fs, 600);
  return { at: turn(north)([0, -(ROSE.half + ROSE.gap + m.cap / 2)]), hw: m.w / 2, hh: m.cap / 2 };
}
/** Габарит розы при угле north, px от центра иглы (с полем) */
export function roseBox(north: number): Rect {
  const r = turn(north);
  const pts = (
    [
      [0, -ROSE.half],
      [ROSE.w, 0],
      [0, ROSE.half],
      [-ROSE.w, 0],
    ] as const
  ).map((p) => r(p));
  const l = roseLetter(north);
  pts.push([l.at[0] - l.hw, l.at[1] - l.hh], [l.at[0] + l.hw, l.at[1] + l.hh]);
  return inflate(
    {
      x0: Math.min(...pts.map((p) => p[0])),
      x1: Math.max(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])),
      y1: Math.max(...pts.map((p) => p[1])),
    },
    ROSE.margin,
  );
}

/** Свободный угол габарита под блок w × h (справа сверху → слева сверху → слева снизу), мм; нет — null */
function roseCorner(gs: readonly PlanGeometry[], view: Rect, w: number, h: number): Rect | null {
  const shapes = gs.flatMap((g) => {
    const dims = (g.dims ?? []).map((d) => {
      const [nx, ny] = dimNormal(d.a, d.b);
      return bbox([d.a, d.b, ...[d.a, d.b].map(([x, y]) => [x + nx * 800, y + ny * 800] as XY)]);
    });
    return [g.outline, ...(g.outdoor ?? []).map((o) => o.poly)].map((p) => bbox(p)).concat(dims);
  });
  const corners: Rect[] = [
    { x0: view.x1 - w, x1: view.x1, y0: view.y0, y1: view.y0 + h },
    { x0: view.x0, x1: view.x0 + w, y0: view.y0, y1: view.y0 + h },
    { x0: view.x0, x1: view.x0 + w, y0: view.y1 - h, y1: view.y1 },
  ];
  return corners.find((c) => !shapes.some((b) => b.x0 < c.x1 && c.x0 < b.x1 && b.y0 < c.y1 && c.y0 < b.y1)) ?? null;
}
/** Поле под розу w × h вне габарита: сверху справа, справа или снизу — то, что меньше уменьшает план в боксе 328 */
function roseField(view: Rect, w: number, h: number): { c: Rect; view: Rect } {
  const [bw, bh] = [BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad];
  const fields: { c: Rect; view: Rect }[] = [
    { c: { x0: view.x1 - w, x1: view.x1, y0: view.y0 - h, y1: view.y0 }, view: { ...view, y0: view.y0 - h } },
    {
      c: { x0: view.x1, x1: view.x1 + w, y0: view.y0, y1: view.y0 + h },
      view: { ...view, x1: view.x1 + w, y1: Math.max(view.y1, view.y0 + h) },
    },
    { c: { x0: view.x1 - w, x1: view.x1, y0: view.y1, y1: view.y1 + h }, view: { ...view, y1: view.y1 + h } },
  ];
  return fields.reduce((a, z) => (fit(z.view, bw, bh) > fit(a.view, bw, bh) + 1e-9 ? z : a));
}

/**
 * Место розы: свободный угол габарита (roseCorner), иначе — поле вне его (roseField). Препятствия — контуры, наружное и
 * размеры всех уровней лота (gs)
 */
export function roseSpot(gs: readonly PlanGeometry[], view: Rect, scale: number, north = 0): { cx: number; cy: number; view: Rect } {
  const rb = roseBox(north);
  const [w, h] = [rectW(rb) / scale, rectH(rb) / scale];
  const at = (c: Rect) => ({ cx: c.x0 - rb.x0 / scale, cy: c.y0 - rb.y0 / scale });
  const free = roseCorner(gs, view, w, h);
  if (free) return { ...at(free), view };
  const f = roseField(view, w, h);
  return { ...at(f.c), view: f.view };
}

/** Наибольший габарит розы, px, при любом угле севера: запас под неё не зависит от лота */
let roseMax: { w: number; h: number } | undefined;
const roseMaxBox = () => {
  if (!roseMax) {
    const boxes = Array.from({ length: 72 }, (_, i) => roseBox(i * 5));
    roseMax = { w: Math.max(...boxes.map(rectW)), h: Math.max(...boxes.map(rectH)) };
  }
  return roseMax;
};
const fsMemo = new WeakMap<readonly PlanGeometry[], number>();
/**
 * Кегль инлайна лота, мм: 12 px в боксе 328 × 224 (planFs) с запасом под розу, если свободного угла под неё нет у
 * прямой или зеркальной (ревью plans r1 P2-2: поле розы сжимало широкие L07, L12, L25, L26 до 11,2 px). Запас — под
 * розу при любом угле (roseMaxBox): кегль и раскладка подписей от угла лота не зависят, номера экспликации одни
 */
export function inlineFs(levels: readonly PlanGeometry[]): number {
  const hit = fsMemo.get(levels);
  if (hit) return hit;
  let fs = planFs(levels);
  const max = roseMaxBox();
  const [bw, bh] = [BOX.w - 2 * BOX.pad, BOX.h - 2 * BOX.pad];
  for (let i = 0; i < 4; i++) {
    const scale = LABEL_PX / fs;
    const rect = planInlineRect(levels, fs);
    const [w, h] = [max.w / scale, max.h / scale];
    const tight = [false, true].some((m) => {
      const gs = levels.map((l) => mirrorGeometry(viewLevel(l).g, m));
      return !roseCorner(gs, mirrorRect(rect, levels[0] as PlanGeometry, m), w, h);
    });
    if (!tight) break;
    fs = LABEL_PX / fit(roseField(rect, w, h).view, bw, bh);
  }
  fsMemo.set(levels, fs);
  return fs;
}

function rose(cx: number, cy: number, scale: number, north: number): string {
  const p = (x: number, y: number) => `${u(cx + x / scale)} ${u(cy + y / scale)}`;
  const { half, w } = ROSE;
  const tr = ` transform="rotate(${Math.round(north)} ${u(cx)} ${u(cy)})"`;
  const l = roseLetter(north);
  const fs = ROSE.fs / scale;
  const t = textBox('С', fs, cx + l.at[0] / scale, cy + l.at[1] / scale, 600);
  return (
    `<g class="plan-rose"><path class="plan-rose-s" d="M${p(0, -half)}L${p(w, 0)}L${p(0, half)}L${p(-w, 0)}Z"${tr}/>` +
    `<path d="M${p(0, -half)}L${p(w, 0)}L${p(-w, 0)}Z"${tr}/>` +
    `<text x="${u(cx + l.at[0] / scale)}" y="${u(t.base)}" font-size="${n2(fs / U)}">С</text></g>`
  );
}

const vb = (r: Rect) => `${u(r.x0)} ${u(r.y0)} ${u(r.x1) - u(r.x0)} ${u(r.y1) - u(r.y0)}`;

// ── Режимы ──

// мемо на объект файла: новая геометрия (другой объект) — новый кеш
const memo = new WeakMap<PlanFile, Map<string, string>>();

/** SVG уровня в режиме mode; мемоизация по (layoutId, mirrored, mode, level) + роза и заголовок — 60 §60.6 */
export function renderPlan(file: PlanFile, o: RenderOptions): string {
  const key = `${o.mirrored ? 1 : 0}|${o.mode}|${o.level ?? 1}|${o.north ?? ''}|${o.title ?? ''}`;
  let m = memo.get(file);
  if (!m) memo.set(file, (m = new Map()));
  const hit = m.get(key);
  if (hit) return hit;
  const out = o.mode === 'png' ? renderPngSvg(file, o) : renderLevel(file, o);
  m.set(key, out);
  return out;
}

function levelOf(file: PlanFile, level = 1): PlanGeometry {
  const g = file.levels.find((l) => l.level === level);
  if (!g) throw new Error(`plan ${file.layoutId}: нет уровня ${level}`);
  return g;
}

/** id символа рисунка в файле миниатюры: внешний <use href="/plans/{file}.svg#plan"> (catalog) */
export const THUMB_SYMBOL = 'plan';

/** Префикс id инлайн-плана: уникален для планировки, уровня и зеркала (два плана на странице не конфликтуют) */
export const planDomId = (layoutId: string, level = 1, mirrored = false) => `plan-${layoutId.toLowerCase()}-${level}${mirrored ? 'm' : ''}`;

function renderLevel(file: PlanFile, o: RenderOptions & { lean?: Lean }): string {
  const g = levelOf(file, o.level);
  const id = planDomId(file.layoutId, o.level, o.mirrored);
  if (o.mode === 'thumb') {
    const rect = planRect(file.levels);
    const k = fit(rect, THUMB.w, THUMB.h); // px на мм
    const p = levelParts(g, { ...o, id, scale: k, fs: LABEL_PX / k, rect: mirrorRect(rect, g, !!o.mirrored) });
    const w = Math.round(rectW(rect) * k * THUMB.natural);
    const h = Math.round(rectH(rect) * k * THUMB.natural);
    // рисунок — символ #plan (просьба catalog): файл как <img> рисуется как прежде, карточка ставит
    // <svg><use href="/plans/….svg#plan"/></svg> — фигуры без текста LCP-кандидатом не бывают (D113)
    const [x0, y0] = [u(p.rect.x0), u(p.rect.y0)];
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb(p.rect)}" width="${w}" height="${h}">` +
      `<symbol id="${THUMB_SYMBOL}" viewBox="${vb(p.rect)}">${p.defs ? `<defs>${p.defs}</defs>` : ''}${p.body}</symbol>` +
      `<use href="#${THUMB_SYMBOL}" x="${x0}" y="${y0}" width="${u(p.rect.x1) - x0}" height="${u(p.rect.y1) - y0}"/></svg>`
    );
  }
  // inline: кегль, масштаб и viewBox — по габариту лота (все уровни), подписи — по уровню
  const fs = inlineFs(file.levels);
  const scale = LABEL_PX / fs;
  const rect = mirrorRect(centerRect(planInlineRect(file.levels, fs), planRect(file.levels)), g, !!o.mirrored);
  const lean = o.lean ?? inlineLean(file, o.level, o.mirrored);
  const p = levelParts(g, { ...o, id, scale, fs, rect, levels: file.levels, lean });
  const title = o.title ?? 'План';
  return (
    `<svg class="plan" viewBox="${vb(p.rect)}" font-size="${n2(fs / U)}" role="img" aria-labelledby="${id}-t" focusable="false">` +
    `<title id="${id}-t">${esc(title)}</title>${p.defs}${p.body}</svg>`
  );
}

/** Узлы разметки SVG */
export const svgNodes = (svg: string) => (svg.match(/<[a-z][a-zA-Z]*/g) ?? []).length;
const leanMemo = new WeakMap<PlanFile, Map<string, Lean>>();
/**
 * Ступень экономии подписей (LEANS) инлайн-плана: первая, при которой SVG с розой укладывается в PLAN_NODES (D77).
 * Почти у всех — полная (0); при ней в тесных планах лишние элементы — круги вместо номеров без круга при меньших k и
 * подписи, ушедшие с мебели. Одна на уровень и зеркало: подписи и номера не зависят от розы и заголовка
 */
export function inlineLean(file: PlanFile, level = 1, mirrored = false): Lean {
  let m = leanMemo.get(file);
  if (!m) leanMemo.set(file, (m = new Map()));
  const key = `${level}|${mirrored ? 1 : 0}`;
  const hit = m.get(key);
  if (hit) return hit;
  const lean =
    LEANS.find((x) => svgNodes(renderLevel(file, { mode: 'inline', level, mirrored, north: 0, lean: x })) <= PLAN_NODES) ??
    (LEANS.at(-1) as Lean);
  m.set(key, lean);
  return lean;
}

/** Габарит после зеркала: x отражается относительно контура */
function mirrorRect(r: Rect, g: PlanGeometry, on: boolean): Rect {
  if (!on) return r;
  const m = mirrorOf(g, true);
  return { x0: m(r.x1), x1: m(r.x0), y0: r.y0, y1: r.y1 };
}

/** Размер PNG и SVG для resvg: уровни рядом, подписи уровней сверху; наружное — без обрезки, один масштаб уровней */
function renderPngSvg(file: PlanFile, o: RenderOptions): string {
  const levels = file.levels;
  const rects = levels.map((l) => mirrorRect(planRect(levels, false), l, !!o.mirrored));
  const gapMm = levels.length > 1 ? 1500 : 0;
  const totalW = rects.reduce((s, r) => s + rectW(r), 0) + gapMm * (levels.length - 1);
  const totalH = Math.max(...rects.map((r) => rectH(r)));
  const inner = PNG.max - 2 * PNG.pad;
  const captionPx = levels.length > 1 ? PNG.label * 2 : 0;
  const k = Math.min(inner / totalW, (inner - captionPx) / totalH); // px на мм
  const fs = PNG.label / k;
  const W = Math.round(totalW * k + 2 * PNG.pad);
  const H = Math.round(totalH * k + 2 * PNG.pad + captionPx);
  let x = 0;
  let defs = '';
  let body = '';
  levels.forEach((l, i) => {
    const r = rects[i] as Rect;
    const id = `p${i + 1}`;
    const p = levelParts(l, { ...o, mode: 'png', level: l.level, id, scale: k, fs, rect: r });
    defs += p.defs;
    const dx = u(x - r.x0);
    const dy = u(captionPx / k + (totalH - rectH(r)) / 2 - r.y0);
    body += `<g transform="translate(${dx} ${dy})">${p.body}</g>`;
    if (levels.length > 1)
      body += `<text x="${u(x + rectW(r) / 2)}" y="${u(PNG.label / k)}" font-family="Onest" font-weight="600" font-size="${n2(fs / U)}" fill="${color('ink-800')}" text-anchor="middle">${l.level} уровень</text>`;
    x += rectW(r) + gapMm;
  });
  const pad = PNG.pad / k;
  const view = { x0: -pad, y0: -pad, x1: totalW + pad, y1: totalH + captionPx / k + pad };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb(view)}" width="${W}" height="${H}">` +
    `<rect x="${u(view.x0)}" y="${u(view.y0)}" width="${u(view.x1) - u(view.x0)}" height="${u(view.y1) - u(view.y0)}" fill="${color('chalk-0')}"/>` +
    `${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** Пиксельный размер миниатюры в боксе 240 × 210 (для <img width height>; натуральный у файла — × THUMB.natural) */
export function thumbSize(file: PlanFile, level = 1): { w: number; h: number } {
  levelOf(file, level);
  const r = planRect(file.levels);
  const k = fit(r, THUMB.w, THUMB.h);
  return { w: Math.round(rectW(r) * k), h: Math.round(rectH(r) * k) };
}

/** Раскладка подписей инлайн-плана (уровень после обрезки наружного): номера в кружках — для строк экспликации */
export function inlineLabels(file: PlanFile, level = 1, mirrored = false): LabelLayout {
  const g = mirrorGeometry(viewLevel(levelOf(file, level)).g, mirrored);
  const fs = inlineFs(file.levels);
  return layoutLabels(g, { fs, scale: LABEL_PX / fs, outdoorNames: OUTDOOR_NAME, lean: inlineLean(file, level, mirrored) });
}
