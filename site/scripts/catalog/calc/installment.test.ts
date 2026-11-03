// Рассрочка на эталонной реализации (10 §10.18.6, D50, D104): график № 11, предельный срок по очередям на эпохе
// 2026-11-01; у built и presale рассрочки нет (installment: null в projects.yaml).
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../src/lib/legend.ts';
import { loadCatalog } from '../../../src/lib/catalog/load.ts';
import { INSTALLMENT, INSTALLMENT_MAX } from './etalons.ts';
import { addMonths, maxMonths, quarterStart, schedule } from './ref.ts';

const cat = loadCatalog(legendAt(ANCHOR));

describe('рассрочка', () => {
  it('№ 11: помесячно 17 × 972 222 + 972 226, поквартально 5 × 2 916 667 + 2 916 665; Σ = цена', () => {
    const { price, downPct, months } = INSTALLMENT;
    for (const [step, want] of [
      [1, INSTALLMENT.monthly],
      [3, INSTALLMENT.quarterly],
    ] as const) {
      const s = schedule({ price, downPct, months, step, start: cat.asOf });
      expect(s.down).toBe(7_500_000);
      expect(s.payments).toHaveLength(want.count);
      expect(s.payments.slice(0, -1).every((p) => p.amount === want.each)).toBe(true);
      expect(s.payments.at(-1)?.amount).toBe(want.last);
      expect(s.down + s.payments.reduce((a, p) => a + p.amount, 0)).toBe(price);
      expect(s.payments.at(-1)?.date).toBe(addMonths(cat.asOf, 18));
    }
  });
  it('предельный срок auto (D104): tz-1 4, tz-2 10, oy-1 10, oy-2 19; последний платёж — до квартала ввода', () => {
    const got = Object.fromEntries(
      cat.phases
        .filter((p) => p.installment)
        .map((p) => [p.id, maxMonths({ asOf: cat.asOf, salesStart: p.salesStart, readyQuarter: p.readyQuarter })]),
    );
    expect(got).toEqual(INSTALLMENT_MAX);
    for (const [id, m] of Object.entries(INSTALLMENT_MAX)) {
      const p = cat.phases.find((x) => x.id === id)!;
      expect(addMonths(cat.asOf, m) < quarterStart(p.readyQuarter)).toBe(true);
      expect(addMonths(cat.asOf, m + 1) < quarterStart(p.readyQuarter)).toBe(false);
    }
  });
  it('рассрочка только у sale (D50): у built и presale installment = null', () => {
    for (const p of cat.phases) expect(p.installment !== null).toBe(p.saleState === 'sale');
  });
  it('эпоха + 92 дня: сроки сдвигаются вместе с кварталами, не обнуляются', () => {
    const late = loadCatalog(legendAt('2027-02-01'));
    const tz1 = late.phases.find((p) => p.id === 'tz-1')!;
    expect(maxMonths({ asOf: late.asOf, salesStart: tz1.salesStart, readyQuarter: tz1.readyQuarter })).toBe(4);
  });
  it('addMonths: конец месяца, переход года; < 3 месяцев — рассрочки нет', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-11-01', 14)).toBe('2028-01-01');
    expect(maxMonths({ asOf: '2027-02-01', readyQuarter: '2027-Q2' })).toBeNull();
  });
});
