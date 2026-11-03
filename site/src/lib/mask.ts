// Телефон в формах (80 §80.3; порт mask.ts «Сажени»): маска «+7 (999) 123-45-67» постепенно, без заполнителей; слушает
// `input` (не мешает вставке, автозаполнению и Gboard), принимает 8…, 7…, +7…; после +7: 3, 4, 8, 9 → RU, 6, 7 → KZ.
// «Номер другой страны» — <select name="phoneCode">: маска выключается, правило — 8–15 цифр вместе с кодом.
import { maskPhone, normalizePhone } from './phone';

/** Коды «Номер другой страны» (80 §80.3): ISO-2 → код; `ZZ` — «Другой код», номер вводят целиком */
export const PHONE_CODES = [
  ['BY', '375'],
  ['AM', '374'],
  ['KG', '996'],
  ['UZ', '998'],
  ['AE', '971'],
  ['TR', '90'],
  ['GB', '44'],
  ['CY', '357'],
  ['RS', '381'],
  ['GE', '995'],
  ['TH', '66'],
  ['DE', '49'],
] as const;
export type PhoneCountry = 'RU' | 'KZ' | (typeof PHONE_CODES)[number][0] | 'ZZ';

/** Ошибки телефона — ключи текстов MSG (components/forms/texts.ts): `phoneEmpty` · `phoneRu` · `phoneIntl` */
export type PhoneError = '' | 'phoneEmpty' | 'phoneRu' | 'phoneIntl';

const digits = (s: string) => s.replace(/\D/g, '');

/**
 * Номер для заявки: `+{8–15 цифр}` и страна; `code` — значение phoneCode (ISO-2) или пусто для +7.
 * Невалидный — null.
 */
export function phoneOf(raw: string, code = ''): { phone: string; country: PhoneCountry } | null {
  if (!code) {
    const d = normalizePhone(raw);
    return /^7[346789]\d{9}$/.test(d) ? { phone: `+${d}`, country: d[1] === '6' || d[1] === '7' ? 'KZ' : 'RU' } : null;
  }
  const cc = PHONE_CODES.find(([c]) => c === code)?.[1] ?? '';
  let d = digits(raw);
  if (cc && !d.startsWith(cc)) d = cc + d;
  return d.length >= 8 && d.length <= 15 ? { phone: `+${d}`, country: code as PhoneCountry } : null;
}

/** Ошибка поля телефона — ключ текста 70 §70.14.6 или '' */
export function phoneError(raw: string, code = '', required = true): PhoneError {
  if (!digits(raw)) return required ? 'phoneEmpty' : '';
  return phoneOf(raw, code) ? '' : code ? 'phoneIntl' : 'phoneRu';
}

/** «+7 (999) 123-45-67» из нормализованного `+7…` — префилл строкой (80 §80.3) */
export const phonePretty = (e164: string) => (e164.startsWith('+7') ? maskPhone(e164) : e164);

const prevDigits = new WeakMap<HTMLInputElement, string>();

/**
 * Маска на месте: курсор — по индексу цифры; удаление «через» скобку или дефис стирает цифру слева (иначе маска
 * вернула бы символ и курсор застрял бы). `intl` — выбран код другой страны: только цифры, пробелы, скобки, `+`.
 */
export function applyMask(input: HTMLInputElement, inputType = '', intl = false): void {
  if (intl) {
    const v = input.value.replace(/[^\d+\s()-]/g, '');
    if (v !== input.value) input.value = v;
    return;
  }
  let v = input.value;
  let caret = input.selectionStart ?? v.length;
  const prev = prevDigits.get(input) ?? '';
  if (inputType === 'deleteContentBackward' && digits(v) === prev && caret > 0) {
    const idx = v.slice(0, caret).search(/\d(?=\D*$)/);
    if (idx > 0) {
      v = v.slice(0, idx) + v.slice(idx + 1);
      caret = idx;
    }
  }
  const raw = digits(v);
  let before = digits(v.slice(0, caret)).length;
  if (raw && raw[0] !== '7' && raw[0] !== '8') before += 1; // +7 добавила маска
  const masked = maskPhone(v);
  prevDigits.set(input, digits(masked));
  if (masked === input.value) return;
  input.value = masked;
  if (document.activeElement !== input) return;
  let pos = before > 0 ? masked.length : Math.min(masked.length, 4);
  for (let n = 0, seen = 0; before > 0 && n < masked.length; n++)
    if (/\d/.test(masked[n]!) && ++seen === before) {
      pos = n + 1;
      break;
    }
  input.setSelectionRange(pos, pos);
}
