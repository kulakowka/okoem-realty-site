// Программы ипотеки (10 §10.17, D50): mortgage-programs.json + ставки market.json → MortgageTerms калькулятора.
// Только сборка: zod-схемы data (types/catalog.ts) в _astro/*.js не попадают — острову условия уходят в data-json.
// MVP — active: рынок, семейная и комбо two-contracts; draft (IT, военная) — P1, в калькуляторе и pskRange их нет.
import raw from '~/data/mortgage-programs.json';
import rawMarket from '~/data/market.json';
import { Market, MortgagePrograms } from '~/types/catalog';
import type { MortgageTerms, Prog } from '~/lib/mortgage';
import { pskRange, type PskRange } from '~/lib/psk';
import { getCatalog, type Catalog } from '~/lib/catalog/load';
import { familyLimitPrice, getQueueLegal, lotsOf, lotView } from '~/lib/catalog/indexes';
import { formatNumber } from '~/lib/format';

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

/** Банки-партнёры T18 ipoteka (08b §2.1): кредитор программ и эскроу-агент очередей sale — по ЖК */
export interface PartnerBank {
  name: string;
  license: string;
  /** программы кредитора: «Рыночная ипотека», «Семейная ипотека» */
  programs: string[];
  /** ЖК, где банк — эскроу-агент очередей sale */
  escrow: string[];
}
export function partnerBanks(cat: Catalog = getCatalog()): PartnerBank[] {
  const out = new Map<string, PartnerBank>();
  const of = (name: string, license: string) =>
    out.get(name) ?? (out.set(name, { name, license, programs: [], escrow: [] }), out.get(name)!);
  for (const p of PROGRAMS.programs.filter((x) => x.status === 'active')) {
    const c = PROGRAMS.creditors.find((x) => x.id === p.creditorId);
    if (c) of(c.name, c.license).programs.push(p.title);
  }
  for (const z of cat.projects) {
    for (const ph of cat.phases.filter((x) => x.projectId === z.id && x.saleState === 'sale')) {
      const bank = getQueueLegal(ph.id, cat).escrowBank;
      if (!bank) continue;
      const b = of(bank.name, bank.license);
      if (!b.escrow.includes(z.name)) b.escrow.push(z.name);
    }
  }
  return [...out.values()];
}

/**
 * Квартиры «до X млн ₽» на T18 semeynaya-ipoteka (20 §20.15): подборка T16 pod-semeynuyu-ipoteku (порог —
 * familyLimitPrice() data), по одной из каждого ЖК по кругу; в ЖК — больше комнат, затем дешевле.
 */
export function familyLots(n = 6, cat: Catalog = getCatalog()) {
  const set = lotsOf({ facet: 'pod-semeynuyu-ipoteku' }, cat);
  const byZhk = new Map<string, typeof set>();
  for (const u of set) byZhk.set(u.projectId, [...(byZhk.get(u.projectId) ?? []), u]);
  const queues = [...byZhk.values()].map((xs) =>
    xs.sort((a, b) => (b.roomsLegal ?? 0) - (a.roomsLegal ?? 0) || a.price - b.price || a.id.localeCompare(b.id)),
  );
  const out: typeof set = [];
  for (let i = 0; out.length < n && queues.some((q) => q.length > i); i++)
    for (const q of queues) if (q[i] && out.length < n) out.push(q[i]!);
  return out.map((u) => lotView(u, cat));
}

/** «до X млн ₽» — тот же порог и та же запись, что в мете T16 (core, `formatNumber(familyLimitPrice() / 1e6)`): «18,75» */
export const familyLimitMln = (cat: Catalog = getCatalog()) => formatNumber(familyLimitPrice(cat) / 1e6);
