// Программы ипотеки (10 §10.17): эталон MORTGAGE_REF = таблице модуля; mortgage-programs.json (buy), когда он есть,
// разбирается схемой и совпадает с эталоном по ставкам, лимитам и срокам; draft — не в MVP (D50).
// Гейты по dist («6 %» только рядом с «при взносе от 50 %», строка ПСК = pskRange()) — qa-gates (lint-ads, ad-disclosure).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MORTGAGE_REF } from '../../../src/lib/catalog/schema.ts';
import { MortgagePrograms } from '../../../src/types/catalog.ts';

const FILE = fileURLToPath(new URL('../../../src/data/mortgage-programs.json', import.meta.url));
const ref = MortgagePrograms.parse(MORTGAGE_REF);
const byId = (mp: MortgagePrograms, id: string) => mp.programs.find((p) => p.id === id);
/** Сравниваемое ядро программы: всё, что влияет на расчёт */
const core = (mp: MortgagePrograms) =>
  mp.programs.map((p) => ({
    id: p.id,
    status: p.status,
    rate: p.rate,
    rates: p.rates,
    rateDown50: p.rateDown50,
    prefLimit: p.prefLimit,
    subsidyMonths: p.subsidyMonths,
    rateAfter: p.rateAfter,
    minDownPct: p.minDownPct,
    terms: [p.minTermYears, p.maxTermYears],
    minLoan: p.minLoan,
    maxLoan: p.maxLoan,
  }));

describe('эталон программ 10 §10.17', () => {
  it('рынок: market, взнос от 20 %; семейная: 12/12 · 10/15 · 8/18 · 6/18 · 4/18, 6 % при 50 %, 180 мес., +4 / КС + 3, до 30 млн', () => {
    expect(byId(ref, 'market')).toMatchObject({ status: 'active', rate: 'market', minDownPct: 20 });
    const f = byId(ref, 'family')!;
    expect(f.rates?.map((r) => [r.children, r.rate, r.limit / 1e6])).toEqual([
      [1, 12, 12],
      [2, 10, 15],
      [3, 8, 18],
      [4, 6, 18],
      [5, 4, 18],
    ]);
    expect(f).toMatchObject({ rateDown50: 6, subsidyMonths: 180, rateAfter: { plusPp: 4, keyPlusPp: 3 }, minDownPct: 20, maxLoan: 30e6 });
    expect(ref.insurance).toEqual({ lifePctYear: 0.5, refusalPenaltyPp: 1 });
  });
  it('IT и военная — draft (P1, D50); комбо MVP — family+market, two-contracts', () => {
    expect(ref.programs.filter((p) => p.status === 'active').map((p) => p.id)).toEqual(['market', 'family']);
    expect(byId(ref, 'it')).toMatchObject({ status: 'draft', rate: 6, prefLimit: 9e6, maxLoan: 18e6 });
    expect(ref.combos.find((c) => c.id === 'family+market')).toEqual({
      id: 'family+market',
      structure: 'two-contracts',
      parts: ['family', 'market'],
    });
  });
  it('кредитор: conditionsUrl — null (условия на странице) или https чужого домена', () => {
    for (const c of ref.creditors) expect(c.conditionsUrl === null || /^https:\/\/(?!([^/]*\.)?okoem\.)/.test(c.conditionsUrl)).toBe(true);
  });
});

describe('mortgage-programs.json (buy) = эталону', () => {
  const has = existsSync(FILE);
  it.runIf(has)('разбирается схемой MortgagePrograms, ядро программ = эталону, кредитор по правилу', () => {
    const file = MortgagePrograms.parse(JSON.parse(readFileSync(FILE, 'utf8')));
    expect(core(file)).toEqual(core(ref).filter((p) => file.programs.some((x) => x.id === p.id)));
    expect(file.programs.some((p) => p.id === 'family' && p.status === 'active')).toBe(true);
    for (const c of file.creditors) expect(c.conditionsUrl === null || /^https:\/\/(?!([^/]*\.)?okoem\.)/.test(c.conditionsUrl)).toBe(true);
  });
  it.skipIf(has)('файла ещё нет — расчёты берут эталон (mortgagePrograms())', () => expect(ref.v).toBe(1));
});
