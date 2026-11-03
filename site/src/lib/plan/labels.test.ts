// Подписи по --plan-k (30 §30.14.1, D110 п. 4, ревью фундамента P2-15/P2-16): у помещения при каждом k ровно один
// видимый элемент, диапазоны подряд, блок с подложкой — внутри помещения и вне квадратов открывания дверей; строка
// вместо двух строк — где влезает; номер уменьшается в тесном помещении; роза — игла с «С» над остриём.
import { describe, expect, it } from 'vitest';
import type { PlanFile, PlanGeometry } from '../../types/catalog.ts';
import { largestRect, rectH, rectInside, rectsOverlap, rectW } from './geometry.ts';
import { planIds, readPlan } from './files.ts';
import { layoutLabels, markerMin, PAD_PX, scaleBox, showClass } from './labels.ts';
import { inlineLabels, renderPlan, roseBox, ROSE } from './render.ts';
import { inlineFs, LABEL_PX, PLAN_K } from './scale.ts';
import { swingRects } from './walls.ts';

const plan = (id: string) => readPlan(id) as PlanFile;
const levels = planIds().flatMap((id) => plan(id).levels.map((g) => [id, g.level] as const));

describe.each(levels)('подписи %s, уровень %i', (id, level) => {
  const f = plan(id);
  const g = f.levels.find((x) => x.level === level) as PlanGeometry;
  const lab = inlineLabels(f, level);
  const scale = LABEL_PX / inlineFs(g);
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
        const room = g.rooms.find((r) => r.id === l.room) as PlanGeometry['rooms'][number];
        expect(rectInside(box, largestRect(room.poly), 1), `${l.room} k=${k}`).toBe(true);
        expect(swings.some((z) => rectsOverlap(z, box))).toBe(false);
      });
  });
  it('номер — круг 14–20 px; меньше 20 — только в тесном помещении', () => {
    for (const m of lab.markers) {
      const px = 2 * m.r * scale;
      expect(px).toBeLessThanOrEqual(20 + 1e-6);
      expect(px).toBeGreaterThanOrEqual(markerMin(m.n) - 1e-6);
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
  it('две строки при k = 1, одна строка при 0,45, если влезает (D110 п. 4)', () => {
    const lab = layoutLabels(room(3000, 3000), { fs, scale });
    const one = lab.labels.find((l) => l.lines.length === 1);
    const two = lab.labels.find((l) => l.lines.length === 2);
    expect(two?.show).toBe(1);
    expect(one && one.show & 4).toBeTruthy();
    expect(lab.markers).toEqual([]);
  });
  it('подпись обходит квадрат открывания двери, не влезает — номер', () => {
    const g = room(3000, 3000);
    const lab = layoutLabels(g, { fs, scale });
    const sw = swingRects(g)[0];
    for (const l of lab.labels) expect(rectsOverlap(scaleBox(l.box, 1, l.origin), sw as never)).toBe(false);
    const tiny = layoutLabels(room(1300, 1300), { fs, scale });
    expect(tiny.labels.filter((l) => l.show & 1)).toEqual([]);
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
