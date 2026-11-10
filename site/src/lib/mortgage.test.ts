// Эталоны 10 §10.18.5 (допуск 0 ₽): рынок 18,74 %, ключевая 14 %; «→» — платёж с 181-го месяца
import { describe, expect, it } from 'vitest';
import {
  annuity,
  balance,
  budget,
  budgetMln,
  calcMortgage,
  mortgageTotals,
  partOf,
  pv,
  type MortgageInput,
  type MortgageTerms,
} from './mortgage.ts';
import { TERMS } from '../components/buy/terms.fixture.ts';
import { ANNUITY, BUDGET, BY_LOAN, BY_PRICE, RATES, type LoanEtalon } from '../../scripts/catalog/calc/etalons.ts';
import { pskOfPart } from './psk.ts';

/** Фикстуры цен 10 §10.9 */
const FX3 = 17_766_810;
const FX4 = 24_860_080;
const FX7 = 28_646_400;

const family = (price: number, downPct: number, children = 1, termYears = 30, insurance = true): MortgageInput => ({
  price,
  downPct,
  termYears,
  prog: 'family',
  children,
  insurance,
});
/** Расчёт с итогами: эталоны сверяют и переплату, доход, страхование (mortgageTotals) */
function calc(t: MortgageTerms, x: MortgageInput) {
  const r = calcMortgage(t, x);
  return { ...r, ...mortgageTotals(t, x, r) };
}
const after = (prog: 'family', loan: number, y: number, t: MortgageTerms = TERMS) =>
  partOf(prog, loan, y, 360, { months: 180, rate: Math.min(y + 4, t.keyRate + 3) }); // со страхованием

describe('формулы', () => {
  it('№ 1: 10 млн, 18,74 %, 20 лет — 160 049, переплата 28 411 760', () => {
    const r = calc(TERMS, { price: 12_500_000, downPct: 20, termYears: 20, prog: 'market', children: 1, insurance: true });
    expect(r.loan).toBe(10_000_000);
    expect(r.pay).toBe(160_049);
    expect(r.overpay).toBe(28_411_760);
  });
  it('№ 2: 12 млн, 12 %, 30 лет — 123 434', () => expect(Math.round(annuity(12_000_000, 12, 360))).toBe(123_434));
  it('№ 7 · 8: y = 0 и n = 1', () => {
    expect(annuity(1_200_000, 0, 12)).toBe(100_000);
    expect(Math.round(annuity(1_000_000, 18.74, 1))).toBe(1_015_617);
    expect(balance(1_200_000, 0, 100_000, 12)).toBe(0);
    expect(pv(100_000, 0, 12)).toBe(1_200_000);
  });
  it('pv обратна annuity', () => expect(pv(annuity(7_000_000, 18.74, 240), 18.74, 240)).toBeCloseTo(7_000_000, 4));
});

describe('семейная: два платежа (D15)', () => {
  it('№ 4: 12 млн, 12 %, 30 лет — 123 434 → 151 051 (16 %, остаток 10 284 686)', () => {
    const p = after('family', 12_000_000, 12);
    expect([p.pay, p.after]).toEqual([123_434, { months: 180, rate: 16, pay: 151_051, balance: 10_284_686 }]);
  });
  it('№ 5: 6 % при взносе от 50 % — 71 946 → 91 619 (10 %, остаток 8 525 861)', () => {
    const p = after('family', 12_000_000, 6);
    expect([p.pay, p.after]).toEqual([71_946, { months: 180, rate: 10, pay: 91_619, balance: 8_525_861 }]);
  });
  it('№ 17: № 4 при ключевой 8 % — y′ = min(16; 11) → 116 895', () => {
    const p = after('family', 12_000_000, 12, { ...TERMS, keyRate: 8 });
    expect(p.after?.rate).toBe(11);
    expect(p.after?.pay).toBe(116_895);
  });
  it('без страхования после субсидии — штраф поверх потолка: min(y + 4; КС + 3) + 1', () => {
    const r = calc({ ...TERMS, keyRate: 8 }, family(15_000_000, 20, 1, 30, false));
    expect([r.parts[0]?.rate, r.parts[0]?.after?.rate]).toEqual([13, 12]); // min(16; 11) + 1
  });
  it('срок ≤ 180 мес. — один платёж', () => {
    const r = calc(TERMS, family(10_000_000, 20, 1, 15));
    expect(r.payAfter).toBeNull();
    expect(r.parts[0]?.after).toBeNull();
  });
});

describe('комбо «семейная + рынок» (08 §2.3.1)', () => {
  it('№ 3: 12 млн × 12 % + 12 млн × 18,74 %, 30 лет — 311 545', () => {
    const r = calc(TERMS, family(30_000_000, 20));
    expect(r.parts.map((p) => [p.prog, p.loan, p.pay])).toEqual([
      ['family', 12_000_000, 123_434],
      ['market', 12_000_000, 188_111],
    ]);
    expect(r.pay).toBe(311_545);
  });
  it('№ 9: фикстура 3, 1 реб., взнос 20 % — 158 132 → 185 749, доход 316 264', () => {
    const r = calc(TERMS, family(FX3, 20));
    expect(r.parts.map((p) => p.pay)).toEqual([123_434, 34_698]);
    expect([r.pay, r.payAfter, r.income]).toEqual([158_132, 185_749, 316_264]);
  });
  it('№ 12: фикстура 3, взнос 50 % (кредит 8 883 405) — 53 261 → 67 824', () => {
    const r = calc(TERMS, family(FX3, 50));
    expect(r.loan).toBe(8_883_405);
    expect(r.parts).toHaveLength(1);
    expect([r.parts[0]?.rate, r.pay, r.payAfter]).toEqual([6, 53_261, 67_824]);
  });
  it('№ 13: 44 млн, взнос 50 % — 71 946 + 156 759 = 228 705 → 248 378', () => {
    const r = calc(TERMS, family(44_000_000, 50));
    expect(r.parts.map((p) => p.pay)).toEqual([71_946, 156_759]);
    expect([r.pay, r.payAfter]).toEqual([228_705, 248_378]);
  });
  it('№ 14: фикстура 7, взнос 50 % — 71 946 + 36 418 = 108 364 → 128 037', () => {
    const r = calc(TERMS, family(FX7, 50));
    expect(r.parts.map((p) => p.pay)).toEqual([71_946, 36_418]);
    expect([r.pay, r.payAfter]).toEqual([108_364, 128_037]);
  });
  it('№ 19: цена 19 450 000, взнос 20 % — 123 434 + 55 806 = 179 240 → 206 857', () => {
    const r = calc(TERMS, family(19_450_000, 20));
    expect(r.down).toBe(3_890_000);
    expect(r.parts.map((p) => [p.loan, p.pay])).toEqual([
      [12_000_000, 123_434],
      [3_560_000, 55_806],
    ]);
    expect([r.pay, r.payAfter]).toEqual([179_240, 206_857]);
  });
  it('№ 19: 11 670 000, 1 реб., 30 лет — 120 039 → 146 897', () => {
    const p = after('family', 11_670_000, 12);
    expect([p.pay, p.after?.pay]).toEqual([120_039, 146_897]);
  });
});

describe('рынок, страхование, доход', () => {
  it('№ 10: фикстура 4, рынок, взнос 30 % — 272 793, доход 545 586', () => {
    const r = calc(TERMS, { price: FX4, downPct: 30, termYears: 30, prog: 'market', children: 1, insurance: true });
    expect([r.pay, r.income]).toEqual([272_793, 545_586]);
  });
  it('№ 18: № 1 + страхование — 4 167 в первый месяц, всего 164 216', () => {
    const r = calc(TERMS, { price: 12_500_000, downPct: 20, termYears: 20, prog: 'market', children: 1, insurance: true });
    expect([r.insurance, r.total]).toEqual([4_167, 164_216]);
  });
  it('без страхования ставка +1 п. п., страхования нет', () => {
    const r = calc(TERMS, { price: 12_500_000, downPct: 20, termYears: 20, prog: 'market', children: 1, insurance: false });
    expect(r.parts[0]?.rate).toBe(19.74);
    expect(r.insurance).toBe(0);
    const f = calc(TERMS, family(10_000_000, 20, 5, 30, false));
    expect([f.parts[0]?.rate, f.parts[0]?.after?.rate]).toEqual([5, 9]);
    expect(calc(TERMS, family(10_000_000, 20, 1, 30, false)).parts[0]?.after?.rate).toBe(17); // min(13 + 4; 14 + 3)
  });
  it('5 и более детей — одна ступень', () => {
    expect(calc(TERMS, family(10_000_000, 20, 9)).parts[0]?.rate).toBe(4);
  });
});

describe('проверки ввода (10 §10.18.2)', () => {
  it('кредит 299 999 — ошибка', () => {
    const r = calc(TERMS, { price: 1_499_995, downPct: 80, termYears: 10, prog: 'market', children: 1, insurance: true });
    expect(r.loan).toBe(299_999);
    expect(r.issue).toEqual({ kind: 'min-loan', minLoan: 300_000 });
    expect([r.parts, r.pay, r.overpay, r.insurance]).toEqual([[], 0, 0, 0]);
  });
  it('семейная 30 000 001 — недоступна, взнос до цены − 30 млн', () => {
    const r = calc(TERMS, family(60_000_002, 50));
    expect(r.loan).toBe(30_000_001);
    expect(r.issue).toEqual({ kind: 'max-loan', maxLoan: 30_000_000, down: 30_000_002 });
  });
  it('взнос 19 % — ошибка', () => {
    expect(calc(TERMS, family(10_000_000, 19)).issue).toEqual({ kind: 'min-down', minDownPct: 20 });
  });
  it('без комбо сверх лимита — «Увеличьте взнос до {цена − лимит}» (70 §70.4.5)', () => {
    const r = calc({ ...TERMS, combo: false }, family(19_450_000, 20));
    expect(r.issue).toEqual({ kind: 'limit', limit: 12_000_000, down: 7_450_000 });
    expect(r.parts).toEqual([]);
  });
  it('остаток сверх лимита меньше минимального кредита — тоже «Увеличьте взнос»', () => {
    expect(calc(TERMS, family(15_200_000, 20)).issue?.kind).toBe('limit'); // 12 160 000 − 12 000 000 = 160 000
  });
});

describe('бюджет от платежа (10 §10.18.4)', () => {
  const b = (prog: 'market' | 'family', downPct: number, children = 1) =>
    budget(TERMS, { pay: 200_000, downPct, termYears: 30, prog, children, insurance: true });
  it('№ 20: 200 000 ₽/мес, 30 лет — 25 814 811 · 18 226 351 · 24 120 495 · 31 904 171', () => {
    expect([b('family', 25, 2), b('market', 30), b('family', 30, 1), b('family', 30, 3)]).toEqual([
      25_814_811, 18_226_351, 24_120_495, 31_904_171,
    ]);
  });
  it('метка — вниз до 0,1 млн: до 25,8 · 18,2 · 24,1 · 31,9', () => {
    expect([25_814_811, 18_226_351, 24_120_495, 31_904_171].map(budgetMln)).toEqual([25.8, 18.2, 24.1, 31.9]);
  });
  it('семейная — не выше maxLoan', () => {
    const big = budget(TERMS, { pay: 900_000, downPct: 20, termYears: 30, prog: 'family', children: 3, insurance: true });
    expect(big).toBe(30_000_000 / 0.8);
  });
});

// Общая таблица эталонов data (scripts/catalog/calc/etalons.ts): та же, что у эталонной реализации ref.ts

const MVP = (e: { program: string }) => e.program !== 'it'; // IT — P1 (D50)
function check(e: LoanEtalon | (typeof BY_PRICE)[number], price: number) {
  const t = { ...TERMS, keyRate: e.keyRate ?? TERMS.keyRate };
  const prog = e.program as 'market' | 'family';
  const r = calc(t, {
    price,
    downPct: e.downPct ?? 20,
    termYears: e.termYears,
    prog,
    children: e.children ?? 1,
    insurance: e.insurance ?? true,
  });
  const x = e.expect;
  expect(r.issue).toBeNull();
  expect(r.parts.map((p) => p.pay)).toEqual(x.parts);
  expect(r.pay).toBe(x.payment);
  if (x.paymentAfter !== undefined) expect(r.payAfter).toBe(x.paymentAfter);
  if (x.rateAfter !== undefined) expect(r.parts[0]?.after?.rate).toBe(x.rateAfter);
  if (x.balanceAt !== undefined) expect(r.parts[0]?.after?.balance).toBe(x.balanceAt);
  if (x.overpay !== undefined) expect(r.overpay).toBe(x.overpay);
  if (x.insurance !== undefined) expect(r.insurance).toBe(x.insurance);
  if (x.total !== undefined) expect(r.total).toBe(x.total);
  if (x.psk) expect(r.parts.map((p) => pskOfPart(t, p, r.n, e.insurance ?? true))).toEqual(x.psk);
  if ('loan' in x && x.loan !== undefined) expect(r.loan).toBe(x.loan);
  if ('income' in x && x.income !== undefined) expect(r.income).toBe(x.income);
}

describe('эталоны 10 §10.18.5 — общая таблица etalons.ts', () => {
  it('рынок и ключевая фикстуры = RATES таблицы', () =>
    expect([TERMS.marketRate, TERMS.keyRate]).toEqual([RATES.marketRate, RATES.keyRate]));
  it.each(ANNUITY)('№ $n: annuity', (e) => expect(Math.round(annuity(e.S, e.y, e.months))).toBe(e.expect));
  it.each(BY_LOAN.filter(MVP))('№ $n: кредит $loan', (e) => check(e, Math.round(e.loan / (1 - (e.downPct ?? 20) / 100))));
  it.each(BY_PRICE.filter(MVP))('№ $n: цена $price', (e) => check(e, e.price));
  it.each(BUDGET)('№ $n: бюджет от 200 000 ₽/мес', (e) => {
    const p = budget(TERMS, {
      pay: 200_000,
      downPct: e.downPct,
      termYears: 30,
      prog: e.program,
      children: e.children ?? 1,
      insurance: true,
    });
    expect([p, budgetMln(p)]).toEqual(e.expect);
  });
});
