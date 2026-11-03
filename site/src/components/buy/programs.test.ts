// mortgage-programs.json (10 §10.17): схема, ставки и лимиты = таблице, draft — вне MVP, кредитор, порог T16
import { describe, expect, it } from 'vitest';
import { PROGRAMS, creditorOf, familyLimitPrice, mortgageTerms, pskRanges } from './programs';
import { TERMS } from './terms.fixture';

describe('mortgage-programs.json', () => {
  it('условия калькулятора = таблице 10 §10.17 (фикстура эталонов)', () => expect(mortgageTerms()).toEqual(TERMS));
  it('кредитор — демо-банк; conditionsUrl — null (inline) или https чужого домена', () => {
    for (const c of PROGRAMS.creditors)
      expect(c.conditionsUrl === null || /^https:\/\/(?!(?:[^/]*\.)?okoem)/.test(c.conditionsUrl)).toBe(true);
    expect(creditorOf('family')).toMatchObject({ name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' });
  });
  it('MVP — рынок и семейная active, IT и военная — draft (D50)', () => {
    expect(PROGRAMS.programs.map((p) => [p.id, p.status])).toEqual([
      ['market', 'active'],
      ['family', 'active'],
      ['it', 'draft'],
      ['military', 'draft'],
    ]);
  });
  it('комбо «семейная + рынок» — двумя договорами', () => {
    expect(PROGRAMS.combos).toEqual([{ id: 'family+market', structure: 'two-contracts', parts: ['family', 'market'] }]);
  });
  it('asOf не сдвигается легендой, у программ есть источник', () => {
    expect(PROGRAMS.asOf).toBe('2026-11-01');
    for (const p of PROGRAMS.programs) expect(p.source.title.length).toBeGreaterThan(0);
  });
  it('диапазоны ПСК MVP (10 §10.18.5 № 15, 16)', () => {
    expect(pskRanges()).toEqual({ market: [19.24, 19.74], family: [4.5, 13.366] });
  });
  it('порог T16 pod-semeynuyu-ipoteku — лимит 2 детей / 0,8 = 18 750 000', () => expect(familyLimitPrice()).toBe(18_750_000));
});
