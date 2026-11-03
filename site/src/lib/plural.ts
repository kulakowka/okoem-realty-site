// Склонение после чисел (порт «Сажени», 60 §60.3 ✅; 50 §50.8 — счётные токены): «1 квартира», «2 квартиры», «5 квартир».
// Все «{n} в продаже», «{n} квартир» в шаблонах — только через эти функции.

export type PluralForms = readonly [one: string, few: string, many: string];

/** Выбор формы по правилам русского языка: 1, 21, 101 → one; 2–4, 22–24 → few; 0, 5–20, 11–14 → many. Дроби → few */
export function pluralForm(n: number, forms: PluralForms): string {
  const [one, few, many] = forms;
  if (!Number.isInteger(n)) return few; // «2,5 метра», «1,5 погонного метра» — родительный ед. ч.
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** «32 рабочих дня» — число (через formatNumber) + неразрывный пробел + форма */
export function plural(n: number, forms: PluralForms, format: (n: number) => string = String): string {
  return `${format(n)} ${pluralForm(n, forms)}`;
}

/** Наборы форм сайта */
export const FORMS = {
  apartment: ['квартира', 'квартиры', 'квартир'],
  townhouse: ['таунхаус', 'таунхауса', 'таунхаусов'],
  lot: ['лот', 'лота', 'лотов'],
  layout: ['планировка', 'планировки', 'планировок'],
  complex: ['жилой комплекс', 'жилых комплекса', 'жилых комплексов'],
  building: ['корпус', 'корпуса', 'корпусов'],
  floor: ['этаж', 'этажа', 'этажей'],
  queue: ['очередь', 'очереди', 'очередей'],
  family: ['семья', 'семьи', 'семей'],
  image: ['изображение', 'изображения', 'изображений'],
  minute: ['минута', 'минуты', 'минут'],
  hour: ['час', 'часа', 'часов'],
  day: ['день', 'дня', 'дней'],
  workDay: ['рабочий день', 'рабочих дня', 'рабочих дней'],
  month: ['месяц', 'месяца', 'месяцев'],
  year: ['год', 'года', 'лет'],
  question: ['вопрос', 'вопроса', 'вопросов'],
  field: ['поле', 'поля', 'полей'],
  child: ['ребёнок', 'ребёнка', 'детей'],
} as const satisfies Record<string, PluralForms>;
