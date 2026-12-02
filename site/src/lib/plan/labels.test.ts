// Подписи по --plan-k (30 §30.14.1, D110 п. 4, ревью фундамента P2-15/P2-16, plans r2 P1-1): у помещения при каждом k
// ровно один видимый элемент — подпись или номер (bare пуст), диапазоны подряд, блок с подложкой — внутри помещения и
// вне квадратов открывания дверей, и на месте без мебели; строка вместо двух строк — где влезает; номер — круг 18 в
// помещении, на выноске, круг 14, круг над дверью, без круга — последним (ревью plans r3); роза — игла с «С» над остриём.
import { describe, expect, it } from 'vitest';
import type { PlanFile, PlanGeometry } from '../../types/catalog.ts';
import { bbox, inflate, largestRect, pointInPoly, rectH, rectInside, rectsOverlap, rectW, type XY } from './geometry.ts';
import { measure } from './fonts.ts';
import { symbolRect } from './symbols.ts';
import { planIds, readPlan } from './files.ts';
import {
  layoutLabels,
  LEAD_MAX_PX,
  MARK_GAP_PX,
  MARK_MIN_PX,
  MARK_PX,
  outdoorId,
  PAD_PX,
  RANGE,
  scaleBox,
  segDist,
  segHits,
  segsCross,
  showClass,
} from './labels.ts';
import { inlineFs, inlineLabels, mirrorGeometry, renderPlan, roseBox, ROSE } from './render.ts';
import { BOX, LABEL_PX, PLAN_K, PLAN_K_FROM, viewLevel } from './scale.ts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { swingRects, wallLoops } from './walls.ts';

const plan = (id: string) => readPlan(id) as PlanFile;
const levels = planIds().flatMap((id) => plan(id).levels.map((g) => [id, g.level] as const));

describe.each(levels)('подписи %s, уровень %i', (id, level) => {
  const f = plan(id);
  const g = viewLevel(f.levels.find((x) => x.level === level) as PlanGeometry).g;
  const lab = inlineLabels(f, level);
  const scale = LABEL_PX / inlineFs(f.levels);
  it('диапазоны видимости подряд, у помещения при каждом k — один элемент или «без подписи»', () => {
    const els = [...lab.labels, ...lab.markers, ...lab.bare];
    for (const e of els) expect(() => showClass(e.show)).not.toThrow();
    for (const r of g.rooms.filter((x) => x.type !== 'stair'))
      PLAN_K.forEach((_, bit) => {
        expect(
          els.filter((e) => e.room === r.id && e.show & (1 << bit)),
          `${r.id} k#${bit}`,
        ).toHaveLength(1);
      });
  });
  it('строка и две строки: блок с подложкой внутри помещения и вне открывания дверей при своём k', () => {
    const swings = swingRects(g);
    for (const l of lab.labels)
      PLAN_K.forEach((k, bit) => {
        if (!(l.show & (1 << bit))) return;
        const box = scaleBox(l.box, k, l.origin);
        const room = g.rooms.find((r) => r.id === l.room);
        const out = (g.outdoor ?? []).find((_, i) => outdoorId(i) === l.room);
        const area = room ? largestRect(room.poly) : bbox((out as NonNullable<typeof out>).poly);
        expect(rectInside(box, area, 1), `${l.room} k=${k}`).toBe(true);
        expect(swings.some((z) => rectsOverlap(z, box))).toBe(false);
      });
  });
  it('у каждого помещения (кроме лестницы) при каждом k — подпись или номер: bare пуст (ревью plans r2 P1-1)', () => {
    expect(lab.bare).toEqual([]);
    for (const r of g.rooms.filter((x) => x.type !== 'stair'))
      PLAN_K.forEach((_, bit) => {
        const seen = [...lab.labels, ...lab.markers].some((e) => e.room === r.id && e.show & (1 << bit));
        expect(seen, `${r.id} k#${bit}`).toBe(true);
      });
  });
  it('номер помещения один на все k (круг, без круга, выноска) — как в экспликации', () => {
    const byRoom = new Map<string, Set<number>>();
    for (const m of lab.markers) byRoom.set(m.room, (byRoom.get(m.room) ?? new Set()).add(m.n));
    for (const [room, ns] of byRoom) expect(ns.size, room).toBe(1);
    const ns = [...byRoom.values()].map((x) => [...x][0] as number).sort((a, z) => a - z);
    expect(ns).toEqual(ns.map((_, i) => i + 1));
  });
  it('номер нужен хоть при одном k — он при всех, название — только в экспликации (ревью сайта r1 desktop P2-19)', () => {
    const numbered = new Set(lab.markers.map((m) => m.room));
    for (const room of numbered) {
      const shown = lab.markers.filter((m) => m.room === room).reduce((a, m) => a | m.show, 0);
      const named = lab.labels.filter((l) => l.room === room).reduce((a, l) => a | l.show, 0);
      // подпись остаётся, только если круг на её ступенях не встал (её нет ни у одного плана)
      expect(named, room).toBe(0);
      expect(shown, room).toBe((1 << PLAN_K.length) - 1);
    }
  });
  it('выноска: круг в другом помещении (не лестница), вне дверей; точка линии — в своём', () => {
    const swings = swingRects(g);
    for (const m of lab.markers.filter((x) => x.lead)) {
      const host = g.rooms.find((r) => r.id === m.host);
      expect(host && host.id !== m.room && host.type !== 'stair', m.room).toBe(true);
      const own = largestRect((g.rooms.find((r) => r.id === m.room) as PlanGeometry['rooms'][number]).poly);
      const [x, y] = m.lead as [number, number];
      expect(x >= own.x0 && x <= own.x1 && y >= own.y0 && y <= own.y1).toBe(true);
      PLAN_K.forEach((k, bit) => {
        if (!(m.show & (1 << bit))) return;
        const box = scaleBox(m.box, k);
        expect(rectInside(box, largestRect((host as PlanGeometry['rooms'][number]).poly), 1)).toBe(true);
        expect(swings.some((z) => rectsOverlap(z, box))).toBe(false);
      });
    }
  });
  it('место без мебели (free): блок внутри помещения и вне дверей при своих k', () => {
    const swings = swingRects(g);
    for (const l of lab.labels.filter((x) => x.free))
      PLAN_K.forEach((k, bit) => {
        if (!(l.show & (1 << bit))) return;
        const [dx, dy] = l.free as [number, number];
        const b = scaleBox(l.box, k, l.origin);
        const box = { x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy };
        const room = g.rooms.find((r) => r.id === l.room) as PlanGeometry['rooms'][number];
        expect(rectInside(box, largestRect(room.poly), 1), `${l.room} k=${k}`).toBe(true);
        expect(swings.some((z) => rectsOverlap(z, box))).toBe(false);
      });
  });
  it('номер — круг 18 px или 14 px (малый — номерам, что в нём помещаются), с полем 1 px внутри помещения при каждом k', () => {
    for (const m of lab.markers.filter((x) => !x.plain)) {
      expect([MARK_PX, MARK_MIN_PX].map((v) => v.toFixed(3))).toContain((2 * m.r * scale).toFixed(3));
      if (2 * m.r * scale < MARK_PX)
        expect(measure(String(m.n), inlineFs(f.levels), 600).w * scale + 4, `№ ${m.n}`).toBeLessThanOrEqual(MARK_MIN_PX);
      const host = g.rooms.find((r) => r.id === (m.host ?? m.room)) as PlanGeometry['rooms'][number];
      const a = largestRect(host.poly);
      PLAN_K.forEach((k, bit) => {
        if (!(m.show & (1 << bit))) return;
        const rr = (m.r + (m.lead ? 0 : MARK_GAP_PX / scale)) * k - 1e-6;
        expect(m.x - rr >= a.x0 && m.x + rr <= a.x1 && m.y - rr >= a.y0 && m.y + rr <= a.y1, `${m.room} № ${m.n} k=${k}`).toBe(true);
      });
    }
  });
});

// номера без круга — второй язык рядом с кругами (ревью plans r3 P2-1, P2-6): круг 14 в своём помещении, на выноске,
// затем круг над дверью; без круга — последним. Доля по всем планировкам, уровням и зеркалам
describe('номера без круга (ревью plans r3)', () => {
  const share = PLAN_K.map(() => ({ all: 0, plain: 0 }));
  for (const [id, level] of levels)
    for (const m of [false, true])
      for (const mk of inlineLabels(plan(id), level, m).markers)
        PLAN_K.forEach((_, i) => {
          if (!(mk.show & (1 << i))) return;
          (share[i] as { all: number }).all++;
          if (mk.plain) (share[i] as { plain: number }).plain++;
        });
  const pct = (i: number) => (100 * (share[i] as { plain: number }).plain) / (share[i] as { all: number }).all;
  it('бокс 328 (k 1) — ≤ 2 %, бокс 288 (k 1,16) — ≤ 5 %, от 380 px — нет', () => {
    expect(pct(PLAN_K.indexOf(1))).toBeLessThanOrEqual(2);
    expect(pct(PLAN_K.indexOf(1.16))).toBeLessThanOrEqual(5);
    PLAN_K.forEach((k, i) => {
      if (k < 1) expect(pct(i), `k ${k}`).toBe(0);
    });
  });
});

// подписи на крупной мебели (ревью plans r3 P2-5): в боксах ≥ 600 (k < 0,55) подпись не лежит на кровати, диване,
// столе, кресле, острове, ванне, если тот же блок встаёт в помещении мимо них и мимо дверей (сетка — как bestSpot)
describe.each(levels)('подписи %s/%i при k < 0,55 — мимо крупной мебели', (id, level) => {
  const f = plan(id);
  const g = viewLevel(f.levels.find((x) => x.level === level) as PlanGeometry).g;
  const lab = inlineLabels(f, level);
  const BIG = /^(bed|sofa|armchair|table|island|desk|bath$)/;
  const big = g.furniture.filter((x) => BIG.test(x.sym)).map((x) => inflate(symbolRect(x), 40));
  const swings = swingRects(g);
  it('на мебели — только если места нет', () => {
    PLAN_K.forEach((k, i) => {
      if (k >= 0.55) return;
      for (const l of lab.labels.filter((x) => x.show & (1 << i) && !x.room.startsWith('out-'))) {
        const b = scaleBox(l.box, k, l.origin);
        if (!big.some((r) => rectsOverlap(r, b))) continue;
        const a = largestRect((g.rooms.find((r) => r.id === l.room) as PlanGeometry['rooms'][number]).poly);
        const [w, h] = [rectW(b), rectH(b)];
        const [fx, fy] = [Math.max(0, rectW(a) - w) / 2, Math.max(0, rectH(a) - h) / 2];
        const [cx, cy] = [(a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2];
        for (let x = -12; x <= 12; x++)
          for (let y = -12; y <= 12; y++) {
            const at = [cx + (fx * x) / 12, cy + (fy * y) / 12] as const;
            const box = { x0: at[0] - w / 2, x1: at[0] + w / 2, y0: at[1] - h / 2, y1: at[1] + h / 2 };
            expect(
              [...big, ...swings].some((r) => rectsOverlap(r, box)),
              `«${l.text}» k ${k}: свободно в ${at}`,
            ).toBe(true);
          }
      }
    });
  });
});

// выноски номеров (ревью plans r2 P1 от 10.11 — design и spec): у всех планировок, уровней, зеркал и ступеней --plan-k
// линия короткая (≤ 40 px на экране у верхней границы ступени), идёт из помещения-хозяина через одну стену в своё и не
// задевает чужие круги, номера, подписи и выноски; в SVG выноски — до подписей (подложка подписи выше линии)
const variants = levels.flatMap(([id, level]) => [false, true].map((m) => [id, level, m] as const));
describe.each(variants)('выноски %s, уровень %i, зеркало %s', (id, level, mirrored) => {
  const f = plan(id);
  const g = mirrorGeometry(viewLevel(f.levels.find((x) => x.level === level) as PlanGeometry).g, mirrored);
  const lab = inlineLabels(f, level, mirrored);
  const scale = LABEL_PX / inlineFs(f.levels);
  const loops = wallLoops(g);
  const inWall = (p: XY) => loops.reduce((s, l) => (pointInPoly(p, l) ? !s : s), false);
  const roomAt = (p: XY) => g.rooms.find((r) => pointInPoly(p, r.poly))?.id ?? null;
  const leads = lab.markers.filter((m) => m.lead);
  /** px подписи → px экрана у верхней границы ступени i (план вписан по ширине контейнера, BOX — k = 1) */
  const screen = (i: number) => (PLAN_K[i] * ((PLAN_K_FROM[i + 1] ?? 724) - 1)) / (BOX.w - 2 * BOX.pad);
  it('длина ≤ LEAD_MAX_PX px подписи и ≤ 40 px на экране', () => {
    for (const m of leads)
      PLAN_K.forEach((k, i) => {
        if (!(m.show & (1 << i))) return;
        const len = (Math.hypot(m.x - (m.lead as XY)[0], m.y - (m.lead as XY)[1]) * scale) / k;
        expect(len, `№${m.n} k=${k}`).toBeLessThanOrEqual(LEAD_MAX_PX + 1e-6);
        expect(len * screen(i), `№${m.n} k=${k}`).toBeLessThanOrEqual(40);
      });
  });
  it('путь: хозяин → не больше одной стены → своё помещение', () => {
    for (const m of leads) {
      const [a, b]: [XY, XY] = [[m.x, m.y], m.lead as XY];
      const seq: string[] = [];
      let walls = 0;
      let wall = false;
      for (let i = 0; i <= 400; i++) {
        const q: XY = [a[0] + ((b[0] - a[0]) * i) / 400, a[1] + ((b[1] - a[1]) * i) / 400];
        const r = roomAt(q) ?? '·';
        if (seq.at(-1) !== r) seq.push(r);
        const w = inWall(q);
        if (w && !wall) walls++;
        wall = w;
      }
      expect(
        seq.filter((x) => x !== '·'),
        `№${m.n}`,
      ).toEqual([m.host, m.room]);
      expect(walls, `№${m.n}`).toBeLessThanOrEqual(1);
    }
  });
  it('линия не задевает чужие круги, номера, подписи и выноски при своих k', () => {
    for (const m of leads)
      PLAN_K.forEach((k, i) => {
        const bit = 1 << i;
        if (!(m.show & bit)) return;
        const [a, b]: [XY, XY] = [[m.x, m.y], m.lead as XY];
        for (const y of lab.markers.filter((x) => x !== m && x.show & bit)) {
          if (!y.plain) expect(segDist([y.x, y.y], a, b), `№${m.n} через круг №${y.n} k=${k}`).toBeGreaterThanOrEqual(y.r * k);
          else expect(segHits(a, b, scaleBox(y.box, k)), `№${m.n} через номер ${y.n} k=${k}`).toBe(false);
          if (y.lead) expect(segsCross(a, b, [y.x, y.y], y.lead), `№${m.n} × №${y.n} k=${k}`).toBe(false);
        }
        for (const l of lab.labels.filter((x) => x.show & bit)) {
          const box = scaleBox(l.box, k, l.origin);
          expect(segHits(a, b, box), `№${m.n} через «${l.text}» k=${k}`).toBe(false);
          if (l.free) {
            const [dx, dy] = l.free;
            expect(segHits(a, b, { x0: box.x0 + dx, x1: box.x1 + dx, y0: box.y0 + dy, y1: box.y1 + dy })).toBe(false);
          }
        }
      });
  });
  it('в SVG выноски — до подписей и кругов', () => {
    const svg = renderPlan(f, { mode: 'inline', level, mirrored });
    const lead = svg.indexOf('class="plan-lead');
    if (lead < 0) return expect(leads).toEqual([]);
    for (const cls of ['class="plan-label', 'class="plan-mark', 'class="plan-num']) {
      const at = svg.indexOf(cls);
      if (at >= 0) expect(lead, cls).toBeLessThan(at);
    }
  });
});

describe('подписи: правила вариантов', () => {
  // помещение 2 600 × 3 000 с дверью в середине нижней стены — «Кухня-гостиная» при k = 1 только в две строки
  const room = (w: number, h: number): PlanGeometry => ({
    level: 1,
    outline: [
      [0, 0],
      [w + 500, 0],
      [w + 500, h + 500],
      [0, h + 500],
    ],
    rooms: [
      {
        id: 'kg',
        type: 'kitchenLiving',
        name: 'Кухня-гостиная',
        poly: [
          [250, 250],
          [w + 250, 250],
          [w + 250, h + 250],
          [250, h + 250],
        ],
        area: (w * h) / 1e6,
      },
    ],
    openings: [{ type: 'entry', at: [(w + 500) / 2, h + 375], axis: 'h', w: 900, into: 'kg' }],
    furniture: [],
  });
  const scale = 0.03; // px на мм: «Кухня-гостиная» 12 px ≈ 3 000 мм
  const fs = LABEL_PX / scale;
  const bitOf = (k: number) => 1 << PLAN_K.indexOf(k as never);
  it('две строки при k = 1, одна строка при 0,45, если влезает (D110 п. 4)', () => {
    const lab = layoutLabels(room(3000, 3000), { fs, scale });
    const one = lab.labels.find((l) => l.lines.length === 1);
    const two = lab.labels.find((l) => l.lines.length === 2);
    expect(two && two.show & bitOf(1)).toBeTruthy();
    expect(two && two.show & bitOf(0.62)).toBeFalsy();
    expect(one && one.show & bitOf(0.45)).toBeTruthy();
    expect(lab.markers).toEqual([]);
  });
  it('подпись обходит квадрат открывания двери, не влезает — номер', () => {
    const g = room(3000, 3000);
    const lab = layoutLabels(g, { fs, scale });
    const sw = swingRects(g)[0];
    for (const l of lab.labels) expect(rectsOverlap(scaleBox(l.box, 1, l.origin), sw as never)).toBe(false);
    const tiny = layoutLabels(room(1300, 1300), { fs, scale });
    expect(tiny.labels.filter((l) => l.show & bitOf(1))).toEqual([]);
    expect(tiny.markers[0]?.show).toBeDefined();
  });
  it('поле 2 px вмещает подложку', () => {
    expect(PAD_PX).toBe(2);
    const lab = layoutLabels(room(3000, 3000), { fs, scale });
    const l = lab.labels[0];
    expect(l && rectW(l.box) * scale).toBeGreaterThan(2 * PAD_PX);
    expect(l && rectH(l.box) * scale).toBeGreaterThan(2 * PAD_PX);
  });
});

describe('диапазоны видимости (ревью plans r1 P2-3)', () => {
  it('классы plan-v-* по битам подряд: x · n · p · m · l · w', () => {
    expect(RANGE).toHaveLength(PLAN_K.length);
    expect(showClass(1)).toBe('plan-v-x');
    expect(showClass(6)).toBe('plan-v-np');
    expect(showClass(14)).toBe('plan-v-npm');
    expect(showClass(24)).toBe('plan-v-ml');
    expect(showClass(48)).toBe('plan-v-lw');
    expect(showClass(63)).toBe('');
    expect(() => showClass(5)).toThrow();
  });
  it('plan.css: --plan-k по порогам PLAN_K_FROM; в каждой ступени класс виден ⇔ в его буквах она есть', () => {
    const css = readFileSync(fileURLToPath(new URL('../../styles/plans/critical/plan.css', import.meta.url)), 'utf8');
    const all = [...RANGE].flatMap((_, a) => [...RANGE].slice(a).map((__, j) => RANGE.slice(a, a + j + 1))).filter((c) => c !== RANGE);
    const listed = (block: string, display: string) =>
      new Set(
        [...block.matchAll(/:is\(([^)]+)\) \{\s*display: (\w+);/g)]
          .filter((m) => m[2] === display)
          .flatMap((m) => (m[1] as string).split(',').map((x) => x.trim().replace('.plan-v-', ''))),
      );
    const base = css.split('@container plan (min-width:')[0] as string;
    for (const c of all) expect(listed(base, 'none').has(c), `база ${c}`).toBe(!c.includes('x'));
    PLAN_K_FROM.slice(1).forEach((from, i) => {
      const block = css.split(`@container plan (min-width: ${from}px) {`)[1]?.split('\n  }\n')[0] ?? '';
      expect(block, `${from}`).toContain(`--plan-k: ${PLAN_K[i + 1]};`);
      const letter = RANGE[i + 1] as string;
      for (const c of all) {
        expect(listed(block, 'inline').has(c) || (c.includes(letter) && !listed(base, 'none').has(c)), `${from} ${c} виден`).toBe(
          c.includes(letter),
        );
        expect(listed(block, 'none').has(c), `${from} ${c} скрыт`).toBe(!c.includes(letter));
      }
    });
    expect(css).toContain(`--plan-k: ${PLAN_K[0]};`);
  });
});

describe('роза (ревью P2-16)', () => {
  it('игла 24 px: северная половина залита, южная — контуром, «С» над остриём без поворота', () => {
    const svg = renderPlan(plan('L03'), { mode: 'inline', north: 90 });
    const g = svg.match(/<g class="plan-rose">(.*?)<\/g>/)?.[1] ?? '';
    expect(g.match(/<path/g)).toHaveLength(2);
    expect(g).toContain('class="plan-rose-s"');
    expect(g).toMatch(/<text[^>]*>С<\/text>/);
    expect(g.match(/<text[^>]*>/)?.[0]).not.toContain('transform');
    expect(2 * ROSE.half).toBe(24);
  });
  it('габарит розы: «С» по направлению севера', () => {
    const up = roseBox(0);
    const east = roseBox(90);
    expect(-up.y0).toBeGreaterThan(ROSE.half + ROSE.gap);
    expect(east.x1).toBeGreaterThan(ROSE.half + ROSE.gap);
    expect(-east.y0).toBeLessThan(ROSE.half);
  });
});
