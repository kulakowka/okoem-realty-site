// Подписи помещений (30 §30.14.1, D90, D110 п. 4): только название, Onest 500, в наибольшем прямоугольнике
// помещения. Для каждого --plan-k (PLAN_K) — лучшая форма: строка → две строки по дефису или пробелу
// («Кухня-» / «гостиная») → номер 600 в круге 18 px (строка — в HTML-экспликации) → тот же круг на короткой выноске
// из соседнего помещения через одну стену (ревью plans r2 P1 от 10.11) → круг 14 px в своём помещении → круг 14 px
// на выноске → круг над дверью (закрывает меньше всего линий полотна и дуги) → номер без круга (помещения без номера
// быть не должно; ревью plans r3: голая цифра рядом с кругами — второй язык). Круг внутри помещения с полем 1 px
// (ревью plans r1 P2-1 от 10.11: круги на стенах). Форма
// «влезает», если её блок с полем и подложкой стоит внутри помещения и не заходит в квадраты открывания дверей (ревью
// фундамента P2-15); мебель — мягкое препятствие (подложка перекрывает её линии), а сдвинутая мебелью подпись знает
// своё место без мебели (`free`: слой «Мебель» выключен — plan.css). Стала доступна лучшая форма при меньшем k — новый
// элемент со своим диапазоном видимости `show`, прежний в этом диапазоне скрыт (CSS — plan.css, классы plan-v-*).
// Метрики — TTF через fontkit (D75): решение одинаково на сборке, в тесте и в PNG.
import type { PlanGeometry } from '../../types/catalog.ts';
import { bbox, inflate, largestRect, pointInPoly, rectCenter, rectH, rectsOverlap, rectW, type Rect, type XY } from './geometry.ts';
import { measure } from './fonts.ts';
import { symbolRect } from './symbols.ts';
import { doorPoints, swingRects, wallLoops } from './walls.ts';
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
/** Малый круг — в своём помещении или на выноске, когда круг 18 не встал (только номерам, что в нём помещаются) */
export const MARK_MIN_PX = 14;
/** Поле от цифр до обводки малого круга, px: двузначным (кроме «11») малый круг тесен — им круг 18 над дверью */
const MARK_MIN_INNER_PX = 2;
/** Крупная мебель: при --plan-k < FURN_K (боксы ≥ 600) подпись на ней не лежит, если рядом есть свободный пол */
const BIG_FURNITURE = /^(bed|sofa|armchair|table|island|desk|bath$)/;
const FURN_K = 0.55;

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
  /** экономия узлов инлайна (бюджет 120, D77) — ступени LEAN: чем больше, тем меньше элементов */
  lean?: Lean;
}
/**
 * Ступени экономии узлов (render.ts берёт первую, что укладывается в бюджет D77): free — порог места без мебели (доля
 * меньшей стороны помещения), moves — новое место подписи при k < FURN_K, plainFirst — номер без круга сразу после
 * выноски 18, без деления диапазона ради круга (как до ревью plans r3)
 */
export interface Lean {
  free?: number;
  moves?: boolean;
  plainFirst?: boolean;
}
export const LEANS: readonly Lean[] = [
  {},
  { free: 0.25 },
  { free: 0.4 },
  { free: Infinity },
  { free: Infinity, moves: false },
  { free: Infinity, moves: false, plainFirst: true },
];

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

/**
 * Первая форма (строка лучше двух строк), блок которой (габарит + 2·pad)·k влезает в помещение и не заходит в двери;
 * big — крупная мебель, которую блок обходит, если может (иначе — мягко, как прочая)
 */
function pick(
  forms: readonly Form[],
  area: Rect,
  k: number,
  pad: number,
  hard: readonly Rect[],
  soft: readonly Rect[],
  big: readonly Rect[] = [],
): Pick | null {
  for (const [rank, f] of forms.entries()) {
    const [w, h] = extent(f);
    const bw = (w + 2 * pad) * k;
    const bh = (h + 2 * pad) * k;
    if (bw > rectW(area) || bh > rectH(area)) continue;
    const clear = big.length ? bestSpot(area, bw, bh, [...hard, ...big], soft, k) : null;
    const spot = clear?.hard === 0 ? clear : bestSpot(area, bw, bh, hard, soft, k);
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
  const big = g.furniture.filter((f) => BIG_FURNITURE.test(f.sym)).map((f) => inflate(symbolRect(f), 40));
  const labels: Label[] = [];
  const markers: Marker[] = [];
  const bare: LabelLayout['bare'] = [];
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
    // 18 px с полем 1 px внутри помещения и вне дверей; не встал — номер на выноске (ниже)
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
      const roomy = k < FURN_K && o.lean?.moves !== false;
      const p = pick(fs, area, k, pad, hard, soft, roomy ? big : []);
      const prev = els.at(-1);
      // боксы ≥ 600 (ревью plans r3 P2-5): подпись прежнего места легла на кровать, диван или стол, а рядом свободный
      // пол — новое место (+1–2 узла у немногих помещений, бюджет D77)
      const boxAt = (q: Pick) => {
        const l = toLabel(room, q, 0);
        return scaleBox(l.box, k, l.origin);
      };
      const moved =
        roomy && p && prev?.kind === 'label' && p.rank <= prev.p.rank && hits(boxAt(prev.p), big) > 0 && hits(boxAt(p), big) === 0;
      if (p && (!prev || prev.kind !== 'label' || p.rank < prev.p.rank || moved)) els.push({ kind: 'label', p, show: bit });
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
    // номер нужен хоть на одной ступени — он на всех: ступени подписи отходят кругу в помещении (ревью сайта r1 desktop
    // P2-19: «1 Санузел» в экспликации, а на плане 1440 — название без номера). Круг прежнего места — с меньшим k влезает
    // и подавно (подпись идёт после кругов: меньше k — места больше); его нет (выноска) — новое место круга; не встал —
    // выноска и прочие варианты тесных помещений
    if (n) {
      const mark = els.find((e) => e.kind === 'marker');
      for (const el of els) {
        if (el.kind !== 'label') continue;
        const k = PLAN_K[Math.log2(el.show & -el.show)] as number;
        const at = mark ? null : markAt(k);
        if (mark) mark.show |= el.show;
        else if (at) els.push({ kind: 'marker', at, show: el.show });
        // круг в помещении не встал (узкий коридор) — номер на выноске или малым кругом, как у тесных
        else els.push({ kind: 'lead', show: el.show });
        el.show = 0;
      }
    }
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
        if (!el.show) continue;
        const l = toLabel(room, el.p, el.show);
        // место без мебели: тот же блок, только двери — если мебель увела подпись заметно (FREE_MIN)
        const [w, h] = extent(el.p.f).map((v) => (v + 2 * pad) * el.p.k) as [number, number];
        const bare = bestSpot(area, w, h, hard, [], el.p.k);
        const d: [number, number] = [bare.at[0] - el.p.spot.at[0], bare.at[1] - el.p.spot.at[1]];
        if (bare.hard === 0 && Math.hypot(d[0], d[1]) > (o.lean?.free ?? FREE_MIN) * Math.min(rectW(area), rectH(area))) l.free = d;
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

  // номера тесных помещений — когда подписи и круги в помещениях на местах (ревью plans r2 P1, 10.11): выноска из
  // соседнего помещения — короткая, через одну стену, мимо чужих подписей, номеров и выносок; иначе круг 14 px в своём
  // помещении, затем на такой же выноске; иначе круг над дверью — 18, затем 14 px (ревью plans r3 P2-1, P2-6); номер
  // без круга — последним. Нет одного места на весь диапазон need — диапазон делится (жадно: самый широкий отрезок,
  // где встаёт лучший вариант). Тесные помещения без номера — не хозяева чужих выносок
  const walls = wallLoops(g);
  const ctx: LeadCtx = {
    g,
    fs: o.fs,
    scale: o.scale,
    hard,
    soft,
    inWall: (p) => walls.reduce((s, l) => (pointInPoly(p, l) ? !s : s), false),
    doors: doorPoints(g, 2 / o.scale),
  };
  const small = MARK_MIN_PX / 2 / o.scale;
  for (const need of needs) {
    const busy = new Set(needs.filter((x) => x !== need && x.show & need.show).map((x) => x.room));
    // малый круг — только номеру, что в нём помещается с полем
    const fitsSmall = measure(String(need.n), o.fs, 600).w * o.scale + 2 * MARK_MIN_INNER_PX <= MARK_MIN_PX;
    // ступень: 0 — чистый круг (в помещении или на выноске), 1 — круг над дверью, 2 — номер без круга
    const plain = { tier: 2, t: (show: Show) => plainNum(g, { ...need, show }, labels, markers, o, hard, soft) };
    const tries: { tier: number; t: (show: Show) => Marker | null }[] = [
      { tier: 0, t: (show) => leader({ ...need, show }, labels, markers, ctx, mr, busy) },
      ...(o.lean?.plainFirst ? [{ ...plain, tier: 0 }] : []),
      ...(fitsSmall
        ? [
            { tier: 0, t: (show: Show) => roomMark({ ...need, show }, labels, markers, ctx, small, false) },
            { tier: 0, t: (show: Show) => leader({ ...need, show }, labels, markers, ctx, small, busy) },
          ]
        : []),
      { tier: 1, t: (show) => roomMark({ ...need, show }, labels, markers, ctx, mr, true) },
      ...(fitsSmall ? [{ tier: 1, t: (show: Show) => roomMark({ ...need, show }, labels, markers, ctx, small, true) }] : []),
      plain,
    ];
    const bits = PLAN_K.map((_, i) => 1 << i).filter((b) => need.show & b);
    for (let i = 0; i < bits.length;) {
      let got: { m: Marker; end: number } | null = null;
      for (const { tier, t } of tries) {
        let m = t(bits[i] as number);
        if (!m) continue;
        let end = i;
        for (let j = i + 1; j < bits.length; j++) {
          // при меньшем k встаёт вариант ступенью лучше (круг вместо номера без круга) — там новый элемент; внутри
          // ступени — нет (узлы, D77)
          if (tries.some((b) => b.tier < tier && b.t(bits[j] as number))) break;
          const wider = t(bits.slice(i, j + 1).reduce((a, b) => a | b, 0));
          if (!wider) break;
          [m, end] = [wider, j];
        }
        got = { m, end };
        break;
      }
      if (got) {
        markers.push(got.m);
        i = got.end + 1;
      } else bare.push({ room: need.room, show: bits[i++] as number });
    }
  }
  return { fs: o.fs, labels, markers, bare };
}

/** Биты диапазона → пары [k, бит] */
const ksOf = (show: Show) => PLAN_K.flatMap((k, i) => (show & (1 << i) ? [[k, 1 << i] as const] : []));

/** Видимые при k блоки текста — подписи (оба положения: с мебелью и без) и номера без круга, мм */
function textBoxesAt(labels: readonly Label[], markers: readonly Marker[], k: number, bit: number): Rect[] {
  const out: Rect[] = [];
  for (const l of labels) {
    if (!(l.show & bit)) continue;
    const b = scaleBox(l.box, k, l.origin);
    out.push(b);
    if (l.free) out.push({ x0: b.x0 + l.free[0], x1: b.x1 + l.free[0], y0: b.y0 + l.free[1], y1: b.y1 + l.free[1] });
  }
  for (const m of markers) if (m.plain && m.show & bit) out.push(scaleBox(m.box, k));
  return out;
}

/** Отрезок a–b пересекает прямоугольник (Лианг — Барски) */
export function segHits(a: XY, b: XY, r: Rect): boolean {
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
/** Расстояние от точки до отрезка a–b */
export function segDist(p: XY, a: XY, b: XY): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Отрезки a–b и c–d пересекаются (касание концом — нет) */
export function segsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const o = (p: XY, q: XY, r: XY) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/**
 * Длина выноски от центра круга до её конца, px подписи (мм × масштаб / k): на экране px подписи — до ×1,32 у верхней
 * границы ступени --plan-k, итого ≤ 40 px (ревью plans r2 P1 от 10.11: «≤ 2 Ø», лапша до 200 px)
 */
export const LEAD_MAX_PX = 30;
/** Заход выноски за стену в своё помещение, px подписи (не больше половины помещения) */
export const LEAD_IN_PX = 5;

interface LeadCtx {
  g: PlanGeometry;
  /** кегль, мм, и px на мм при k = 1 */
  fs: number;
  scale: number;
  hard: readonly Rect[];
  soft: readonly Rect[];
  /** точка в стене (заливка path.plan-wall) */
  inWall: (p: XY) => boolean;
  /** точки полотен и дуг дверей (шаг 2 px подписи) */
  doors: readonly XY[];
}

/** Чужое, видимое при каждом k диапазона: блоки текста (с полем), круги, выноски */
interface Seen {
  k: number;
  boxes: Rect[];
  circles: { at: XY; r: number; box: Rect }[];
  leads: [XY, XY][];
}
function seenAt(labels: readonly Label[], markers: readonly Marker[], ks: readonly (readonly [number, number])[], gap: number): Seen[] {
  return ks.map(([k, bit]) => ({
    k,
    boxes: textBoxesAt(labels, markers, k, bit).map((b) => inflate(b, gap)),
    circles: markers
      .filter((m) => !m.plain && m.show & bit)
      .map((m) => ({ at: [m.x, m.y] as XY, r: m.r * k, box: inflate(scaleBox(m.box, k), gap) })),
    leads: markers.filter((m) => m.lead && m.show & bit).map((m) => [[m.x, m.y], m.lead] as [XY, XY]),
  }));
}
/** Круг радиуса d в at и линия at–p (у круга в своём помещении p = at) не задевают чужое */
function clear(s: Seen, at: XY, p: XY, d: number, gap: number): boolean {
  const disc = { x0: at[0] - d, x1: at[0] + d, y0: at[1] - d, y1: at[1] + d };
  if (s.boxes.some((b) => rectsOverlap(b, disc) || segHits(at, p, b))) return false;
  // круг к кругу — квадратами (как check.ts), линия к кругу — по радиусу
  if (s.circles.some((o) => rectsOverlap(o.box, disc) || segDist(o.at, at, p) < o.r + gap)) return false;
  return !s.leads.some(([a, b]) => segDist(at, a, b) < d + gap || segsCross(at, p, a, b));
}

/**
 * Круг номера Ø 2r в своём помещении (с полем 1 px) при всех k диапазона, вне чужих подписей, номеров и выносок. Без
 * overDoors — вне квадратов открывания дверей; с ним — над дверью: меньше всего точек полотна и дуги под кругом, затем
 * меньше мебели и ближе к центру. Нет места — null
 */
function roomMark(
  need: { room: string; n: number; show: Show },
  labels: readonly Label[],
  markers: readonly Marker[],
  c: LeadCtx,
  r: number,
  overDoors: boolean,
): Marker | null {
  const room = c.g.rooms.find((x) => x.id === need.room);
  if (!room) return null;
  const area = largestRect(room.poly);
  const ks = ksOf(need.show);
  const kMax = Math.max(...ks.map(([k]) => k));
  const gap = MARK_GAP_PX / c.scale;
  const h = (r + gap) * kMax;
  if (2 * h > rectW(area) || 2 * h > rectH(area)) return null;
  const seen = seenAt(labels, markers, ks, gap);
  const [cx, cy] = rectCenter(area);
  const [fx, fy] = [rectW(area) / 2 - h, rectH(area) / 2 - h];
  const steps = 12;
  const cands: { at: XY; cost: number }[] = [];
  for (let i = -steps; i <= steps; i++)
    for (let j = -steps; j <= steps; j++) {
      const at: XY = [cx + (fx * i) / steps, cy + (fy * j) / steps];
      const sq = { x0: at[0] - h, x1: at[0] + h, y0: at[1] - h, y1: at[1] + h };
      const door = hits(sq, c.hard);
      if (door > 0 && !overDoors) continue;
      const under = overDoors ? c.doors.filter((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < h).length : 0;
      const cost = under * 100 + (2 * (door + hits(sq, c.soft))) / (4 * h * h) + Math.hypot(i / steps, j / steps);
      cands.push({ at, cost });
    }
  cands.sort((a, b) => a.cost - b.cost);
  const best = cands.find(({ at }) => seen.every((s) => clear(s, at, at, r * s.k, gap)));
  if (!best) return null;
  const [x, y] = best.at;
  return {
    room: room.id,
    n: need.n,
    x,
    y,
    r,
    base: textBox(String(need.n), c.fs, x, y, 600).base,
    box: { x0: x - r, x1: x + r, y0: y - r, y1: y + r },
    show: need.show,
  };
}
type Room = PlanGeometry['rooms'][number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Узлы на [a, b]: равномерно n шагов и точки выравнивания (выноска под прямым углом к стене) */
const ticks = (a: number, b: number, n: number, extra: readonly number[]) => [
  ...Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n),
  ...extra.filter((e) => e > a && e < b),
];

/**
 * Номер на выноске (30 §30.14.1 «не влезает — номер … + строка экспликации»; ревью plans r2 P1 от 10.11): круг Ø 2r с
 * полем 1 px в соседнем помещении (не лестница) при каждом k диапазона — вне дверей, подписей, номеров и чужих
 * выносок. Линия 1 px — от центра круга к своему помещению: хозяин → не больше одной стены (или проём) → своё,
 * заходит на LEAD_IN_PX, длина ≤ LEAD_MAX_PX; через чужой круг, номер, подпись или выноску — нельзя. Цена — длина:
 * косая и не из холла — дороже, мебель под кругом и линией — тоже. Нет места — null
 */
function leader(
  need: { room: string; n: number; show: Show },
  labels: readonly Label[],
  markers: readonly Marker[],
  c: LeadCtx,
  r: number,
  busy: ReadonlySet<string>,
): Marker | null {
  const { g } = c;
  const room = g.rooms.find((x) => x.id === need.room);
  if (!room) return null;
  const ks = ksOf(need.show);
  const kMax = Math.max(...ks.map(([k]) => k));
  const kMin = Math.min(...ks.map(([k]) => k));
  const px = 1 / c.scale; // мм на px подписи при k = 1
  const gap = MARK_GAP_PX * px;
  const maxLen = LEAD_MAX_PX * kMin * px;
  const own = largestRect(room.poly);
  const ein = LEAD_IN_PX * kMin * px;
  const [ex, ey] = [Math.min(ein, rectW(own) / 2), Math.min(ein, rectH(own) / 2)];
  const inner = { x0: own.x0 + ex, x1: own.x1 - ex, y0: own.y0 + ey, y1: own.y1 - ey };
  const target = ([x, y]: XY): XY => [clamp(x, inner.x0, inner.x1), clamp(y, inner.y0, inner.y1)];
  const seen = seenAt(labels, markers, ks, gap);
  type Cand = { at: XY; p: XY; host: Room; cost: number };
  const cands: Cand[] = [];
  const reach = inflate(own, maxLen);
  for (const host of g.rooms) {
    if (host.id === room.id || host.type === 'stair' || busy.has(host.id)) continue;
    const a = inflate(largestRect(host.poly), -(r + gap) * kMax);
    const z = { x0: Math.max(a.x0, reach.x0), x1: Math.min(a.x1, reach.x1), y0: Math.max(a.y0, reach.y0), y1: Math.min(a.y1, reach.y1) };
    if (z.x0 > z.x1 || z.y0 > z.y1) continue;
    const hall = host.type === 'hall' || host.type === 'corridor';
    for (const x of ticks(z.x0, z.x1, 16, [rectCenter(own)[0], inner.x0, inner.x1]))
      for (const y of ticks(z.y0, z.y1, 16, [rectCenter(own)[1], inner.y0, inner.y1])) {
        const at: XY = [x, y];
        const p = target(at);
        const len = Math.hypot(p[0] - x, p[1] - y);
        if (len > maxLen) continue;
        const d = r * kMax;
        const disc = { x0: x - d, x1: x + d, y0: y - d, y1: y + d };
        const square = p[0] === x || p[1] === y;
        const cost =
          len * (hall ? 1 : 1.25) * (square ? 1 : 1.5) +
          (hits(disc, c.soft) / (4 * d * d)) * 2 * d +
          c.soft.filter((f) => segHits(at, p, f)).length * d +
          c.hard.filter((f) => segHits(at, p, f)).length * d * 0.5;
        cands.push({ at, p, host, cost });
      }
  }
  cands.sort((a, b) => a.cost - b.cost);
  const fits = ({ at, p }: Cand) =>
    seen.every((s) => {
      const d = r * s.k;
      if (c.hard.some((z) => rectsOverlap(z, { x0: at[0] - d, x1: at[0] + d, y0: at[1] - d, y1: at[1] + d }))) return false;
      return clear(s, at, p, d, gap);
    });
  const best = cands.find((x) => fits(x) && throughOne(c, x.at, x.p, x.host, room));
  if (!best) return null;
  const [cx, cy] = best.at;
  return {
    room: room.id,
    n: need.n,
    x: cx,
    y: cy,
    r,
    base: textBox(String(need.n), c.fs, cx, cy, 600).base,
    box: { x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r },
    show: need.show,
    lead: best.p,
    host: best.host.id,
  };
}

/**
 * Путь выноски a → b: помещение-хозяин, затем стена или проём (внутри контура, не больше одного входа в стену), затем
 * своё помещение до конца — через чужие помещения, лестницу, наружное и улицу нельзя
 */
function throughOne(c: LeadCtx, a: XY, b: XY, host: Room, own: Room): boolean {
  const { g } = c;
  const others = [
    ...g.rooms.filter((x) => x !== host && x !== own).map((x) => x.poly),
    ...(g.stairs ?? []).map((s) => s.poly),
    ...(g.outdoor ?? []).map((od) => od.poly),
  ];
  const n = Math.max(8, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10));
  let phase = 0; // 0 — хозяин, 1 — стена или проём, 2 — своё
  let walls = 0;
  let wall = false;
  for (let i = 0; i <= n; i++) {
    const q: XY = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
    if (pointInPoly(q, own.poly)) {
      phase = 2;
      continue;
    }
    if (phase === 2) return false;
    if (pointInPoly(q, host.poly)) {
      if (phase === 1) return false;
      continue;
    }
    if (!pointInPoly(q, g.outline) || others.some((poly) => pointInPoly(q, poly))) return false;
    phase = 1;
    const w = c.inWall(q);
    if (w && !wall) walls++;
    wall = w;
  }
  return phase === 2 && walls <= 1;
}

/**
 * Номер без круга (12/600 с подложкой) в своём помещении при всех k диапазона: вне подписей, номеров и выносок, по
 * возможности — вне дверей
 */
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
  const ks = ksOf(need.show);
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
  const taken = ks.some(([k, bit]) => {
    const b = scaleBox(box, k);
    if (textBoxesAt(labels, markers, k, bit).some((x) => rectsOverlap(x, b))) return true;
    return markers.some(
      (m) => m.show & bit && ((!m.plain && rectsOverlap(scaleBox(m.box, k), b)) || (m.lead && segHits([m.x, m.y], m.lead, b))),
    );
  });
  if (taken) return null;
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
