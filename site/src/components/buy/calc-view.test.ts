// Тексты результата калькуляторов (70 §70.4.5, §70.5) на эталонах 10 §10.18.5; fmt = lib/format
import { describe, expect, it } from 'vitest';
import { formatNumber } from '~/lib/format';
import { budget, calcMortgage } from '~/lib/mortgage';
import { calcView, type CalcConfig } from './calc-view';
import { instView } from './inst-view';
import { num, rubS, yearsS } from './fmt';
import { TERMS } from './terms.fixture';

const N = ' ';
const G = (s: string) => s.replace(/ /g, ' '); // разряды
const cfg: CalcConfig = { t: TERMS, creditor: 'АО «Банк-партнёр» (демо), лицензия № 0000', label: 'кв. 214, корп. 2' };

describe('fmt = lib/format', () => {
  it('num, rubS, yearsS', () => {
    for (const v of [0, 7, 1250000, -15, 18.74, 4.5]) expect(num(v)).toBe(formatNumber(v));
    expect(num(4.5, 3)).toBe(formatNumber(4.5, { decimals: 3 }));
    expect(rubS(17_766_810.4)).toBe(`${G('17 766 810')}${N}₽`);
    expect([1, 3, 5, 11, 21, 30].map(yearsS)).toEqual(
      ['1 год', '3 года', '5 лет', '11 лет', '21 год', '30 лет'].map((s) => s.replace(' ', N)),
    );
  });
});

describe('calcView', () => {
  it('№ 19 комбо: два договора, ПСК частей, итог двумя периодами', () => {
    const { s, parts } = calcView(cfg, { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 1, insurance: true });
    expect(parts).toBe(2);
    expect(s.h0).toBe('Договор 1, «Семейная ипотека»: полная стоимость кредита этого расчёта');
    expect([s.psk0, s.psk1]).toEqual([`12,881${N}% годовых`, `19,240${N}% годовых`]);
    expect([s.pre0, s.pay0, s.then0]).toEqual([
      `${G('12 000 000')}${N}₽ — `,
      `${G('123 434')}${N}₽/мес`,
      `, с${N}16-го года — ${G('151 051')}${N}₽/мес`,
    ]);
    expect([s.pre1, s.pay1, s.then1]).toEqual([`${G('3 560 000')}${N}₽ — `, `${G('55 806')}${N}₽/мес`, '']);
    expect(s.cr1).toBe('Кредитор — АО «Банк-партнёр» (демо), лицензия № 0000');
    expect([s.sum, s['sum-then']]).toEqual([`Итого — ${G('179 240')}${N}₽/мес`, `первые 15${N}лет, затем ${G('206 857')}${N}₽/мес`]);
  });
  it('один договор: «первые 15 лет, затем», пример без «Договор»', () => {
    const { s, parts } = calcView(cfg, { price: 19_450_000, downPct: 40, termYears: 30, prog: 'family', children: 1, insurance: true });
    expect(parts).toBe(1);
    expect(s.h0).toBe('Полная стоимость кредита этого расчёта');
    expect([s.psk0, s.pay0, s.then0]).toEqual([
      `12,881${N}% годовых`,
      `${G('120 039')}${N}₽/мес`,
      `первые 15${N}лет, затем ${G('146 897')}${N}₽/мес`,
    ]);
    expect(s.ex).toBe(
      `Пример: кв. 214, корп. 2, ${G('19 450 000')}${N}₽; взнос 40${N}% — ${G('7 780 000')}${N}₽, кредит ${G('11 670 000')}${N}₽ на 30${N}лет, 1${N}ребёнок, со страхованием жизни.`,
    );
    expect(s.sum).toBe('');
  });
  it('ошибка ввода — без договоров и без бюджета', () => {
    const v = calcView(
      { ...cfg, t: { ...TERMS, combo: false } },
      { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 1, insurance: true },
    );
    expect([v.parts, v.budget, v.s.budget]).toEqual([0, 0, '']);
    expect(v.s.issue).toBe(
      `Лимит программы — ${G('12 000 000')}${N}₽. Чтобы взять весь кредит по программе, увеличьте взнос до ${G('7 450 000')}${N}₽.`,
    );
  });
  it('«Покажу квартиры до X» = бюджет от платежа расчёта (10 §10.18.4) с точностью до округления платежа', () => {
    for (const [price, prog, downPct] of [
      [12_480_000, 'market', 20],
      [17_766_810, 'family', 20],
      [44_000_000, 'family', 50],
    ] as const) {
      const x = { price, downPct, termYears: 30, prog, children: 1, insurance: true };
      const v = calcView(cfg, x);
      expect(Math.abs(budget(TERMS, { ...x, pay: calcMortgage(TERMS, x).pay }) - price)).toBeLessThanOrEqual(100); // ±0,5 ₽/мес × pv
      expect(v.budget).toBe(Math.floor(price / 1e5) / 10);
    }
    expect(calcView(cfg, { price: 12_480_000, downPct: 20, termYears: 20, prog: 'market', children: 1, insurance: true }).s.budget).toBe(
      `Покажу квартиры до 12,4${N}млн${N}₽`,
    );
  });
});

describe('instView', () => {
  it('№ 11 поквартально: 6 ежеквартальных платежей, последний — до даты', () => {
    const c = {
      q: [{ id: 'tz-2', label: 'Тихий затон, 2-я очередь', start: '2026-11-01', max: 18, downMin: 30, ready: 'IV кв. 2027' }],
      label: 'квартира',
    };
    const v = instView(c, { price: 25_000_000, downPct: 30, months: 18, step: 3, qi: 0 });
    expect([v.pay, v.per, v.last, v.date]).toEqual([`${G('2 916 667')}${N}₽`, 'в квартал', `${G('2 916 665')}${N}₽`, `1${N}мая 2028 года`]);
    expect(v.ex).toBe(
      `Пример: квартира, ${G('25 000 000')}${N}₽. Первый взнос — 30${N}%, ${G('7 500 000')}${N}₽, после регистрации ДДУ. Остаток ${G('17 500 000')}${N}₽ — 6${N}ежеквартальных платежей по ${G('2 916 667')}${N}₽, последний — не позднее 1${N}мая 2028 года.`,
    );
  });
});
