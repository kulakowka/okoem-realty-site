// Рассрочка (10 §10.18.6, 10 §10.18.5 № 11): график, срок до квартала ввода, Σ = цене
import { describe, expect, it } from 'vitest';
import { addMonths, maxMonths, quarterStart, schedule } from './installment.ts';
import { INSTALLMENT, INSTALLMENT_MAX } from '../../scripts/catalog/calc/etalons.ts';
import { installmentQueue } from '../components/buy/installment-terms.ts';

describe('даты', () => {
  it('addMonths: конец месяца и год', () => {
    expect(addMonths('2026-11-01', 3)).toBe('2027-02-01');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-14', 14)).toBe('2028-01-14');
    expect(addMonths('2026-11-01', 0)).toBe('2026-11-01');
  });
  it('quarterStart', () => {
    expect(['2027-Q1', '2027-Q2', '2027-Q4'].map(quarterStart)).toEqual(['2027-01-01', '2027-04-01', '2027-10-01']);
  });
  it('эталоны maxMonths при epoch 2026-11-01: tz-1 4, tz-2 10, oy-1 10, oy-2 19', () => {
    const start = '2026-11-01';
    expect(['2027-Q2', '2027-Q4', '2027-Q4', '2028-Q3'].map((q) => maxMonths(start, q))).toEqual([4, 10, 10, 19]);
  });
  it('число в данных — потолок срока', () => {
    expect(maxMonths('2026-11-01', '2028-Q3', 12)).toBe(12);
    expect(maxMonths('2026-11-01', '2027-Q2', 12)).toBe(4);
  });
  it('последний платёж — до первого дня квартала ввода (D104)', () => {
    const m = maxMonths('2026-11-01', '2027-Q2');
    expect(addMonths('2026-11-01', m) < quarterStart('2027-Q2')).toBe(true);
    expect(addMonths('2026-11-01', m + 1) < quarterStart('2027-Q2')).toBe(false);
  });
});

describe('schedule', () => {
  it('№ 11: 25 000 000, взнос 30 %, 18 мес. — 17 × 972 222 + 972 226', () => {
    const s = schedule({ price: 25_000_000, downPct: 30, months: 18, step: 1, start: '2026-11-01' });
    expect([s.down, s.rest, s.count, s.pay, s.last]).toEqual([7_500_000, 17_500_000, 18, 972_222, 972_226]);
    expect(s.dates.at(-1)).toBe('2028-05-01');
  });
  it('№ 11: поквартально — 5 × 2 916 667 + 2 916 665', () => {
    const s = schedule({ price: 25_000_000, downPct: 30, months: 18, step: 3, start: '2026-11-01' });
    expect([s.count, s.pay, s.last]).toEqual([6, 2_916_667, 2_916_665]);
    expect(s.dates).toEqual(['2027-02-01', '2027-05-01', '2027-08-01', '2027-11-01', '2028-02-01', '2028-05-01']);
  });
  it('Σ взноса и платежей = цене', () => {
    for (const [price, downPct, months, step] of [
      [17_766_810, 30, 10, 1],
      [24_860_080, 45, 19, 3],
      [11_750_001, 33, 4, 1],
    ] as const) {
      const s = schedule({ price, downPct, months, step, start: '2026-11-01' });
      expect(s.down + s.pay * (s.count - 1) + s.last).toBe(price);
    }
  });
});

// Общая таблица эталонов data (scripts/catalog/calc/etalons.ts): № 11 и предельные сроки очередей при epoch 2026-11-01

describe('рассрочка — общая таблица etalons.ts', () => {
  it('№ 11: помесячно и поквартально', () => {
    const { price, downPct, months } = INSTALLMENT;
    const m = schedule({ price, downPct, months, step: 1, start: '2026-11-01' });
    const q = schedule({ price, downPct, months, step: 3, start: '2026-11-01' });
    expect({ each: m.pay, count: m.count, last: m.last }).toEqual(INSTALLMENT.monthly);
    expect({ each: q.pay, count: q.count, last: q.last }).toEqual(INSTALLMENT.quarterly);
  });
  it.each(Object.entries(INSTALLMENT_MAX))('%s: предельный срок %i мес.', (id, max) => expect(installmentQueue(id)?.max).toBe(max));
});
