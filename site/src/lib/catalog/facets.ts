// Фасеты выдачи (20 §20.8.2): значения групп — только из данных области страницы, счётчик «2 · 41» считается без
// своей группы (ИЛИ внутри, И между), ноль — aria-disabled. Ослабления пустой выдачи — «Убрать «до 20 млн ₽» → 36».
import { compile, test, type FilterState, type Group, type ReadyKey, type ViewKey } from './filter.ts';
import { FEATURES, FEATURE_BIT, FINISH_BIT, FINISH_IDS, VIEW_BIT, VIEW_IDS, type Item } from './view.ts';
import type { Feature, FinishId, ProjectId } from '../../types/catalog.ts';

/** Группы с перечислимыми значениями (чипы); диапазоны и флаги — без счётчиков значений */
export type ListGroup = 'zhk' | 'korpus' | 'rooms' | 'ready' | 'finish' | 'view' | 'feat' | 'promo';
type Value = string;

/** Значения группы у лота (для счётчика) */
function valuesOf(it: Item, g: ListGroup, promos: readonly string[]): Value[] {
  switch (g) {
    case 'zhk':
      return [it.zhk];
    case 'korpus':
      return [String(it.korpus)];
    case 'rooms':
      return [String(Math.min(it.rooms, 4))];
    case 'ready':
      return [it.built ? 'built' : it.ready.slice(0, 4)];
    case 'finish':
      return FINISH_IDS.filter((f) => it.fin === FINISH_BIT[f] || (it.fo & (1 << FINISH_BIT[f])) !== 0);
    case 'view':
      return [...VIEW_IDS.filter((v) => (it.vw & (1 << VIEW_BIT[v])) !== 0), ...(it.hz > 50 ? ['far'] : [])];
    case 'feat':
      return FEATURES.filter((f) => (it.ft & (1 << FEATURE_BIT[f])) !== 0);
    case 'promo':
      return promos.filter((_, b) => (it.pm & (1 << b)) !== 0);
  }
}

export const LIST_GROUPS: readonly ListGroup[] = ['zhk', 'korpus', 'rooms', 'ready', 'finish', 'view', 'feat', 'promo'];

export interface Counts {
  /** Найдено при текущем состоянии */
  total: number;
  /** Счётчик значения группы — без своей группы */
  by: Record<ListGroup, Map<Value, number>>;
  /** Счётчик флагов «Евро», «Не первый», «Не последний», «Бронь» — с включённым флагом */
  flags: { euro: number; notFirst: number; notLast: number; reserved: number };
}

/** Счётчики фасетов области `items` (все лоты страницы: free и reserved) */
export function counts(items: readonly Item[], s: FilterState, promos: readonly string[]): Counts {
  const c = compile(s, promos);
  const by = Object.fromEntries(LIST_GROUPS.map((g) => [g, new Map<Value, number>()])) as Counts['by'];
  let total = 0;
  for (const it of items) {
    if (test(it, c)) total++;
    for (const g of LIST_GROUPS) {
      if (!test(it, c, g)) continue;
      const m = by[g];
      for (const v of valuesOf(it, g, promos)) m.set(v, (m.get(v) ?? 0) + 1);
    }
  }
  const flag = (patch: Partial<FilterState>) => {
    const cc = compile({ ...s, ...patch }, promos);
    return items.reduce((n, it) => n + (test(it, cc) ? 1 : 0), 0);
  };
  return {
    total,
    by,
    flags: {
      euro: flag({ euro: true }),
      notFirst: flag({ notFirst: true }),
      notLast: flag({ notLast: true }),
      reserved: flag({ reserved: true }),
    },
  };
}

// ── Значения групп области страницы (SSR строит из них форму; пустые не выводим) ──

export interface Options {
  zhk: ProjectId[];
  korpus: number[];
  rooms: number[];
  euro: boolean;
  ready: ReadyKey[];
  finish: FinishId[];
  view: ViewKey[];
  feat: Feature[];
  promo: string[];
  /** Диапазоны области — подсказки полей «от/до» */
  price: [number, number];
  area: [number, number];
  floor: [number, number];
  reserved: boolean;
}

const uniq = <T>(xs: Iterable<T>) => [...new Set(xs)];
const byNum = (a: number, b: number) => a - b;

/** Значения области; порядок — словари data (стороны вида, признаки), числа по возрастанию, «Сдан» первым */
export function options(items: readonly Item[], promos: readonly string[], zhkOrder: readonly ProjectId[]): Options {
  if (!items.length) throw new Error('facets: пустая область страницы');
  const all = (g: ListGroup) => new Set(items.flatMap((it) => valuesOf(it, g, promos)));
  const zhk = all('zhk');
  const view = all('view');
  const feat = all('feat');
  const finish = all('finish');
  const ready = uniq(items.map((it) => (it.built ? 'built' : it.ready.slice(0, 4)))).sort((a, b) =>
    a === 'built' ? -1 : b === 'built' ? 1 : a < b ? -1 : 1,
  ) as ReadyKey[];
  const span = (f: (it: Item) => number): [number, number] => [Math.min(...items.map(f)), Math.max(...items.map(f))];
  return {
    zhk: zhkOrder.filter((z) => zhk.has(z)),
    korpus: uniq(items.map((it) => it.korpus)).sort(byNum),
    rooms: uniq(items.map((it) => Math.min(it.rooms, 4))).sort(byNum),
    euro: items.some((it) => it.euro) && items.some((it) => !it.euro),
    ready,
    finish: FINISH_IDS.filter((f) => finish.has(f)),
    view: [...VIEW_IDS.filter((v) => view.has(v)), ...(view.has('far') ? (['far'] as const) : [])],
    feat: FEATURES.filter((f) => feat.has(f)),
    promo: promos.filter((p) => all('promo').has(p)),
    price: span((it) => it.price),
    area: span((it) => it.area),
    floor: span((it) => it.floor),
    reserved: items.some((it) => it.reserved),
  };
}

// ── Ослабления пустой выдачи (20 §20.8.4): ≤ 3, со счётчиком, сильнейшее первым ──

export interface Relax {
  group: Group;
  n: number;
}
/** Что убрать, чтобы появились лоты: группы состояния по числу лотов без них */
export function relax(items: readonly Item[], s: FilterState, promos: readonly string[], active: readonly Group[], max = 3): Relax[] {
  const c = compile(s, promos);
  return active
    .map((group) => ({ group, n: items.reduce((n, it) => n + (test(it, c, group) ? 1 : 0), 0) }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max);
}
