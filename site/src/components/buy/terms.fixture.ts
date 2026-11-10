// Условия калькулятора на 01.11.2026 по таблице 10 §10.17 (рынок 18,74 %, ключевая 14 %) — фикстура эталонов
// 10 §10.18.5; programs.test.ts сверяет с ней mortgageTerms() из данных.
import type { MortgageTerms } from '~/lib/mortgage';

export const TERMS: MortgageTerms = {
  marketRate: 18.74,
  keyRate: 14,
  insurancePct: 0.5,
  penaltyPp: 1,
  minDownPct: 20,
  minTermYears: 3,
  maxTermYears: 30,
  minLoan: 300_000,
  family: {
    tiers: [
      { rate: 12, limit: 12_000_000 },
      { rate: 10, limit: 15_000_000 },
      { rate: 8, limit: 18_000_000 },
      { rate: 6, limit: 18_000_000 },
      { rate: 4, limit: 18_000_000 },
    ],
    rateDown50: 6,
    subsidyMonths: 180,
    plusPp: 4,
    keyPlusPp: 3,
    maxLoan: 30_000_000,
  },
  combo: true,
};
