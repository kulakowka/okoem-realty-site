// Ипотека на эталонной реализации (10 §10.18.1–10.18.2, 10 §10.18.5): платежи, два платежа семейной (D15),
// округление частей (D104), проверки ввода; программы — mortgage-programs.json или эталон MORTGAGE_REF.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../../src/lib/legend.ts';
import { mortgagePrograms } from '../../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../../src/lib/catalog/load.ts';
import { ANNUITY, BY_LOAN, BY_PRICE, RATES } from './etalons.ts';
import { annuity, byLoan, mortgage, type MortgageResult } from './ref.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const mp = mortgagePrograms(cat);
const rates = { marketRate: cat.market.marketRate.value, keyRate: cat.market.keyRate.value };

const check = (r: MortgageResult, e: (typeof BY_LOAN)[number]['expect']) => {
  expect(r.parts.map((p) => p.payment)).toEqual(e.parts);
  expect(r.payment).toBe(e.payment);
  if (e.paymentAfter !== undefined) expect(r.paymentAfter).toBe(e.paymentAfter);
  if (e.rateAfter !== undefined) expect(r.parts[0]?.after?.rate).toBe(e.rateAfter);
  if (e.balanceAt !== undefined) expect(r.parts[0]?.balanceAt).toBe(e.balanceAt);
  if (e.overpay !== undefined) expect(r.overpay).toBe(e.overpay);
  if (e.insurance !== undefined) expect(r.insurance).toBe(e.insurance);
  if (e.total !== undefined) expect(r.total).toBe(e.total);
};

describe('ипотека: эталоны 10 §10.18.5', () => {
  it('рынок и КС из market.json = условиям эталонов (18,74 и 14)', () => expect(rates).toEqual(RATES));
  it.each(ANNUITY)('№ $n: annuity', ({ S, y, months, expect: want }) => expect(Math.round(annuity(S, y, months))).toBe(want));
  it.each(BY_LOAN)('№ $n: по кредиту', (e) => {
    const r = byLoan(e, mp, { ...rates, keyRate: e.keyRate ?? rates.keyRate });
    check(r, e.expect);
  });
  it.each(BY_PRICE)('№ $n: по цене и взносу', (e) => {
    const r = mortgage(e, mp, rates);
    if ('error' in r) throw new Error(r.error);
    check(r, e.expect);
    if (e.expect.loan !== undefined) expect(r.loan).toBe(e.expect.loan);
    if (e.expect.income !== undefined) expect(r.income).toBe(e.expect.income);
  });
  it('итог = сумма округлённых частей; один платёж при n ≤ 180 (D15)', () => {
    const r = byLoan({ loan: 14_000_000, termYears: 15, program: 'family', children: 1 }, mp, rates);
    expect(r.payment).toBe(r.parts.reduce((s, p) => s + p.payment, 0));
    expect(r.paymentAfter).toBeNull();
  });
});

describe('ипотека: проверки ввода (10 §10.18.2, D17)', () => {
  const base = { termYears: 30, program: 'market' as const };
  it('кредит 299 999 → ошибка; взнос 19 % → ошибка; цена вне 1–500 млн → ошибка', () => {
    expect(mortgage({ ...base, price: 1_499_995, downPct: 80 }, mp, rates)).toEqual({ error: 'minLoan' }); // кредит 299 999
    expect(mortgage({ ...base, price: 10_000_000, downPct: 19 }, mp, rates)).toEqual({ error: 'down' });
    expect(mortgage({ ...base, price: 500_000_001, downPct: 20 }, mp, rates)).toEqual({ error: 'price' });
  });
  it('семейная при кредите 30 000 001 недоступна: «Увеличьте взнос до {price − 30 000 000} ₽»', () => {
    const r = mortgage({ price: 37_500_002, downPct: 20, termYears: 30, program: 'family', children: 1 }, mp, rates);
    expect(r).toEqual({ error: 'maxLoan', downTo: 7_500_002 }); // кредит 30 000 002
    const ok = mortgage({ price: 37_500_000, downPct: 20, termYears: 30, program: 'family', children: 1 }, mp, rates);
    expect('error' in ok).toBe(false); // ровно 30 000 000 — можно
  });
  it('срок 2 года → 3 (минимум программы)', () => {
    const r2 = mortgage({ price: 10_000_000, downPct: 20, termYears: 2, program: 'market' }, mp, rates);
    const r3 = mortgage({ price: 10_000_000, downPct: 20, termYears: 3, program: 'market' }, mp, rates);
    expect(r2).toEqual(r3);
  });
  it('без страховки +1 п. п. к ставке и страхования нет', () => {
    const r = byLoan({ loan: 10_000_000, termYears: 20, program: 'market', insurance: false }, mp, rates);
    expect(r.parts[0]?.rate).toBe(19.74);
    expect([r.insurance, r.total]).toEqual([0, r.payment]);
  });
});
