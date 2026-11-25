// Подписи чипов «Применённые», ослаблений «Пусто» и sticky-сводки (20 §20.8.1–20.8.2): «2–3 комн. ✕ · до 30 млн ₽ ✕».
// Свои слова — у комнат, цены, площади, этажа и флагов; перечисления (ЖК, отделка, вид…) движок подписывает текстом
// метки формы (label). Вид кнопок полосы (barGroup) — и SSR, и клиент. Чанк общий для render и desk: поповер группы
// на десктопе не тянет вид выдачи (ревью r1 perf P0-4).
import { formatNumber, NBSP, NDASH } from '~/lib/format';
import type { FilterState, Group, Range } from '~/lib/catalog/filter';

// вверх до 0,1 млн — как mln() SSR («от X» факта hero после фильтра — тем же округлением, render.ts); значения полей
// «Цена» кратны 0,1 млн — для них это то же, что Math.round
const mlnText = (rub: number) => formatNumber(Math.ceil(Math.round(rub) / 1e5) / 10);
export function spanText(r: Range, unit: string, f: (n: number) => string = formatNumber): string {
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

/** «от 9,8 млн ₽» */
export const priceFrom = (rub: number) => spanText({ min: rub }, `млн${NBSP}₽`, mlnText);

const empty = (r: Range) => r.min === undefined && r.max === undefined;

/** Подпись группы своими словами; null — группа пуста или подписывается меткой формы */
export function groupText(s: FilterState, g: Group): string | null {
  switch (g) {
    case 'rooms':
      return s.rooms.length ? roomsText(s.rooms) : null;
    case 'bedrooms':
      return s.bedrooms.length
        ? `Спальни: ${[...s.bedrooms]
            .sort((x, y) => x - y)
            .map((x) => (x >= 4 ? '4+' : String(x)))
            .join(', ')}`
        : null;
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

// ── Кнопка группы полосы (20 §20.8.3: пресет посадочной показан выбранным) ──

/** Группы кнопок полосы */
export type BarGroup = 'zhk' | 'korpus' | 'rooms' | 'price' | 'area' | 'ready';
/** Группа задана в состоянии (своим фильтром или пресетом): n — число значений, диапазон — 1; 0 — не задана */
export function barCount(s: FilterState, g: BarGroup): number {
  if (g === 'price' || g === 'area') return empty(s[g]) ? 0 : 1;
  return s[g].length;
}

// ── Подписи для клиента: свои слова или текст метки формы (метка: <input> · текст · <span>n</span>) ──

/** Минимум контекста движка для подписи: корень острова (шаблон формы) и состояние */
export interface LabelCtx {
  root: ParentNode;
  s: FilterState;
}
function labelOf(root: ParentNode, name: string, value: string): string {
  const l = root
    .querySelector<HTMLTemplateElement>('#tpl-filters')
    ?.content.querySelector(`input[name="${name}[]"][value="${value}"]`)?.parentElement;
  const t = l
    ? [...l.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .trim()
    : '';
  return t || value;
}
/** Подпись группы для чипа, ослабления и sticky-сводки */
export function label(c: LabelCtx, g: Group): string {
  const s = c.s;
  const v: Partial<Record<Group, readonly (string | number)[]>> = {
    zhk: s.zhk,
    korpus: s.korpus,
    ready: s.ready,
    finish: s.finish,
    view: s.view,
    feat: s.feat,
    promo: s.promo ? [s.promo] : [],
  };
  return groupText(s, g) ?? (v[g] ?? []).map((x) => labelOf(c.root, g, String(x))).join(', ');
}
