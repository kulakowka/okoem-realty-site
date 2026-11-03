// Канон контрактов кодом (SPEC §7.3, D73): пропсы компонентов, формы, контекст заявки, профили бара, id, атрибуты,
// CSS-переменные и острова. Изменение после тега contracts-v1 — только через ядро (contracts-v1.N).
// Типы данных (Project, Lot, LotView, ZhkView, PlanView, QueueLegal…) — src/types/catalog.ts (data).

/** YYYY-MM-DD по Москве */
export type ISODate = string;
export type ZhkId = 'sg' | 'sl' | 'tz' | 'oy' | 'vl';
export const ZHK_IDS = ['sg', 'sl', 'tz', 'oy', 'vl'] as const satisfies readonly ZhkId[];
export type SaleState = 'concept' | 'presale' | 'sale' | 'built';

// ── Формы (§5, 80 §80.2.1) ──

export const FORM_IDS = [
  'callback',
  'viewing',
  'lot',
  'quiz',
  'mortgage',
  'remote',
  'partner',
  'waitlist',
  'subscribe',
  'tradein',
  'commercial',
  'parking',
] as const;
export type FormId = (typeof FORM_IDS)[number];

export type Purchase = 'mortgage' | 'family' | 'installment' | 'cash' | 'tradein' | 'unknown'; // 'it' — P1 (D50)
export type ViewingFormat = 'office' | 'site' | 'showroom' | 'online';
export type Place =
  | 'page'
  | 'header'
  | 'subnav'
  | 'bar'
  | 'hero'
  | 'menu'
  | 'napisat'
  | 'final'
  | 'zhk'
  | 'plan'
  | 'lot'
  | 'catalog'
  | 'empty'
  | 'chess'
  | 'quiz'
  | 'kak-kupit'
  | 'akcii'
  | 'novosti'
  | 'zhurnal'
  | 'stroyka'
  | 'dokumenty'
  | 'kommerciya'
  | 'parking'
  | 'kontakty'
  | 'partneram'
  | 'izbrannoe'
  | 'sravnenie'
  | 'faq'
  | 'footer'
  | 'success'
  | '404';

export interface LeadContext {
  zhk?: ZhkId;
  korpus?: string;
  lotId?: string;
  lotPrice?: number;
  lotStatus?: 'free' | 'reserved';
  plan?: string; // не `layout` (80 §80.2.1)
  unit?: string;
  label?: string; // чип
  topic?: 'prices';
  format?: ViewingFormat;
  favorites?: string[];
  compare?: string[];
  quizLots?: string[];
  quiz?: string[];
  vip?: boolean;
  purchase?: Purchase;
  calc?: { program?: 'market' | 'family' | 'combo'; downPct?: number; kids?: number };
  addons?: { parking: boolean; storage: boolean };
}

// ── Нижний бар (§1.2 А, D53) ──

export const BAR_PROFILES = ['home', 'zhk', 'presale', 'catalog', 'lot', 'buy', 'default', 'kontakty'] as const;
export type BarProfile = (typeof BAR_PROFILES)[number];

// ── Пропсы компонентов (§7.3 Г) ──

export interface BaseProps {
  page: 'ui' | 'show';
  barProfile: BarProfile;
  leadForms?: FormId[];
  leadContext?: LeadContext;
  /** Даты предохранителя D83: start — `started-{d}`, end — `ended-{d}` */
  dates?: { start?: ISODate[]; end?: ISODate[] };
}

export type DisclaimerKind = 'zhk' | 'mortgage' | 'installment' | 'offer' | 'price' | 'render' | 'demo';
export type DisclaimerVariant = 'full' | 'short' | 'bar' | 'footer' | 'form' | 'pdf' | 'og';
export interface DisclaimerProps {
  kind: DisclaimerKind;
  zhk?: ZhkId;
  queue?: string;
  asOf?: ISODate;
  variant?: DisclaimerVariant;
  part?: 'head' | 'body';
  disclosure?: unknown; // buy/disclosure.ts (buy)
  offer?: string; // id акции
}

export interface ImgProps {
  id: string;
  sizes: string; // пресет lib/images.ts
  priority?: boolean;
  aiLabel?: 'render' | 'photo';
}

export type BadgeKind = 'ok' | 'warn' | 'neutral' | 'brand' | 'promo' | 'outline' | 'ai';
export interface BadgeProps {
  kind: BadgeKind;
  icon?: string;
  size?: 's' | 'm';
}

export interface IconProps {
  name: string;
}

export type ClosedBy = 'any' | 'closerequest';
export interface OverlayProps {
  id: string;
  closedby?: ClosedBy;
  labelledby: string;
}

export interface Crumb {
  label: string;
  href?: string; // у последней — нет (aria-current="page")
}

export type HorizonVariant = 'line' | 'scale' | 'block';
// Паспорт вида `view` — тип data (src/types/catalog.ts, LotView['view'], 10 §10.12); строка — viewLine() (data)

// ── Id, якоря, атрибуты, классы (§7.3 Д, Е) ──

export const DIALOG_IDS = ['main', 'menu', 'napisat', 'lead', 'quiz', 'filters', 'plan-viewer', 'cell-preview'] as const;
export const ANCHORS = [
  'raschet',
  'rassrochka',
  'zayavka',
  'podbor',
  'gorizont',
  'rekvizity',
  'sdannye',
  'marshrut',
  'messendzhery',
] as const;
export const CLOSEDBY: Record<'lead' | 'quiz', ClosedBy> = { lead: 'closerequest', quiz: 'closerequest' };

export const DATA_ATTRS = [
  'ad',
  'queue-status',
  'queue',
  'queues',
  'disclaimer',
  'price',
  'count',
  'lot',
  'intent',
  'goal',
  'hero-cta',
  'start',
  'end',
  'before',
  'after',
  'carry',
  'place',
  'ctx',
  'quiz',
  'msg',
  'act',
  'faq-ref',
  'reveal',
  'frames',
  'lcp',
  'load',
  'media',
  'json',
  'slot',
  'nojs-off',
  'kind',
  'state',
  'pd-ver',
  'ad-ver',
  'store',
] as const;
export type DataAttr = `data-${(typeof DATA_ATTRS)[number]}`;
export type Reveal = 'up' | 'up-1' | 'up-2' | 'up-3' | 'frame' | 'draw';
export type DataLoad = 'idle' | 'visible' | 'intent' | 'query';
export type DataAct = 'fav' | 'cmp' | 'share' | 'copy' | 'print';
export type DataIntent = 'book' | 'ask' | 'notify';

export const HTML_CLASSES = ['js', 'q', 'consent-set', 'cta-in-view', 'hero-passed', 'motion-ready'] as const; // + started-{yyyymmdd}, ended-{yyyymmdd}

/** CSS-переменные каркаса (§7.3 В); пишет только core */
export const CSS_VARS = [
  '--demo-h',
  '--header-h',
  '--subnav-h',
  '--bar-h',
  '--bar-icons',
  '--cookie-h',
  '--dock-base',
  '--sticky-extra',
  '--zhk-tint',
  '--zhk-fg',
  '--zhk-line',
  '--cell-muted',
  '--ad-psk',
  '--ad-result',
  '--plan-k',
] as const;

// ── Острова (§7.3 Ж): тег = имя файла components/<dir>/islands/<tag>.ts ──

export interface IslandSpec {
  zone: 'catalog' | 'lot' | 'core' | 'buy' | 'convert' | 'complex';
  dir: string;
  load: readonly DataLoad[];
  /** бюджет brotli, КБ */
  br: number;
}
export const ISLANDS = {
  'lot-filter': { zone: 'catalog', dir: 'catalog', load: ['idle', 'query'], br: 8 },
  'fav-list': { zone: 'catalog', dir: 'catalog', load: ['idle'], br: 3 },
  'chess-grid': { zone: 'lot', dir: 'chess', load: ['intent'], br: 3 },
  'plan-viewer': { zone: 'lot', dir: 'lot', load: ['intent'], br: 2 },
  'genplan-map': { zone: 'lot', dir: 'lot', load: ['intent'], br: 1.5 },
  'tab-set': { zone: 'core', dir: 'ui', load: ['intent'], br: 0.8 },
  'cookie-banner': { zone: 'core', dir: 'layout', load: ['idle'], br: 0.85 },
  'mortgage-calc': { zone: 'buy', dir: 'buy', load: ['intent'], br: 3.4 },
  'installment-calc': { zone: 'buy', dir: 'buy', load: ['intent'], br: 2.5 },
  'family-check': { zone: 'buy', dir: 'buy', load: ['intent'], br: 1.5 },
  'lead-form': { zone: 'convert', dir: 'forms', load: ['intent'], br: 6 },
  'quiz-flow': { zone: 'convert', dir: 'quiz', load: ['intent'], br: 6 },
  'hero-video': { zone: 'complex', dir: 'zhk', load: ['idle'], br: 0.9 },
  'gallery-view': { zone: 'complex', dir: 'zhk', load: ['intent'], br: 1.5 },
} as const satisfies Record<string, IslandSpec>;
export type IslandTag = keyof typeof ISLANDS;

/** Бюджеты слоёв JS, КБ brotli (D46, 60 §60.8.1) */
export const JS_LAYERS = { l0: 0.35, l1: 0.8, l2: 4.0, cookie: 0.85, motion: 0.8 } as const;
