import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyMask, PHONE_CODES, phoneError, phoneOf, phonePretty } from './mask';
import { MSG } from '../components/forms/texts';

describe('phoneOf и phoneError (80 §80.3, 70 §70.14.6)', () => {
  it('8…, 7…, +7… и 10 цифр — один номер RU', () => {
    for (const raw of ['89161234567', '79161234567', '+7 (916) 123-45-67', '9161234567', '8 916 123 45 67'])
      expect(phoneOf(raw)).toEqual({ phone: '+79161234567', country: 'RU' });
  });
  it('после +7: 3, 4, 8, 9 — RU; 6, 7 — KZ; 0–2 и 5 — неверно', () => {
    expect(phoneOf('+74950000000')?.country).toBe('RU');
    expect(phoneOf('+73832000000')?.country).toBe('RU');
    expect(phoneOf('+77012345678')?.country).toBe('KZ');
    expect(phoneOf('+76012345678')?.country).toBe('KZ');
    expect(phoneOf('+71234567890')).toBeNull();
    expect(phoneOf('+75123456789')).toBeNull();
    expect(phoneOf('+7 916 123')).toBeNull();
  });
  it('другая страна: код дописывается, правило 8–15 цифр', () => {
    expect(phoneOf('29 123-45-67', 'BY')).toEqual({ phone: '+375291234567', country: 'BY' });
    expect(phoneOf('+375 29 123 45 67', 'BY')).toEqual({ phone: '+375291234567', country: 'BY' });
    expect(phoneOf('1234567', 'ZZ')).toBeNull();
    expect(phoneOf('12345678', 'ZZ')).toEqual({ phone: '+12345678', country: 'ZZ' });
    expect(phoneOf('1234567890123456', 'ZZ')).toBeNull();
    expect(PHONE_CODES).toHaveLength(12);
  });
  it('тексты ошибок', () => {
    expect(phoneError('')).toBe('phoneEmpty');
    expect(phoneError('', '', false)).toBe('');
    expect(phoneError('+7 (916) 12')).toBe('phoneRu');
    expect(phoneError('123', 'DE')).toBe('phoneIntl');
    expect(MSG.phoneRu.replace(/\u00a0/g, ' ')).toBe('Проверьте номер: после +7 должно быть 10 цифр');
    expect(phoneError('+79161234567')).toBe('');
    expect(phonePretty('+79161234567')).toBe('+7 (916) 123-45-67');
    expect(phonePretty('+375291234567')).toBe('+375291234567');
  });
});

describe('applyMask: постепенно, вставка и курсор', () => {
  afterEach(() => vi.unstubAllGlobals());
  const input = (value: string, caret = value.length) => {
    const el = { value, selectionStart: caret, setSelectionRange: vi.fn() } as unknown as HTMLInputElement;
    vi.stubGlobal('document', { activeElement: el });
    return el;
  };
  it('ввод и вставка в любом виде → «+7 (999) 123-45-67»', () => {
    for (const [raw, out] of [
      ['9', '+7 (9'],
      ['916', '+7 (916)'],
      ['9161234', '+7 (916) 123-4'],
      ['89161234567', '+7 (916) 123-45-67'],
      ['+7 916 123 45 67', '+7 (916) 123-45-67'],
    ]) {
      const el = input(raw!);
      applyMask(el, 'insertFromPaste');
      expect(el.value).toBe(out);
    }
  });
  it('другая страна — маски нет, только цифры и знаки номера', () => {
    const el = input('+375 29 12a');
    applyMask(el, 'insertText', true);
    expect(el.value).toBe('+375 29 12');
  });
  it('Backspace по цифре — маска короче; по разделителю — стирает цифру слева', () => {
    const el = input('+7 (916) 123-4');
    applyMask(el, 'insertText');
    el.value = '+7 (916) 123-'; // стёрли «4»
    applyMask(el, 'deleteContentBackward');
    expect(el.value).toBe('+7 (916) 123');
    Object.assign(el, { value: '+7 (916)123', selectionStart: 8 }); // стёрли пробел после «)»
    applyMask(el, 'deleteContentBackward');
    expect(el.value).toBe('+7 (911) 23');
  });
});
