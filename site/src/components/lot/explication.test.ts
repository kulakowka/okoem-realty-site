import { describe, expect, it } from 'vitest';
import { plansOf } from '../../lib/catalog/indexes.ts';
import { hasPlan, planFile, planMarkers } from '../../lib/plan/index.ts';
import { PROJECT_IDS } from '../../types/catalog.ts';
import { explicationOf, markerLegend } from './explication.ts';

const all = PROJECT_IDS.flatMap((z) => plansOf(z));

describe('экспликация T07 (D90, D110)', () => {
  it('есть ровно у планировок с точной геометрией', () => {
    for (const p of all) expect(explicationOf(p) !== null, p.id).toBe(hasPlan(p.layoutId) && p.explication !== null);
  });

  it('видимые строки (комнаты + засчитанное наружное part) = номинал ± 0,05 (геометрия T07; точно — у лота T08)', () => {
    const cents = (n: number) => Math.round(n * 100);
    for (const p of all) {
      const e = explicationOf(p);
      if (!e) continue;
      const rows = [...e.levels.flatMap((l) => l.rows), ...e.outdoor.map((o) => ({ area: o.part }))];
      expect(Math.abs(rows.reduce((s, r) => s + cents(r.area), 0) - cents(e.total)), p.id).toBeLessThanOrEqual(5);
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
