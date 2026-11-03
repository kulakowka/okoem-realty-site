// Атрибуция заявки (80 §80.13, D87; заменяет utm.ts «Сажени», D103): first и last касание в localStorage `attr.v1`
// на 90 дней, на сервер — только вместе с заявкой. Читаем utm_*, erid, yclid (как «yandex / cpc», без значения),
// внешний referrer (хост) и страницу входа; gclid, rb_clickid и прочие ID не читаем (ids — P1). ≤ 0,4 КБ br.
// Без импортов: frame грузит модуль import() отдельным чанком без зависимостей (обёртка __vitePreload снимается);
// остров заявки читает attr.v1 сам (payload.ts attrOf — то же правило TTL, тест сверяет).

export interface Channel {
  src?: string;
  med?: string;
  cmp?: string;
  cnt?: string;
  trm?: string;
  erid?: string;
  /** Хост внешнего источника */
  ref?: string;
  /** Страница входа, путь */
  landing: string;
  /** ISO */
  ts: string;
}
export interface AttrState {
  v: 1;
  first: Channel;
  last?: Channel;
}

export const ATTR_TTL = 90 * 864e5;
/** Ключи query, которые читаем (⊂ AD_KEYS, lib/query.ts) → поле канала */
export const ATTR_KEYS = {
  utm_source: 'src',
  utm_medium: 'med',
  utm_campaign: 'cmp',
  utm_content: 'cnt',
  utm_term: 'trm',
  erid: 'erid',
} as const;
const SEARCH = /(^|\.)(yandex\.[a-z]+|ya\.ru|google\.[a-z.]+|bing\.com|go\.mail\.ru)$/;
const SOCIAL = /(^|\.)(vk\.com|ok\.ru|dzen\.ru|t\.me|max\.ru)$/;
const cut = (s: string) => s.slice(0, 100);

/**
 * Касание по адресу страницы и referrer: utm_* → канал кампании; yclid → yandex / cpc; поисковик → organic;
 * соцсети и мессенджеры → social; иной хост → referral; ничего — (direct). Переход внутри сайта — null.
 */
export function touchOf(href: string, referrer: string, now: number): Channel | null {
  const u = new URL(href);
  const c: Channel = { landing: u.pathname, ts: new Date(now).toISOString() };
  for (const [k, f] of Object.entries(ATTR_KEYS)) {
    const v = u.searchParams.get(k);
    if (v) c[f] = cut(v);
  }
  let host = '';
  try {
    host = referrer ? new URL(referrer).hostname.replace(/^www\./, '') : '';
  } catch {}
  if (host && host === u.hostname.replace(/^www\./, '')) host = '';
  if (host) c.ref = cut(host);
  if (c.src || c.med || c.cmp) return c;
  if (u.searchParams.has('yclid')) return { ...c, src: 'yandex', med: 'cpc' };
  if (host) return { ...c, src: cut(host), med: SEARCH.test(host) ? 'organic' : SOCIAL.test(host) ? 'social' : 'referral' };
  if (referrer && !host) return null; // внутренний переход
  return { ...c, src: '(direct)', med: '(none)' };
}

const direct = (c: Channel) => c.src === '(direct)';
const fresh = (s: AttrState | null, now: number): s is AttrState =>
  s?.v === 1 && !!s.first && now - Date.parse((s.last ?? s.first).ts) < ATTR_TTL;

/** Новое состояние: first — раз за TTL, last — последнее не прямое касание; TTL — от (last ?? first).ts */
export function mergeAttr(stored: AttrState | null, touch: Channel | null, now: number): AttrState | null {
  const s = fresh(stored, now) ? stored : null;
  if (!touch) return s;
  if (!s) return { v: 1, first: touch };
  return direct(touch) ? s : { ...s, last: touch };
}

const KEY = 'attr.v1';
const read = (): AttrState | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};

/** Frame, idle: записать касание этой страницы */
export function captureAttr(now = Date.now()): void {
  const stored = read();
  const next = mergeAttr(stored, touchOf(location.href, document.referrer, now), now);
  try {
    if (next && next !== stored) localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

/** Только для заявки: {first, last} действующего состояния */
export function attrForLead(now = Date.now()): { first?: Channel; last?: Channel } {
  const s = read();
  return fresh(s, now) ? { first: s.first, last: s.last } : {};
}
