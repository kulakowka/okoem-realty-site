// Ипотека (10 §10.18): аннуитет, остаток, приведённая стоимость, программы MVP — рынок, семейная, комбо (D50),
// два платежа семейной (D15), бюджет от платежа. Округление D104: каждая часть — Math.round, итог — сумма частей.
// Чистые функции без данных: SSR (components/buy) и остров <mortgage-calc> получают условия MortgageTerms.

/** Семейная: ставка и лимит по числу детей (индекс 0 — 1 ребёнок, последний — «5 и более») */
export interface FamilyTerms {
  tiers: readonly { rate: number; limit: number }[];
  /** потолок ставки при взносе от 50 % */
  rateDown50: number;
  /** срок субсидии, мес. (180) */
  subsidyMonths: number;
  /** после субсидии: min(ставка + plusPp; ключевая + keyPlusPp) */
  plusPp: number;
  keyPlusPp: number;
  maxLoan: number;
}

/** Условия калькулятора — срез mortgage-programs.json и market.json (components/buy/programs.ts) */
export interface MortgageTerms {
  marketRate: number;
  keyRate: number;
  /** страхование жизни, % остатка в год */
  insurancePct: number;
  /** без страхования ставка выше на, п. п. */
  penaltyPp: number;
  minDownPct: number;
  minTermYears: number;
  maxTermYears: number;
  minLoan: number;
  family: FamilyTerms | null;
  /** комбо «семейная + рынок» двумя договорами; нет — при кредите сверх лимита «Увеличьте взнос» (70 §70.4.5) */
  combo: boolean;
}

export type Prog = 'market' | 'family';

export interface MortgageInput {
  price: number;
  downPct: number;
  termYears: number;
  prog: Prog;
  /** 1…5, 5 — «5 и более»; у рыночной не читается */
  children: number;
  insurance: boolean;
}

/** Договор (часть кредита): ставка и платёж; у семейной — второй период после субсидии */
export interface Part {
  prog: Prog;
  loan: number;
  rate: number;
  pay: number;
  after: { months: number; rate: number; pay: number; balance: number } | null;
}

export type Issue =
  | { kind: 'min-down'; minDownPct: number }
  | { kind: 'min-loan'; minLoan: number }
  | { kind: 'max-loan'; maxLoan: number; down: number }
  | { kind: 'limit'; limit: number; down: number };

export interface MortgageResult {
  n: number;
  down: number;
  loan: number;
  /** 1 договор или 2 (комбо); при issue — пусто */
  parts: Part[];
  /** Σ платежей частей: первые месяцы и после субсидии (null — один период) */
  pay: number;
  payAfter: number | null;
  issue: Issue | null;
}

/** Итоги расчёта для эталонов 10 §10.18.5 (на экране их нет — 70 §70.4.5): отдельно, чтобы не тянуть их в остров */
export interface MortgageTotals {
  /** Σ показанных платежей − кредит */
  overpay: number;
  /** «Нужный доход» = платёж × 2 */
  income: number;
  /** страхование за первый месяц */
  insurance: number;
  /** «Всего в месяц» = платёж + страхование */
  total: number;
}

const mr = (y: number) => y / 1200;
/** Ставка без хвостов float: 18.74 + 1 → 19.74 */
const pp = (y: number) => Math.round(y * 1000) / 1000;

/** Аннуитетный платёж: S — кредит, y — % годовых, n — месяцев */
export function annuity(S: number, y: number, n: number): number {
  if (y === 0) return S / n;
  const r = mr(y);
  return (S * r) / (1 - (1 + r) ** -n);
}

/** Остаток после k платежей P */
export function balance(S: number, y: number, P: number, k: number): number {
  if (y === 0) return S - P * k;
  const r = mr(y);
  const q = (1 + r) ** k;
  return S * q - (P * (q - 1)) / r;
}

/** Кредит, который гасит платёж P за n месяцев */
export function pv(P: number, y: number, n: number): number {
  if (y === 0) return P * n;
  const r = mr(y);
  return (P * (1 - (1 + r) ** -n)) / r;
}

const tierOf = (f: FamilyTerms, children: number) => f.tiers[Math.min(Math.max(Math.round(children), 1), f.tiers.length) - 1]!;

/** Ставка рыночной: + штраф без страхования */
export const marketRateOf = (t: MortgageTerms, insurance: boolean) => pp(t.marketRate + (insurance ? 0 : t.penaltyPp));

/** Ставка семейной (t.family есть): по детям, при взносе от 50 % — не выше rateDown50, без страхования — + штраф */
export function familyRateOf(t: MortgageTerms, children: number, downPct: number, insurance: boolean): number {
  const f = t.family!;
  const base = tierOf(f, children).rate;
  return pp((downPct >= 50 ? Math.min(base, f.rateDown50) : base) + (insurance ? 0 : t.penaltyPp));
}

/**
 * Ставка после субсидии: min(y + plusPp; ключевая + keyPlusPp) от ставки со страхованием, без страхования — + штраф
 * поверх (как у data, scripts/catalog/calc/ref.ts; при ключевой 14 % совпадает с min(y + 1 + 4; КС + 3))
 */
export function rateAfterOf(t: MortgageTerms, children: number, downPct: number, insurance: boolean): number {
  const y = familyRateOf(t, children, downPct, true);
  return pp(Math.min(y + t.family!.plusPp, t.keyRate + t.family!.keyPlusPp) + (insurance ? 0 : t.penaltyPp));
}

/** Лимит семейной по числу детей */
export const familyLimit = (t: MortgageTerms, children: number) => tierOf(t.family!, children).limit;

/** Договор: платёж по аннуитету; у семейной при n > subsidyMonths — второй платёж по остатку (D15), оба — Math.round */
export function partOf(prog: Prog, loan: number, rate: number, n: number, after?: { months: number; rate: number }): Part {
  const exact = annuity(loan, rate, n);
  const pay = Math.round(exact);
  if (!after || n <= after.months) return { prog, loan, rate, pay, after: null };
  const B = balance(loan, rate, exact, after.months); // остаток — по точному аннуитету (эталоны № 4, 5, 17)
  return {
    prog,
    loan,
    rate,
    pay,
    after: { months: after.months, rate: after.rate, pay: Math.round(annuity(B, after.rate, n - after.months)), balance: Math.round(B) },
  };
}

/** Сумма платежей договора за весь срок */
const paid = (p: Part, n: number) => (p.after ? p.pay * p.after.months + p.after.pay * (n - p.after.months) : p.pay * n);

/** Расчёт: взнос, кредит, договоры, итог; ошибка ввода — issue и без договоров */
export function calcMortgage(t: MortgageTerms, x: MortgageInput): MortgageResult {
  const n = x.termYears * 12;
  const down = Math.round((x.price * x.downPct) / 100);
  const loan = x.price - down;
  const fam = x.prog === 'family' && t.family ? t.family : null;
  let issue: Issue | null = null;
  let parts: Part[] = [];
  if (x.downPct < t.minDownPct) issue = { kind: 'min-down', minDownPct: t.minDownPct };
  else if (loan < t.minLoan) issue = { kind: 'min-loan', minLoan: t.minLoan };
  else if (fam && loan > fam.maxLoan) issue = { kind: 'max-loan', maxLoan: fam.maxLoan, down: x.price - fam.maxLoan };
  else if (fam) {
    const limit = familyLimit(t, x.children);
    const rest = loan - Math.min(loan, limit);
    // остаток сверх лимита — рыночным договором; без комбо или остаток меньше минимального кредита — «Увеличьте взнос»
    if (rest > 0 && (!t.combo || rest < t.minLoan)) issue = { kind: 'limit', limit, down: x.price - limit };
    else {
      const y = familyRateOf(t, x.children, x.downPct, x.insurance);
      const after = rateAfterOf(t, x.children, x.downPct, x.insurance);
      parts = [partOf('family', loan - rest, y, n, { months: fam.subsidyMonths, rate: after })];
      if (rest > 0) parts.push(partOf('market', rest, marketRateOf(t, x.insurance), n));
    }
  } else parts = [partOf('market', loan, marketRateOf(t, x.insurance), n)];

  const pay = parts.reduce((s, p) => s + p.pay, 0);
  const payAfter = parts.some((p) => p.after) ? parts.reduce((s, p) => s + (p.after?.pay ?? p.pay), 0) : null;
  return { n, down, loan, parts, pay, payAfter, issue };
}

/** Переплата, доход, страхование и «всего в месяц» по расчёту r */
export function mortgageTotals(t: MortgageTerms, x: MortgageInput, r: MortgageResult = calcMortgage(t, x)): MortgageTotals {
  const insurance = x.insurance && r.parts.length ? Math.round((r.loan * t.insurancePct) / 100 / 12) : 0;
  return {
    overpay: r.parts.length ? r.parts.reduce((s, p) => s + paid(p, r.n), 0) - r.loan : 0,
    income: r.pay * 2,
    insurance,
    total: r.pay + insurance,
  };
}

export interface BudgetInput {
  /** платёж, ₽/мес */
  pay: number;
  downPct: number;
  termYears: number;
  prog: Prog;
  children: number;
  insurance: boolean;
}

/** Бюджет от платежа (10 §10.18.4): наибольшая цена квартиры, ₽ */
export function budget(t: MortgageTerms, x: BudgetInput): number {
  const n = x.termYears * 12;
  const m = marketRateOf(t, x.insurance);
  let L: number;
  if (x.prog === 'family' && t.family) {
    const limit = familyLimit(t, x.children);
    const y = familyRateOf(t, x.children, x.downPct, x.insurance);
    const A = annuity(limit, y, n);
    L = x.pay <= A ? pv(x.pay, y, n) : limit + (t.combo ? pv(x.pay - A, m, n) : 0);
    L = Math.min(L, t.family.maxLoan);
  } else L = pv(x.pay, m, n);
  return Math.floor(L / (1 - x.downPct / 100)); // вниз: «до X» не обещает лишнего (эталон № 20)
}

/** Метка «до X млн»: вниз до 0,1 млн (10 §10.18.4) — 25 814 811 → 25.8 */
export const budgetMln = (maxPrice: number) => Math.floor(maxPrice / 1e5) / 10;
