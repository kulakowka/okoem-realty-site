// ПСК (10 §10.18.3, 10 §10.18.5 № 15, 16, 19): допуск 0,001 п. п.
import { describe, expect, it } from 'vitest';
import { calcMortgage, partOf } from './mortgage.ts';
import { psk, pskOfPart, pskRange } from './psk.ts';
import { TERMS } from '../components/buy/terms.fixture.ts';
import { PSK_RANGE } from '../../scripts/catalog/calc/etalons.ts';

describe('psk', () => {
  it('аннуитет без страхования — ПСК = ставке', () => {
    expect(psk(partOf('market', 5_000_000, 18.74, 240), 240, 0)).toBe(18.74);
    expect(psk(partOf('market', 1_200_000, 0, 12), 12, 0)).toBe(0);
  });
  it('страхование 0,5 % остатка в год — + 0,5 п. п.', () => {
    expect(psk(partOf('market', 10_000_000, 18.74, 360), 360, 0.5)).toBe(19.24);
  });
  it('№ 19: семейная 11 670 000, 1 реб., 30 лет, страховка — 12,881 %', () => {
    const r = calcMortgage(TERMS, { price: 19_450_000, downPct: 40, termYears: 30, prog: 'family', children: 1, insurance: true });
    expect(r.loan).toBe(11_670_000);
    expect(pskOfPart(TERMS, r.parts[0]!, r.n, true)).toBe(12.881);
  });
  it('№ 19: комбо 19 450 000, взнос 20 % — ПСК частей 12,881 / 19,240 %', () => {
    const r = calcMortgage(TERMS, { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 1, insurance: true });
    expect(r.parts.map((p) => pskOfPart(TERMS, p, r.n, true))).toEqual([12.881, 19.24]);
  });
});

describe('pskRange', () => {
  it('№ 15: семейная — 4,500–13,366 %', () => expect(pskRange(TERMS, 'family')).toEqual([4.5, 13.366]));
  it('№ 16: рынок — 19,240–19,740 %', () => expect(pskRange(TERMS, 'market')).toEqual([19.24, 19.74]));
  it('диапазон охватывает любой расчёт (не меняется от ввода)', () => {
    const [lo, hi] = pskRange(TERMS, 'family');
    for (const children of [1, 3, 5])
      for (const downPct of [20, 35, 50, 70])
        for (const termYears of [3, 15, 16, 30])
          for (const insurance of [true, false]) {
            const r = calcMortgage(TERMS, { price: 9_000_000, downPct, termYears, prog: 'family', children, insurance });
            const v = pskOfPart(TERMS, r.parts[0]!, r.n, insurance);
            expect(v).toBeGreaterThanOrEqual(lo);
            expect(v).toBeLessThanOrEqual(hi);
          }
  });
});

// Общая таблица эталонов data (scripts/catalog/calc/etalons.ts)

describe('pskRange — общая таблица etalons.ts', () => {
  it.each(PSK_RANGE.filter((e) => e.program !== 'it'))('№ $n: $program', (e) =>
    expect(pskRange(TERMS, e.program as 'market' | 'family')).toEqual(e.expect),
  );
});
