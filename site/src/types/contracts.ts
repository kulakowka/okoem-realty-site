// Канон контрактов кодом (SPEC §7.3, D73): пропсы компонентов, формы, контекст заявки, профили бара, id, атрибуты,
// CSS-переменные и острова. Изменение после тега contracts-v1 — только через ядро (contracts-v1.N).
// Типы данных (Project, Lot, LotView, ZhkView, PlanView, QueueLegal…) — src/types/catalog.ts (data).
import type { LotView, PlanView, ZhkView } from './catalog.ts';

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
  /** Часть раскрытия `mortgage`, `installment` (70 §70.4.2); без неё — обе подряд */
  part?: 'head' | 'body';
  /** Раскрытие из buy/disclosure.ts; нет — раскрытие по умолчанию вида (buy) */
  disclosure?: Disclosure;
  offer?: string; // id акции
}

/** Строка раскрытия: класс 70 (`ad-psk`, `ad-rates`, `ad-warn`…) и текст после tp() */
export interface DisclosureLine {
  cls?: `ad-${string}`;
  text: string;
}
/** Раскрытие ипотеки, рассрочки или акции (buy/disclosure.ts, 70 §70.4–70.6): `head` от ввода не меняется */
export interface Disclosure {
  kind: 'mortgage' | 'installment' | 'offer';
  head: DisclosureLine[];
  body: DisclosureLine[];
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
/** Паспорт вида — тип data (LotView['view'], 10 §10.12); строка — viewLine() (lib/catalog/status.ts) */
export interface HorizonMeterProps {
  view: LotView['view'];
  variant: HorizonVariant;
}

// ── Компоненты зон (§7.3 Г): заглушки с этими пропсами лежат по путям владельцев с меткой TODO(<зона>) ──

export type HLevel = 2 | 3 | 4;
/** catalog · src/components/catalog/LotCard.astro */
export interface LotCardProps {
  lot: LotView;
  variant: 'row' | 'tile' | 'compact';
  showZhk?: boolean;
  hLevel?: HLevel;
}
/** complex · src/components/zhk/ZhkCard.astro */
export interface ZhkCardProps {
  zhk: ZhkView;
  variant: 'feature' | 'grid' | 'list' | 'compact' | 'menu';
  hLevel?: HLevel;
  priority?: boolean;
}
/** lot · src/components/lot/PlanCard.astro */
export interface PlanCardProps {
  plan: PlanView;
  variant: 'tile' | 'row';
}
/** convert · src/components/forms/LeadForm.astro */
export interface LeadFormProps {
  form: FormId;
  place: Place;
  mode?: 'inline' | 'template';
  context?: LeadContext;
  /** Только T01 B14: радио над формой, без JS — три ссылки-якоря */
  segments?: FormId[];
  heading?: string | false;
  headingTag?: 'h2' | 'h3';
  id?: string;
}
export type RaschetProgram = 'market' | 'family' | 'combo' | 'installment';
/** buy · src/components/buy/Raschet.astro */
export interface RaschetProps {
  price: number;
  zhk: ZhkId;
  queue: string;
  lotId?: string;
  programs?: RaschetProgram[];
}
export type PlanSvgMode = 'inline' | 'thumb' | 'png';
/** plans · src/components/plan/PlanSvg.astro (D110): mode — режим рендера; north — угол розы «С», нет — без розы */
export interface PlanSvgProps {
  layout: string;
  mode: PlanSvgMode;
  mirrored?: boolean;
  level?: number;
  north?: number;
  /** <title> плана; по умолчанию «План: 1-комнатная (евро-2)», без площадей (D90) */
  title?: string;
}
/** plans · src/components/genplan/GenplanSvg.astro: full — инлайн T10, preview — <img> */
export interface GenplanSvgProps {
  zhk: ZhkId;
  variant: 'full' | 'preview';
}
/** plans · src/components/floor/FloorScheme.astro: схема этажа лота, инлайн ≈ 50 узлов */
export interface FloorSchemeProps {
  /** Section.id (`tz-k4-s2`) */
  section: string;
  floor: number;
  /** id лота для подсветки */
  highlight?: string;
}
/** plans · src/components/location/LocationScheme.astro: инлайн — только T12, ниже 1Э — файл */
export interface LocationSchemeProps {
  zhk: ZhkId | 'portfolio';
  variant: 'full' | 'portfolio';
}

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
  'chess-grid': { zone: 'lot', dir: 'chess', load: ['visible'], br: 3 }, // D128: + data-media="(pointer: coarse)"
  'plan-viewer': { zone: 'lot', dir: 'lot', load: ['intent'], br: 2 },
  'genplan-map': { zone: 'lot', dir: 'lot', load: ['intent'], br: 1.5 },
  'tab-set': { zone: 'core', dir: 'ui', load: ['intent'], br: 0.8 },
  'cookie-banner': { zone: 'core', dir: 'layout', load: ['idle'], br: 0.75 },
  'mortgage-calc': { zone: 'buy', dir: 'buy', load: ['intent'], br: 3.4 },
  'installment-calc': { zone: 'buy', dir: 'buy', load: ['intent'], br: 2.5 },
  'family-check': { zone: 'buy', dir: 'buy', load: ['intent'], br: 1.5 },
  'lead-form': { zone: 'convert', dir: 'forms', load: ['intent'], br: 6 },
  'quiz-flow': { zone: 'convert', dir: 'quiz', load: ['intent'], br: 6 },
  'hero-video': { zone: 'complex', dir: 'zhk', load: ['idle'], br: 0.9 },
  'gallery-view': { zone: 'complex', dir: 'zhk', load: ['intent'], br: 1.5 },
} as const satisfies Record<string, IslandSpec>;
export type IslandTag = keyof typeof ISLANDS;

/** Бюджеты слоёв JS, КБ brotli (D46, 60 §60.8.1; D107: L0 с preload JSON; D126: L1 1,3, cookie 0,75). Каркас = 6,0 */
export const JS_LAYERS = { l0: 0.55, l1: 1.3, l2: 3.4, cookie: 0.75, motion: 0.8 } as const;
