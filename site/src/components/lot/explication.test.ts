import { describe, expect, it } from 'vitest';
import { plansOf } from '../../lib/catalog/indexes.ts';
import { hasPlan, planFile, planMarkers } from '../../lib/plan/index.ts';
import { PROJECT_IDS } from '../../types/catalog.ts';
import { lotPage } from './lot-page.ts';
import { published } from '../../lib/published.ts';
import { explText, explicationOf, markerLegend, type Explication } from './explication.ts';

const all = PROJECT_IDS.flatMap((z) => plansOf(z));

describe('экспликация T07 (D90, D110)', () => {
  it('есть ровно у планировок с точной геометрией', () => {
    for (const p of all) expect(explicationOf(p) !== null, p.id).toBe(hasPlan(p.layoutId) && p.explication !== null);
  });

  it('строки модели (комнаты + засчитанное наружное part) = номинал точно (data r1: PlanView.explication)', () => {
    const cents = (n: number) => Math.round(n * 100);
    for (const p of all) {
      const e = explicationOf(p);
      if (!e) continue;
      const rows = [...e.levels.flatMap((l) => l.rows), ...e.outdoor.map((o) => ({ area: o.part }))];
      expect(Math.abs(rows.reduce((s, r) => s + cents(r.area), 0) - cents(e.total)), p.id).toBe(0);
    }
  });

  it('номера в кружках — по уровням, без повторов и с 1', () => {
    for (const p of all) {
      const e = explicationOf(p);
      if (!e) continue;
      for (const l of e.levels) {
        const ns = l.rows.flatMap((r) => (r.n ? [r.n] : []));
        expect(ns, p.id).toEqual(ns.map((_, i) => i + 1).sort((a, b) => a - b));
      }
    }
  });

  it('таунхаус — по уровням, у L03 — лоджия с коэффициентом', () => {
    const th = all.find((p) => p.layoutId === 'T01');
    expect(th && explicationOf(th)?.levels.map((l) => l.level)).toEqual([1, 2]);
    const l03 = all.find((p) => p.layoutId === 'L03');
    expect(l03 && explicationOf(l03)?.outdoor).toEqual([
      { type: 'loggia', area: expect.any(Number), k: 0.5, part: expect.any(Number), name: 'Лоджия' },
    ]);
  });
});

// Σ видимых строк = видимый итог — по тексту, который выводит LotExpl (ревью lot r1 P1-1: модель сходилась, экран — нет)
const shown = (t: string) => {
  expect(t, t).toMatch(/^\d{1,3}(?:,\d{1,2})?\u00A0м²$/);
  return Math.round(Number(t.replace(/\u00A0м²$/, '').replace(',', '.')) * 100);
};
const checkText = (e: Explication, id: string) => {
  const t = explText(e);
  const rows = t.levels.flatMap((l) => l.rows.map((r) => shown(r.area)));
  const out = t.outdoor.map((o) => shown(o.area));
  expect(
    [...rows, ...out].reduce((s, x) => s + x, 0),
    id,
  ).toBe(shown(t.total));
  for (const l of t.levels)
    expect(
      l.rows.reduce((s, r) => s + shown(r.area), 0),
      `${id} ${l.level}`,
    ).toBe(shown(l.sum));
};

describe('экспликация на экране (D90 п. 2, SPEC §6.6)', () => {
  it('T07: видимые строки = видимый итог у всех планировок с экспликацией', () => {
    let n = 0;
    for (const p of all) {
      const e = explicationOf(p);
      if (e) (checkText(e, p.id), n++);
    }
    expect(n).toBeGreaterThan(40);
  });

  it('T08, T08t: видимые строки = видимый итог (= площадь лота) на всех 670 страницах', () => {
    const pages = published().filter((p) => p.t === 'T08' || p.t === 'T08t');
    expect(pages).toHaveLength(670);
    for (const p of pages) {
      const m = lotPage(String(p.ctx.lot), { hasFrame: () => false });
      if (m.expl) checkText(m.expl, m.lot.id);
    }
  }, 120_000);

  it('сотые без нулей справа: «21,84 м²», «13,8 м²», «72 м²»', () => {
    const e: Explication = {
      levels: [
        {
          level: 1,
          rows: [
            { name: 'Кухня', area: 21.84 },
            { name: 'Спальня', area: 13.8 },
            { name: 'Санузел', area: 36.36 },
          ],
        },
      ],
      outdoor: [{ type: 'loggia', area: 4.03, k: 0.5, part: 2.02, name: 'Лоджия' }],
      total: 74.02,
    };
    const t = explText(e);
    expect(t.levels[0]?.rows.map((r) => r.area)).toEqual(['21,84\u00A0м²', '13,8\u00A0м²', '36,36\u00A0м²']);
    expect(t.outdoor[0]).toEqual({ name: 'Лоджия', note: '4,03\u00A0м² · коэфф.\u00A00,5', area: '2,02\u00A0м²' });
    expect(t.total).toBe('74,02\u00A0м²');
  });
});

describe('расшифровка номеров черновика (D110)', () => {
  it('каждый номер в кружке на плане расшифрован', () => {
    for (const p of all) {
      const legend = markerLegend(p);
      for (const g of planFile(p.layoutId).levels) {
        const want = [...planMarkers(p.layoutId, g.level).values()].sort((a, b) => a - b);
        const got = legend.find((l) => l.level === g.level)?.rows.map((r) => r.n) ?? [];
        expect(got, `${p.id} ${g.level}`).toEqual(want);
      }
    }
  });
});
