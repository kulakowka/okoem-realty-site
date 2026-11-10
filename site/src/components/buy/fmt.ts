// Набор чисел для текстов калькуляторов в браузере (30 §30.4.3, как lib/format): разряды U+202F, перед ₽ % и словом —
// U+00A0, минус U+2212. Свой модуль: острову не нужны месяцы и прочее из format.ts; fmt.test.ts сверяет с formatNumber.
export const NB = ' ';

/** Пределы цены калькуляторов (10 §10.18.2): 1–500 млн ₽; вне — расчёт по последней верной цене, ошибка у поля */
export const PRICE = [1e6, 5e8] as const;

/** 1250000 → «1 250 000»; 4.5 при d = 3 → «4,500» */
export function num(v: number, d?: number): string {
  const [i = '0', f] = (d === undefined ? String(Math.abs(v)) : Math.abs(v).toFixed(d)).split('.');
  return `${v < 0 ? '−' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${f ? `,${f}` : ''}`;
}

/** Форма после числа: 1 год · 2 года · 5 лет */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = n % 100;
  const b = n % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}

/** «17 766 810 ₽» */
export const rubS = (v: number) => `${num(Math.round(v))}${NB}₽`;
/** «20 %» */
export const pctS = (v: number) => `${num(v)}${NB}%`;
/** «30 лет» */
export const yearsS = (n: number) => `${n}${NB}${plural(n, 'год', 'года', 'лет')}`;
/** «10 месяцев» */
export const monthsS = (n: number) => `${n}${NB}${plural(n, 'месяц', 'месяца', 'месяцев')}`;
