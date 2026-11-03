// scaffold (D75): мастер по kLayout даёт черновик для каждой из 43 планировок — валидный PlanFile с программой
// помещений из LAYOUTS; подбор размеров держит сумму и цели; правила дверей и окон работают на эталоне L03.
import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../../data/catalog.config.ts';
import { PlanFile, type Layout } from '../../types/catalog.ts';
import { buildPlan, fitOutdoor, layoutTree, sharedWall } from './build.ts';
import { dev, planAreas } from './check.ts';
import { program, scaffold, solve, treeAreas } from './scaffold.ts';
import type { PlanSpec } from './spec.ts';

const all = Object.entries(LAYOUTS);

describe('черновики всех 43 планировок', () => {
  it.each(all)('%s: валидный PlanFile, уровни, программа помещений', (_id, l) => {
    const d = scaffold(l);
    expect(() => PlanFile.parse(d.file)).not.toThrow();
    expect(d.file.levels).toHaveLength(l.levels);
    const rooms = d.file.levels.flatMap((g) => g.rooms);
    const p = program(l);
    for (const w of [...p.living, ...(p.kitchen ? [p.kitchen] : [])])
      expect(
        rooms.some((r) => r.id === w.id),
        w.id,
      ).toBe(true);
  });
  it('подбор: Σ ± 0,5 м² — у 42 из 43, жилая ± 3 % — у 34 (остальные доводит оверрайд в фазе 1)', () => {
    const drafts = all.map(([, l]) => [l, planAreas(scaffold(l).file)] as const);
    expect(drafts.filter(([l, a]) => Math.abs(a.sum - l.areaNominal) <= 0.5).length).toBeGreaterThanOrEqual(42);
    expect(drafts.filter(([l, a]) => dev(a.living, l.target.living) <= 0.03).length).toBeGreaterThanOrEqual(34);
  });
});

describe('программа помещений (D21)', () => {
  const p = (id: string) => program(LAYOUTS[id] as Layout);
  it('евро — кухня-гостиная, студия — комната без кухни, ks — отдельная кухня и гостиная', () => {
    expect(p('L03').kitchen?.type).toBe('kitchenLiving');
    expect(p('L01').kitchen).toBeNull();
    expect(p('L01').living.map((w) => w.type)).toEqual(['studio']);
    expect(p('L21').kitchen?.type).toBe('kitchen');
    expect(p('L21').living.map((w) => w.type)).toEqual(['living', 'bedroom', 'bedroom', 'bedroom']);
  });
  it('мастер-спальня, кабинет, гардеробная, постирочная, гостевой санузел — по признакам', () => {
    expect(p('L09').living.map((w) => w.type)).toEqual(['master', 'bedroom', 'bedroom', 'study']);
    expect(p('L27').baths.map((w) => w.type)).toEqual(['bath', 'bath', 'wc']);
    expect(p('L26').extras.map((w) => w.type)).toEqual(['wardrobe', 'laundry', 'storage']);
    const t = (w: { target?: number }[]) => w.reduce((s, x) => s + (x.target ?? 0), 0);
    expect(t(p('L09').living)).toBeCloseTo(LAYOUTS.L09?.target.living ?? 0, 6);
  });
});

describe('дерево, проёмы, наружное', () => {
  const l03: PlanSpec = {
    layoutId: 'L03',
    outline: { w: 8700, d: 5800 },
    levels: [
      {
        tree: {
          dir: 'rows',
          items: [
            {
              dir: 'cols',
              size: 3500,
              items: [
                { id: 'kg', type: 'kitchenLiving', size: 4800 },
                { id: 'br', type: 'bedroom' },
              ],
            },
            {
              dir: 'cols',
              items: [
                { id: 'ba', type: 'bath', size: 2100 },
                { id: 'hl', type: 'hall' },
                { id: 'st', type: 'storage', size: 1000 },
                { id: 'wd', type: 'wardrobe', size: 1200 },
              ],
            },
          ],
        },
        entry: { room: 'hl', side: 'B', pos: 0.5 },
        outdoor: [{ side: 'T', host: 'br' }],
        furniture: [],
        dims: false,
      },
    ],
  };
  const L03 = LAYOUTS.L03 as Layout;
  it('дерево L03 даёт помещения эталона 10 §10.7', () => {
    const cells = layoutTree(l03.levels[0]?.tree as PlanSpec['levels'][number]['tree'], { x0: 250, y0: 250, x1: 8450, y1: 5550 });
    expect(cells.map((c) => [c.id, c.rect.x0, c.rect.y0, c.rect.x1, c.rect.y1])).toEqual([
      ['kg', 250, 250, 5050, 3750],
      ['br', 5150, 250, 8450, 3750],
      ['ba', 250, 3850, 2350, 5550],
      ['hl', 2450, 3850, 6050, 5550],
      ['st', 6150, 3850, 7150, 5550],
      ['wd', 7250, 3850, 8450, 5550],
    ]);
  });
  it('двери по правилу: всё доступно, гардеробная — из спальни; окна только на T; лоджия у спальни 4,03 м²', () => {
    const b = buildPlan(l03, L03);
    expect(b.issues).toEqual([]);
    const g = b.file.levels[0] as PlanFile['levels'][number];
    expect(g.openings.filter((o) => o.type === 'entry')).toEqual([{ type: 'entry', at: [4250, 5675], axis: 'h', w: 900, into: 'hl' }]);
    expect(g.openings.find((o) => o.into === 'wd')?.at[1]).toBe(3800);
    expect(g.openings.filter((o) => ['window', 'panoramic', 'balconyDoor'].includes(o.type)).every((o) => o.at[1] === 125)).toBe(true);
    expect(g.openings.some((o) => o.type === 'balconyDoor')).toBe(true);
    expect(g.outdoor?.[0]).toMatchObject({ type: 'loggia', area: 4.03, k: 0.5 });
  });
  it('общая перегородка и ширина наружного с глубиной, кратной 50', () => {
    expect(sharedWall({ x0: 250, y0: 250, x1: 5050, y1: 3750 }, { x0: 2450, y0: 3850, x1: 6050, y1: 5550 })).toEqual({
      axis: 'h',
      at: 3800,
      from: 2450,
      to: 5050,
      thick: 100,
    });
    expect(fitOutdoor(4.4, 3000)).toEqual({ w: 2750, d: 1600 });
    expect(fitOutdoor(30, 13000)).toEqual({ w: 12500, d: 2400 });
  });
  it('подбор размеров (полный перебор): точная сумма и цели на L05 из грубого старта', () => {
    const l = LAYOUTS.L05 as Layout;
    const s = solve(
      {
        layoutId: 'L05',
        outline: { w: 10500, d: 6400 },
        tune: ['W', 'D', 'F', { key: 'kg', min: 3700, max: 4300 }],
        levels: [
          {
            tree: {
              dir: 'rows',
              items: [
                {
                  id: 'F',
                  dir: 'cols',
                  size: 4200,
                  items: [
                    { id: 'br1', type: 'bedroom', size: 3000 },
                    { id: 'kg', type: 'kitchenLiving', size: 4000 },
                    { id: 'br2', type: 'bedroom' },
                  ],
                },
                {
                  dir: 'cols',
                  items: [
                    { id: 'ba1', type: 'bath', size: 1800 },
                    { id: 'hl', type: 'hall' },
                    { id: 'ba2', type: 'bath', size: 1800 },
                  ],
                },
              ],
            },
            outdoor: [{ side: 'T', host: 'kg' }],
          },
        ],
      },
      l,
    );
    const a = treeAreas(s, l);
    expect(a && Math.abs(a.sum - 62)).toBeLessThanOrEqual(0.01);
    expect(a && dev(a.living, 24.8)).toBeLessThanOrEqual(0.03);
    expect(a && dev(a.kitchen, 18.2)).toBeLessThanOrEqual(0.03);
  });
});
