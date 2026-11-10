// mortgage-programs.json (10 §10.17): схема, ставки и лимиты = таблице, draft — вне MVP, кредитор; банки и квартиры T18
import { describe, expect, it } from 'vitest';
import { familyLimitPrice, getQueueLegal } from '~/lib/catalog/indexes';
import { getCatalog } from '~/lib/catalog/load';
import { PROGRAMS, creditorOf, familyLimitMln, familyLots, mortgageTerms, partnerBanks, pskRanges } from './programs';
import { TERMS } from './terms.fixture';

describe('mortgage-programs.json', () => {
  it('условия калькулятора = таблице 10 §10.17 (фикстура эталонов)', () => expect(mortgageTerms()).toEqual(TERMS));
  it('кредитор — демо-банк; conditionsUrl — null (inline) или https чужого домена', () => {
    for (const c of PROGRAMS.creditors)
      expect(c.conditionsUrl === null || /^https:\/\/(?!(?:[^/]*\.)?okoem)/.test(c.conditionsUrl)).toBe(true);
    expect(creditorOf('family')).toMatchObject({ name: 'АО «Банк-партнёр» (демо)', license: '№ 0000' });
  });
  it('MVP — рынок и семейная active, IT — draft (D50); военная — P1, в эталоне data её нет', () => {
    expect(PROGRAMS.programs.map((p) => [p.id, p.status])).toEqual([
      ['market', 'active'],
      ['family', 'active'],
      ['it', 'draft'],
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
});

describe('T18: банки-партнёры и квартиры под семейную ипотеку', () => {
  it('один демо-банк: кредитор обеих программ и эскроу-агент ЖК с очередями sale', () => {
    const [b, ...rest] = partnerBanks();
    expect(rest).toEqual([]);
    expect(b).toMatchObject({ name: 'АО «Банк-партнёр» (демо)', license: '№ 0000', programs: ['Рыночная ипотека', 'Семейная ипотека'] });
    expect(b!.escrow.length).toBeGreaterThan(0);
    expect(b!.escrow).not.toContain('Сосновая гряда'); // сдан — ДКП без эскроу
  });
  it('аккредитация домов (70 §70.4.1): «{bank} — дом аккредитован {date:text}» по очередям ddu, у сданных — нет', () => {
    const [b] = partnerBanks();
    const ddu = getCatalog().phases.filter((p) => p.saleState === 'sale' || p.saleState === 'presale');
    expect(b!.accredited).toHaveLength(ddu.reduce((n, p) => n + getQueueLegal(p.id).accreditation.length, 0));
    const tz1 = b!.accredited.find((a) => a.where === 'ЖК «Тихий затон», 1-я очередь');
    expect(tz1?.text.replace(/\u00a0/g, ' ')).toBe('АО «Банк-партнёр» (демо) — дом аккредитован 26 апреля 2024 года');
    expect(b!.accredited.some((a) => a.where.includes('Сосновая гряда'))).toBe(false);
  });
  it('порог — familyLimitPrice() data (18 750 000), подпись — как в мете T16', () => {
    expect(familyLimitPrice()).toBe(18_750_000);
    expect(familyLimitMln()).toBe('18,75');
  });
  it('6 квартир не дороже порога, по кругу из разных ЖК', () => {
    const lots = familyLots(6);
    expect(lots).toHaveLength(6);
    expect(lots.every((l) => l.price <= familyLimitPrice() && l.kind === 'apartment')).toBe(true);
    expect(new Set(lots.slice(0, 3).map((l) => l.zhk.id)).size).toBe(Math.min(3, new Set(lots.map((l) => l.zhk.id)).size));
  });
});
