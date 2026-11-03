// Состояние выдачи ↔ query (20 §20.8.3, 50 §50.2): ключи и грамматика — lib/query.ts, строка — normalize() (порядок
// QUERY_KEYS, без умолчаний, сортировки страницы и пресета посадочной). Пресеты T05/T16 (50 §50.4), подписи чипов
// «Применённые», перенос фильтра по ссылке `data-carry`. Чистые функции: читают SSR, движок <lot-filter> и тесты.
import { formatNumber, NBSP, NDASH } from '../format.ts';
import { normalize, parse, type Query } from '../query.ts';
import { EMPTY, SORTS, state, type FilterState, type Group, type Range, type ReadyKey, type Sort, type ViewKey } from './filter.ts';
import { FEATURES, FINISH_IDS, PROJECT_IDS, VIEW_IDS } from './view.ts';
import type { Feature } from '../../types/catalog.ts';

// ── Признаки в URL — kebab-case (грамматика `feat`: [a-z][a-z0-9-]) ──

const kebab = (f: string) => f.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const FEAT_SLUG: Readonly<Record<Feature, string>> = Object.fromEntries(FEATURES.map((f) => [f, kebab(f)])) as Record<
  Feature,
  string
>;
const FEAT_BY_SLUG = new Map<string, Feature>(FEATURES.map((f) => [kebab(f), f]));

// ── Разбор и сборка значений ──

const list = (v: string | undefined) => (v ? v.split(',') : []);
const nums = (v: string | undefined) => list(v).map(Number);
const oneOf = <T extends string>(dict: readonly T[], xs: string[]) => xs.filter((x): x is T => (dict as readonly string[]).includes(x));
const MLN = 1e6;

/** «15.5-30» → {min: 15 500 000, max: 30 000 000}; множитель — миллионы для цены */
function range(v: string | undefined, k = 1): Range {
  if (!v) return {};
  const [a = '', b = ''] = v.split('-');
  return { ...(a ? { min: Math.round(Number(a) * k) } : {}), ...(b ? { max: Math.round(Number(b) * k) } : {}) };
}
/** Число цены в query: миллионы с одной цифрой после точки, без «.0» */
const mlnQ = (rub: number) => String(Math.round(rub / 1e5) / 10);
function rangeQ(r: Range, f: (n: number) => string = String): string | undefined {
  if (r.min === undefined && r.max === undefined) return undefined;
  return `${r.min === undefined ? '' : f(r.min)}-${r.max === undefined ? '' : f(r.max)}`;
}

/** Query → состояние; неизвестное и невалидное уже отброшено parse() */
export function fromQuery(q: Query, base: FilterState = state()): FilterState {
  const s = structuredClone(base);
  if (q.zhk) s.zhk = oneOf(PROJECT_IDS, list(q.zhk));
  if (q.korpus) s.korpus = nums(q.korpus);
  if (q.rooms) s.rooms = nums(q.rooms);
  if (q.euro) s.euro = true;
  if (q.price) s.price = range(q.price, MLN);
  if (q.area) s.area = range(q.area);
  if (q.etazh) {
    const parts = list(q.etazh);
    const span = parts.find((p) => /^\d/.test(p));
    s.floor = range(span);
    s.notFirst = parts.includes('not-first');
    s.notLast = parts.includes('not-last');
  }
  if (q.ready) s.ready = list(q.ready) as ReadyKey[];
  if (q.finish) s.finish = oneOf(FINISH_IDS, list(q.finish));
  if (q.view) s.view = oneOf([...VIEW_IDS, 'far'] as const, list(q.view)) as ViewKey[];
  if (q.feat) s.feat = list(q.feat).flatMap((x) => FEAT_BY_SLUG.get(x) ?? []);
  if (q.kind) s.kind = q.kind === 'townhouse' ? 'townhouse' : 'flat';
  if (q.levels) s.levels = nums(q.levels);
  if (q.status === 'reserved') s.reserved = true;
  if (q.promo) s.promo = q.promo;
  if (q.sort && (SORTS as readonly string[]).includes(q.sort)) s.sort = q.sort as Sort;
  return s;
}

/** Состояние → query (без нормализации) */
export function toQuery(s: Partial<FilterState>): Query {
  const q: Query = {};
  const set = (k: keyof Query, v: string | undefined) => {
    if (v) q[k] = v;
  };
  set('zhk', s.zhk?.join(','));
  set('korpus', s.korpus?.join(','));
  set('rooms', s.rooms?.join(','));
  if (s.euro) q.euro = '1';
  if (s.price) set('price', rangeQ(s.price, mlnQ));
  if (s.area) set('area', rangeQ(s.area));
  const etazh = [
    ...(s.floor && (s.floor.min !== undefined || s.floor.max !== undefined) ? [`${s.floor.min ?? 1}-${s.floor.max ?? 99}`] : []),
    ...(s.notFirst ? ['not-first'] : []),
    ...(s.notLast ? ['not-last'] : []),
  ];
  set('etazh', etazh.join(','));
  set('ready', s.ready?.join(','));
  set('finish', s.finish?.join(','));
  set('view', s.view?.join(','));
  set('feat', s.feat?.map((f) => FEAT_SLUG[f]).join(','));
  if (s.kind && s.kind !== EMPTY.kind) q.kind = s.kind;
  set('levels', s.levels?.join(','));
  if (s.reserved) q.status = 'reserved';
  set('promo', s.promo ?? undefined);
  set('sort', s.sort);
  return q;
}

/** Контекст страницы: сортировка по умолчанию и пресет посадочной не пишутся в URL */
export interface PageCtx {
  sort?: Sort;
  preset?: Partial<FilterState>;
}
/** Строка query без «?» (пусто — чистый путь) */
export const search = (s: FilterState, ctx: PageCtx = {}) =>
  normalize(toQuery(s), { sort: ctx.sort ?? EMPTY.sort, preset: ctx.preset ? toQuery(ctx.preset) : undefined });

/** location.search → состояние страницы: пресет поверх, сортировка по умолчанию — страницы */
export const fromSearch = (q: string, ctx: PageCtx = {}) => fromQuery(parse(q), state({ ...ctx.preset, sort: ctx.sort ?? EMPTY.sort }));

// ── Пресеты посадочных T05, T05t, T16 (50 §50.4): ключ фасета в query не пишется ──

/**
 * Состояние фасета; `fam` — порог семейной ипотеки (catalog.json `fam`). `s-otdelkoy` и `s-vysokimi-potolkami` —
 * приближения фильтра (опции отделки, порог потолка признака): эти фасеты не проходят пороги D94 и не публикуются.
 */
export function presetOf(facet: string, fam: number): Partial<FilterState> {
  const n = /^([1-4])-komnatnye$/.exec(facet)?.[1];
  if (n) return { rooms: [Number(n)] };
  const year = /^sdacha-(20\d{2})$/.exec(facet)?.[1];
  if (year) return { ready: [year as ReadyKey] };
  const fixed: Record<string, Partial<FilterState>> = {
    studii: { rooms: [0] },
    penthausy: { feat: ['penthouse'] },
    's-terrasoy': { feat: ['terrace'] },
    's-patio': { feat: ['garden'] },
    's-otdelkoy': { finish: ['final', 'design'] },
    dvuhurovnevye: { levels: [2, 3] },
    gotovye: { ready: ['built'] },
    'pod-semeynuyu-ipoteku': { price: { max: fam } },
    's-vysokimi-potolkami': { feat: ['highCeiling'] },
    taunhausy: { kind: 'townhouse' },
  };
  const p = fixed[facet];
  if (!p) throw new Error(`url-state: нет пресета фасета «${facet}»`);
  return p;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Пресет держится: каждое его поле в состоянии совпадает */
export const hasPreset = (s: FilterState, preset: Partial<FilterState>) =>
  (Object.keys(preset) as (keyof FilterState)[]).every((k) => same(s[k], preset[k]));
/** Состояние без полей пресета (они уходят в путь посадочной) */
export function withoutPreset(s: FilterState, preset: Partial<FilterState>): FilterState {
  const out = structuredClone(s);
  for (const k of Object.keys(preset) as (keyof FilterState)[]) (out as unknown as Record<string, unknown>)[k] = structuredClone(EMPTY[k]);
  return out;
}

export interface LandingRef {
  path: string;
  facet: string;
}
/**
 * Куда уйти, когда на посадочной сменили или сняли пресет (20 §20.8.3): на опубликованную посадочную нового значения,
 * иначе — к родителю (T04 / T15); прочие фильтры — query. null — пресет на месте, страница та же.
 */
export function leavePreset(
  s: FilterState,
  page: { preset: Partial<FilterState>; parent: string; landings: readonly LandingRef[]; fam: number; ctx: PageCtx },
): string | null {
  if (hasPreset(s, page.preset)) return null;
  for (const l of page.landings) {
    const p = presetOf(l.facet, page.fam);
    if (!hasPreset(s, p)) continue;
    const q = search(withoutPreset(s, p), { sort: page.ctx.sort });
    return q ? `${l.path}?${q}` : l.path;
  }
  const q = search(s, { sort: page.ctx.sort });
  return q ? `${page.parent}?${q}` : page.parent;
}

// ── Подписи чипов «Применённые» (20 §20.8.2): «2–3 комн. ✕ · до 30 млн ₽ ✕» ──

const mlnText = (rub: number) => formatNumber(Math.round(rub / 1e5) / 10);
function spanText(r: Range, unit: string, f: (n: number) => string = formatNumber): string {
  if (r.min !== undefined && r.max !== undefined) return `${f(r.min)}${NDASH}${f(r.max)}${NBSP}${unit}`;
  return r.min !== undefined ? `от${NBSP}${f(r.min)}${NBSP}${unit}` : `до${NBSP}${f(r.max ?? 0)}${NBSP}${unit}`;
}
/** «Студия, 2–3 комн.», «от 3 комн.» (4 = «4+») */
export function roomsText(rooms: readonly number[]): string {
  const xs = [...new Set(rooms)].sort((a, b) => a - b);
  const studio = xs[0] === 0;
  const rest = xs.filter((x) => x > 0);
  const runs: [number, number][] = [];
  for (const x of rest) {
    const last = runs.at(-1);
    if (last && x === last[1] + 1) last[1] = x;
    else runs.push([x, x]);
  }
  const text = runs
    .map(([a, b]) => (b === 4 && a < 4 ? `от${NBSP}${a}` : a === b ? (a === 4 ? '4+' : String(a)) : `${a}${NDASH}${b}`))
    .join(', ');
  return [studio ? 'Студия' : '', text ? `${text}${NBSP}комн.` : ''].filter(Boolean).join(', ');
}

/** Подпись группы для чипа; null — группа пуста. Перечисления без своих слов — подписи меток формы (движок) */
export function groupText(s: FilterState, g: Group): string | null {
  switch (g) {
    case 'rooms':
      return s.rooms.length ? roomsText(s.rooms) : null;
    case 'euro':
      return s.euro ? 'Евроформат' : null;
    case 'price':
      return s.price.min === undefined && s.price.max === undefined ? null : spanText(s.price, `млн${NBSP}₽`, mlnText);
    case 'area':
      return s.area.min === undefined && s.area.max === undefined ? null : spanText(s.area, 'м²');
    case 'floor': {
      const span = s.floor.min !== undefined || s.floor.max !== undefined ? [`этаж ${spanText(s.floor, '').trim()}`] : [];
      const text = [...span, ...(s.notFirst ? ['не первый'] : []), ...(s.notLast ? ['не последний'] : [])].join(', ');
      return text ? text[0]?.toUpperCase() + text.slice(1) : null;
    }
    case 'reserved':
      return s.reserved ? 'С бронью' : null;
    default:
      return null;
  }
}

/** Активные группы состояния относительно пресета страницы (чипы и ослабления); kind и levels — только пресеты */
export function activeGroups(s: FilterState, preset: Partial<FilterState> = {}): Group[] {
  const out: Group[] = [];
  const base = state(preset);
  const on: Record<Group, boolean> = {
    zhk: !same(s.zhk, base.zhk),
    korpus: !same(s.korpus, base.korpus),
    rooms: !same(s.rooms, base.rooms),
    euro: s.euro !== base.euro,
    price: !same(s.price, base.price),
    area: !same(s.area, base.area),
    floor: !same(s.floor, base.floor) || s.notFirst !== base.notFirst || s.notLast !== base.notLast,
    ready: !same(s.ready, base.ready),
    finish: !same(s.finish, base.finish),
    view: !same(s.view, base.view),
    feat: !same(s.feat, base.feat),
    kind: false,
    levels: false,
    reserved: s.reserved !== base.reserved,
    promo: s.promo !== base.promo,
  };
  for (const g of Object.keys(on) as Group[]) if (on[g]) out.push(g);
  return out;
}

/** Сброс группы до пресета страницы */
export function clearGroup(s: FilterState, g: Group, preset: Partial<FilterState> = {}): FilterState {
  const base = state(preset);
  const out = structuredClone(s);
  const r = out as unknown as Record<string, unknown>;
  const b = base as unknown as Record<string, unknown>;
  if (g === 'floor') for (const k of ['floor', 'notFirst', 'notLast']) r[k] = structuredClone(b[k]);
  else if (g === 'reserved') out.reserved = base.reserved;
  else r[g] = structuredClone(b[g]);
  return out;
}

// ── Перенос фильтра ссылкой без «?» (20 §20.8.3, 50 §50.2 п. 1): <a href data-carry='{"korpus":"4"}'> → sessionStorage ──

export const CARRY_KEY = 'carry';
/** Query из `data-carry` (JSON-объект ключ → значение); невалидное отбрасывается */
export function carryQuery(json: string | null | undefined): Query {
  if (!json) return {};
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    return parse(new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)])).toString());
  } catch {
    return {};
  }
}
