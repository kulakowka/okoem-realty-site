// Числа, цены, площади, даты по правилам набора (30 §30.4.3, 50 §50.8): разряды — U+202F, перед ₽ м² % — U+00A0,
// диапазоны — короткое тире. Голый Node и без данных: модуль читают legend.ts, скрипты и тесты.
// «Сегодня» здесь не знают — даты приходят из lib/legend.ts (D7).

export const NBSP = ' ';
export const NNBSP = ' '; // разряды
export const NDASH = '–';
export const MINUS = '−';

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const ROMAN = ['I', 'II', 'III', 'IV'] as const;

/** 1250000 → «1 250 000» (U+202F); 2.7 → «2,7»; 4 знака — без разрядов при `group4: false` (годы) */
export function formatNumber(n: number, { decimals, group4 = true }: { decimals?: number; group4?: boolean } = {}): string {
  const fixed = decimals === undefined ? String(Math.abs(n)) : Math.abs(n).toFixed(decimals);
  const [int = '0', frac] = fixed.split('.');
  const grouped = !group4 && int.length <= 4 ? int : int.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  return `${n < 0 ? MINUS : ''}${grouped}${frac ? `,${frac}` : ''}`;
}

/** Одна цифра после запятой, «,0» не пишем: 64.8 → «64,8», 44 → «44» */
const dec1 = (n: number) => formatNumber(Math.round(n * 10) / 10);

/** «19 452 300 ₽» */
export const rub = (n: number) => `${formatNumber(Math.round(n))}${NBSP}₽`;

/** Миллионы с округлением вверх до 0,1 (цена «от»): 11 750 000 → «11,8» */
export const mln = (n: number) => formatNumber(Math.ceil(Math.round(n) / 1e5) / 10);

/** «от 11,8 млн ₽» */
export const fromMln = (n: number) => `от${NBSP}${mln(n)}${NBSP}млн${NBSP}₽`;

/** «390 тыс. ₽/м²» — цена метра в тысячах */
export const ppmText = (rubPerM2: number) => `${formatNumber(Math.round(rubPerM2 / 1000))}${NBSP}тыс.${NBSP}₽/м²`;

/** Площадь: 43.8 → «43,8 м²», 44 → «44 м²» */
export const area = (m2: number) => `${dec1(m2)}${NBSP}м²`;

/** Диапазон площадей: «36–186 м²» */
export const areaRange = (a: number, b: number) => (a === b ? area(a) : `${dec1(a)}${NDASH}${dec1(b)}${NBSP}м²`);

/** Проценты: 20 → «20 %» */
export const pct = (n: number) => `${formatNumber(n)}${NBSP}%`;

/**
 * Дальность вида (30 §30.11): < 1 км — метры шагом 50; до 10 — одна цифра после запятой; до 15 — целые; дальше — «15+ км».
 * 0.42 → «400 м», 1.4 → «1,4 км», 12 → «12 км», 18 → «15+ км»
 */
export function km(x: number): string {
  if (x < 1) return `${formatNumber(Math.max(50, Math.round((x * 1000) / 50) * 50))}${NBSP}м`;
  if (x > 15) return `15+${NBSP}км`;
  return `${x < 10 ? dec1(x) : formatNumber(Math.round(x))}${NBSP}км`;
}

const parts = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new Error(`format: не ISO-дата «${iso}»`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
};

/**
 * «1 ноября 2026» — токен `{asOf}` меты 50 §50.7–50.8 (title, description «… на {asOf}.»: «года» вытесняло бы из 160
 * графем «Застройщик — …» и «Сдача — …») и `{{d}}` легенды. Видимый текст, Dz, фиды, llms.txt — dateLegal() (D135)
 */
export function dateText(iso: string): string {
  const { y, m, d } = parts(iso);
  return `${d}${NBSP}${MONTHS_GEN[m - 1]} ${y}`;
}

/**
 * «1 ноября 2026 года» — {x:text} 70 §70.0 везде, где текст видит человек (D135): видимый текст, Dz, фиды, llms.txt.
 * Переопределить dateText() с «года» (буква D135) сразу нельзя: у data, buy, content, complex, lot после dateText() стоит
 * ручное « года» — 19 тестов и «года года» в текстах; зоны переходят на dateLegal(), затем dateText — без мета-формы
 */
export const dateLegal = (iso: string) => `${dateText(iso)}${NBSP}года`;

/** «14 ноября» — без года (чипы, тексты в пределах года) */
export function dayMonth(iso: string): string {
  const { m, d } = parts(iso);
  return `${d}${NBSP}${MONTHS_GEN[m - 1]}`;
}

/** «01.11.2026» */
export function dateShort(iso: string): string {
  const { y, m, d } = parts(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d)}.${p(m)}.${y}`;
}

/** «2026-11-01T00:00:00+03:00» — даты JSON-LD и article:*_time */
export const isoMsk = (iso: string) => `${iso.slice(0, 10)}T00:00:00+03:00`;

/** «октябрь 2026» */
export function monthText(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) throw new Error(`format: не месяц «${ym}»`);
  return `${MONTHS_NOM[Number(m[2]) - 1]} ${m[1]}`;
}

/** «2027-Q2» → «II кв. 2027» */
export function quarterText(q: string): string {
  const m = /^(\d{4})-Q([1-4])$/.exec(q);
  if (!m) throw new Error(`format: не квартал «${q}»`);
  return `${ROMAN[Number(m[2]) - 1]}${NBSP}кв.${NBSP}${m[1]}`;
}
/**
 * Срок ввода из нескольких очередей (D134 п. 5): «II и IV кв. 2027», «IV кв. 2027 и III кв. 2028», три и больше —
 * «с II кв. 2027 по III кв. 2028»; повторы схлопываются, порядок — по времени; один квартал — quarterText()
 */
export function quartersText(qs: readonly string[]): string {
  const xs = [...new Set(qs)].sort();
  const [a, b] = xs;
  if (!a) throw new Error('format: нет кварталов');
  if (!b) return quarterText(a);
  if (xs.length > 2) return `с ${quarterText(a)} по ${quarterText(xs.at(-1)!)}`;
  return a.slice(0, 4) === b.slice(0, 4)
    ? `${ROMAN[Number(a.slice(-1)) - 1]} и ${quarterText(b)}`
    : `${quarterText(a)} и ${quarterText(b)}`;
}

export interface Hours {
  from: string;
  to: string;
  off: readonly string[];
}
/** Часы работы: «ежедневно 10:00–21:00» (выходных в легенде нет) */
export const hoursText = (h: Hours) => `${h.off.length ? 'по будням' : 'ежедневно'} ${h.from}${NDASH}${h.to}`;
/** {company.hours:text} 70 §70.18: «ежедневно 10:00–21:00 по Москве» */
export const hoursLegal = (h: Hours) => `${hoursText(h)} по${NBSP}Москве`;
