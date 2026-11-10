// Полная стоимость кредита (10 §10.18.3, ч. 2 ст. 6 353-ФЗ): поток договора t = 0 → −L, t = 1…n → P_t + B_{t−1}·ins/1200;
// ПСК = i·12·100 при Σ CF_t/(1 + i)^t = 0 — бисекция по i ∈ [0; 0,1], 200 итераций, три знака. Диапазон программы —
// min/max по сетке 08 §2.3 (дети, взнос {минимум; 50 %}, срок, страховка) — от ввода не меняется (D14).
import { familyRateOf, marketRateOf, partOf, rateAfterOf, type MortgageTerms, type Part, type Prog } from './mortgage.ts';

/** ПСК договора, % годовых с тремя знаками; insPct — страхование, % остатка в год (без страхования — 0) */
export function psk(p: Part, n: number, insPct: number): number {
  const cf = new Float64Array(n + 1);
  let B = p.loan;
  for (let t = 1; t <= n; t++) {
    const late = p.after && t > p.after.months;
    const P = late ? p.after!.pay : p.pay;
    cf[t] = P + (B * insPct) / 1200;
    B = B * (1 + (late ? p.after!.rate : p.rate) / 1200) - P;
  }
  const npv = (i: number) => {
    let s = -p.loan;
    let d = 1;
    for (let t = 1; t <= n; t++) s += cf[t]! * (d /= 1 + i);
    return s;
  };
  let lo = 0;
  let hi = 0.1;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1200 * 1000) / 1000;
}

/** ПСК договора расчёта (insurance — со страхованием жизни) */
export const pskOfPart = (t: MortgageTerms, p: Part, n: number, insurance: boolean) => psk(p, n, insurance ? t.insurancePct : 0);

export type PskRange = readonly [min: number, max: number];

/** Номинал кредита сетки: ПСК аннуитета от суммы не зависит (до округления платежа) */
const NOMINAL = 10_000_000;

/** Диапазон ПСК программы по сетке 10 §10.18.3; у семейной — договор в пределах лимита (рыночная часть — pskRange('market')) */
export function pskRange(t: MortgageTerms, prog: Prog): PskRange {
  let min = Infinity;
  let max = -Infinity;
  const kids = prog === 'family' ? (t.family?.tiers.length ?? 0) : 1;
  for (let c = 1; c <= kids; c++)
    for (const downPct of [t.minDownPct, 50])
      for (let years = t.minTermYears; years <= t.maxTermYears; years++)
        for (const ins of [true, false]) {
          const n = years * 12;
          let p: Part;
          if (prog === 'family') {
            const y = familyRateOf(t, c, downPct, ins);
            p = partOf('family', NOMINAL, y, n, { months: t.family!.subsidyMonths, rate: rateAfterOf(t, c, downPct, ins) });
          } else p = partOf('market', NOMINAL, marketRateOf(t, ins), n);
          const v = pskOfPart(t, p, n, ins);
          if (v < min) min = v;
          if (v > max) max = v;
        }
  return [min, max];
}
