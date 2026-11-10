import { describe, expect, it } from 'vitest';
import { dayLong, inHours, msk, onAirText, slotDate, slotsOf, weekDays, whenText, type Hours } from './hours';
import { company } from '../data/company';

const H: Hours = company.hours;
/** Время по Москве → Date */
const at = (iso: string) => new Date(`${iso}+03:00`);

describe('hours (80 §80.5, §80.7, §80.9)', () => {
  it('часы компании — 10:00–21:00 МСК, выходных нет (D36)', () => {
    expect(H).toMatchObject({ from: '10:00', to: '21:00', off: [] });
    expect(msk(at('2026-11-02T00:30:00'))).toEqual({ date: '2026-11-02', min: 30, wd: 1 }); // понедельник
  });
  it('границы рабочего времени: 09:59 · 10:00 · 20:59 · 21:00', () => {
    expect(inHours(at('2026-11-03T09:59:00'), H)).toBe(false);
    expect(inHours(at('2026-11-03T10:00:00'), H)).toBe(true);
    expect(inHours(at('2026-11-03T20:59:00'), H)).toBe(true);
    expect(inHours(at('2026-11-03T21:00:00'), H)).toBe(false);
  });
  it('{when}: сегодня до 21:00 · сегодня/завтра после 10:00 · дата перед выходными', () => {
    expect(whenText(at('2026-11-03T12:00:00'), H)).toBe('сегодня до 21:00 по Москве');
    expect(whenText(at('2026-11-03T08:00:00'), H)).toBe('сегодня после 10:00 по Москве');
    expect(whenText(at('2026-11-03T21:30:00'), H)).toBe('завтра после 10:00 по Москве');
    const nyHours: Hours = { ...H, off: ['2027-01-01', '2027-01-02'] };
    expect(whenText(at('2026-12-31T22:00:00'), nyHours)).toBe('3 января после 10:00 по Москве');
    expect(whenText(at('2027-01-01T12:00:00'), nyHours)).toBe('3 января после 10:00 по Москве');
  });
  it('воскресенье вечером → понедельник; «Сейчас на связи»', () => {
    expect(whenText(at('2026-11-08T22:00:00'), H)).toBe('завтра после 10:00 по Москве');
    expect(onAirText(at('2026-11-08T15:00:00'), H)).toBe('Сейчас на связи');
    expect(onAirText(at('2026-11-08T23:00:00'), H)).toBe('Сейчас не на связи — позвоним завтра после 10:00');
  });
  it('интервалы показа — из часов: 10–13 · 13–16 · 16–19 · 19–21', () => {
    expect(slotsOf(H)).toEqual(['10-13', '13-16', '16-19', '19-21']);
    expect(slotsOf({ from: '09:00', to: '18:00', off: [] })).toEqual(['9-12', '12-15', '15-18']);
  });
  it('slotDate: ближайший день недели; сегодня и < 60 мин до конца интервала → +7; выходной → ещё +7', () => {
    const tue = at('2026-11-03T12:00:00'); // вторник
    expect(slotDate(6, '13-16', tue, H)).toBe('2026-11-07'); // суббота
    expect(slotDate(2, '13-16', tue, H)).toBe('2026-11-03'); // сегодня, до конца 4 ч
    expect(slotDate(2, '10-13', tue, H)).toBe('2026-11-03'); // до конца ровно 60 мин — ещё успеваем
    expect(slotDate(2, '10-13', at('2026-11-03T12:01:00'), H)).toBe('2026-11-10'); // < 60 мин → +7
    expect(slotDate(2, undefined, at('2026-11-03T20:01:00'), H)).toBe('2026-11-10'); // без интервала — после 20:00
    expect(slotDate(2, undefined, at('2026-11-03T19:59:00'), H)).toBe('2026-11-03');
    expect(slotDate(1, undefined, tue, H)).toBe('2026-11-09');
    const off: Hours = { ...H, off: ['2026-11-07', '2026-11-14'] };
    expect(slotDate(6, '13-16', tue, off)).toBe('2026-11-21');
    expect(dayLong('2026-11-07')).toBe('суббота, 7 ноября');
  });
});

describe('weekDays — ряд дней показа (80 §80.7, ревью r2 design P2-10)', () => {
  const W: Hours = { from: '10:00', to: '21:00', off: [] };
  it('с сегодняшнего по Москве; поздно сегодня — сегодня в конец ряда (+7)', () => {
    const tue = Date.parse('2026-11-10T09:00:00Z'); // вторник, 12:00 МСК
    expect(weekDays(tue, W).map(([wd]) => wd)).toEqual([2, 3, 4, 5, 6, 7, 1]);
    expect(weekDays(tue, W)[0]).toEqual([2, '2026-11-10']);
    const late = Date.parse('2026-11-10T17:30:00Z'); // 20:30 МСК — до закрытия меньше часа
    expect(weekDays(late, W).map(([wd]) => wd)).toEqual([3, 4, 5, 6, 7, 1, 2]);
    expect(weekDays(late, W).at(-1)).toEqual([2, '2026-11-17']);
  });
  it('выходной из off — день уходит на неделю', () => {
    const tue = Date.parse('2026-11-10T09:00:00Z');
    expect(weekDays(tue, { ...W, off: ['2026-11-12'] }).at(-1)).toEqual([4, '2026-11-19']);
  });
});
