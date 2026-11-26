// Тексты результата рассрочки (70 §70.5): помесячно и поквартально, склонения, «не позднее {дата} года»; № 11 — 10 §10.18.5
import { describe, expect, it } from 'vitest';
import { instView, type InstConfig } from './inst-view';

const N = '\u00a0';
const G = (s: string) => s.replace(/ /g, '\u202f'); // разряды
const c: InstConfig = {
  q: [
    {
      id: 'tz-2',
      zhk: 'tz',
      label: 'Тихий затон, очередь 2',
      start: '2026-11-01',
      max: 18,
      downMin: 30,
      ready: 'IV кв. 2027',
      from: 9_000_000,
    },
  ],
  label: 'квартира',
};
const at = (months: number, step: 1 | 3, price = 10_000_000, downPct = 30) => instView(c, { price, downPct, months, step, qi: 0 });

describe('instView (70 §70.5)', () => {
  it('№ 11 поквартально: 6 ежеквартальных платежей, последний — до даты', () => {
    const v = at(18, 3, 25_000_000);
    expect([v.pay, v.per, v.last, v.date]).toEqual([
      `${G('2 916 667')}${N}₽`,
      `в${N}квартал`,
      `${G('2 916 665')}${N}₽`,
      `1${N}мая 2028${N}года`,
    ]);
    expect(v.ex).toBe(
      `Пример: квартира, ${G('25 000 000')}${N}₽. Первый взнос${N}— 30${N}%, ${G('7 500 000')}${N}₽, после регистрации ДДУ. Остаток ${G('17 500 000')}${N}₽${N}— 6${N}ежеквартальных платежей по${N}${G('2 916 667')}${N}₽, последний${N}— не${N}позднее 1${N}мая 2028${N}года.`,
    );
  });
  it('помесячно: платёж «в месяц», взнос и остаток, последний платёж — остаток после равных', () => {
    const v = at(4, 1);
    expect([v.pay, v.per, v.downV, v.down, v.rest, v.last]).toEqual([
      `${G('1 750 000')}${N}₽`,
      `в${N}месяц`,
      `30${N}%${N}· ${G('3 000 000')}${N}₽`,
      `30${N}%${N}— ${G('3 000 000')}${N}₽`,
      `${G('7 000 000')}${N}₽${N}— 4${N}платежа`,
      `${G('1 750 000')}${N}₽`,
    ]);
    expect(v.date).toBe(`1${N}марта 2027${N}года`); // 01.11.2026 + 4 мес.
    expect(v.ex).toContain(`4${N}ежемесячных платежа по${N}`);
  });
  it('склонения: 1 платёж, 21 платёж, 5 платежей; ежеквартальный — тоже', () => {
    expect(at(3, 3).ex).toContain(`1${N}ежеквартальный платёж по${N}`);
    expect(at(3, 3).rest).toMatch(new RegExp(`— 1${N}платёж$`, 'u'));
    expect(at(21, 1).ex).toContain(`21${N}ежемесячный платёж по${N}`);
    expect(at(5, 1).ex).toContain(`5${N}ежемесячных платежей по${N}`);
    expect(at(6, 3).ex).toContain(`2${N}ежеквартальных платежа по${N}`);
  });
  it('[sep-lead]: перед «—» и «·» — неразрывный пробел; после предлога или частицы в 1–2 буквы — тоже', () => {
    for (const v of [at(18, 3, 25_000_000), at(4, 1), at(21, 1)])
      for (const t of Object.values(v)) {
        expect(t, t).not.toMatch(/ [—·]/u);
        expect(t, t).not.toMatch(/(?:^|[\s«(])[а-яё]{1,2} /u); // «не / позднее», «по / 360 255 ₽» (ревью r3 design P2-1)
      }
  });
  it('data-ctx «Обсудить рассрочку»: способ, ЖК очереди и взнос расчёта', () =>
    expect(JSON.parse(at(4, 1, 10_000_000, 45).ctx)).toEqual({ purchase: 'installment', zhk: 'tz', calc: { downPct: 45 } }));
  it('сумма платежей = остаток (последний добирает округление)', () => {
    const v = at(7, 1, 9_999_999);
    const n = (s: string) => Number(s.replace(/\D/g, ''));
    expect(n(v.pay) * 6 + n(v.last)).toBe(9_999_999 - Math.round(9_999_999 * 0.3));
  });
});
