// Поля диапазонов шторки (20 §20.8.2): разбор ввода без огрубления — шаг грамматики применяет readRange (ревью r2 spec P2-1).
import { describe, expect, it } from 'vitest';
import { num } from './sheet';

describe('num (поле «от–до»)', () => {
  it('цена в млн → ₽, площадь — как введена; пробелы и запятая', () => {
    expect(num('15,5', 1e6)).toBe(15_500_000);
    expect(num('12,35', 1e6)).toBe(12_350_000);
    expect(num('45,5')).toBe(45.5);
    expect(num(' 1 200 ')).toBe(1200);
  });
  it('пусто, мусор и минус — нет значения', () => {
    for (const v of ['', '  ', 'abc', '-3']) expect(num(v)).toBeUndefined();
  });
});
