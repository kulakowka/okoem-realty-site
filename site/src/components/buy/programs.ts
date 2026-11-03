// Программы ипотеки (10 §10.17, D50): mortgage-programs.json + ставки market.json → MortgageTerms калькулятора.
// Только сборка: zod-схемы data (types/catalog.ts) в _astro/*.js не попадают — острову условия уходят в data-json.
// MVP — active: рынок, семейная и комбо two-contracts; draft (IT, военная) — P1, в калькуляторе и pskRange их нет.
import raw from '~/data/mortgage-programs.json';
import rawMarket from '~/data/market.json';
import { Market, MortgagePrograms } from '~/types/catalog';
import type { MortgageTerms, Prog } from '~/lib/mortgage';
import { pskRange, type PskRange } from '~/lib/psk';

export const PROGRAMS = MortgagePrograms.parse(raw);
export const MARKET = Market.parse(rawMarket);

type Program = (typeof PROGRAMS.programs)[number];

const program = (id: Prog): Program => {
  const p = PROGRAMS.programs.find((x) => x.id === id && x.status === 'active');
  if (!p) throw new Error(`mortgage-programs: нет активной программы ${id}`);
  return p;
};

/** Кредитор программы: «АО «Банк-партнёр» (демо), лицензия № 0000» */
export function creditorOf(id: Prog = 'family') {
  const p = program(id);
  const c = PROGRAMS.creditors.find((x) => x.id === p.creditorId);
  if (!c) throw new Error(`mortgage-programs: нет кредитора ${p.creditorId}`);
  return c;
}

/** Условия калькулятора MVP; combo — есть комбо two-contracts «семейная + рынок» */
export function mortgageTerms(): MortgageTerms {
  const m = program('market');
  const f = program('family');
  if (m.rate !== 'market') throw new Error('mortgage-programs: ставка рыночной — из market.json');
  const tiers = [...(f.rates ?? [])].sort((a, b) => a.children - b.children);
  if (tiers.map((t) => t.children).join() !== '1,2,3,4,5') throw new Error('mortgage-programs: ступени семейной — 1…5 детей');
  if (!f.rateDown50 || !f.subsidyMonths || !f.rateAfter || !f.maxLoan) throw new Error('mortgage-programs: неполная семейная');
  if (m.minDownPct !== f.minDownPct || m.minLoan !== f.minLoan) throw new Error('mortgage-programs: общие пределы расходятся');
  return {
    marketRate: MARKET.marketRate.value,
    keyRate: MARKET.keyRate.value,
    insurancePct: PROGRAMS.insurance.lifePctYear,
    penaltyPp: PROGRAMS.insurance.refusalPenaltyPp,
    minDownPct: f.minDownPct,
    minTermYears: f.minTermYears,
    maxTermYears: f.maxTermYears,
    minLoan: f.minLoan,
    family: {
      tiers: tiers.map(({ rate, limit }) => ({ rate, limit })),
      rateDown50: f.rateDown50,
      subsidyMonths: f.subsidyMonths,
      plusPp: f.rateAfter.plusPp,
      keyPlusPp: f.rateAfter.keyPlusPp,
      maxLoan: f.maxLoan,
    },
    combo: PROGRAMS.combos.some((c) => c.structure === 'two-contracts' && c.parts[0] === 'family' && c.parts[1] === 'market'),
  };
}

let ranges: Record<Prog, PskRange> | undefined;
/** Диапазоны ПСК программ (мемо): 560 + 112 расчётов сетки — один раз на сборку */
export const pskRanges = () => (ranges ??= { market: pskRange(mortgageTerms(), 'market'), family: pskRange(mortgageTerms(), 'family') });

/** Порог T16 `pod-semeynuyu-ipoteku` (D85 п. 5): лимит семейной при 2 детях / (1 − минимальный взнос) */
export function familyLimitPrice(children = 2): number {
  const t = mortgageTerms();
  return Math.round(t.family!.tiers[children - 1]!.limit / (1 - t.minDownPct / 100));
}
