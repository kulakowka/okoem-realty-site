// Подписи чипов «Применённые» и sticky-сводки (20 §20.8.1–20.8.2): свои слова групп, неразрывные пробелы.
import { describe, expect, it } from 'vitest';
import { state } from '~/lib/catalog/filter';
import { barCount, groupText, priceFrom, roomsText } from './chips';
import { fromMln } from '~/lib/format';
import { ITEMS } from './page';

const sp = (s: string | null) => s?.replace(/ /g, ' ') ?? null;

describe('подписи групп', () => {
  it('комнаты', () => {
    expect(sp(roomsText([2, 3]))).toBe('2–3 комн.');
    expect(sp(roomsText([0, 1, 3]))).toBe('Студия, 1, 3 комн.');
    expect(sp(roomsText([3, 4]))).toBe('от 3 комн.');
    expect(sp(roomsText([4]))).toBe('4+ комн.');
    expect(roomsText([0])).toBe('Студия');
  });
  it('цена, площадь, этаж, флаги; пустая группа и перечисления — null', () => {
    expect(sp(groupText(state({ price: { max: 30e6 } }), 'price'))).toBe('до 30 млн ₽');
    expect(sp(groupText(state({ price: { min: 15.5e6, max: 30e6 } }), 'price'))).toBe('15,5–30 млн ₽');
    expect(sp(groupText(state({ area: { min: 60 } }), 'area'))).toBe('от 60 м²');
    expect(sp(groupText(state({ floor: { min: 3, max: 9 }, notLast: true }), 'floor'))).toBe('Этаж 3–9, не последний');
    expect(groupText(state({ notFirst: true }), 'floor')).toBe('Не первый');
    expect(groupText(state({ euro: true, reserved: true }), 'euro')).toBe('Евроформат');
    expect(groupText(state({ reserved: true }), 'reserved')).toBe('С бронью');
    expect(groupText(state({ bedrooms: [4, 2] }), 'bedrooms')).toBe('Спальни: 2, 4+');
    expect(groupText(state(), 'price')).toBeNull();
    expect(groupText(state({ zhk: ['tz'] }), 'zhk')).toBeNull();
  });
});

describe('кнопки полосы (20 §20.8.3: пресет посадочной — выбранным)', () => {
  it('число значений группы, диапазон — 1, пусто — 0', () => {
    expect(barCount(state({ rooms: [2] }), 'rooms')).toBe(1);
    expect(barCount(state({ rooms: [1, 2, 3] }), 'rooms')).toBe(3);
    expect(barCount(state({ price: { max: 18.75e6 } }), 'price')).toBe(1);
    expect(barCount(state({ area: { min: 60, max: 90 } }), 'area')).toBe(1);
    expect(barCount(state({ zhk: ['tz', 'oy'] }), 'zhk')).toBe(2);
    expect(barCount(state(), 'price')).toBe(0);
    expect(barCount(state(), 'korpus')).toBe(0);
  });
});

describe('«от X» факта hero на клиенте (ревью final spec P1-1)', () => {
  it('= fromMln() SSR на всех ценах каталога и на значениях полей «Цена» (шаг 0,1 млн)', () => {
    for (const it of ITEMS) expect(priceFrom(it.price)).toBe(fromMln(it.price));
    for (let k = 1; k <= 1500; k++)
      expect(sp(groupText(state({ price: { max: k * 1e5 } }), 'price'))).toBe(`до ${String(k / 10).replace('.', ',')} млн ₽`);
  });
});
