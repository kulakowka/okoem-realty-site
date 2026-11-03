// plan.test.ts (SPEC §6.6, 10 §10.7): каждый файл src/data/plans/{id}.json — площади, сумма, [plan-target],
// помещения, проёмы, окна, мебель, подписи; эталон L03 — как в 10 §10.7; derived.json и черновики — в синхроне.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../../data/catalog.config.ts';
import type { PlanFile, PlanGeometry } from '../../types/catalog.ts';
import { checkPlan, dev, planAreas } from './check.ts';
import { deriveAll, serializeDerived } from './derive.ts';
import { DERIVED_FILE, overrideIds, planIds, readOverride, readPlan } from './files.ts';
import { scaffold } from './scaffold.ts';
import { serializePlan } from './serialize.ts';

const ids = planIds();
const plan = (id: string) => readPlan(id) as PlanFile;
const clone = (f: PlanFile): PlanFile => structuredClone(f);
const level1 = (f: PlanFile) => f.levels[0] as PlanGeometry;

describe('plans: состав (D75, D110)', () => {
  it('фаза 0 (L03 + 5 архетипов) и эталоны lot первыми в фазе 1 (D111): L13, L27, L31, T02', () => {
    expect(ids).toEqual(expect.arrayContaining(['L01', 'L03', 'L04', 'L05', 'L23', 'T01', 'L13', 'L27', 'L31', 'T02']));
    expect(ids.every((id) => id in LAYOUTS)).toBe(true);
  });
  it('у каждой точной геометрии, кроме эталона L03, есть оверрайд (воспроизводимость scaffold --check)', () => {
    expect(ids.filter((id) => id !== 'L03' && !overrideIds().includes(id))).toEqual([]);
  });
});

describe.each(ids)('%s', (id) => {
  const f = plan(id);
  const l = LAYOUTS[id];
  it('есть в LAYOUTS, уровней столько же', () => {
    expect(l).toBeDefined();
    expect(f.levels.map((g) => g.level)).toEqual(Array.from({ length: l?.levels ?? 0 }, (_, i) => i + 1));
  });
  it('все проверки §6.6 без замечаний', () => {
    expect(checkPlan(f, l as NonNullable<typeof l>)).toEqual([]);
  });
  it('[plan-target]: жилая и кухня в ± 3 % от цели 10 §10.6; целое площади не меняется', () => {
    const a = planAreas(f);
    const t = (l as NonNullable<typeof l>).target;
    expect(dev(a.living, t.living)).toBeLessThanOrEqual(0.03);
    if (t.kitchen !== null) expect(dev(a.kitchen ?? 0, t.kitchen)).toBeLessThanOrEqual(0.03);
    expect(Math.round(a.sum)).toBe(Math.round((l as NonNullable<typeof l>).areaNominal));
    // номинал не сдвигается: цены каталога не меняются (round1 суммы = номиналу)
    expect(Math.round(a.sum * 10) / 10).toBe((l as NonNullable<typeof l>).areaNominal);
  });
});

describe('фикстуры цен: Σ комнат + Σ наружного·k = areaNominal ± 0,01 (D75)', () => {
  it.each(['L03', 'L05', 'L13', 'L24', 'L30', 'L31', 'L37', 'L39', 'T04'].filter((id) => ids.includes(id)))('%s', (id) => {
    expect(Math.abs(planAreas(plan(id)).sum - (LAYOUTS[id]?.areaNominal ?? 0))).toBeLessThanOrEqual(0.01 + 1e-9);
  });
});

describe('эталон L03 — 10 §10.7', () => {
  const g = level1(plan('L03'));
  it('контур 8 700 × 5 800, Σ 43,795 → 43,8', () => {
    expect(g.outline).toEqual([
      [0, 0],
      [8700, 0],
      [8700, 5800],
      [0, 5800],
    ]);
    expect(planAreas(plan('L03')).sum).toBe(43.795);
  });
  it('помещения, проёмы и лоджия — побуквенно', () => {
    expect(g.rooms.map((r) => [r.id, r.type, r.name, r.area])).toEqual([
      ['kg', 'kitchenLiving', 'Кухня-гостиная', 16.8],
      ['br', 'bedroom', 'Спальня', 11.55],
      ['ba', 'bath', 'Санузел', 3.57],
      ['hl', 'hall', 'Прихожая', 6.12],
      ['st', 'storage', 'Кладовая', 1.7],
      ['wd', 'wardrobe', 'Гардеробная', 2.04],
    ]);
    expect(g.rooms[0]?.poly).toEqual([
      [250, 250],
      [5050, 250],
      [5050, 3750],
      [250, 3750],
    ]);
    expect(g.openings.map((o) => [o.type, ...o.at, o.axis, o.w, o.hinge ?? '', o.into ?? ''])).toEqual([
      ['entry', 4200, 5675, 'h', 900, '', 'hl'],
      ['doorway', 3300, 3800, 'h', 900, '', 'kg'],
      ['door', 5600, 3800, 'h', 700, 'start', 'br'],
      ['door', 7850, 3800, 'h', 700, 'end', 'wd'],
      ['door', 2400, 4700, 'v', 700, 'start', 'ba'],
      ['door', 6100, 4700, 'v', 600, 'start', 'st'],
      ['panoramic', 2650, 125, 'h', 3000, '', ''],
      ['balconyDoor', 5800, 125, 'h', 900, '', ''],
      ['window', 7500, 125, 'h', 1200, '', ''],
    ]);
    expect(g.outdoor).toEqual([
      {
        type: 'loggia',
        poly: [
          [5250, -1300],
          [8350, -1300],
          [8350, 0],
          [5250, 0],
        ],
        area: 4.03,
        k: 0.5,
      },
    ]);
  });
});

describe('derived.json и черновики', () => {
  it('derived.json = площадям геометрии (scripts/plans/derive.mjs)', () => {
    expect(readFileSync(DERIVED_FILE, 'utf8')).toBe(serializeDerived(deriveAll(ids.map(plan), LAYOUTS)));
  });
  it.each(overrideIds())('%s: файл = мастер + оверрайд (scaffold --check)', (id) => {
    const l = LAYOUTS[id];
    if (!l) throw new Error(id);
    expect(serializePlan(plan(id))).toBe(serializePlan(scaffold(l, readOverride(id)).file));
  });
});

describe('проверки ловят ошибки', () => {
  const L05 = plan('L05');
  const l = LAYOUTS.L05 as NonNullable<(typeof LAYOUTS)['L05']>;
  const mutate = (fn: (g: PlanGeometry) => void) => {
    const f = clone(L05);
    fn(level1(f));
    return checkPlan(f, l);
  };
  it('площадь помещения ≠ шнурованию', () => {
    expect(mutate((g) => void ((g.rooms[0] as PlanGeometry['rooms'][number]).area += 0.5)).join()).toMatch(/area .* ≠/);
  });
  it('пересечение помещений и плохой зазор', () => {
    const e = mutate((g) => {
      const r = g.rooms[1] as PlanGeometry['rooms'][number];
      r.poly = r.poly.map(([x, y]) => [x - 150, y]);
    });
    expect(e.join('\n')).toMatch(/пересекаются|зазор/);
  });
  it('окно не на стороне win и жилая без окна', () => {
    expect(mutate((g) => void g.openings.push({ type: 'window', at: [125, 2000], axis: 'v', w: 1200 })).join('\n')).toMatch(
      /окно на стороне L/,
    );
    expect(mutate((g) => void (g.openings = g.openings.filter((o) => !(o.type === 'window' && o.at[0] < 3500)))).join('\n')).toMatch(
      /br1: нет окна/,
    );
  });
  it('дверь не на стене и мебель вне помещений', () => {
    const e = mutate((g) => {
      g.openings.push({ type: 'door', at: [2000, 2000], axis: 'h', w: 800, into: 'br1' });
      g.furniture.push({ sym: 'bed2', x: 100, y: 100 });
    });
    expect(e.join('\n')).toMatch(/не по оси стены|не на стене|выходит за стену/);
    expect(e.join('\n')).toMatch(/мебель bed2 .* вне помещений/);
  });
  it('цель [plan-target] и сумма', () => {
    const e = mutate((g) => {
      const r = g.rooms.find((x) => x.id === 'kg') as PlanGeometry['rooms'][number];
      r.poly = [
        [3250, 250],
        [7450, 250],
        [7450, 3650],
        [3250, 3650],
      ];
      r.area = 14.28;
    });
    expect(e.join('\n')).toMatch(/кухня 14.28 вне 3 %/);
    expect(e.join('\n')).toMatch(/Σ .* ≠ 62 ± 0.01/);
  });
});
