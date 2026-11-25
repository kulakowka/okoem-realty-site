// Фильтр и сортировка выдачи (20 §20.8.2, D21, D66, D91): чистые функции над Item (view.ts) — одни для SSR, клиента и
// квиза (D70). В группе — ИЛИ, между группами — И. Забронированные — только с `status=reserved` и всегда в конце.
import { FEATURE_BIT, FINISH_BIT, VIEW_BIT, type Item } from './view.ts';
import type { Feature, FinishId, ProjectId, ViewId } from '../../types/catalog.ts';

/**
 * Сортировки (20 §20.8.2). `proj` — «По проектам» (D139 п. 2): только T15 и только без параметра `sort` (умолчание
 * страницы, в URL не пишется; грамматика query его не знает) — по 6 самых дешёвых из ЖК по кругу, затем по цене;
 * «Сначала дешевле» там — настоящий `price-asc`
 */
export const SORTS = ['proj', 'price-asc', 'price-desc', 'area-asc', 'area-desc', 'ppm-asc', 'etazh-desc', 'ready-asc'] as const;
export type Sort = (typeof SORTS)[number];
/** Сортировки страницы: «По проектам» — только T15 */
export const sortsOf = (t: string): readonly Sort[] => (t === 'T15' ? SORTS : SORTS.filter((x) => x !== 'proj'));
export const SORT_LABELS: Readonly<Record<Sort, string>> = {
  proj: 'По проектам',
  'price-asc': 'Сначала дешевле',
  'price-desc': 'Сначала дороже',
  'area-asc': 'Площадь ↑',
  'area-desc': 'Площадь ↓',
  'ppm-asc': 'Цена за м² ↑',
  'etazh-desc': 'Сначала высокие этажи',
  'ready-asc': 'Сначала готовые',
};

/** Вид: стороны паспорта + «дальше 5 км» (D66) */
export type ViewKey = ViewId | 'far';
/** Срок: «Сдан» или год ввода строящейся очереди */
export type ReadyKey = 'built' | `${number}`;
export interface Range {
  min?: number;
  max?: number;
}

export interface FilterState {
  zhk: ProjectId[];
  korpus: number[];
  /** roomsLegal: 0 — студия, 4 — «4+» */
  rooms: number[];
  /** Спальни (резерв query 20 §20.8.2, ссылка квиза «Ещё N в каталоге», 80 §80.10): 4 — «4+»; группы в форме нет */
  bedrooms: number[];
  /** Только евроформат */
  euro: boolean;
  /** ₽ */
  price: Range;
  /** м² */
  area: Range;
  /** Этаж «от–до» */
  floor: Range;
  notFirst: boolean;
  notLast: boolean;
  ready: ReadyKey[];
  finish: FinishId[];
  view: ViewKey[];
  feat: Feature[];
  kind: 'flat' | 'townhouse';
  /** Уровни (резерв query; пресет «Двухуровневые») */
  levels: number[];
  /** Показывать забронированные */
  reserved: boolean;
  promo: string | null;
  sort: Sort;
}

export const EMPTY: Readonly<FilterState> = Object.freeze({
  zhk: [],
  korpus: [],
  rooms: [],
  bedrooms: [],
  euro: false,
  price: {},
  area: {},
  floor: {},
  notFirst: false,
  notLast: false,
  ready: [],
  finish: [],
  view: [],
  feat: [],
  kind: 'flat',
  levels: [],
  reserved: false,
  promo: null,
  sort: 'price-asc',
});

export const state = (s: Partial<FilterState> = {}): FilterState => ({ ...structuredClone(EMPTY), ...s });

/**
 * Шаг грамматики диапазонов (lib/query.ts): цена — 0,1 млн ₽, площадь и этаж — 1. Ввод шторки округляется «от» —
 * вниз, «до» — вверх (sheet.ts), запись в URL — так же (url-state): «Показать N» = выдача по адресу (ревью r2 spec
 * P2-1). Точный пресет («до 18,75 млн ₽» семейной) шаг 0,1 огрубляет до 18,8 — два знака в грамматике цены — у core
 */
export const STEP = { price: 1e5, area: 1, floor: 1 } as const;
export const down = (x: number, step: number) => Math.round(Math.floor(x / step + 1e-9) * step);
export const up = (x: number, step: number) => Math.round(Math.ceil(x / step - 1e-9) * step);

/** Группа фильтра — единица «ИЛИ внутри»: для фасетов и чипов «Применённые» */
export const GROUPS = [
  'zhk',
  'korpus',
  'rooms',
  'bedrooms',
  'euro',
  'price',
  'area',
  'floor',
  'ready',
  'finish',
  'view',
  'feat',
  'kind',
  'levels',
  'reserved',
  'promo',
] as const;
export type Group = (typeof GROUPS)[number];

/** Маски и множества состояния — один раз на проход */
export interface Compiled {
  s: FilterState;
  zhk: ReadonlySet<ProjectId>;
  korpus: ReadonlySet<number>;
  rooms: ReadonlySet<number>;
  bedrooms: ReadonlySet<number>;
  ready: ReadonlySet<string>;
  levels: ReadonlySet<number>;
  finish: number;
  view: number;
  far: boolean;
  feat: number;
  /** Бит акции в dict.pm; −1 — акции нет в выдаче */
  promo: number;
}

const mask = (bits: readonly number[]) => bits.reduce((m, b) => m | (1 << b), 0);

/** Подготовка состояния; `promos` — dict.pm[*][0] (id акций в порядке битов) */
export function compile(s: FilterState, promos: readonly string[]): Compiled {
  return {
    s,
    zhk: new Set(s.zhk),
    korpus: new Set(s.korpus),
    rooms: new Set(s.rooms),
    bedrooms: new Set(s.bedrooms),
    ready: new Set(s.ready),
    levels: new Set(s.levels),
    finish: mask(s.finish.map((f) => FINISH_BIT[f])),
    view: mask(s.view.filter((v): v is ViewId => v !== 'far').map((v) => VIEW_BIT[v])),
    far: s.view.includes('far'),
    feat: mask(s.feat.map((f) => FEATURE_BIT[f])),
    promo: s.promo === null ? -1 : promos.indexOf(s.promo),
  };
}

const inRange = (x: number, r: Range) => (r.min === undefined || x >= r.min) && (r.max === undefined || x <= r.max);
/** «4+»: roomsLegal ≥ 4 */
const roomsKey = (it: Item) => Math.min(it.rooms, 4);
const readyKey = (it: Item) => (it.built ? 'built' : it.ready.slice(0, 4));

/** Проверка одной группы (пустая группа пропускает всё) */
export function pass(it: Item, c: Compiled, g: Group): boolean {
  const s = c.s;
  switch (g) {
    case 'zhk':
      return !c.zhk.size || c.zhk.has(it.zhk);
    case 'korpus':
      return !c.korpus.size || c.korpus.has(it.korpus);
    case 'rooms':
      return !c.rooms.size || c.rooms.has(roomsKey(it));
    case 'bedrooms':
      return !c.bedrooms.size || c.bedrooms.has(Math.min(it.bedrooms, 4));
    case 'euro':
      return !s.euro || it.euro;
    case 'price':
      return inRange(it.price, s.price);
    case 'area':
      return inRange(it.area, s.area);
    case 'floor':
      return inRange(it.floor, s.floor) && (!s.notFirst || it.floor > 1) && (!s.notLast || it.top < it.floors);
    case 'ready':
      return !c.ready.size || c.ready.has(readyKey(it));
    case 'finish':
      // чистовая — своя или опцией ЖК (бейдж «Отделка — опция», 20 §20.8.2)
      return !c.finish || ((1 << it.fin) & c.finish) !== 0 || (it.fo & c.finish) !== 0;
    case 'view':
      return (!c.view && !c.far) || (it.vw & c.view) !== 0 || (c.far && it.hz > 50);
    case 'feat':
      return !c.feat || (it.ft & c.feat) !== 0;
    case 'kind':
      return it.kind === s.kind;
    case 'levels':
      return !c.levels.size || c.levels.has(it.levels);
    case 'reserved':
      return s.reserved || !it.reserved;
    case 'promo':
      return s.promo === null || (c.promo >= 0 && (it.pm & (1 << c.promo)) !== 0);
  }
}

/** Лот проходит все группы, кроме `skip` (фасет группы считается без неё самой) */
export function test(it: Item, c: Compiled, skip?: Group): boolean {
  for (const g of GROUPS) if (g !== skip && !pass(it, c, g)) return false;
  return true;
}

const KEY: Readonly<Record<Sort, (it: Item) => number | string>> = {
  proj: (it) => it.price, // круг ЖК — ordered(); остальное — по цене
  'price-asc': (it) => it.price,
  'price-desc': (it) => -it.price,
  'area-asc': (it) => it.area,
  'area-desc': (it) => -it.area,
  'ppm-asc': (it) => it.ppm,
  'etazh-desc': (it) => -it.floor,
  'ready-asc': (it) => (it.built ? '0' : it.ready),
};

/** Порядок выдачи: свободные раньше брони, затем ключ сортировки, затем seq — детерминированно и одинаково с SSR */
export function compare(sort: Sort): (a: Item, b: Item) => number {
  const key = KEY[sort];
  return (a, b) => {
    if (a.reserved !== b.reserved) return a.reserved ? 1 : -1;
    const x = key(a);
    const y = key(b);
    return x < y ? -1 : x > y ? 1 : a.i - b.i;
  };
}

/** Выдача: подходящие лоты в порядке сортировки */
export function select(items: readonly Item[], s: FilterState, promos: readonly string[]): Item[] {
  const c = compile(s, promos);
  return items.filter((it) => test(it, c)).sort(compare(s.sort));
}

/**
 * Порядок выдачи страницы: с кругом («По проектам» T15, D91 п. 4, D139 п. 2) — сначала roundRobin, затем остальные в
 * порядке цены; без круга — как есть. `found` — уже отсортированная выдача (select)
 */
export function ordered(found: readonly Item[], round: readonly ProjectId[] | null, per: number): Item[] {
  if (!round) return [...found];
  const head = roundRobin(found, round, per);
  const seen = new Set(head);
  return [...head, ...found.filter((it) => !seen.has(it))];
}

/** T15 без query (D91 п. 4): по `per` самых дешёвых свободных из каждого ЖК по кругу `order` */
export function roundRobin(items: readonly Item[], order: readonly ProjectId[], per: number): Item[] {
  const by = order.map((z) =>
    items
      .filter((it) => it.zhk === z)
      .sort(compare('price-asc'))
      .slice(0, per),
  );
  const out: Item[] = [];
  for (let k = 0; k < per; k++) for (const list of by) if (list[k]) out.push(list[k] as Item);
  return out;
}

// ── Ослабления пустой выдачи (20 §20.8.4): ≤ 3, со счётчиком, сильнейшее первым — «Убрать «до 20 млн ₽» → 36» ──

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
