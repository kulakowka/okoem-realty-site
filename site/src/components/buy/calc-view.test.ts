// Тексты результата калькулятора ипотеки (70 §70.4.5) на эталонах 10 §10.18.5; набор чисел — fmt.test.ts, рассрочка — inst-view.test.ts
import { describe, expect, it } from 'vitest';
import { budget, calcMortgage } from '~/lib/mortgage';
import { calcView, type CalcConfig } from './calc-view';
import { CALC_TEXTS, PRICE_ERR } from './calc-texts';
import { TERMS } from './terms.fixture';

const N = ' ';
const G = (s: string) => s.replace(/ /g, ' '); // разряды
/** короткое слово (предлог, частица) и обычный пробел после него — оно повиснет в конце строки */
const SHORT = /(?:^|[\s«(])[а-яё]{1,2} /u;
const cfg: CalcConfig = { t: TERMS, texts: CALC_TEXTS, creditor: 'АО «Банк-партнёр» (демо)', label: 'кв. 214, корп. 2' };

describe('calcView', () => {
  it('№ 19 комбо: два договора, ПСК частей, итог двумя периодами', () => {
    const { s, parts } = calcView(cfg, { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 1, insurance: true });
    expect(parts).toBe(2);
    expect(s.h0).toBe('Договор 1, «Семейная ипотека»: полная стоимость кредита этого расчёта');
    expect([s.psk0, s.psk1]).toEqual([`12,881${N}% годовых`, `19,240${N}% годовых`]);
    expect([s.pre0, s.pay0, s.then0]).toEqual([
      `${G('12 000 000')}${N}₽${N}— `,
      `${G('123 434')}${N}₽/мес`,
      `, с${N}16\u2011го${N}года${N}—${N}${G('151 051')}${N}₽/мес`, // строкой; U+2011 — не «16-» / «го»
    ]);
    expect([s.pre1, s.pay1, s.then1]).toEqual([`${G('3 560 000')}${N}₽${N}— `, `${G('55 806')}${N}₽/мес`, '']);
    expect(s.cr1).toBe(`Кредитор${N}— АО «Банк-партнёр» (демо)`); // 70 §70.4.5: имя; лицензия — в body
    expect([s.sum, s['sum-then']]).toEqual([`Итого${N}— ${G('179 240')}${N}₽/мес`, `первые 15${N}лет, затем ${G('206 857')}${N}₽/мес`]);
  });
  it('[sep-lead]: перед «—» и «·» — неразрывный пробел (тире не начинает строку); после предлога в 1–2 буквы — тоже', () => {
    for (const x of [
      { price: 19_450_000, downPct: 20, prog: 'family', children: 1, insurance: true },
      { price: 19_450_000, downPct: 40, prog: 'market', children: 1, insurance: false },
      { price: 60_000_000, downPct: 20, prog: 'family', children: 5, insurance: true },
      { price: 400_000, downPct: 20, prog: 'market', children: 1, insurance: true },
    ] as const) {
      const v = calcView(cfg, { ...x, termYears: 30 });
      for (const t of [...Object.values(v.s), v.live]) {
        expect(t, t).not.toMatch(/ [—·]/u);
        expect(t, t).not.toMatch(SHORT); // «на / 30 лет», «со / страхованием», «до / 11,7 млн ₽» (ревью r3 design P2-1)
      }
    }
    // ошибки ввода — из calc-texts (тексты острова)
    for (const t of Object.values(CALC_TEXTS).filter((t): t is string => typeof t === 'string')) expect(t, t).not.toMatch(SHORT);
  });
  it('ошибка поля цены — пределы 10 §10.18.2 из PRICE (литерала в шаблонах нет)', () =>
    expect(PRICE_ERR).toBe(`Цена${N}— от${N}1 до${N}500${N}млн${N}₽`));
  it('программа и data-ctx заявки: комбо — по числу договоров, дети — только у семейной', () => {
    const x = { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 2, insurance: true } as const;
    const combo = calcView(cfg, x);
    expect(combo.program).toBe('combo');
    expect(JSON.parse(combo.ctx)).toEqual({ purchase: 'family', calc: { program: 'combo', downPct: 20, kids: 2 } });
    const m = calcView(cfg, { ...x, prog: 'market' });
    expect(m.program).toBe('market');
    expect(JSON.parse(m.ctx)).toEqual({ purchase: 'mortgage', calc: { program: 'market', downPct: 20 } });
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
      `Пример: кв. 214, корп. 2, ${G('19 450 000')}${N}₽; взнос 40${N}%${N}— ${G('7 780 000')}${N}₽, кредит ${G('11 670 000')}${N}₽ на${N}30${N}лет, 1${N}ребёнок, со${N}страхованием жизни.`,
    );
    expect(s.sum).toBe('');
  });
  it('ошибка ввода — без договоров и без бюджета', () => {
    const v = calcView(
      { ...cfg, t: { ...TERMS, combo: false } },
      { price: 19_450_000, downPct: 20, termYears: 30, prog: 'family', children: 1, insurance: true },
    );
    expect([v.parts, v.budget, v.s['budget-t']]).toEqual([0, 0, '']);
    expect(v.s.issue).toBe(
      `Лимит программы${N}— ${G('12 000 000')}${N}₽. Чтобы взять весь кредит по${N}программе, увеличьте взнос до${N}${G('7 450 000')}${N}₽.`,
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
    expect(
      calcView(cfg, { price: 12_480_000, downPct: 20, termYears: 20, prog: 'market', children: 1, insurance: true }).s['budget-t'],
    ).toBe(`Покажу квартиры до${N}12,4${N}млн${N}₽`);
  });
});
