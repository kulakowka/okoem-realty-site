// Проверки геометрии (SPEC §6.6, 10 §10.7 plan.test.ts): площади, сумма и цели [plan-target], помещения не
// пересекаются и стоят в контуре с зазорами 100 или ≥ 250, проёмы — на стенах (вход и окна — на наружных, окна только
// на сторонах win), у жилых и кухни есть окно, мебель внутри помещений, подписи не пересекаются при --plan-k 1 и 0,45.
import type { Layout, PlanFile, PlanGeometry } from '../../types/catalog.ts';
import { KITCHEN_TYPES, LIVING_TYPES, NEEDS_WINDOW } from './build.ts';
import {
  bbox,
  inflate,
  isRectilinear,
  largestRect,
  polyInside,
  polysOverlap,
  rectH,
  rectInside,
  rectsOverlap,
  rectW,
  round1,
  round2,
  shoelace,
  type Rect,
} from './geometry.ts';
import { layoutLabels, MARK_GAP_PX, MARK_PX, OUTDOOR_NAME, outdoorId, scaleBox } from './labels.ts';
import { sideRoom, swingRects, wallSpan } from './walls.ts';
import { inlineFs } from './render.ts';
import { LABEL_PX, PLAN_K, viewLevel } from './scale.ts';
import { sumTolerance } from './scaffold.ts';
import { symbolRect } from './symbols.ts';

export interface Areas {
  sum: number;
  living: number;
  kitchen: number | null;
  rooms: { id: string; type: string; name: string; area: number }[];
}

/** Площади файла: Σ комнат всех уровней + Σ наружного·k; жилая и кухня — по типам */
export function planAreas(file: PlanFile): Areas {
  const rooms = file.levels.flatMap((g) => g.rooms.map((r) => ({ id: r.id, type: r.type, name: r.name, area: r.area })));
  const out = file.levels.flatMap((g) => g.outdoor ?? []).reduce((s, o) => s + o.area * o.k, 0);
  const sum = rooms.reduce((s, r) => s + r.area, 0) + out;
  const living = rooms.filter((r) => LIVING_TYPES.has(r.type)).reduce((s, r) => s + r.area, 0);
  const kitchen = rooms.filter((r) => KITCHEN_TYPES.has(r.type)).reduce((s, r) => s + r.area, 0);
  return { sum: Math.round(sum * 1e4) / 1e4, living: round2(living), kitchen: kitchen ? round2(kitchen) : null, rooms };
}

/** Отклонение от цели, доля */
export const dev = (v: number, target: number) => Math.abs(v - target) / target;

export function checkPlan(file: PlanFile, l: Layout): string[] {
  const e: string[] = [];
  const id = file.layoutId;
  if (file.levels.length !== l.levels) e.push(`${id}: уровней ${file.levels.length}, в LAYOUTS ${l.levels}`);
  const ids = file.levels.flatMap((g) => g.rooms.map((r) => r.id));
  if (new Set(ids).size !== ids.length) e.push(`${id}: id помещений не уникальны по уровням`);

  // 1–3. площади
  const a = planAreas(file);
  for (const g of file.levels) {
    for (const r of g.rooms)
      if (Math.abs(r.area - shoelace(r.poly)) > 0.01) e.push(`${id}/${r.id}: area ${r.area} ≠ ${round2(shoelace(r.poly))}`);
    for (const o of g.outdoor ?? [])
      if (Math.abs(o.area - shoelace(o.poly)) > 0.01) e.push(`${id}: наружное ${o.area} ≠ ${round2(shoelace(o.poly))}`);
  }
  const outdoor = file.levels.flatMap((g) => g.outdoor ?? []);
  l.outdoor.forEach((m, i) => {
    const o = outdoor[i];
    if (!o || o.type !== m.type || Math.abs(o.area - m.area) > 0.01 || o.k !== m.k)
      e.push(`${id}: наружное №${i} ≠ LAYOUTS (${m.type} ${m.area})`);
  });
  if (outdoor.length !== l.outdoor.length) e.push(`${id}: наружного ${outdoor.length}, в LAYOUTS ${l.outdoor.length}`);
  const tol = sumTolerance(id);
  if (Math.abs(a.sum - l.areaNominal) > tol + 1e-9) e.push(`${id}: Σ ${a.sum} ≠ ${l.areaNominal} ± ${tol}`);
  if (Math.round(round1(a.sum)) !== Math.round(l.areaNominal)) e.push(`${id}: целое площади меняется (${round1(a.sum)})`);
  if (dev(a.living, l.target.living) > 0.03) e.push(`${id}: жилая ${a.living} вне 3 % от ${l.target.living}`);
  if (l.target.kitchen !== null && dev(a.kitchen ?? 0, l.target.kitchen) > 0.03)
    e.push(`${id}: кухня ${a.kitchen} вне 3 % от ${l.target.kitchen}`);
  if (l.target.kitchen === null && a.kitchen !== null) e.push(`${id}: у студии нет отдельной кухни`);

  const win = new Set(l.win.split(''));
  const outline0 = file.levels[0]?.outline;
  for (const g of file.levels) {
    const lv = `${id}/${g.level}`;
    if (outline0 && JSON.stringify(g.outline) !== JSON.stringify(outline0)) e.push(`${lv}: контур уровня отличается`);
    e.push(...checkLevel(g, lv, win, inlineFs(file.levels)));
  }
  return e;
}

const all50 = (g: PlanGeometry) =>
  [g.outline, ...g.rooms.map((r) => r.poly), ...(g.outdoor ?? []).map((o) => o.poly), ...(g.stairs ?? []).map((s) => s.poly)].every((p) =>
    p.every(([x, y]) => x % 50 === 0 && y % 50 === 0),
  );

/** Проверки уровня; fs — кегль инлайна лота (inlineFs: один масштаб у всех уровней) */
export function checkLevel(g: PlanGeometry, lv: string, win: ReadonlySet<string>, fs: number): string[] {
  const e: string[] = [];
  if (!all50(g)) e.push(`${lv}: координаты не кратны 50`);
  const ob = bbox(g.outline);
  // марш над помещением «Лестница» — рисунок, не отдельная площадь; проём верхнего уровня — область без стен
  const same = (p: readonly (readonly number[])[], q: readonly (readonly number[])[]) =>
    JSON.stringify(bbox(p as never)) === JSON.stringify(bbox(q as never));
  const voids = (g.stairs ?? []).filter((s) => !g.rooms.some((r) => same(r.poly, s.poly)));
  const areas = [...g.rooms.map((r) => ({ id: r.id, poly: r.poly })), ...voids.map((s, i) => ({ id: `stair${i}`, poly: s.poly }))];
  // 4. помещения: прямые углы, в контуре, не пересекаются, зазоры 100 или ≥ 250
  for (const r of areas) {
    if (!isRectilinear(r.poly)) e.push(`${lv}/${r.id}: не прямые углы`);
    if (!polyInside(r.poly, g.outline)) e.push(`${lv}/${r.id}: вне контура`);
    const b = bbox(r.poly);
    for (const [d, name] of [
      [b.x0 - ob.x0, 'L'],
      [ob.x1 - b.x1, 'R'],
      [b.y0 - ob.y0, 'T'],
      [ob.y1 - b.y1, 'B'],
    ] as const)
      if (d > 0 && d < 250) e.push(`${lv}/${r.id}: наружная стена ${name} ${d} < 250`);
  }
  for (let i = 0; i < areas.length; i++)
    for (let j = i + 1; j < areas.length; j++) {
      const A = areas[i] as (typeof areas)[number];
      const B = areas[j] as (typeof areas)[number];
      if (polysOverlap(A.poly, B.poly)) {
        e.push(`${lv}: ${A.id} и ${B.id} пересекаются`);
        continue;
      }
      const a = bbox(A.poly);
      const b = bbox(B.poly);
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      const gapY = Math.max(b.y0 - a.y1, a.y0 - b.y1);
      const gapX = Math.max(b.x0 - a.x1, a.x0 - b.x1);
      const bad = (gap: number) =>
        gap >= 0 && gap < 250 && gap !== 100 && !(gap === 0 && (A.id.startsWith('stair') || B.id.startsWith('stair')));
      if (ox > 0 && bad(gapY)) e.push(`${lv}: зазор ${A.id}–${B.id} ${gapY} мм`);
      if (oy > 0 && bad(gapX)) e.push(`${lv}: зазор ${A.id}–${B.id} ${gapX} мм`);
    }

  // 5. проёмы
  const isWin = (t: string) => t === 'window' || t === 'panoramic' || t === 'balconyDoor';
  const lit = new Set<string>();
  for (const o of g.openings) {
    const tag = `${lv}: ${o.type} (${o.at.join(', ')})`;
    const [lo, hi] = wallSpan(g, o);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      e.push(`${tag} не на стене`);
      continue;
    }
    const across = o.axis === 'h' ? o.at[1] : o.at[0];
    if (Math.abs(across - (lo + hi) / 2) > 1) e.push(`${tag}: не по оси стены ${lo}–${hi}`);
    // весь проём — в одной стене
    for (const s of [-1, 1]) {
      const p: [number, number] = o.axis === 'h' ? [o.at[0] + s * (o.w / 2 - 1), o.at[1]] : [o.at[0], o.at[1] + s * (o.w / 2 - 1)];
      const [lo2, hi2] = wallSpan(g, { at: p, axis: o.axis });
      if (lo2 !== lo || hi2 !== hi) e.push(`${tag}: выходит за стену`);
    }
    const before = sideRoom(g, o, -1);
    const after = sideRoom(g, o, 1);
    const outer = o.axis === 'h' ? lo === ob.y0 || hi === ob.y1 : lo === ob.x0 || hi === ob.x1;
    const stairSide = (sgn: -1 | 1) => {
      const p: [number, number] = o.axis === 'h' ? [o.at[0], sgn < 0 ? lo - 1 : hi + 1] : [sgn < 0 ? lo - 1 : hi + 1, o.at[1]];
      return (g.stairs ?? []).some((s) => {
        const b = bbox(s.poly);
        return p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1;
      });
    };
    if (o.type === 'entry' || isWin(o.type)) {
      if (!outer) e.push(`${tag}: не на наружной стене`);
      if (!before === !after) e.push(`${tag}: с обеих сторон ${before ?? 'улица'} / ${after ?? 'улица'}`);
      if (isWin(o.type)) {
        const side = o.axis === 'h' ? (lo === ob.y0 ? 'T' : 'B') : lo === ob.x0 ? 'L' : 'R';
        if (!win.has(side)) e.push(`${tag}: окно на стороне ${side}, win = ${[...win].join('')}`);
        const room = before ?? after;
        if (room) lit.add(room);
      }
    } else {
      const okBefore = before || stairSide(-1);
      const okAfter = after || stairSide(1);
      if (!okBefore || !okAfter) e.push(`${tag}: не между помещениями`);
      if (o.into && o.into !== before && o.into !== after) e.push(`${tag}: into ${o.into} не рядом`);
    }
  }
  for (const r of g.rooms) if (NEEDS_WINDOW.has(r.type) && !lit.has(r.id)) e.push(`${lv}/${r.id}: нет окна`);
  // проёмы на одной стене не перекрываются
  for (let i = 0; i < g.openings.length; i++)
    for (let j = i + 1; j < g.openings.length; j++) {
      const p = g.openings[i] as PlanGeometry['openings'][number];
      const q = g.openings[j] as PlanGeometry['openings'][number];
      if (p.axis !== q.axis) continue;
      const lineP = p.axis === 'h' ? p.at[1] : p.at[0];
      const lineQ = q.axis === 'h' ? q.at[1] : q.at[0];
      if (lineP !== lineQ) continue;
      const cp = p.axis === 'h' ? p.at[0] : p.at[1];
      const cq = q.axis === 'h' ? q.at[0] : q.at[1];
      // простенок между проёмами одной стены — не меньше 200 мм
      if (Math.abs(cp - cq) < (p.w + q.w) / 2 + 200) e.push(`${lv}: проёмы (${p.at.join(', ')}) и (${q.at.join(', ')}) ближе 200 мм`);
    }

  // 6. мебель внутри помещения, не заходит в открывание дверей и не налезает на другую мебель
  const swings = swingRects(g);
  g.furniture.forEach((f, i) => {
    const r = symbolRect(f);
    const host = g.rooms.find((room) => rectInside(r, bbox(room.poly), 1));
    if (!host) e.push(`${lv}: мебель ${f.sym} (${f.x}, ${f.y}) вне помещений`);
    if (swings.some((z) => rectsOverlap(inflate(z, -20), r))) e.push(`${lv}: мебель ${f.sym} (${f.x}, ${f.y}) в открывании двери`);
    g.furniture.slice(i + 1).forEach((q) => {
      if (rectsOverlap(inflate(r, -10), symbolRect(q))) e.push(`${lv}: мебель ${f.sym} и ${q.sym} налезают`);
    });
  });

  // подписи при каждом --plan-k (PLAN_K): у помещения ровно один видимый элемент; блок с полем и подложкой — внутри
  // помещения (стены — вне полигона; номер на выноске — внутри соседнего), вне квадратов открывания дверей (ревью
  // P2-15), без пересечений — и на месте без мебели (free); подпись наружного — внутри обрезанного прямоугольника
  // (чертёж — viewLevel), не больше одной при k
  const view = viewLevel(g).g;
  const lab = layoutLabels(view, { fs, scale: LABEL_PX / fs, outdoorNames: OUTDOOR_NAME });
  const outRect = new Map((view.outdoor ?? []).map((od, i) => [outdoorId(i), bbox(od.poly)]));
  type B = { el: number; id: string; box: Rect; show: number; mark: boolean; origin?: [number, number]; host?: string };
  const shift = (r: Rect, d: readonly [number, number]): Rect => ({ x0: r.x0 + d[0], x1: r.x1 + d[0], y0: r.y0 + d[1], y1: r.y1 + d[1] });
  const all: B[] = [
    ...lab.labels.flatMap((x, el) => {
      const b = { el, id: x.room, box: x.box, show: x.show, mark: false, origin: x.origin };
      return x.free
        ? [b, { ...b, box: shift(x.box, x.free), origin: [x.origin[0] + x.free[0], x.origin[1] + x.free[1]] as [number, number] }]
        : [b];
    }),
    ...lab.markers.map((x, i) => ({
      el: lab.labels.length + i,
      id: x.room,
      box: x.box,
      show: x.show,
      mark: true,
      ...(x.host ? { host: x.host } : {}),
    })),
  ];
  const at = (b: B, k: number) => scaleBox(b.box, k, b.origin);
  PLAN_K.forEach((k, bit) => {
    const boxes = all.filter((b) => b.show & (1 << bit));
    for (const r of g.rooms) {
      // у подписи с местом без мебели — два блока одного элемента
      const n = new Set(boxes.filter((b) => b.id === r.id).map((b) => b.el)).size;
      // без подписи — только если не влез и круг номера с полем (labels.ts: MARK_PX + 2·MARK_GAP_PX = 18 + 2 × 1 px при k)
      const bare = lab.bare.some((x) => x.room === r.id && x.show & (1 << bit));
      const side = Math.min(rectW(largestRect(r.poly)), rectH(largestRect(r.poly)));
      if (bare && side >= ((MARK_PX + 2 * MARK_GAP_PX) * k) / (LABEL_PX / fs))
        e.push(`${lv}/${r.id}: без подписи при k = ${k}, хотя номер влезает`);
      if (r.type !== 'stair' && n !== (bare ? 0 : 1)) e.push(`${lv}/${r.id}: видимых подписей ${n} при k = ${k}`);
    }
    for (const [oid] of outRect)
      if (boxes.filter((b) => b.id === oid).length > 1) e.push(`${lv}/${oid}: подписей наружного больше одной при k = ${k}`);
    for (const b of boxes) {
      const room = g.rooms.find((r) => r.id === (b.host ?? b.id));
      const out = outRect.get(b.id);
      const box = at(b, k);
      if (room && !rectInside(box, largestRect(room.poly), 1)) e.push(`${lv}/${b.id}: подпись выходит за помещение при k = ${k}`);
      if (out && !rectInside(box, out, 1)) e.push(`${lv}/${b.id}: подпись выходит за наружное при k = ${k}`);
      if (!b.mark && swings.some((z) => rectsOverlap(inflate(z, -1), box)))
        e.push(`${lv}/${b.id}: подпись в открывании двери при k = ${k}`);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i] as B;
        const q = boxes[j] as B;
        // два положения одной подписи (с мебелью и без) видны по очереди
        if (p.el === q.el) continue;
        if (rectsOverlap(at(p, k), at(q, k))) e.push(`${lv}: подписи ${p.id} и ${q.id} пересекаются при k = ${k}`);
      }
  });
  return e;
}
