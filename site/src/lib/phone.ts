// Телефоны РФ: нормализация, отображение, tel:-ссылки и маска без заполнителей (SPEC §6.2, §7.11).
// Модуль без зависимостей — подходит и для сборки, и для клиентских скриптов форм.

/** Только цифры номера в формате 7XXXXXXXXXX (11 цифр) или '' если не похоже на номер РФ */
export function normalizePhone(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d.length === 11 && d.startsWith('7') ? d : '';
}

/** Валидный мобильный или городской номер РФ: +7 и 10 цифр, код не начинается с 0/1/2 */
export const isValidPhone = (input: string) => /^7[3-9]\d{9}$/.test(normalizePhone(input));

/** «+7 (495) 000-00-00» */
export function formatPhone(input: string): string {
  const d = normalizePhone(input);
  if (!d) return input;
  return `+7 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7, 9)}-${d.slice(9, 11)}`;
}

/** «tel:+74950000000» */
export const telHref = (input: string) => `tel:+${normalizePhone(input)}`;

/**
 * Маска ввода без заполнителей: печатаем только то, что ввёл человек.
 * «9161234567» → «+7 (916) 123-45-67», «8916» → «+7 (916», пустая строка остаётся пустой.
 */
export function maskPhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d[0] === '8' || d[0] === '7') d = d.slice(1);
  d = d.slice(0, 10);
  let out = '+7';
  if (d.length > 0) out += ` (${d.slice(0, 3)}`;
  if (d.length >= 3) out += ')';
  if (d.length > 3) out += ` ${d.slice(3, 6)}`;
  if (d.length > 6) out += `-${d.slice(6, 8)}`;
  if (d.length > 8) out += `-${d.slice(8, 10)}`;
  return out;
}

/**
 * Номер для видимого текста: «+7 (495) 000-00-00» с обычными пробелом и дефисом (раунд 1, SEO P2-13) — парсеры NAP,
 * Справочник и 2ГИС, копирование в звонилку не считают U+2011 дефисом. Перенос запрещает CSS:
 * base.css `a[href^="tel:"] { white-space: nowrap }`. Неразрывные символы из данных нормализуются.
 */
export const phoneText = (display: string) => display.replace(/[\u00A0\u202F]/g, ' ').replace(/\u2011/g, '-');
