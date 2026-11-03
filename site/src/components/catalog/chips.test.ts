// Подписи чипов «Применённые» и sticky-сводки (20 §20.8.1–20.8.2): свои слова групп, неразрывные пробелы.
import { describe, expect, it } from 'vitest';
import { state } from '~/lib/catalog/filter';
import { groupText, roomsText } from './chips';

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
    expect(groupText(state(), 'price')).toBeNull();
    expect(groupText(state({ zhk: ['tz'] }), 'zhk')).toBeNull();
  });
});
