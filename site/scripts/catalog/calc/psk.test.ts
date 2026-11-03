// ПСК на эталонной реализации (10 §10.18.3, D14): диапазоны № 15, 16 и ПСК частей № 19 — три знака, допуск 0,001.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../src/lib/legend.ts';
import { mortgagePrograms } from '../../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../../src/lib/catalog/load.ts';
import { BY_LOAN, BY_PRICE, PSK_RANGE } from './etalons.ts';
import { byLoan, mortgage, psk, pskRange } from './ref.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const mp = mortgagePrograms(cat);
const rates = { marketRate: cat.market.marketRate.value, keyRate: cat.market.keyRate.value };
const ins = mp.insurance.lifePctYear;

describe('ПСК (D14)', () => {
  it.each(PSK_RANGE)('№ $n: pskRange($program)', ({ program, expect: want }) => {
    const [a, b] = pskRange(program, mp, rates);
    expect(a).toBeCloseTo(want[0], 3);
    expect(b).toBeCloseTo(want[1], 3);
  });
  it('№ 19: ПСК частей 12,881 / 19,240 % — не зависит от суммы кредита', () => {
    const e19a = BY_LOAN.find((e) => e.n === '19а')!;
    const r = byLoan(e19a, mp, rates);
    expect(psk(r.parts[0]!, 360, ins)).toBeCloseTo(e19a.expect.psk![0]!, 3);
    const e19b = BY_PRICE.find((e) => e.n === '19б')!;
    const r2 = mortgage(e19b, mp, rates);
    if ('error' in r2) throw new Error(r2.error);
    expect(r2.parts.map((p) => psk(p, 360, ins))).toEqual(e19b.expect.psk);
  });
  it('диапазон не меняется от ввода: ПСК любой точки сетки — внутри pskRange', () => {
    const [lo, hi] = pskRange('family', mp, rates);
    for (const children of [1, 3, 5] as const)
      for (const termYears of [3, 15, 16, 30]) {
        const r = byLoan({ loan: 9_000_000, termYears, program: 'family', children, insurance: false }, mp, rates);
        const v = psk(r.parts[0]!, termYears * 12, 0);
        expect(v >= lo && v <= hi).toBe(true);
      }
  });
});
