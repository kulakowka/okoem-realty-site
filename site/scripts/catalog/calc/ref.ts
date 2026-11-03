// Эталонная реализация калькуляторов (10 §10.18, D14, D15, D50, D104) — не боевая: боевые lib/{mortgage,psk,
// installment}.ts пишет buy. Здесь — формулы модуля дословно, чтобы эталоны 10 §10.18.5 и диапазоны ПСК были
// проверены на данных (mortgage-programs.json или эталон MORTGAGE_REF) и buy сверял свою реализацию с etalons.ts.
import type { MortgagePrograms } from '../../../src/types/catalog.ts';

type Program = MortgagePrograms['programs'][number];
export type ProgramId = 'market' | 'family' | 'it';
export type Children = 1 | 2 | 3 | 4 | 5;

// ── Формулы 10 §10.18.1 (y — % годовых, n — месяцы) ──

export const annuity = (S: number, y: number, n: number) => {
  const r = y / 1200;
  return y === 0 ? S / n : (S * r) / (1 - (1 + r) ** -n);
};
export const balance = (S: number, y: number, P: number, k: number) => {
  const r = y / 1200;
  return y === 0 ? S - P * k : S * (1 + r) ** k - (P * ((1 + r) ** k - 1)) / r;
};
export const pv = (P: number, y: number, n: number) => {
  const r = y / 1200;
  return y === 0 ? P * n : (P * (1 - (1 + r) ** -n)) / r;
};

/** Рынок и КС на дату расчёта (market.json, не сдвигается) */
export interface Rates {
  marketRate: number;
  keyRate: number;
}

const program = (mp: MortgagePrograms, id: ProgramId): Program => {
  const p = mp.programs.find((x) => x.id === id);
  if (!p) throw new Error(`calc: нет программы ${id}`);
  return p;
};
const rateOf = (p: Program, r: Rates) => (p.rate === 'market' ? r.marketRate : (p.rate ?? NaN));

/** Часть кредита: ставка до и после льготного срока (семейная — 180 мес., D15) */
export interface PartPlan {
  id: ProgramId;
  loan: number;
  rate: number;
  /** ставка с месяца `after.from + 1`; нет — одна ставка весь срок */
  after?: { from: number; rate: number };
}

/**
 * Состав кредита (10 §10.18.2): рынок — одна часть; семейная — min(loan, limit) по льготной ставке, остаток — рынок
 * (комбо `family+market`, two-contracts); IT (P1) — min(loan, prefLimit), остаток — рынок. Без страховки +1 п. п.
 * ко всем ставкам, в том числе после 180-го месяца: y' = min(y + plusPp, КС + keyPlusPp) + штраф.
 */
export function parts(
  o: { loan: number; termYears: number; program: ProgramId; children?: Children; downPct?: number; insurance?: boolean },
  mp: MortgagePrograms,
  r: Rates,
): PartPlan[] {
  const pen = o.insurance === false ? mp.insurance.refusalPenaltyPp : 0;
  const n = o.termYears * 12;
  const mkt = (loan: number): PartPlan => ({ id: 'market', loan, rate: r.marketRate + pen });
  const p = program(mp, o.program);
  if (o.program === 'market') return [mkt(o.loan)];
  if (o.program === 'family') {
    const row = p.rates?.find((x) => x.children === (o.children ?? 1));
    if (!row) throw new Error('calc: нет ставки семейной на это число детей');
    const y = (o.downPct ?? 0) >= 50 && p.rateDown50 !== undefined ? Math.min(row.rate, p.rateDown50) : row.rate;
    const L1 = Math.min(o.loan, row.limit);
    const months = p.subsidyMonths ?? n;
    const after =
      n > months && p.rateAfter
        ? { from: months, rate: Math.min(y + p.rateAfter.plusPp, r.keyRate + p.rateAfter.keyPlusPp) + pen }
        : undefined;
    const first: PartPlan = { id: 'family', loan: L1, rate: y + pen, ...(after ? { after } : {}) };
    return o.loan > L1 ? [first, mkt(o.loan - L1)] : [first];
  }
  const L1 = Math.min(o.loan, p.prefLimit ?? o.loan);
  const first: PartPlan = { id: 'it', loan: L1, rate: rateOf(p, r) + pen };
  return o.loan > L1 ? [first, mkt(o.loan - L1)] : [first];
}

/** Платёж части: P до льготного срока, P' после (два платежа, D15); округление — Math.round каждой части (D104) */
export function partPayments(part: PartPlan, n: number): { payment: number; after: number | null; balanceAt: number | null } {
  const P = annuity(part.loan, part.rate, n);
  if (!part.after) return { payment: Math.round(P), after: null, balanceAt: null };
  const B = balance(part.loan, part.rate, P, part.after.from);
  return { payment: Math.round(P), after: Math.round(annuity(B, part.after.rate, n - part.after.from)), balanceAt: Math.round(B) };
}

export interface MortgageResult {
  down: number;
  loan: number;
  parts: (PartPlan & { payment: number; paymentAfter: number | null; balanceAt: number | null })[];
  /** итог = сумма округлённых частей (D104) */
  payment: number;
  paymentAfter: number | null;
  /** «Нужный доход» = платёж × 2 */
  income: number;
  /** страхование за первый месяц = round(loan · 0,5 % / 12) */
  insurance: number;
  /** «Всего в месяц» = платёж + страхование */
  total: number;
  /** переплата = Σ показанных платежей − кредит */
  overpay: number;
}
export type MortgageError =
  { error: 'price' | 'down' | 'minLoan' } | { error: 'maxLoan'; downTo: number /* «Увеличьте взнос до {price − 30 000 000} ₽» */ };

/** Расчёт по цене и взносу (10 §10.18.1–10.18.2); срок вне 3–30 лет приводится к границе (D17) */
export function mortgage(
  o: { price: number; downPct: number; termYears: number; program: ProgramId; children?: Children; insurance?: boolean },
  mp: MortgagePrograms,
  r: Rates,
): MortgageResult | MortgageError {
  const p = program(mp, o.program);
  if (o.price < 1e6 || o.price > 500e6) return { error: 'price' };
  if (o.downPct < p.minDownPct) return { error: 'down' };
  const down = Math.round((o.price * o.downPct) / 100);
  const loan = o.price - down;
  if (loan < p.minLoan) return { error: 'minLoan' };
  if (p.maxLoan !== undefined && o.program === 'family' && loan > p.maxLoan) return { error: 'maxLoan', downTo: o.price - p.maxLoan };
  const termYears = Math.min(p.maxTermYears, Math.max(p.minTermYears, o.termYears));
  return byLoan({ loan, termYears, program: o.program, children: o.children, downPct: o.downPct, insurance: o.insurance }, mp, r, down);
}

/** Расчёт по сумме кредита (эталоны № 1–8 заданы кредитом) */
export function byLoan(
  o: { loan: number; termYears: number; program: ProgramId; children?: Children; downPct?: number; insurance?: boolean },
  mp: MortgagePrograms,
  r: Rates,
  down = 0,
): MortgageResult {
  const n = o.termYears * 12;
  const list = parts(o, mp, r).map((x) => {
    const pp = partPayments(x, n);
    return { ...x, payment: pp.payment, paymentAfter: pp.after, balanceAt: pp.balanceAt };
  });
  const payment = list.reduce((s, x) => s + x.payment, 0);
  const anyAfter = list.some((x) => x.paymentAfter !== null);
  const paymentAfter = anyAfter ? list.reduce((s, x) => s + (x.paymentAfter ?? x.payment), 0) : null;
  const shown = list.reduce(
    (s, x) => s + (x.after ? x.payment * x.after.from + (x.paymentAfter ?? 0) * (n - x.after.from) : x.payment * n),
    0,
  );
  const insurance = o.insurance === false ? 0 : Math.round((o.loan * mp.insurance.lifePctYear) / 100 / 12);
  return {
    down,
    loan: o.loan,
    parts: list,
    payment,
    paymentAfter,
    income: payment * 2,
    insurance,
    total: payment + insurance,
    overpay: shown - o.loan,
  };
}

// ── ПСК (10 §10.18.3, D14) ──

/**
 * ПСК части: поток t = 0 → −L; t = 1…n → P_t + B_{t−1}·ins/1200 (ins = lifePctYear со страховкой, иначе 0 и ставка
 * +1 п. п.); i — корень Σ CF_t/(1 + i)^t = 0 бисекцией по [0; 0,1] за 200 итераций; ПСК = i·12·100, три знака
 */
export function psk(part: PartPlan, n: number, insPctYear: number): number {
  const flows: number[] = [];
  let B = part.loan;
  let rate = part.rate;
  let P = annuity(B, rate, n);
  for (let t = 1; t <= n; t++) {
    if (part.after && t === part.after.from + 1) {
      rate = part.after.rate;
      P = annuity(B, rate, n - part.after.from);
    }
    flows.push(P + (B * insPctYear) / 1200);
    B = B * (1 + rate / 1200) - P;
  }
  const npv = (i: number) => flows.reduce((s, cf, k) => s + cf / (1 + i) ** (k + 1), -part.loan);
  let lo = 0;
  let hi = 0.1;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1200 * 1000) / 1000;
}

/** Диапазон ПСК программы по сетке D14: дети 1…5, взнос {minDownPct, 50 %}, срок 3…30 лет, страховка да/нет */
export function pskRange(id: ProgramId, mp: MortgagePrograms, r: Rates): [number, number] {
  const p = program(mp, id);
  const kids: (Children | undefined)[] = id === 'family' ? [1, 2, 3, 4, 5] : [undefined];
  const downs = [p.minDownPct, 50];
  let min = Infinity;
  let max = -Infinity;
  for (const children of kids)
    for (const downPct of downs)
      for (let termYears = p.minTermYears; termYears <= p.maxTermYears; termYears++)
        for (const insurance of [true, false]) {
          // ПСК не зависит от суммы: льготная часть — на лимите (у комбо у каждой части свой диапазон)
          const [first] = parts({ loan: 1e6, termYears, program: id, children, downPct, insurance }, mp, r);
          const v = psk(first!, termYears * 12, insurance ? mp.insurance.lifePctYear : 0);
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
  return [min, max];
}

// ── Бюджет от платежа (10 §10.18.4) ──

/** «Покажу квартиры до X млн»: максимум цены при платеже P; метка — floor(maxPrice/1e5)/10 */
export function budget(
  o: { payment: number; termYears: number; downPct: number; program: 'market' | 'family'; children?: Children },
  mp: MortgagePrograms,
  r: Rates,
): { loan: number; maxPrice: number; label: number } {
  const n = o.termYears * 12;
  let L: number;
  if (o.program === 'market') L = pv(o.payment, r.marketRate, n);
  else {
    const p = program(mp, 'family');
    const row = p.rates?.find((x) => x.children === (o.children ?? 1));
    if (!row) throw new Error('calc: нет ставки семейной');
    const y = o.downPct >= 50 && p.rateDown50 !== undefined ? Math.min(row.rate, p.rateDown50) : row.rate;
    const A = annuity(row.limit, y, n);
    L = o.payment <= A ? pv(o.payment, y, n) : row.limit + pv(o.payment - A, r.marketRate, n);
    if (p.maxLoan !== undefined) L = Math.min(L, p.maxLoan);
  }
  const maxPrice = Math.floor(L / (1 - o.downPct / 100));
  return { loan: L, maxPrice, label: Math.floor(maxPrice / 1e5) / 10 };
}

// ── Рассрочка (10 §10.18.6, D50, D104) ──

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
/** + k месяцев (день месяца сохраняется; 31-е → последний день короткого месяца) */
export function addMonths(date: string, k: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + k + 1, 0)).getUTCDate();
  return iso(y, m - 1 + k, Math.min(d, last));
}
/** Первый день квартала «2027-Q2» → «2027-04-01» */
export const quarterStart = (q: string) => {
  const [y, n] = q.split('-Q').map(Number) as [number, number];
  return iso(y, (n - 1) * 3, 1);
};

/** Предельный срок 'auto': max m при addMonths(start, m) < первого дня квартала ввода; < 3 — рассрочки нет (null) */
export function maxMonths(o: { asOf: string; salesStart?: string; readyQuarter: string }): number | null {
  const start = o.salesStart && o.salesStart > o.asOf ? o.salesStart : o.asOf;
  const deadline = quarterStart(o.readyQuarter);
  let m = 0;
  while (addMonths(start, m + 1) < deadline) m++;
  return m < 3 ? null : m;
}

/** График: взнос в start, ⌊months/step⌋ платежей по round((price − down)/count), последний — остаток; Σ = price */
export function schedule(o: { price: number; downPct: number; months: number; step: 1 | 3; start: string }) {
  const down = Math.round((o.price * o.downPct) / 100);
  const count = Math.floor(o.months / o.step);
  if (count < 1) throw new Error('calc: рассрочка короче шага');
  const each = Math.round((o.price - down) / count);
  const rows = Array.from({ length: count }, (_, k) => ({
    date: addMonths(o.start, (k + 1) * o.step),
    amount: k === count - 1 ? o.price - down - each * (count - 1) : each,
  }));
  return { down, payments: rows };
}
