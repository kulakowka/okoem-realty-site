import { describe, expect, it } from 'vitest';
import {
  area,
  areaRange,
  dateLegal,
  dateShort,
  dateText,
  quartersText,
  dayMonth,
  formatNumber,
  fromMln,
  hoursLegal,
  hoursText,
  isoMsk,
  km,
  mln,
  monthText,
  pct,
  ppmText,
  quarterText,
  rub,
} from './format.ts';

const NB = ' ';
const NN = ' ';

describe('format: числа и деньги', () => {
  it('разряды U+202F, дробь с запятой, минус — U+2212', () => {
    expect(formatNumber(19452300)).toBe(`19${NN}452${NN}300`);
    expect(formatNumber(2.7)).toBe('2,7');
    expect(formatNumber(1234)).toBe(`1${NN}234`);
    expect(formatNumber(2026, { group4: false })).toBe('2026');
    expect(formatNumber(-5)).toBe('−5');
    expect(formatNumber(3.16, { decimals: 1 })).toBe('3,2');
  });
  it('рубли и миллионы «от» (округление вверх до 0,1)', () => {
    expect(rub(19452300)).toBe(`19${NN}452${NN}300${NB}₽`);
    expect(mln(11_750_000)).toBe('11,8');
    expect(mln(11_800_000)).toBe('11,8');
    expect(mln(11_800_001)).toBe('11,9');
    expect(mln(251_000_000)).toBe('251');
    expect(fromMln(9_400_000)).toBe(`от${NB}9,4${NB}млн${NB}₽`);
  });
  it('₽/м², площадь, проценты', () => {
    expect(ppmText(389_600)).toBe(`390${NB}тыс.${NB}₽/м²`);
    expect(area(43.8)).toBe(`43,8${NB}м²`);
    expect(area(44)).toBe(`44${NB}м²`);
    expect(area(64.84)).toBe(`64,8${NB}м²`);
    expect(areaRange(36, 186)).toBe(`36–186${NB}м²`);
    expect(areaRange(44, 44)).toBe(`44${NB}м²`);
    expect(pct(20)).toBe(`20${NB}%`);
  });
});

describe('format: дальность вида (30 §30.11)', () => {
  it.each([
    [0.42, `400${NB}м`],
    [0.02, `50${NB}м`],
    [0.975, `1${NN}000${NB}м`],
    [1, `1${NB}км`],
    [1.44, `1,4${NB}км`],
    [9.96, `10${NB}км`],
    [12, `12${NB}км`],
    [14.6, `15${NB}км`],
    [15, `15${NB}км`],
    [18, `15+${NB}км`],
  ])('%f → %s', (x, s) => {
    expect(km(x)).toBe(s);
  });
});

describe('format: даты', () => {
  it('текстом, коротко, ISO МСК', () => {
    expect(dateText('2026-11-01')).toBe(`1${NB}ноября 2026`);
    expect(dateText('2027-03-08')).toBe(`8${NB}марта 2027`);
    expect(dayMonth('2026-11-14')).toBe(`14${NB}ноября`);
    expect(dateShort('2026-11-01')).toBe('01.11.2026');
    expect(isoMsk('2026-11-01')).toBe('2026-11-01T00:00:00+03:00');
  });
  it('{x:text} видимого текста — с «года» (D135), {asOf} меты 50 — без', () => {
    expect(dateLegal('2026-11-01')).toBe(`1${NB}ноября 2026${NB}года`);
    expect(dateText('2026-11-01')).not.toMatch(/года/);
  });
  it('срок из нескольких очередей (D134 п. 5)', () => {
    expect(quartersText(['2027-Q4', '2027-Q2'])).toBe(`II и IV${NB}кв.${NB}2027`);
    expect(quartersText(['2027-Q4', '2028-Q3'])).toBe(`IV${NB}кв.${NB}2027 и III${NB}кв.${NB}2028`);
    expect(quartersText(['2027-Q2', '2028-Q3', '2027-Q4'])).toBe(`с II${NB}кв.${NB}2027 по III${NB}кв.${NB}2028`);
    expect(quartersText(['2027-Q2', '2027-Q2'])).toBe(`II${NB}кв.${NB}2027`);
  });
  it('месяц и квартал', () => {
    expect(monthText('2026-10')).toBe('октябрь 2026');
    expect(quarterText('2027-Q2')).toBe(`II${NB}кв.${NB}2027`);
    expect(quarterText('2028-Q4')).toBe(`IV${NB}кв.${NB}2028`);
    expect(() => quarterText('2028-Q5')).toThrow();
    expect(() => dateText('01.11.2026')).toThrow();
  });
  it('часы работы', () => {
    expect(hoursText({ from: '10:00', to: '21:00', off: [] })).toBe('ежедневно 10:00–21:00');
    expect(hoursLegal({ from: '10:00', to: '21:00', off: [] })).toBe(`ежедневно 10:00–21:00 по${NB}Москве`);
  });
});
