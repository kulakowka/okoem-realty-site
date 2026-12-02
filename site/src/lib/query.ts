// Ключи query и их грамматика (SPEC §7.3 Б, 50 §50.2). Голый Node: читают robots (Clean-param), hosting и тесты.
// Порядок QUERY_KEYS = порядок нормализации; резервные ключи держим ради Clean-param.

export const QUERY_KEYS = [
  'zhk',
  'korpus',
  'bedrooms',
  'rooms',
  'euro',
  'price',
  'area',
  'plot',
  'pay',
  'down',
  'term',
  'prog',
  'children',
  'etazh',
  'ready',
  'finish',
  'view',
  'feat',
  'kind',
  'levels',
  'status',
  'promo',
  'sort',
  'mode',
  'cell',
  'ids',
  'note',
] as const;
export const AD_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'utm_referrer',
  'utm_id',
  'yclid',
  'ysclid',
  'gclid',
  'fbclid',
  '_gl',
  'cm_id',
  'yadclid',
  'yadordid',
  '_openstat',
  'from',
  'roistat',
  'etext',
  'erid',
  'rb_clickid',
  'ref',
  '_ym_debug',
] as const;
export type QueryKey = (typeof QUERY_KEYS)[number];
export type Query = Partial<Record<QueryKey, string>>;

const list = (v: string) => new RegExp(`^(?:${v})(?:,(?:${v}))*$`);
const range = (n: string) => new RegExp(`^(?:(?:${n})-(?:${n})?|-(?:${n}))$`); // 15.5-30 · 40- · -25.8
// D139 п. 1 (50 §50.2): цена и участок — до двух знаков после точки (лимит 18,75 млн не теряется)
const N1 = '\\d{1,3}(?:\\.\\d{1,2})?';

// верхний уровень — с @__PURE__: импорт QUERY_KEYS или parse() не тянет то, чем не пользуется (клиентские чанки)
export const GRAMMAR: Record<QueryKey, RegExp> = /* @__PURE__ */ (() => ({
  zhk: list('[a-z]{2}'),
  korpus: list('\\d{1,2}'),
  bedrooms: list('[0-4]'),
  rooms: list('[0-4]') /* roomsLegal */,
  euro: /^1$/,
  price: range(N1),
  area: range('\\d{2,3}'),
  plot: range(N1),
  pay: /^\d{2,4}$/,
  down: /^[1-9]\d?$/,
  term: /^(?:[3-9]|[12]\d|30)$/,
  prog: /^(?:market|family|combo)$/,
  children: /^[1-5]$/,
  etazh: list('\\d{1,2}-\\d{1,2}|not-first|not-last'),
  ready: list('built|20\\d{2}'),
  finish: list('none|prefinish|final|design'),
  view: list('water|valley|forest|ravine|park|meadow|yard|street|far'),
  feat: list('[a-z][a-z0-9-]{1,23}'),
  kind: /^(?:flat|townhouse)$/,
  levels: list('[1-3]'),
  status: /^reserved$/,
  promo: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  sort: /^(?:price-asc|price-desc|area-asc|area-desc|ppm-asc|etazh-desc|ready-asc)$/,
  mode: /^(?:list|tile|table)$/,
  cell: /^(?:price|area)$/,
  ids: list('[a-z]{2}\\/[kt]\\d{1,2}-\\d{1,4}') /* ≤ 20 */,
  note: /^[^<>]{1,140}$/,
}))();
// P1: prog it, sort plan, cell ppm·num; mode — резерв
export const DEFAULTS: Query = { kind: 'flat', mode: 'tile', cell: 'price' };
/** Ключи-списки «a,b,c»: в нормализации без дублей и по порядку */
export const LIST_KEYS: ReadonlySet<QueryKey> = /* @__PURE__ */ new Set([
  'zhk',
  'korpus',
  'bedrooms',
  'rooms',
  'etazh',
  'ready',
  'finish',
  'view',
  'feat',
  'levels',
  'ids',
]);
const MAX_IDS = 20;

const isKey = (k: string): k is QueryKey => (QUERY_KEYS as readonly string[]).includes(k);
const valid = (k: QueryKey, v: string) => GRAMMAR[k].test(v) && (k !== 'ids' || v.split(',').length <= MAX_IDS);

/** Разбор query: неизвестные, невалидные и рекламные ключи отброшены; повтор ключа — первое значение */
export function parse(search: string): Query {
  const out: Query = {};
  for (const [k, v] of new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)) {
    if (!isKey(k) || k in out || !valid(k, v)) continue;
    out[k] = v;
  }
  return out;
}

/** Порядок значений списка: числа по возрастанию раньше строк, строки — по алфавиту */
function byValue(a: string, b: string): number {
  const na = /^\d+(?:\.\d+)?$/.test(a) ? Number(a) : NaN;
  const nb = /^\d+(?:\.\d+)?$/.test(b) ? Number(b) : NaN;
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  if (!Number.isNaN(na)) return -1;
  if (!Number.isNaN(nb)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Каноническая строка query без «?»: порядок QUERY_KEYS, списки без дублей и по порядку, невалидное отброшено;
 * значения DEFAULTS, `ctx.sort` (сортировка страницы по умолчанию) и `ctx.preset` (фасет посадочной) не пишутся.
 * Идемпотентна: normalize(parse(normalize(q))) === normalize(q).
 */
export function normalize(q: Query, ctx: { sort?: string; preset?: Query } = {}): string {
  const out = new URLSearchParams();
  for (const k of QUERY_KEYS) {
    let v = q[k];
    if (v === undefined || v === '') continue;
    if (LIST_KEYS.has(k)) v = [...new Set(v.split(',').filter(Boolean))].sort(byValue).join(',');
    if (!valid(k, v)) continue;
    if (DEFAULTS[k] === v || (k === 'sort' && ctx.sort === v) || ctx.preset?.[k] === v) continue;
    out.set(k, v);
  }
  // запятые и слэши в значениях оставляем читаемыми: «rooms=1,2», «ids=tz/k4-118»
  return out.toString().replace(/%2C/g, ',').replace(/%2F/g, '/');
}

/** Строки Clean-param для robots.txt (Яндекс): рекламные и фильтровые ключи (`[clean-param-sync]`) */
export const cleanParam = () => [AD_KEYS, QUERY_KEYS].map((k) => `Clean-param: ${k.join('&')}`);

/** Состояние в hash: калькулятор и генплан (D29) */
export const HASH = {
  calc: ['prog', 'children', 'down', 'term', 'pay'],
  genplan: /^k(\d{1,2})(?:-e(\d{1,2}))?$/,
} as const;

/** Регулярка «в query есть фильтр» — для L0 (класс html.q и preload JSON каталога) */
export const QUERY_RE = /* @__PURE__ */ new RegExp(`[?&](?:${QUERY_KEYS.join('|')})=`);
