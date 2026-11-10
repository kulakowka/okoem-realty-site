// Набор чисел островов калькуляторов (fmt.ts) = lib/format и lib/plural (30 §30.4.3): тот же текст в SSR и в браузере
import { describe, expect, it } from 'vitest';
import { formatNumber, pct, rub } from '~/lib/format';
import { FORMS, pluralForm } from '~/lib/plural';
import { NB, monthsS, num, pctS, plural, rubS, yearsS } from './fmt';

const NUMS = [0, 7, 999, 1000, 12_345, 1_250_000, 17_766_810, -15, -1_250_000, 18.74, 4.5, 0.25];

describe('fmt = lib/format', () => {
  it('num — разряды U+202F, запятая, минус U+2212', () => {
    for (const v of NUMS) expect(num(v)).toBe(formatNumber(v));
    for (const v of [4.5, 13.366, 19.24, 0]) expect(num(v, 3)).toBe(formatNumber(v, { decimals: 3 }));
    expect(num(1_250_000)).toBe('1\u202f250\u202f000');
    expect(num(-15)).toBe('−15');
  });
  it('rubS, pctS — U+00A0 перед ₽ и %; рубли округляются', () => {
    for (const v of [17_766_810.4, 17_766_810.6, 300_000, 0]) expect(rubS(v)).toBe(rub(v));
    for (const v of [20, 4.5, 100]) expect(pctS(v)).toBe(pct(v));
    expect(NB).toBe('\u00a0');
  });
  it('plural — формы ед., 2–4, мн. (11–14 — мн.)', () => {
    for (const n of [0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 112, 121])
      expect(plural(n, ...FORMS.year)).toBe(pluralForm(n, FORMS.year));
  });
  it('yearsS, monthsS', () => {
    expect([1, 3, 5, 11, 21, 30].map(yearsS)).toEqual(
      ['1 год', '3 года', '5 лет', '11 лет', '21 год', '30 лет'].map((s) => s.replace(' ', NB)),
    );
    expect([1, 2, 10, 19, 21].map(monthsS)).toEqual(
      ['1 месяц', '2 месяца', '10 месяцев', '19 месяцев', '21 месяц'].map((s) => s.replace(' ', NB)),
    );
  });
});
