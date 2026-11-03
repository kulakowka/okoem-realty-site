// Подписи чипов «Применённые», ослаблений «Пусто» и sticky-сводки (20 §20.8.1–20.8.2): «2–3 комн. ✕ · до 30 млн ₽ ✕».
// Свои слова — у комнат, цены, площади, этажа и флагов; перечисления (ЖК, отделка, вид…) движок подписывает текстом
// метки формы. Чистые функции: клиент (render, desk) и тесты.
import { formatNumber, NBSP, NDASH } from '~/lib/format';
import type { FilterState, Group, Range } from '~/lib/catalog/filter';

const mlnText = (rub: number) => formatNumber(Math.round(rub / 1e5) / 10);
function spanText(r: Range, unit: string, f: (n: number) => string = formatNumber): string {
  const u = unit ? `${NBSP}${unit}` : '';
  if (r.min !== undefined && r.max !== undefined) return `${f(r.min)}${NDASH}${f(r.max)}${u}`;
  return r.min !== undefined ? `от${NBSP}${f(r.min)}${u}` : `до${NBSP}${f(r.max ?? 0)}${u}`;
}

/** «Студия, 2–3 комн.», «от 3 комн.» (4 = «4+») */
export function roomsText(rooms: readonly number[]): string {
  const xs = [...new Set(rooms)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const x of xs.filter((x) => x > 0)) {
    const last = runs.at(-1);
    if (last && x === last[1] + 1) last[1] = x;
    else runs.push([x, x]);
  }
  const text = runs
    .map(([a, b]) => (b === 4 && a < 4 ? `от${NBSP}${a}` : a === b ? (a === 4 ? '4+' : String(a)) : `${a}${NDASH}${b}`))
    .join(', ');
  return [xs[0] === 0 ? 'Студия' : '', text ? `${text}${NBSP}комн.` : ''].filter(Boolean).join(', ');
}

const empty = (r: Range) => r.min === undefined && r.max === undefined;

/** Подпись группы своими словами; null — группа пуста или подписывается меткой формы */
export function groupText(s: FilterState, g: Group): string | null {
  switch (g) {
    case 'rooms':
      return s.rooms.length ? roomsText(s.rooms) : null;
    case 'euro':
      return s.euro ? 'Евроформат' : null;
    case 'price':
      return empty(s.price) ? null : spanText(s.price, `млн${NBSP}₽`, mlnText);
    case 'area':
      return empty(s.area) ? null : spanText(s.area, 'м²');
    case 'floor': {
      const text = [
        ...(empty(s.floor) ? [] : [`этаж ${spanText(s.floor, '')}`]),
        ...(s.notFirst ? ['не первый'] : []),
        ...(s.notLast ? ['не последний'] : []),
      ].join(', ');
      return text ? text[0]?.toUpperCase() + text.slice(1) : null;
    }
    case 'reserved':
      return s.reserved ? 'С бронью' : null;
    default:
      return null;
  }
}
