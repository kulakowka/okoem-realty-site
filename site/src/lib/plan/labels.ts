// Подписи помещений (30 §30.14.1, D90): только название, Onest 500, по центру наибольшего прямоугольника помещения
// с обходом мебели и дверей. Не влезает строкой при --plan-k = 1 — в две строки по дефису или пробелу
// («Кухня-» / «гостиная»), иначе номер 600 в круге 20 px, а строка — в HTML-экспликации.
// Метрики — TTF через fontkit (D75), поэтому решение «строка или номер» одинаково на сборке, в тесте и в PNG.
import type { PlanGeometry } from '../../types/catalog.ts';
import { inflate, largestRect, rectCenter, rectH, rectsOverlap, rectW, type Rect } from './geometry.ts';
import { measure } from './fonts.ts';
import { symbolRect } from './symbols.ts';
import { swingRects } from './walls.ts';
import { PLAN_K } from './scale.ts';

export interface Label {
  room: string;
  text: string;
  /** строки подписи (1 или 2) и их базовые линии, мм; x — центр */
  lines: string[];
  x: number;
  bases: number[];
  box: Rect;
  /** кегль, если меньше основного (PNG) */
  fs?: number;
  /** поворот −90° вокруг (x, cy) — узкое высокое помещение (PNG) */
  rot?: { cx: number; cy: number };
  /**
   * Запасная строка инлайна: при --plan-k = 1 не влезла (там номер), при 0,62 влезает — видна в контейнере ≥ 480 px
   * вместо номера; box — при k = 0,62
   */
  alt?: true;
}
export interface Marker {
  room: string;
  n: number;
  x: number;
  y: number;
  r: number;
  /** базовая линия номера */
  base: number;
  box: Rect;
  /** у помещения есть запасная строка (Label.alt) — номер виден только в узком контейнере */
  alt?: true;
}
export interface LabelLayout {
  fs: number;
  labels: Label[];
  markers: Marker[];
}
export interface LabelOptions {
  /** кегль, мм плана */
  fs: number;
  /** px на мм — для полей и радиуса номера */
  scale: number;
  /** поле вокруг строки, px */
  padPx?: number;
  /** диаметр кружка номера, px */
  markerPx?: number;
  /**
   * Файл PNG: экспликации рядом нет, поэтому вместо номера — строка, повёрнутая в узком помещении, затем кегль 80 %;
   * не влезла и так — подписи нет. Инлайн — номер в круге (30 §30.14.1).
   */
  fallback?: 'marker' | 'fit';
}

/** Прямоугольник строки и базовая линия: центр прописных — в cy, блок — от верха прописных до нижних выносных */
export function textBox(text: string, fs: number, cx: number, cy: number, weight: 500 | 600 = 500): { box: Rect; base: number } {
  const m = measure(text, fs, weight);
  const base = cy + m.cap / 2;
  return { box: { x0: cx - m.w / 2, x1: cx + m.w / 2, y0: base - m.cap, y1: base + m.desc }, base };
}

/** Перенос длинного названия: по последнему дефису (дефис остаётся в первой строке) или пробелу */
export function splitName(name: string): [string, string] | null {
  const h = name.lastIndexOf('-');
  if (h > 0 && h < name.length - 1) return [name.slice(0, h + 1), name.slice(h + 1)];
  const sp = name.lastIndexOf(' ');
  if (sp > 0) return [name.slice(0, sp), name.slice(sp + 1)];
  return null;
}

/** Межстрочное расстояние двухстрочной подписи, доля кегля */
export const LINE = 1.15;

interface Form {
  lines: string[];
  fs: number;
  rot: boolean;
  /** габарит без полей (до поворота), мм */
  w: number;
  h: number;
}
function form(lines: string[], fs: number, rot = false): Form {
  const ms = lines.map((l) => measure(l, fs));
  const m = ms[0] as ReturnType<typeof measure>;
  return { lines, fs, rot, w: Math.max(...ms.map((x) => x.w)), h: m.cap + m.desc + (lines.length - 1) * LINE * fs };
}
/** Строки формы в точке (cx, cy): центр блока прописных — в cy; повёрнутая — −90° вокруг (cx, cy) */
function place(room: string, text: string, f: Form, cx: number, cy: number, base: number): Label {
  const m = measure(f.lines[0] as string, f.fs);
  const top = cy - (m.cap + (f.lines.length - 1) * LINE * f.fs) / 2;
  const bases = f.lines.map((_, i) => top + m.cap + i * LINE * f.fs);
  const b: Rect = { x0: cx - f.w / 2, x1: cx + f.w / 2, y0: top, y1: (bases.at(-1) as number) + m.desc };
  const box = f.rot ? { x0: cx + (b.y0 - cy), x1: cx + (b.y1 - cy), y0: cy - (b.x1 - cx), y1: cy - (b.x0 - cx) } : b;
  return {
    room,
    text,
    lines: f.lines,
    x: cx,
    bases,
    box,
    ...(f.fs !== base ? { fs: f.fs } : {}),
    ...(f.rot ? { rot: { cx, cy } } : {}),
  };
}

export function layoutLabels(g: PlanGeometry, o: LabelOptions): LabelLayout {
  const pad = (o.padPx ?? 2) / o.scale;
  const mr = (o.markerPx ?? 20) / 2 / o.scale;
  // обход: мебель и квадраты открывания дверей
  const furn = [...g.furniture.map((f) => inflate(symbolRect(f), 40)), ...swingRects(g)];
  const labels: Label[] = [];
  const markers: Marker[] = [];
  for (const room of g.rooms) {
    // марш лестницы говорит сам за себя; строка — в экспликации
    if (room.type === 'stair') continue;
    const area = largestRect(room.poly);
    const two = splitName(room.name);
    const forms: Form[] = [];
    for (const fs of o.fallback === 'fit' ? [o.fs, o.fs * 0.8] : [o.fs]) {
      forms.push(form([room.name], fs));
      if (two) forms.push(form(two, fs));
      if (o.fallback === 'fit') forms.push(form([room.name], fs, true));
    }
    // из влезающих форм — с наименьшим наложением на мебель и двери; при равенстве — первая (одна строка)
    let best: { f: Form; at: [number, number]; hit: number } | null = null;
    for (const f of forms) {
      const p = (pad * f.fs) / o.fs;
      const [w, h] = f.rot ? [f.h, f.w] : [f.w, f.h];
      if (w + 2 * p > rectW(area) || h + 2 * p > rectH(area)) continue;
      const s = bestSpot(area, w + 2 * p, h + 2 * p, furn);
      if (!best || s.hit < best.hit - 1) best = { f, at: s.at, hit: s.hit };
      if (best.hit === 0) break;
    }
    if (best) {
      labels.push(place(room.id, room.name, best.f, best.at[0], best.at[1], o.fs));
      continue;
    }
    if (o.fallback === 'fit') continue; // PNG: без подписи, но и без номера без экспликации
    const d = 2 * mr;
    const [cx, cy] = bestSpot(area, Math.min(d, rectW(area)), Math.min(d, rectH(area)), furn).at;
    const n = markers.length + 1;
    const t = textBox(String(n), o.fs, cx, cy, 600);
    // запасная строка для контейнера ≥ 480 px (--plan-k 0,62): та же форма, место — под уменьшенный блок
    const k = PLAN_K[1];
    const alt = [form([room.name], o.fs), ...(two ? [form(two, o.fs)] : [])].find(
      (f) => (f.w + 2 * pad) * k <= rectW(area) && (f.h + 2 * pad) * k <= rectH(area),
    );
    if (alt) {
      const at = bestSpot(area, (alt.w + 2 * pad) * k, (alt.h + 2 * pad) * k, furn).at;
      labels.push({ ...place(room.id, room.name, alt, at[0], at[1], o.fs), alt: true });
    }
    markers.push({
      room: room.id,
      n,
      x: cx,
      y: cy,
      r: mr,
      base: t.base,
      box: { x0: cx - mr, x1: cx + mr, y0: cy - mr, y1: cy + mr },
      ...(alt ? { alt: true as const } : {}),
    });
  }
  return { fs: o.fs, labels, markers };
}

/** Центр блока w × h внутри area: ближе к центру, с наименьшим наложением на мебель и двери (hit — площадь, мм²) */
function bestSpot(area: Rect, w: number, h: number, avoid: readonly Rect[]): { at: [number, number]; hit: number } {
  const [cx, cy] = rectCenter(area);
  const fx = Math.max(0, rectW(area) - w) / 2;
  const fy = Math.max(0, rectH(area) - h) / 2;
  const steps = 12;
  let best: [number, number] = [cx, cy];
  let bestHit = Infinity;
  let bestCost = Infinity;
  for (let i = -steps; i <= steps; i++)
    for (let j = -steps; j <= steps; j++) {
      const x = cx + (fx * i) / steps;
      const y = cy + (fy * j) / steps;
      const box = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
      const hit = avoid.reduce((s, r) => s + (rectsOverlap(r, box) ? overlapArea(r, box) : 0), 0);
      const cost = hit * 1e3 + Math.hypot((x - cx) / (fx || 1), (y - cy) / (fy || 1));
      if (cost < bestCost) {
        bestCost = cost;
        bestHit = hit;
        best = [x, y];
      }
    }
  return { at: best, hit: bestHit };
}
const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Масштаб подписи вокруг центра (--plan-k): для проверки пересечений при k = 1 и 0,45 */
export function scaleBox(b: Rect, k: number): Rect {
  const [cx, cy] = rectCenter(b);
  return { x0: cx - (rectW(b) * k) / 2, x1: cx + (rectW(b) * k) / 2, y0: cy - (rectH(b) * k) / 2, y1: cy + (rectH(b) * k) / 2 };
}
