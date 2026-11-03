// Эталоны калькуляторов 10 §10.18.5 (допуск 0 ₽ и 0,001 п. п.; рынок 18,74, КС 14) — таблицей для двух реализаций:
// эталонной (ref.ts, тесты data) и боевой lib/{mortgage,psk,installment}.ts (buy импортирует этот файл в свои тесты).
// Входы — как в модуле: кредитом (№ 1–8, 17–19а) или ценой и взносом (№ 9–14, 19б); «→» — платёж с 181-го месяца.
import type { Children, ProgramId } from './ref.ts';

export const RATES = { marketRate: 18.74, keyRate: 14 } as const;

export interface LoanEtalon {
  n: string;
  loan: number;
  termYears: number;
  program: ProgramId;
  children?: Children;
  downPct?: number;
  insurance?: boolean;
  keyRate?: number;
  expect: {
    parts: number[];
    payment: number;
    paymentAfter?: number;
    rateAfter?: number;
    balanceAt?: number;
    overpay?: number;
    insurance?: number;
    total?: number;
    psk?: number[];
  };
}
export interface PriceEtalon extends Omit<LoanEtalon, 'loan'> {
  price: number;
  downPct: number;
  expect: LoanEtalon['expect'] & { loan?: number; income?: number };
}

/** № 2, 7, 8: формула annuity(S, y, n) */
export const ANNUITY: { n: string; S: number; y: number; months: number; expect: number }[] = [
  { n: '2', S: 12_000_000, y: 12, months: 360, expect: 123_434 },
  { n: '7', S: 1_200_000, y: 0, months: 12, expect: 100_000 },
  { n: '8', S: 1_000_000, y: 18.74, months: 1, expect: 1_015_617 },
];

export const BY_LOAN: LoanEtalon[] = [
  { n: '1', loan: 10_000_000, termYears: 20, program: 'market', expect: { parts: [160_049], payment: 160_049, overpay: 28_411_760 } },
  { n: '3', loan: 24_000_000, termYears: 30, program: 'family', children: 1, expect: { parts: [123_434, 188_111], payment: 311_545 } },
  {
    n: '4',
    loan: 12_000_000,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [123_434], payment: 123_434, paymentAfter: 151_051, rateAfter: 16, balanceAt: 10_284_686 },
  },
  {
    n: '5',
    loan: 12_000_000,
    termYears: 30,
    program: 'family',
    children: 1,
    downPct: 50,
    expect: { parts: [71_946], payment: 71_946, paymentAfter: 91_619, rateAfter: 10, balanceAt: 8_525_861 },
  },
  // P1 (D50): IT — на эталонной реализации, в калькуляторе MVP её нет
  { n: '6 (P1)', loan: 15_000_000, termYears: 30, program: 'it', expect: { parts: [53_960, 94_055], payment: 148_015 } },
  {
    n: '17',
    loan: 12_000_000,
    termYears: 30,
    program: 'family',
    children: 1,
    keyRate: 8,
    expect: { parts: [123_434], payment: 123_434, paymentAfter: 116_895, rateAfter: 11 },
  },
  {
    n: '18',
    loan: 10_000_000,
    termYears: 20,
    program: 'market',
    expect: { parts: [160_049], payment: 160_049, insurance: 4_167, total: 164_216 },
  },
  {
    n: '19а',
    loan: 11_670_000,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [120_039], payment: 120_039, paymentAfter: 146_897, psk: [12.881] },
  },
];

export const BY_PRICE: PriceEtalon[] = [
  {
    n: '9',
    price: 17_766_810,
    downPct: 20,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [123_434, 34_698], payment: 158_132, paymentAfter: 185_749, income: 316_264 },
  },
  {
    n: '10',
    price: 24_860_080,
    downPct: 30,
    termYears: 30,
    program: 'market',
    expect: { parts: [272_793], payment: 272_793, income: 545_586 },
  },
  {
    n: '12',
    price: 17_766_810,
    downPct: 50,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { loan: 8_883_405, parts: [53_261], payment: 53_261, paymentAfter: 67_824 },
  },
  {
    n: '13',
    price: 44_000_000,
    downPct: 50,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [71_946, 156_759], payment: 228_705, paymentAfter: 248_378 },
  },
  {
    n: '14',
    price: 28_646_400,
    downPct: 50,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [71_946, 36_418], payment: 108_364, paymentAfter: 128_037 },
  },
  {
    n: '19б',
    price: 19_450_000,
    downPct: 20,
    termYears: 30,
    program: 'family',
    children: 1,
    expect: { parts: [123_434, 55_806], payment: 179_240, paymentAfter: 206_857, psk: [12.881, 19.24] },
  },
];

/** № 15, 16: pskRange(program) — min/max по сетке D14 */
export const PSK_RANGE: { n: string; program: ProgramId; expect: [number, number] }[] = [
  { n: '15', program: 'family', expect: [4.5, 13.366] },
  { n: '16', program: 'market', expect: [19.24, 19.74] },
  { n: '16 (P1)', program: 'it', expect: [6.5, 7] },
];

/** № 20: бюджет от платежа 200 000 ₽/мес на 30 лет */
export const BUDGET: { n: string; program: 'market' | 'family'; children?: Children; downPct: number; expect: [number, number] }[] = [
  { n: '20а', program: 'family', children: 2, downPct: 25, expect: [25_814_811, 25.8] },
  { n: '20б', program: 'market', downPct: 30, expect: [18_226_351, 18.2] },
  { n: '20в', program: 'family', children: 1, downPct: 30, expect: [24_120_495, 24.1] },
  { n: '20г', program: 'family', children: 3, downPct: 30, expect: [31_904_171, 31.9] },
];

/** № 11: рассрочка 25 000 000, взнос 30 %, 18 мес.: помесячно и поквартально */
export const INSTALLMENT = {
  price: 25_000_000,
  downPct: 30,
  months: 18,
  monthly: { each: 972_222, count: 18, last: 972_226 },
  quarterly: { each: 2_916_667, count: 6, last: 2_916_665 },
} as const;

/** Предельный срок рассрочки при epoch 2026-11-01 (D104: последний платёж — до квартала ввода) */
export const INSTALLMENT_MAX = { 'tz-1': 4, 'tz-2': 10, 'oy-1': 10, 'oy-2': 19 } as const;
