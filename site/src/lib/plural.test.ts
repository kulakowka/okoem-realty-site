import { describe, expect, it } from 'vitest';
import { FORMS, plural, pluralForm } from './plural';

describe('plural', () => {
  // контрольные числа: 1, 2, 5, 11, 21, 22, 32
  it.each([
    [1, 'рабочий день'],
    [2, 'рабочих дня'],
    [5, 'рабочих дней'],
    [11, 'рабочих дней'],
    [21, 'рабочий день'],
    [22, 'рабочих дня'],
    [32, 'рабочих дня'],
  ])('%i → %s', (n, form) => {
    expect(pluralForm(n, FORMS.workDay)).toBe(form);
  });

  it('десятки и сотни', () => {
    expect(pluralForm(12, FORMS.apartment)).toBe('квартир');
    expect(pluralForm(14, FORMS.apartment)).toBe('квартир');
    expect(pluralForm(101, FORMS.apartment)).toBe('квартира');
    expect(pluralForm(111, FORMS.apartment)).toBe('квартир');
    expect(pluralForm(0, FORMS.apartment)).toBe('квартир');
    expect(pluralForm(1121, FORMS.apartment)).toBe('квартира');
    expect(pluralForm(1354, FORMS.apartment)).toBe('квартиры');
  });

  it('дробные — родительный единственного', () => {
    expect(pluralForm(2.5, ['метр', 'метра', 'метров'])).toBe('метра');
  });

  it('число и слово — через U+00A0', () => {
    expect(plural(4, FORMS.building)).toBe('4\u00A0корпуса');
    expect(plural(2, FORMS.child)).toBe('2\u00A0ребёнка');
    expect(plural(21, FORMS.workDay)).toBe('21\u00A0рабочий день');
  });
});
