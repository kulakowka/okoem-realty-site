// Рассрочка застройщика (10 §10.18.6, D50, D104): только очереди sale; взнос в start = max(asOf, salesStart), затем
// ⌊months/step⌋ платежей в addMonths(start, k·step) по round((price − down)/count), последний — остаток, Σ = price.
// Последний платёж — до первого дня квартала ввода. Цена — как при 100 % оплате (D11). Даты — ISO YYYY-MM-DD.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Дата + m месяцев; день — не больше длины месяца (31.01 + 1 → 28/29.02) */
export function addMonths(iso: string, m: number): string {
  const x = ISO.exec(iso);
  if (!x) throw new Error(`installment: не ISO-дата «${iso}»`);
  const total = Number(x[1]) * 12 + Number(x[2]) - 1 + m;
  const y = Math.floor(total / 12);
  const mo = total - y * 12;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const p = (v: number) => String(v).padStart(2, '0');
  return `${y}-${p(mo + 1)}-${p(Math.min(Number(x[3]), last))}`;
}

/** Первый день квартала «2027-Q2» → «2027-04-01» */
export function quarterStart(q: string): string {
  const x = /^(\d{4})-Q([1-4])$/.exec(q);
  if (!x) throw new Error(`installment: не квартал «${q}»`);
  return `${x[1]}-${String((Number(x[2]) - 1) * 3 + 1).padStart(2, '0')}-01`;
}

/** Наибольший срок, мес.: addMonths(start, m) < первого дня квартала ввода; число в данных — потолок */
export function maxMonths(start: string, readyQuarter: string, max: number | 'auto' = 'auto'): number {
  const deadline = quarterStart(readyQuarter);
  let m = 0;
  while (addMonths(start, m + 1) < deadline) m++;
  return max === 'auto' ? m : Math.min(m, max);
}

/** Рассрочки нет при сроке меньше трёх месяцев */
export const MIN_MONTHS = 3;

export type Step = 1 | 3;

export interface ScheduleInput {
  price: number;
  downPct: number;
  months: number;
  step: Step;
  /** дата взноса: max(asOf, salesStart) */
  start: string;
}

export interface Schedule {
  down: number;
  rest: number;
  count: number;
  /** платёж; последний — last (остаток) */
  pay: number;
  last: number;
  /** даты платежей после взноса, k = 1…count */
  dates: string[];
}

/** График: взнос, count платежей по pay и последний — остаток; Σ = price */
export function schedule(x: ScheduleInput): Schedule {
  const down = Math.round((x.price * x.downPct) / 100);
  const rest = x.price - down;
  const count = Math.max(1, Math.floor(x.months / x.step));
  const pay = Math.round(rest / count);
  return {
    down,
    rest,
    count,
    pay,
    last: rest - pay * (count - 1),
    dates: Array.from({ length: count }, (_, k) => addMonths(x.start, (k + 1) * x.step)),
  };
}
