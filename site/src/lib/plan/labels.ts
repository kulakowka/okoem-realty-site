// Подписи помещений (30 §30.14.1, D90, D110 п. 4): только название, Onest 500, в наибольшем прямоугольнике
// помещения. Для каждого --plan-k (PLAN_K) — лучшая форма: строка → две строки по дефису или пробелу
// («Кухня-» / «гостиная») → номер 600 в круге 20 px (строка — в HTML-экспликации) → тот же круг на выноске: в другом
// помещении, линия в своё (ревью plans r2 P1-1: помещения без номера быть не должно). Круг один на весь план и внутри
// помещения с полем 1 px — иначе выноска (ревью plans r1 P2-1 от 10.11: три вида номеров, круги на стенах). Форма
// «влезает», если её блок с полем и подложкой стоит внутри помещения и не заходит в квадраты открывания дверей (ревью
// фундамента P2-15); мебель — мягкое препятствие (подложка перекрывает её линии), а сдвинутая мебелью подпись знает
// своё место без мебели (`free`: слой «Мебель» выключен — plan.css). Стала доступна лучшая форма при меньшем k — новый
// элемент со своим диапазоном видимости `show`, прежний в этом диапазоне скрыт (CSS — plan.css, классы plan-v-*).
// Метрики — TTF через fontkit (D75): решение одинаково на сборке, в тесте и в PNG.
import type { PlanGeometry } from '../../types/catalog.ts';
import { bbox, inflate, largestRect, rectCenter, rectH, rectsOverlap, rectW, type Rect, type XY } from './geometry.ts';
import { measure } from './fonts.ts';
import { symbolRect } from './symbols.ts';
import { swingRects } from './walls.ts';
import { PLAN_K } from './scale.ts';

/**
 * Диапазоны контейнера, где элемент виден: бит i — PLAN_K[i] (1 — < 290 px, 2 — 290–379, 4 — 380–479, 8 — 480–599,
 * 16 — 600–719, 32 — ≥ 720). Биты идут подряд (1, 3, 7, …, 2, 6, …).
 */
export type Show = number;
export const SHOW_ALL: Show = (1 << PLAN_K.length) - 1;
/** Поле вокруг строки, px (30 §30.14.1) */
export const PAD_PX = 2;
/** Половина подложки подписи: stroke-width 3 px, non-scaling (plan.css) */
export const HALO_PX = 1.5;
/**
 * Диаметр кружка номера, px, и поле до стены, px: 18 — нижняя граница «Ø 18–20» ревью plans r1 (10.11); буква
 * 30 §30.14.1 — 20, но при 20 номеров без круга 44 против 12 (вопрос у core)
 */
export const MARK_PX = 18;
export const MARK_GAP_PX = 1;
/** Круг на выноске в последнем случае (нет места ни кругу, ни номеру без круга) */
export const MARK_MIN_PX = 14;

export interface Label {
  room: string;
  text: string;
  /** строки подписи (1 или 2) и их базовые линии, мм; x — центр */
  lines: string[];
  x: number;
  bases: number[];
  /** занятый блок при k = 1: строки + поле (в нём — подложка), мм; при другом k — scaleBox(box, k, origin) */
  box: Rect;
  /** центр CSS-масштаба (fill-box ячеек глифов), мм */
  origin: [number, number];
  /** кегль, если меньше основного (PNG) */
  fs?: number;
  /** поворот −90° вокруг (x, cy) — узкое высокое помещение (PNG) */
  rot?: { cx: number; cy: number };
  /**
   * Место без мебели (слой «Мебель» выключен, ревью plans r2 P2-4): сдвиг блока, мм, если мебель увела подпись от
   * центра помещения; при выключенном слое подпись встаёт в box + free
   */
  free?: [number, number];
  show: Show;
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
  show: Show;
  /** номер без круга с подложкой: последний вариант, когда круг не встал ни в помещении, ни на выноске; r = 0 */
  plain?: true;
  /** выноска: круг стоит в помещении host, линия — от центра круга к точке lead в своём помещении, мм */
  lead?: XY;
  host?: string;
}
export interface LabelLayout {
  fs: number;
  labels: Label[];
  markers: Marker[];
  /** помещения без подписи в диапазоне show: не нашлось места и для выноски (тест: пусто у всех планов) */
  bare: { room: string; show: Show }[];
}
export interface LabelOptions {
  /** кегль, мм плана */
  fs: number;
  /** px на мм — для полей и радиуса номера */
  scale: number;
  /** поле вокруг строки, px */
  padPx?: number;
  /** подложка, px с каждой стороны (у PNG её нет) */
  haloPx?: number;
  /**
   * Файл PNG: экспликации рядом нет, поэтому вместо номера — строка, повёрнутая в узком помещении, затем кегль 80 %;
   * не влезла и так — подписи нет. Инлайн — номер в круге (30 §30.14.1), варианты по --plan-k.
   */
  fallback?: 'marker' | 'fit';
  /** названия наружного по типу — подпись на штриховке (OUTDOOR_NAME); нет — наружное без подписи */
  outdoorNames?: Readonly<Partial<Record<OutdoorType, string>>>;
}

type OutdoorType = NonNullable<PlanGeometry['outdoor']>[number]['type'];
/** Название наружного на плане — как строка экспликации lot */
export const OUTDOOR_NAME: Readonly<Record<OutdoorType, string>> = {
  loggia: 'Лоджия',
  balcony: 'Балкон',
  terrace: 'Терраса',
  garden: 'Сад',
};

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

/**
 * Сдвиг подписи мебелью (доля меньшей стороны помещения), с которого у неё есть место без мебели (free): +1 узел на
 * подпись, бюджет инлайна — 120 (D77)
 */
const FREE_MIN = 0.15;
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
/** Габарит формы на плане (с поворотом) */
const extent = (f: Form): [number, number] => (f.rot ? [f.h, f.w] : [f.w, f.h]);

/**
 * Строки формы так, чтобы при масштабе k блок (прописные — нижние выносные) стоял центром в (cx, cy). CSS масштабирует
 * <text> вокруг центра fill-box — ячеек глифов (верх ascent — низ descent), он выше центра блока на δ = (asc − cap)/2,
 * поэтому при k < 1 блок сдвинут вниз на (1 − k)·δ. Повёрнутая (PNG, k = 1) — −90° вокруг (cx, cy).
 */
function place(room: string, text: string, f: Form, cx: number, cy: number, k: number, base: number, pad: number, show: Show): Label {
  const m = measure(f.lines[0] as string, f.fs);
  const delta = f.rot ? 0 : (m.asc - m.cap) / 2;
  const c = cy + (1 - k) * delta;
  const top = c - f.h / 2;
  const bases = f.lines.map((_, i) => top + m.cap + i * LINE * f.fs);
  const b: Rect = { x0: cx - f.w / 2, x1: cx + f.w / 2, y0: top, y1: top + f.h };
  const box = f.rot ? { x0: cx + (b.y0 - cy), x1: cx + (b.y1 - cy), y0: cy - (b.x1 - cx), y1: cy - (b.x0 - cx) } : b;
  return {
    room,
    text,
    lines: f.lines,
    x: cx,
    bases,
    box: inflate(box, pad),
    origin: [cx, c - delta],
    ...(f.fs !== base ? { fs: f.fs } : {}),
    ...(f.rot ? { rot: { cx, cy } } : {}),
    show,
  };
}

interface Spot {
  at: [number, number];
  /** наложение на квадраты открывания дверей, мм² (жёсткое: > 0 — форма не влезает) */
  hard: number;
  /** наложение на мебель, мм² */
  soft: number;
}
interface Pick {
  f: Form;
  /** номер формы в порядке предпочтения: 0 — строка, 1 — две строки… */
  rank: number;
  spot: Spot;
  k: number;
}

/** Первая форма (строка лучше двух строк), блок которой (габарит + 2·pad)·k влезает в помещение и не заходит в двери */
function pick(forms: readonly Form[], area: Rect, k: number, pad: number, hard: readonly Rect[], soft: readonly Rect[]): Pick | null {
  for (const [rank, f] of forms.entries()) {
    const [w, h] = extent(f);
    const bw = (w + 2 * pad) * k;
    const bh = (h + 2 * pad) * k;
    if (bw > rectW(area) || bh > rectH(area)) continue;
    const spot = bestSpot(area, bw, bh, hard, soft, k);
    if (spot.hard === 0) return { f, rank, spot, k };
  }
  return null;
}

export function layoutLabels(g: PlanGeometry, o: LabelOptions): LabelLayout {
  const png = o.fallback === 'fit';
  // поле вокруг строки вмещает подложку (1,5 px < 2 px): блок с подложкой не заходит на стены
  const pad = Math.max(o.padPx ?? PAD_PX, o.haloPx ?? (png ? 0 : HALO_PX)) / o.scale;
  const mr = MARK_PX / 2 / o.scale;
  const gap = MARK_GAP_PX / o.scale;
  const hard = swingRects(g);
  const soft = g.furniture.map((f) => inflate(symbolRect(f), 40));
  const labels: Label[] = [];
  const markers: Marker[] = [];
  const bare: LabelLayout['bare'] = [];
  /** помещения, которым нужен номер на выноске (номер — сквозной по порядку помещений) */
  /** помещения, которым нужен номер на выноске (номер — сквозной по порядку помещений) */
  type Need = { room: string; n: number; show: Show };
  const needs: Need[] = [];
  let count = 0;
  const toLabel = (room: PlanGeometry['rooms'][number], p: Pick, show: Show) =>
    place(room.id, room.name, p.f, p.spot.at[0], p.spot.at[1], p.k, o.fs, pad, show);

  for (const room of g.rooms) {
    // марш лестницы говорит сам за себя; строка — в экспликации
    if (room.type === 'stair') continue;
    const area = largestRect(room.poly);
    const two = splitName(room.name);
    const forms = (fs: number, rot: boolean) => [
      form([room.name], fs),
      ...(two ? [form(two, fs)] : []),
      ...(rot ? [form([room.name], fs, true), ...(two ? [form(two, fs, true)] : [])] : []),
    ];

    if (png) {
      // PNG: одна раскладка; двери — жёстко, если можно, иначе наименьшее наложение
      const all = [...forms(o.fs, true), ...forms(o.fs * 0.8, true)];
      const p = pick(all, area, 1, pad, hard, soft) ?? pick(all, area, 1, pad, [], [...hard, ...soft]);
      if (p) labels.push(toLabel(room, p, SHOW_ALL));
      continue;
    }

    // инлайн: форма по каждому k; меньше k — форма не хуже, новый элемент — только если стала лучше. Номер — круг
    // 20 px с полем 1 px внутри помещения и вне дверей; не встал — тот же круг на выноске
    const fs = forms(o.fs, false);
    type El = { kind: 'label'; p: Pick; show: Show } | { kind: 'marker'; at: [number, number]; show: Show } | { kind: 'lead'; show: Show };
    const els: El[] = [];
    // место круга при k: квадрат 2(r + поле)·k целиком в помещении, без дверей
    const markAt = (k: number): [number, number] | null => {
      const d = 2 * (mr + gap) * k;
      if (d > rectW(area) || d > rectH(area)) return null;
      const s = bestSpot(area, d, d, hard, soft, k);
      return s.hard === 0 ? s.at : null;
    };
    PLAN_K.forEach((k, i) => {
      const bit = 1 << i;
      const p = pick(fs, area, k, pad, hard, soft);
      const prev = els.at(-1);
      if (p && (!prev || prev.kind !== 'label' || p.rank < prev.p.rank)) els.push({ kind: 'label', p, show: bit });
      // меньше k — подпись и круг прежнего места влезают и подавно
      else if (prev && prev.kind !== 'lead') prev.show |= bit;
      else {
        const at = markAt(k);
        if (at) els.push({ kind: 'marker', at, show: bit });
        else if (prev?.kind === 'lead') prev.show |= bit;
        else els.push({ kind: 'lead', show: bit });
      }
    });
    const n = els.some((e) => e.kind !== 'label') ? ++count : 0;
    const circle = (at: [number, number], show: Show): Marker => ({
      room: room.id,
      n,
      x: at[0],
      y: at[1],
      r: mr,
      base: textBox(String(n), o.fs, at[0], at[1], 600).base,
      box: { x0: at[0] - mr, x1: at[0] + mr, y0: at[1] - mr, y1: at[1] + mr },
      show,
    });
    for (const el of els) {
      if (el.kind === 'lead') {
        needs.push({ room: room.id, n, show: el.show });
        continue;
      }
      if (el.kind === 'label') {
        const l = toLabel(room, el.p, el.show);
        // место без мебели: тот же блок, только двери — если мебель увела подпись заметно (FREE_MIN)
        const [w, h] = extent(el.p.f).map((v) => (v + 2 * pad) * el.p.k) as [number, number];
        const bare = bestSpot(area, w, h, hard, [], el.p.k);
        const d: [number, number] = [bare.at[0] - el.p.spot.at[0], bare.at[1] - el.p.spot.at[1]];
        if (bare.hard === 0 && Math.hypot(d[0], d[1]) > FREE_MIN * Math.min(rectW(area), rectH(area))) l.free = d;
        labels.push(l);
        continue;
      }
      // круг виден при нескольких k: место — под наибольший из них (первый в диапазоне), он же влезает при меньших
      markers.push(circle(el.at, el.show));
    }
  }

  // наружное (ревью plans r1 P2-2): название на штриховке — где влезает строка; номера нет, строка — в экспликации
  (g.outdoor ?? []).forEach((od, i) => {
    const name = o.outdoorNames?.[od.type];
    if (!name) return;
    const area = bbox(od.poly);
    const f = [form([name], o.fs)];
    if (png) {
      const p = pick(f, area, 1, pad, hard, []);
      if (p) labels.push(place(outdoorId(i), name, p.f, p.spot.at[0], p.spot.at[1], 1, o.fs, pad, SHOW_ALL));
      return;
    }
    let cur: Label | null = null;
    PLAN_K.forEach((k, bit) => {
      const p = pick(f, area, k, pad, hard, []);
      if (!p) return;
      if (cur) cur.show |= 1 << bit;
      else labels.push((cur = place(outdoorId(i), name, p.f, p.spot.at[0], p.spot.at[1], k, o.fs, pad, 1 << bit)));
    });
  });

  // выноски — когда все подписи и номера на местах: круг не задевает их (в обоих положениях подписи), линия — их блоки.
  // Нет места и для выноски — номер без круга в своём помещении, затем круг 14 px на выноске (только плотные планы в
  // боксе < 380 px: L36 «Кладовая» шириной 12 px), иначе bare. Тесные помещения без номера — не хозяева чужих выносок
  for (const need of needs) {
    const busy = new Set(needs.filter((x) => x !== need && x.show & need.show).map((x) => x.room));
    const lead = (r: number) => leader(g, need, labels, markers, { r, scale: o.scale, fs: o.fs, hard, soft, busy });
    const m = lead(mr) ?? plainNum(g, need, labels, markers, o, hard, soft) ?? lead(MARK_MIN_PX / 2 / o.scale);
    if (m) markers.push(m);
    else bare.push({ room: need.room, show: need.show });
  }
  return { fs: o.fs, labels, markers, bare };
}

/** Видимые при k блоки подписей (оба положения — с мебелью и без) и номеров, мм */
function boxesAt(labels: readonly Label[], markers: readonly Marker[], k: number, bit: number): Rect[] {
  const out: Rect[] = [];
  for (const l of labels) {
    if (!(l.show & bit)) continue;
    const b = scaleBox(l.box, k, l.origin);
    out.push(b);
    if (l.free) out.push({ x0: b.x0 + l.free[0], x1: b.x1 + l.free[0], y0: b.y0 + l.free[1], y1: b.y1 + l.free[1] });
  }
  for (const m of markers) if (m.show & bit) out.push(scaleBox(m.box, k));
  return out;
}

/** Отрезок a–b пересекает прямоугольник (Лианг — Барски) */
function segHits(a: XY, b: XY, r: Rect): boolean {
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

/**
 * Номер на выноске (30 §30.14.1 «не влезает — номер … + строка экспликации»; ревью plans r2 P1-1): круг 20 px с полем
 * 1 px в другом помещении (не лестница) — вне дверей, подписей и номеров при каждом k своего диапазона;
 * линия 1 px от центра круга к ближней точке средней линии своего помещения. Цена — длина линии; не холл, мебель под
 * кругом и линия через чужую подпись — дороже. Нет места — null (помещение остаётся без номера; тест ловит)
 */
function leader(
  g: PlanGeometry,
  need: { room: string; n: number; show: Show },
  labels: readonly Label[],
  markers: readonly Marker[],
  o: { r: number; scale: number; fs: number; hard: readonly Rect[]; soft: readonly Rect[]; busy: ReadonlySet<string> },
): Marker | null {
  const room = g.rooms.find((x) => x.id === need.room);
  if (!room) return null;
  const ks = PLAN_K.flatMap((k, i) => (need.show & (1 << i) ? [[k, 1 << i] as const] : []));
  const kMax = Math.max(...ks.map(([k]) => k));
  const own = largestRect(room.poly);
  const half = Math.min(rectW(own), rectH(own)) / 2;
  const mid = { x0: own.x0 + half, x1: own.x1 - half, y0: own.y0 + half, y1: own.y1 - half };
  const target = ([x, y]: XY): XY => [Math.min(mid.x1, Math.max(mid.x0, x)), Math.min(mid.y1, Math.max(mid.y0, y))];
  const gap = 1 / o.scale;
  const steps = 12;
  let best: { c: XY; p: XY; host: string; cost: number } | null = null;
  // круг 20 px (один на план) с полем 1 px в помещении-хозяине; линия через чужую подпись — дороже (подложка её прерывает)
  const r = o.r;
  for (const host of g.rooms) {
    if (host.id === room.id || host.type === 'stair' || o.busy.has(host.id)) continue;
    const a = inflate(largestRect(host.poly), -(r + gap) * kMax);
    if (a.x0 > a.x1 || a.y0 > a.y1) continue;
    const hall = host.type === 'hall' || host.type === 'corridor';
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const c: XY = [a.x0 + (rectW(a) * i) / steps, a.y0 + (rectH(a) * j) / steps];
        const p = target(c);
        const len = Math.hypot(p[0] - c[0], p[1] - c[1]);
        const disc = inflate({ x0: c[0], x1: c[0], y0: c[1], y1: c[1] }, r);
        let cost = len * (hall ? 1 : 1.4) + (hits(disc, o.soft) / (4 * r * r)) * 4 * r;
        if (best && cost >= best.cost) continue;
        let ok = true;
        for (const [k, bit] of ks) {
          const box = inflate({ x0: c[0], x1: c[0], y0: c[1], y1: c[1] }, r * k);
          if (o.hard.some((z) => rectsOverlap(z, box))) ok = false;
          const others = boxesAt(labels, markers, k, bit);
          if (others.some((b) => rectsOverlap(inflate(b, gap), box))) ok = false;
          if (!ok) break;
          cost += others.filter((b) => segHits(c, p, b)).length * 8 * r;
        }
        if (ok && (!best || cost < best.cost)) best = { c, p, host: host.id, cost };
      }
  }
  if (!best) return null;
  const [cx, cy] = best.c;
  return {
    room: room.id,
    n: need.n,
    x: cx,
    y: cy,
    r,
    base: textBox(String(need.n), o.fs, cx, cy, 600).base,
    box: { x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r },
    show: need.show,
    lead: best.p,
    host: best.host,
  };
}

/** Номер без круга (12/600 с подложкой) в своём помещении при всех k диапазона: вне подписей и номеров, по возможности — вне дверей */
function plainNum(
  g: PlanGeometry,
  need: { room: string; n: number; show: Show },
  labels: readonly Label[],
  markers: readonly Marker[],
  o: LabelOptions,
  hard: readonly Rect[],
  soft: readonly Rect[],
): Marker | null {
  const room = g.rooms.find((x) => x.id === need.room);
  if (!room) return null;
  const area = largestRect(room.poly);
  const ks = PLAN_K.flatMap((k, i) => (need.show & (1 << i) ? [[k, 1 << i] as const] : []));
  const kMax = Math.max(...ks.map(([k]) => k));
  const num = measure(String(need.n), o.fs, 600);
  const halo = HALO_PX / o.scale;
  const [hw, hh] = [num.w / 2 + halo, num.cap / 2 + halo];
  if (2 * hw * kMax > rectW(area) || 2 * hh * kMax > rectH(area)) return null;
  // двери — жёстко, если можно, иначе наименьшее наложение (дуга под подложкой номера читается, как в PNG)
  const [w, h] = [2 * hw * kMax, 2 * hh * kMax];
  const s0 = bestSpot(area, w, h, hard, soft, kMax);
  const s = s0.hard === 0 ? s0 : bestSpot(area, w, h, [], [...hard, ...soft], kMax);
  const [cx, cy] = s.at;
  const box = { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh };
  if (ks.some(([k, bit]) => boxesAt(labels, markers, k, bit).some((b) => rectsOverlap(b, scaleBox(box, k))))) return null;
  return {
    room: room.id,
    n: need.n,
    x: cx,
    y: cy,
    r: 0,
    base: textBox(String(need.n), o.fs, cx, cy, 600).base,
    box,
    show: need.show,
    plain: true,
  };
}

/** id подписи наружного в раскладке: «out-0» — по индексу в g.outdoor */
export const outdoorId = (i: number) => `out-${i}`;

const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const hits = (box: Rect, rs: readonly Rect[]) => rs.reduce((s, r) => s + (rectsOverlap(r, box) ? overlapArea(r, box) : 0), 0);

/**
 * Центр блока w × h внутри area: без дверей (наименьшее наложение, если без него нельзя), затем баланс мебели под
 * подписью и близости к центру — подложка перекрывает линии мебели, а прижатая к стене подпись читается хуже. При
 * k < 0,5 (бокс ≥ 720) места много: мебель весит вчетверо больше — подпись уходит с кровати и стола к стене (ревью
 * plans r1 P2-1)
 */
function bestSpot(area: Rect, w: number, h: number, hard: readonly Rect[], soft: readonly Rect[], k = 1): Spot {
  const softW = k < 0.5 ? 8 : 2;
  const [cx, cy] = rectCenter(area);
  const fx = Math.max(0, rectW(area) - w) / 2;
  const fy = Math.max(0, rectH(area) - h) / 2;
  const steps = 12;
  const boxArea = Math.max(1, w * h);
  let best: Spot = { at: [cx, cy], hard: Infinity, soft: Infinity };
  let bestCost = Infinity;
  for (let i = -steps; i <= steps; i++)
    for (let j = -steps; j <= steps; j++) {
      const x = cx + (fx * i) / steps;
      const y = cy + (fy * j) / steps;
      const box = { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
      const hh = hits(box, hard);
      if (hh > best.hard) continue;
      const ss = hits(box, soft);
      const cost = (softW * ss) / boxArea + Math.hypot(i / steps, j / steps);
      if (hh < best.hard || cost < bestCost - 1e-9) {
        best = { at: [x, y], hard: hh, soft: ss };
        bestCost = cost;
      }
    }
  return best;
}

/** Масштаб блока подписи вокруг origin (по умолчанию — центр) при --plan-k = k: проверка при каждом k из PLAN_K */
export function scaleBox(b: Rect, k: number, origin: readonly [number, number] = rectCenter(b)): Rect {
  const [ox, oy] = origin;
  return { x0: ox + (b.x0 - ox) * k, x1: ox + (b.x1 - ox) * k, y0: oy + (b.y0 - oy) * k, y1: oy + (b.y1 - oy) * k };
}

/** Буквы диапазонов в классах plan-v-*: x — < 290, n — 290–379, p — 380–479, m — 480–599, l — 600–719, w — ≥ 720 */
export const RANGE = 'xnpmlw';
/** Класс диапазона видимости инлайна (plan.css): «plan-v-npm» — 290–599; все диапазоны — без класса */
export function showClass(show: Show): string {
  const bits = [...RANGE].map((_, i) => (show >> i) & 1);
  const first = bits.indexOf(1);
  const last = bits.lastIndexOf(1);
  if (show <= 0 || show > SHOW_ALL || bits.slice(first, last + 1).includes(0)) throw new Error(`plan: диапазон подписи ${show} не подряд`);
  return show === SHOW_ALL ? '' : `plan-v-${RANGE.slice(first, last + 1)}`;
}
