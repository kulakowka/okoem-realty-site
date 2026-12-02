// SEO-слой (D79, D120, 50 §50.6–50.8, §50.12): режимы индексации, bot-meta, canonical, title и description по длине,
// OG (D62), нормативные title, description и H1 всех шаблонов §4 — meta(t, ctx), крошки — crumbs(). Тексты и формулы —
// 50 §50.8 (TITLES/DESCS/H1S — здесь, T22, T23a, T27, T28 — frontmatter content поверх значений по умолчанию).
// Числа — из проекций data через pageCtx() (lib/published.ts), ВЛ — vl-1 (D82). Режим и сайт передаёт вызывающий
// (Head.astro): модуль без astro:env, его читают тесты и скрипты гейтов.
import { WAYS, url, type IndexingMode, type Ix } from './routes.ts';
import type { Crumb } from '../types/contracts.ts';
import { h1Sep, tpMeta } from './typograf.ts';
import { area, areaRange, dateLegal, dateText, formatNumber, hoursText, mln, quarterText, quartersText, rub } from './format.ts';
import { FORMS, plural, type PluralForms } from './plural.ts';
import { expand } from './legend.ts';
import { facetForms, typeForms } from './morph.ts';
import { getCatalog } from './catalog/load.ts';
import { buildingView, familyLimitPrice, parking, plansOf, storage, zhkFacts } from './catalog/indexes.ts';
import { SITE_DEMO, ZHK, company, frameAlt, galleryCount, galleryKinds, queuesOf } from '../components/layout/chrome-data.ts';
import {
  LEGAL_LABELS,
  byFacet,
  commercialStats,
  facetsByWeight,
  pageCtx,
  parentOf,
  pubOf,
  published,
  type PageCtx,
  type Pub,
} from './published.ts';
import type { CompanyPage, LegalDoc, ServicePage, Way } from './routes.ts';
import type { ZhkId, ZhkView } from '../types/catalog.ts';

export const BRAND = 'Окоём';
export const B = ` | ${BRAND}`; // только общие страницы (50 §50.8, токен {B})
export const DEMO_SUFFIX = ' · демо'; // только в open (D33)
export const DEMO_PREFIX = 'Демо-проект. '; // description, пока site.demo (D33)
export const TITLE_MAX = 60;
export const DESC = { min: 120, max: 160 } as const;
/** Филлеры description < 120 (50 §50.8 п. 4) */
export const DESC_FILLERS = ['Планировки, цены и бесплатная бронь.', 'Не является офертой.'] as const;

/** Графемы — по ним считаются длины title и description */
const seg = new Intl.Segmenter('ru', { granularity: 'grapheme' });
export const graphemes = (s: string) => [...seg.segment(s)].length;

/** Лимит базы title в режиме: в open — 53 + « · демо» */
export const titleBudget = (mode: IndexingMode) => (mode === 'open' ? TITLE_MAX - graphemes(DEMO_SUFFIX) : TITLE_MAX);

/**
 * fitTitle (50 §50.8 п. 1): первый вариант, который влез в лимит и чей текст без « | Окоём» ≠ полному H1.
 * Не влез ни один — ошибка сборки (вариантов мало). В open к результату добавляется « · демо».
 * `entry` — первый вариант из frontmatter (T22, T23a, T27, T28, T28d; zod ≤ 60): лимит 60 в любом режиме,
 * « · демо» — только если итог ≤ 60 (50 §50.8), иначе title без суффикса.
 */
export function fitTitle(variants: readonly string[], mode: IndexingMode, h1?: string, o: { entry?: boolean } = {}): string {
  const limit = titleBudget(mode);
  const full = h1 ? tpMeta(h1) : undefined;
  for (const [i, v] of variants.entries()) {
    const t = tpMeta(v);
    const own = !!o.entry && i === 0;
    if (graphemes(t) > (own ? TITLE_MAX : limit)) continue;
    if (full && t.replace(B, '') === full) continue;
    if (mode !== 'open' || (own && graphemes(t + DEMO_SUFFIX) > TITLE_MAX)) return t;
    return t + DEMO_SUFFIX;
  }
  throw new Error(`[len] title: ни один вариант не влез в ${limit}: ${variants.join(' / ')}`);
}

/**
 * fitDesc (50 §50.8 п. 4): «Демо-проект. » + обязательное + необязательное по порядку, пока ≤ 160;
 * меньше 120 — филлеры. Префикс ставит только эта функция: во входе он запрещён (D33).
 */
export function fitDesc(required: string, optional: readonly string[] = [], o: { demo: boolean } = { demo: true }): string {
  if (/^Демо-проект/.test(required)) throw new Error('[desc-all] префикс «Демо-проект.» ставит только fitDesc()');
  let out = tpMeta(`${o.demo ? DEMO_PREFIX : ''}${required}`);
  if (graphemes(out) > DESC.max) throw new Error(`[desc-all] обязательная часть длиннее ${DESC.max}: ${out}`);
  const add = (part: string) => {
    const next = tpMeta(`${out} ${part}`);
    if (graphemes(next) <= DESC.max) out = next;
  };
  optional.forEach(add);
  for (const f of DESC_FILLERS) if (graphemes(out) < DESC.min) add(f);
  if (graphemes(out) < DESC.min) throw new Error(`[desc-all] description короче ${DESC.min}: ${out}`);
  return out;
}

/** Абсолютный canonical: https, без www, со слэшем, без query и hash (50 §50.7) */
export function canonical(site: string, path: string): string {
  const p = path.split(/[?#]/)[0] || '/';
  return new URL(p.endsWith('/') || /\.[a-z0-9]+$/i.test(p) ? p : `${p}/`, site).href;
}

export interface RobotsMeta {
  /** <meta name="robots"> */
  robots?: string;
  /** <meta name="yandex|googlebot|bingbot"> */
  bots?: string;
}
export const BOTS = ['yandex', 'googlebot', 'bingbot'] as const;

/** Матрица режимов 50 §50.6: closed — noindex, nofollow ботам везде; open/prod — n → noindex, follow, i → max-image-preview */
export function robotsMeta(ix: Ix, mode: IndexingMode): RobotsMeta {
  if (mode === 'closed') return { bots: 'noindex, nofollow' };
  if (ix === 'n') return { bots: 'noindex, follow' };
  return ix === 'i' ? { robots: 'max-image-preview:large' } : {};
}

/** Окружение сборки для скриптов и JSON-LD (Head читает то же из astro:env) */
export const siteUrl = () => (process.env.PUBLIC_SITE_URL ?? 'https://localhost').replace(/\/$/, '');
export const indexingMode = (): IndexingMode => {
  const m = process.env.INDEXING_MODE;
  return m === 'open' || m === 'prod' ? m : 'closed';
};

// ── OG (D62, 50 §50.7, 90 §90.15.8) ──

export type OgFile = `zhk-${string}` | 'razdel-kvartiry' | 'razdel-kak-kupit' | 'razdel-novosti' | 'razdel-o-kompanii' | 'default';
/** Привязка OG (D62): /zhk/{zhk}/** → zhk-{slug}; T15, T16, T25, T26 → razdel-kvartiry; T17–T20 → razdel-kak-kupit;
 *  T21–T23a → razdel-novosti; T27 → razdel-o-kompanii; T01, T02, T24, T28, T29 → default */
export function ogFile(t: string, zhkSlug?: string): OgFile {
  if (zhkSlug && /^T(0[3-9]|1[0-4])/.test(t)) return `zhk-${zhkSlug}`;
  if (/^T(15|16|25|26)$/.test(t)) return 'razdel-kvartiry';
  if (/^T(17|18|19|20)$/.test(t)) return 'razdel-kak-kupit';
  if (/^T2[123]/.test(t)) return 'razdel-novosti';
  if (t === 'T27') return 'razdel-o-kompanii';
  return 'default';
}
/** og:image:alt разделов (кадра нет — текст, 90 §90.15.6); у кадров ИИ — alt источника «ИИ-…» (D80) */
export const OG_ALT: Record<string, string> = {
  'razdel-kvartiry': 'Квартиры в жилых комплексах «Окоёма»',
  'razdel-kak-kupit': 'Как купить квартиру в «Окоёме»',
  'razdel-novosti': 'Новости и журнал «Окоёма»',
  'razdel-o-kompanii': 'О компании «Окоём»',
};
/** Кадр-источник OG: zhk-{slug} ← {zhk}-EXT, default ← vl-EXT (90 §90.15.6) */
const OG_FRAME = (file: OgFile, zhk?: Pick<ZhkView, 'id'>) =>
  file.startsWith('zhk-') && zhk ? `${zhk.id}-EXT` : file === 'default' ? 'vl-EXT' : undefined;

export interface OgImage {
  /** Путь файла `/og/{file}.jpg` (media, make-og) */
  path: string;
  alt: string;
  width: 1200;
  height: 630;
}
/** og:image страницы: файл по D62 и alt по манифесту media (до него — фикстура плейсхолдеров) */
export function ogImage(t: string, zhk?: Pick<ZhkView, 'id' | 'slug' | 'name'>): OgImage {
  const file = ogFile(t, zhk?.slug);
  const frame = OG_FRAME(file, zhk);
  const alt = (frame && frameAlt(frame)) || OG_ALT[file] || `ИИ-визуализация: ЖК «${zhk?.name ?? 'Высокий луг'}»`;
  return { path: `/og/${file}.jpg`, alt, width: 1200, height: 630 };
}

// ── meta(t, ctx) — контракт D120 ──

/** H1 (50 §50.8 п. 5): полный = main + знак h1Sep + ' ' + rest; страница рисует разбиение .main / .rest, знак — скрытым
 *  span (postbuild 1b) */
export interface H1Parts {
  main: string;
  rest?: string;
}
/** Мета страницы = пропсы <Head>: варианты title по порядку, обязательная и необязательные части description, H1 */
export interface PageMeta {
  title: string[];
  /** Обязательная часть без «Демо-проект.»; у 404 — пусто */
  description: string;
  descOptional: string[];
  h1: H1Parts;
  /** og:title, если он не title без бренда: T20 — seoTitle (50 §50.7) */
  ogTitle?: string;
  ogType?: 'website' | 'article';
  /** article:published_time, datePublished (T22, T23a) */
  published?: string;
  modified?: string;
  /** Первый вариант title — frontmatter: в open « · демо» только если итог ≤ 60 (fitTitle `entry`) */
  titleEntry?: boolean;
}
/** Часть проекции: вызывающий может передать только нужные поля (форма contracts-v1, D120) */
type Loose<T> = { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? Loose<T[K]> : T[K] };
type Projections = 'zhk' | 'lot' | 'plan' | 'offer';
/**
 * Контекст meta() (D120): подпись из published(), проекции data — целиком или частью ({name, developerName} у ЖК,
 * как в заглушке contracts-v1); с `path` недостающее достаётся по пути страницы (pageCtx), переданное — поверх.
 */
export type MetaCtx = Omit<PageCtx, Projections> & { [K in Projections]?: Loose<NonNullable<PageCtx[K]>> };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Слияние проекции пути и переданной части (вложенные объекты — тоже, массивы — заменой) */
function overlay<T>(base: T | undefined, part: unknown): T | undefined {
  if (part === undefined) return base;
  if (!isObj(base) || !isObj(part)) return part as T;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(part)) out[k] = overlay(base[k], v);
  return out as T;
}
export const h1Text = (h: H1Parts) => (h.rest ? `${h.main}${h1Sep(h.main, h.rest)} ${h.rest}` : h.main);

/** Ключ интента в каждом варианте title (и в полном H1 у T01, T02, T04–T09, T15, T16) — `[intent-kw]` (50 §50.8 п. 2) */
export const INTENT: Readonly<Record<string, RegExp>> = {
  T01: /новостройк/iu,
  T02: /новостройк/iu,
  T03: /ЖК «/u,
  T04: /квартиры( и таунхаусы)? в ЖК/iu,
  T06: /планировк/iu,
  T07: /планировк/iu,
  T08: /№ \d+/u,
  T08t: /№ \d+/u,
  T09: /шахматка/iu,
  T09k: /шахматка/iu,
  T10: /генплан/iu,
  T11: /ход строительства/iu,
  T12: /на карте/iu,
  T13: /галерея/iu,
  T14: /документы/iu,
  T15: /квартиры в новостройках/iu,
  T17: /как купить/iu,
  T19: /акции/iu,
  T21: /новости/iu,
  T21p: /новости/iu,
  T23: /журнал/iu,
  T24: /ход строительства/iu,
  T25: /коммерческие помещения/iu,
  T26: /машино-места/iu,
};
/** Ключ T18 по способу покупки */
export const WAY_INTENT: Readonly<Record<Way, RegExp>> = {
  ipoteka: /ипотек/iu,
  'semeynaya-ipoteka': /семейная ипотека/iu,
  rassrochka: /рассрочка/iu,
  'trade-in': /обмен квартиры/iu,
  eskrou: /эскроу/iu,
  bronirovanie: /бронь/iu,
  distancionno: /дистанционно/iu,
};
/** Шаблоны, у которых ключ обязан стоять и в полном H1 */
export const INTENT_H1 = new Set(['T01', 'T02', 'T04', 'T05', 'T05t', 'T06', 'T07', 'T08', 'T08t', 'T09', 'T09k', 'T15', 'T16']);
/** Ключ интента шаблона с учётом подборки и способа покупки */
export function intentOf(t: string, ctx: Pick<PageCtx, 'facet' | 'way' | 'euro'> = {}): RegExp | undefined {
  if ((t === 'T05' || t === 'T05t' || t === 'T16') && ctx.facet) return facetForms(ctx.facet).kw;
  if (t === 'T18' && ctx.way) return WAY_INTENT[ctx.way];
  return INTENT[t];
}

// Токены 50 §50.8
const Z = (z: Pick<ZhkView, 'name'>) => `ЖК «${z.name}»`;
/**
 * Город ЖК — короткий гео-токен title (ревью r1 seo P1-1: ось «город» брифа, неброндовый спрос «новостройки Мытищи»): у
 * `seo.place.prep` («на Дмитровском шоссе») города нет, а вариант с ним выпадает первым. Источник — data, `Project.seo.city`
 * (просьба в ящике data); до него — здесь, по округу и населённому пункту projects.yaml
 */
export const CITY: Readonly<Record<ZhkId, string>> = { tz: 'Мытищи', sg: 'Истра', oy: 'Апрелевка', sl: 'Одинцово', vl: 'Звенигород' };
const ZC = (z: Pick<ZhkView, 'id' | 'name'>) => `${Z(z)}, ${CITY[z.id]}`;
const on = (iso: string) => `на ${dateText(iso)}`; // {asOf} меты — без «года» (50 §50.7)
const asOf = () => getCatalog().asOf;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const HOUSE: PluralForms = ['дом', 'дома', 'домов'];
const PREMISES: PluralForms = ['помещение', 'помещения', 'помещений'];
const PARKING: PluralForms = ['машино-место', 'машино-места', 'машино-мест'];
const STORAGE: PluralForms = ['кладовая', 'кладовые', 'кладовых'];
const VARIANT: PluralForms = ['вариант', 'варианта', 'вариантов'];
const BUILT: PluralForms = ['сданный', 'сданных', 'сданных'];
const BUILDING: PluralForms = ['строящийся', 'строящихся', 'строящихся'];

/** «625 квартир и 2 таунхауса» — квартиры и ТХ выдачи порознь */
function lotsText(count: number, townhouses = 0): string {
  const flats = count - townhouses;
  if (!flats) return plural(townhouses, FORMS.townhouse);
  return townhouses ? `${plural(flats, FORMS.apartment)} и ${plural(townhouses, FORMS.townhouse)}` : plural(flats, FORMS.apartment);
}
/** Застройщик — первое необязательное у страниц ЖК с очередью sale/presale (50 §50.8 п. 4) */
const developer = (z: ZhkView) => (z.saleState === 'sale' || z.saleState === 'presale' ? [`Застройщик — ${z.developerName}.`] : []);
/**
 * Срок ЖК (T03, T04, T06, T09, T10 …): одна строящаяся очередь — «Сдача — IV кв. 2027.»; ≥ 2 с разными сроками (D134 п. 5) —
 * «Ввод — II и IV кв. 2027.», «Ввод — IV кв. 2027 и III кв. 2028.», три и больше — «Ввод — с … по ….»; всё сдано — «дома сданы»
 */
const ready = (z: ZhkView) => {
  const qs = [
    ...new Set(
      queuesOf(z.id)
        .filter((q) => q.saleState !== 'built')
        .map((q) => q.readyQuarter),
    ),
  ];
  if (qs.length > 1) return `Ввод — ${quartersText(qs)}.`;
  const q = qs[0] ?? z.readyQuarter;
  return q ? `Сдача — ${quarterText(q)}.` : 'Дома введены в эксплуатацию.';
};
/** Срок корпуса (T09, T09k): ввод его очереди — у ЖК из двух очередей он не равен сроку ЖК (§6.4, 70 §70.7) */
const readyOf = (id: string) => {
  const b = buildingView(id);
  return b.builtDate || b.queue.saleState === 'built' ? 'Корпус введён в эксплуатацию.' : `Сдача — ${quarterText(b.readyQuarter)}.`;
};
/** Старт продаж: в мете — {asOf}-форма без «года» (50 §50.7), в llms.txt — {x:text} с «года» (D135) */
const salesStart = (z: ZhkView, f: (iso: string) => string = dateText) => (z.salesStart ? f(z.salesStart) : '');
/** Участники акции T20 (50 §50.8: «квартиры-участники»): у акции на машино-места — они, не квартиры (ревью buy r1) */
const participants = (kinds: readonly string[]) =>
  kinds.every((k) => k === 'parking')
    ? 'машино-места по акции'
    : kinds.every((k) => k === 'townhouse')
      ? 'таунхаусы-участники'
      : 'квартиры-участники';

/** Первый вариант обязательной части, который влезает в 160 с префиксом «Демо-проект.» */
function req(...variants: string[]): string {
  const prefix = SITE_DEMO ? DEMO_PREFIX : '';
  const hit = variants.find((v) => graphemes(tpMeta(prefix + v)) <= DESC.max);
  if (!hit) throw new Error(`[desc-all] ни один вариант description не влез в ${DESC.max}: ${variants[0]}`);
  return hit;
}

/**
 * Обязательная часть страницы ЖК: первый вариант, после которого влезает «Застройщик — …» (первое необязательное
 * у sale/presale, 50 §50.8 п. 4); не влез ни один — первый влезший без него (строка отчёта seo.test)
 */
function reqZ(z: ZhkView, ...variants: string[]): string {
  const prefix = SITE_DEMO ? DEMO_PREFIX : '';
  const dev = developer(z)[0];
  const hit = dev && variants.find((v) => graphemes(tpMeta(`${prefix}${v} ${dev}`)) <= DESC.max);
  return hit || req(...variants);
}

/** Сводка выдачи (50 §50.8): «236 квартир от 11,8 млн ₽ на 1 ноября 2026.» */
function saleLine(c: PageCtx): string {
  const s = c.stats;
  if (!s?.count || s.min === null) return 'сейчас нет в продаже.';
  return `${lotsText(s.count, c.townhouses)} от ${mln(s.min)} млн ₽ ${on(s.asOf)}.`;
}
/** То же по ZhkView: свободные квартиры и ТХ ЖК */
const zhkSale = (z: ZhkView) =>
  z.priceFrom ? `${lotsText(z.counts.free, z.counts.freeTownhouses)} от ${mln(z.priceFrom)} млн ₽ ${on(asOf())}.` : 'сейчас нет в продаже.';

type Builder = (c: PageCtx) => PageMeta;
const page = (title: string[], h1: H1Parts, description: string, descOptional: string[] = []): PageMeta => ({
  title,
  description,
  descOptional,
  h1,
});
const needZhk = (c: PageCtx): ZhkView => {
  if (!c.zhk) throw new Error(`[meta] нет ЖК в контексте ${c.path ?? c.t}`);
  return c.zhk;
};

/** T03: обзор ЖК, варианты sale · built · presale */
const t03: Builder = (c) => {
  const z = needZhk(c);
  const p = z.seo.place;
  const title = [
    `${Z(z)} ${p.prep} — официальный сайт застройщика`,
    `${Z(z)} ${p.prep} — сайт застройщика`,
    `${ZC(z)} — официальный сайт застройщика`,
    `${ZC(z)} — сайт застройщика`,
    `${Z(z)} — официальный сайт застройщика`,
  ];
  const f = c.facts ?? zhkFacts(z.id);
  const homes = plural(f.buildings, z.format === 'club' ? HOUSE : FORMS.building);
  if (z.saleState === 'presale') {
    const start = `старт продаж — ${salesStart(z)}${z.priceFrom ? `, цены от ${mln(z.priceFrom)} млн ₽ ${on(asOf())}` : ''}.`;
    return page(title, { main: Z(z) }, reqZ(z, `${Z(z)} ${p.text}: ${start}`, `${Z(z)} ${p.prep}: ${start}`, `${Z(z)}: ${start}`), [
      ...developer(z),
      ready(z),
      `${cap(homes)} первой очереди, ${z.km} км от МКАД.`,
    ]);
  }
  return page(title, { main: Z(z) }, reqZ(z, `${Z(z)} ${p.text}: ${zhkSale(z)}`, `${Z(z)} ${p.prep}: ${zhkSale(z)}`), [
    ...developer(z),
    ready(z),
    `${cap(homes)}, ${z.km} км от МКАД.`,
  ]);
};

/** T04: каталог ЖК (с ТХ — «Квартиры и таунхаусы») */
const t04: Builder = (c) => {
  const z = needZhk(c);
  const H = (c.townhouses ?? z.counts.freeTownhouses) > 0 ? 'Квартиры и таунхаусы' : 'Квартиры';
  const s = c.stats;
  const range = s?.Smin && s.Smax ? `Площади — ${areaRange(s.Smin, s.Smax)}.` : '';
  return page(
    [
      `${H} в ${ZC(z)}: цены и наличие от застройщика`,
      `${H} в ${ZC(z)}: цены и наличие`,
      `${H} в ${ZC(z)}: цены`,
      `${H} в ${Z(z)}: цены и наличие`,
      `${H} в ${Z(z)}: цены`,
    ],
    { main: `${H} в ${Z(z)}` },
    reqZ(z, `${H} в ${Z(z)} ${z.seo.place.prep}: ${saleLine(c)}`, `${H} в ${Z(z)}: ${saleLine(c)}`),
    [...developer(z), ready(z), range].filter(Boolean),
  );
};

/** T05, T05t: ЖК × тип */
const t05: Builder = (c) => {
  const z = needZhk(c);
  const f = facetForms(c.facet ?? 'taunhausy', { euro: c.euro });
  const s = c.stats;
  const plans = s?.plans ? `${cap(plural(s.plans, FORMS.layout))}${s.Smin && s.Smax ? `, ${areaRange(s.Smin, s.Smax)}` : ''}.` : '';
  const line = saleLine(c);
  return page(
    [
      `${f.h1} в ${Z(z)} ${z.seo.place.prep}: цены`,
      `${f.h1} в ${ZC(z)}: цены`,
      `${f.h1b} в ${ZC(z)}: цены`,
      `${f.h1} в ${Z(z)}: цены и планировки`,
      `${f.h1} в ${Z(z)}: цены`,
      `${f.h1b} в ${Z(z)}: цены`,
    ],
    // город — только в title: H1 T05 = имя фида YML «{h1} в {Z}» (50 §50.10, feeds-assert); в H1 — после D (ревью r1 seo P1-1)
    { main: f.h1, rest: `в ${Z(z)}` },
    reqZ(
      z,
      `${f.h1} в ${Z(z)} ${z.seo.place.text}: ${line}`,
      `${f.h1} в ${Z(z)} ${z.seo.place.prep}: ${line}`,
      `${f.h1} в ${Z(z)}: ${line}`,
    ),
    [...developer(z), plans, ready(z)].filter(Boolean),
  );
};

/** T06: планировки ЖК */
const t06: Builder = (c) => {
  const z = needZhk(c);
  const plans = plansOf(z.id);
  const areas = plans.map((p) => p.areaNominal);
  const range = areas.length ? areaRange(Math.min(...areas), Math.max(...areas)) : '';
  const n = plural(plans.length, VARIANT);
  const tail =
    z.saleState === 'presale'
      ? `старт продаж — ${salesStart(z)}, цены от ${mln(z.priceFrom ?? 0)} млн ₽ ${on(asOf())}.`
      : `цены от ${mln(z.priceFrom ?? 0)} млн ₽ ${on(asOf())}.`;
  return page(
    [`Планировки квартир в ${Z(z)} с ценами`, `Планировки ${Z(z)} с ценами`],
    { main: `Планировки квартир в ${Z(z)}` },
    reqZ(
      z,
      `Планировки квартир в ${Z(z)}: ${n}, ${range}, ${tail}`,
      `Планировки ${Z(z)}: ${n}, ${range}, ${tail}`,
      `Планировки ${Z(z)}: ${n}, ${tail}`,
    ),
    [...developer(z), ready(z)],
  );
};

/** T07: планировка (sale · presale · soldout); слаг `-{n}` — «вариант {n}» */
const t07: Builder = (c) => {
  const z = needZhk(c);
  const p = c.plan;
  if (!p) throw new Error(`[meta] T07 без планировки: ${c.path}`);
  const tf = typeForms(p.slug, p.roomsLegal);
  const S = area(p.areaNominal);
  const n = /-([2-9])$/.exec(p.slug)?.[1];
  const v = n ? `, вариант ${n}` : '';
  const what = `${tf.short} ${S}${v}`;
  const nom = `${tf.nom} ${S}${v}`;
  const forms = p.format === 'townhouse' ? FORMS.townhouse : FORMS.apartment;
  const state =
    p.state === 'presale'
      ? `старт продаж — ${salesStart(z)}, цены от ${mln(p.priceFrom ?? 0)} млн ₽ ${on(asOf())}.`
      : p.state === 'soldout'
        ? 'сейчас нет в продаже — перезвоним и подберём похожую планировку.'
        : `${plural(p.freeCount, forms)} от ${mln(p.priceFrom ?? 0)} млн ₽ ${on(asOf())}.`;
  return page(
    [
      `${what} в ${Z(z)} ${z.seo.place.prep}: планировка`,
      `${what} в ${ZC(z)}: планировка`,
      `${what} в ${Z(z)}: планировка и цена`,
      `${what} в ${Z(z)}: планировка`,
      `Планировка: ${what}, ${Z(z)}`,
    ],
    { main: `Планировка ${tf.gen} ${S}`, rest: `в ${Z(z)}${v}` },
    reqZ(
      z,
      `${nom} в ${Z(z)} ${z.seo.place.text}: ${state}`,
      `${nom} в ${Z(z)} ${z.seo.place.prep}: ${state}`,
      `${nom} в ${Z(z)}: ${state}`,
      `${what} в ${Z(z)}: ${state}`,
    ),
    [...developer(z), ready(z)],
  );
};

/** Сотки участка: 312 м² → «3,1» */
const sotki = (m2: number) => formatNumber(Math.round(m2 / 10) / 10);
/** T08, T08t: лот (D90) */
const t08: Builder = (c) => {
  const z = needZhk(c);
  const l = c.lot;
  if (!l) throw new Error(`[meta] T08 без лота: ${c.path}`);
  const S = area(l.area);
  const k = l.building.n;
  const when = l.queue.saleState === 'built' ? 'Дом сдан, ключи после сделки.' : `Сдача — ${quarterText(l.readyQuarter)}.`;
  const price = l.status === 'sold' ? 'Продана. Похожие квартиры и планировка — на странице.' : `${rub(l.price)} ${on(asOf())}.`;
  if (l.kind === 'townhouse') {
    const plot = `${sotki(l.plotArea ?? 0)} сот.`;
    return page(
      [`Таунхаус № ${l.number}, блок ${k}, ${S} — ${Z(z)}`, `Таунхаус № ${l.number}, блок ${k} — ${Z(z)}`],
      { main: `Таунхаус № ${l.number}`, rest: `${S} · участок ${plot} · блок ${k}, ${Z(z)}` },
      reqZ(z, `Таунхаус № ${l.number}, ${S}, участок ${plot}, блок ${k}, ${Z(z)}. ${price}`),
      [...developer(z), when],
    );
  }
  const tf = typeForms(l.plan.slug, l.roomsLegal);
  return page(
    [
      `${tf.short} № ${l.number}, корп. ${k}, ${S}, ${l.floor}-й этаж — ${Z(z)}`,
      `${tf.short} № ${l.number}, корп. ${k}, ${S} — ${Z(z)}`,
      `${tf.short} № ${l.number}, корп. ${k} — ${Z(z)}`,
    ],
    { main: `${tf.nom} № ${l.number}`, rest: `${S} · ${l.floor}-й этаж · корпус ${k}, ${Z(z)}` },
    reqZ(z, `${tf.short} № ${l.number}, ${S}, ${l.floor}-й этаж из ${l.floors}, корпус ${k}, ${Z(z)}. ${price}`),
    [...developer(z), when],
  );
};

/** T09, T09k: шахматка ЖК и корпуса */
const t09: Builder = (c) => {
  const z = needZhk(c);
  if (c.t === 'T09k') {
    const k = c.korpus ?? 2;
    const b = getCatalog().buildings.find((x) => x.projectId === z.id && x.kind === 'house' && x.n === k);
    const floors = b ? `${plural(b.floors, FORMS.floor)}, ` : '';
    return page(
      [`Шахматка ${Z(z)}, корпус ${k}: свободные квартиры`, `Шахматка ${Z(z)}, корпус ${k}`],
      { main: `Шахматка ${Z(z)}`, rest: `корпус ${k}` },
      reqZ(z, `Шахматка корпуса ${k} ${Z(z)}: ${floors}${saleLine(c)}`),
      [...developer(z), b ? readyOf(b.id) : ready(z)],
    );
  }
  return page(
    [`Шахматка ${Z(z)}: свободные квартиры по корпусам`, `Шахматка ${Z(z)}: свободные квартиры`, `Шахматка ${Z(z)}: квартиры`],
    { main: `Шахматка ${Z(z)}`, rest: 'корпус 1' },
    reqZ(
      z,
      `Шахматка ${Z(z)}: свободные квартиры по корпусам и этажам, ${saleLine(c)}`,
      `Шахматка ${Z(z)} по корпусам и этажам: ${saleLine(c)}`,
    ),
    [...developer(z), ready(z)], // срок ЖК из ≥ 2 очередей — D134 п. 5 (ready())
  );
};

/** T10: генплан */
const t10: Builder = (c) => {
  const z = needZhk(c);
  const f = zhkFacts(z.id);
  const homes = plural(f.buildings, z.format === 'club' ? HOUSE : FORMS.building);
  if (z.saleState === 'presale')
    return page(
      [`Генплан ${Z(z)}: дома, двор и благоустройство`, `Генплан ${Z(z)}: дома и двор`],
      { main: `Генплан ${Z(z)}` },
      reqZ(
        z,
        `Генплан ${Z(z)} ${z.seo.place.text}: ${homes} первой очереди, двор и благоустройство.`,
        `Генплан ${Z(z)}: ${homes} первой очереди, двор и благоустройство.`,
      ),
      [...developer(z), `Старт продаж — ${salesStart(z)}.`],
    );
  return page(
    [`Генплан ${Z(z)}: корпуса и свободные квартиры`, `Генплан ${Z(z)}: корпуса и квартиры`],
    { main: `Генплан ${Z(z)}` },
    reqZ(
      z,
      `Генплан ${Z(z)} ${z.seo.place.text}: ${homes}, двор и благоустройство, ${saleLine(c)}`,
      `Генплан ${Z(z)}: ${homes}, двор и благоустройство, ${saleLine(c)}`,
    ),
    [...developer(z), ready(z)],
  );
};

/** Последний месяц стройки (≤ asOf): ЖК или все */
function lastConstruction(z?: ZhkView): string | undefined {
  const dates = getCatalog()
    .projects.filter((p) => !z || p.id === z.id)
    .flatMap((p) => p.construction.map((u) => u.date))
    .filter((d) => d <= asOf())
    .sort();
  return dates.at(-1);
}

/** T11: ход строительства ЖК */
const t11: Builder = (c) => {
  const z = needZhk(c);
  const last = lastConstruction(z);
  const when = last ? ` ${on(last)}` : '';
  const q = z.readyQuarter ? quarterText(z.readyQuarter) : '';
  return page(
    [`Ход строительства ${Z(z)}: этапы и сроки по корпусам`, `Ход строительства ${Z(z)} по корпусам`],
    { main: `Ход строительства ${Z(z)}` },
    reqZ(
      z,
      `Ход строительства ${Z(z)}: фото и готовность по корпусам${when}. Ввод — ${q} по проектной декларации.`,
      `Ход строительства ${Z(z)}: фото и готовность корпусов${when}, ввод — ${q}.`,
    ),
    [...developer(z)],
  );
};

/** T12: локация */
const t12: Builder = (c) => {
  const z = needZhk(c);
  const am = plural(z.minsToMkad.am, FORMS.minute);
  const pm = plural(z.minsToMkad.pm, FORMS.minute);
  return page(
    [
      `${Z(z)} ${z.seo.place.prep} на карте: дорога и школы`,
      `${Z(z)} на карте: дорога, школы и природа рядом`,
      `${Z(z)} на карте: дорога и школы`,
      `${Z(z)} на карте`,
    ],
    { main: `Расположение ${Z(z)}` },
    reqZ(
      z,
      `${Z(z)} на карте: ${z.seo.okrug}, ${z.km} км от МКАД, ${z.highway} — утром ${am}, вечером ${pm}.`,
      `${Z(z)} на карте: ${z.seo.okrug}, ${z.km} км от МКАД — утром ${am}, вечером ${pm}.`,
      `${Z(z)} на карте: ${z.seo.okrug}, ${z.km} км от МКАД — утром ${z.minsToMkad.am}, вечером ${z.minsToMkad.pm} мин.`,
    ),
    [...developer(z), 'Школы, детские сады и природа рядом.'],
  );
};

/** T13: галерея (+ раскрытие ИИ, 50 §50.8) */
const t13: Builder = (c) => {
  const z = needZhk(c);
  const n = plural(galleryCount(z.id), FORMS.image);
  // рубрики — только те, где есть кадры (50 §50.13 «одна правда»): у СГ нет холлов (ревью complex final spec, 25.11)
  const k = galleryKinds(z.id);
  const has = (...xs: string[]) => xs.some((x) => k.has(x));
  const list = (xs: (string | false)[]) => {
    const w = xs.filter((x): x is string => !!x);
    return w.length > 1 ? `${w.slice(0, -1).join(', ')} и ${w.at(-1)}` : (w[0] ?? '');
  };
  const short = list([has('yard') && 'двор', has('lobby') && 'холлы', has('int', 'fin') && 'квартиры']);
  const long = list([has('ext', 'aer') && 'фасады', has('yard') && 'двор', has('lobby') && 'холлы', has('int', 'fin') && 'интерьеры']);
  const mid = list([has('ext', 'aer') && 'фасады', has('yard') && 'двор', has('lobby') && 'холлы']);
  return page(
    [...(short.includes(' и ') ? [`Галерея ${Z(z)}: ${short}`] : []), `Галерея ${Z(z)}: визуализации`],
    { main: `Галерея ${Z(z)}` },
    reqZ(
      z,
      long
        ? `Галерея ${Z(z)}: ${long} — ${n}. Изображения созданы с помощью ИИ.`
        : `Галерея ${Z(z)}: ${n}. Изображения созданы с помощью ИИ.`,
      mid
        ? `Галерея ${Z(z)}: ${n} — ${mid}. Изображения созданы с помощью ИИ.`
        : `Галерея ${Z(z)}: ${n}. Изображения созданы с помощью ИИ.`,
    ),
    [...developer(z)],
  );
};

/** T14: документы ЖК (built — разрешение на ввод) */
const t14: Builder = (c) => {
  const z = needZhk(c);
  if (z.saleState === 'built')
    return page(
      [`Документы ${Z(z)}: разрешение на ввод и договор`, `Документы ${Z(z)}: разрешение на ввод`],
      { main: `Документы ${Z(z)}` },
      req(
        `Документы ${Z(z)}: разрешения на ввод в эксплуатацию и образец договора купли-продажи по каждой очереди, первоисточник — наш.дом.рф.`,
      ),
      ['Образцы документов — демо.'],
    );
  return page(
    [`Документы ${Z(z)}: разрешение и проектная декларация`, `Документы ${Z(z)}: разрешение и декларация`],
    { main: `Документы ${Z(z)}` },
    reqZ(
      z,
      `Документы ${Z(z)}: разрешение на строительство, проектная декларация и образец договора участия.`,
      `Документы ${Z(z)}: разрешение на строительство, декларация и образец договора.`,
    ),
    [...developer(z), 'Проектные декларации — на наш.дом.рф.'],
  );
};

/** T16: подборка по всем ЖК */
const t16: Builder = (c) => {
  const facet = c.facet ?? '';
  const f = facetForms(facet, { euro: c.euro });
  const s = c.stats;
  const M = c.zhkCount ?? 0;
  const where = `в ${M} ЖК`;
  const year = /^sdacha-(20\d{2})$/.exec(facet)?.[1];
  const line = s?.count && s.min !== null ? `${lotsText(s.count, c.townhouses)} ${where} от ${mln(s.min)} млн ₽ ${on(s.asOf)}.` : '';
  if (facet === 'pod-semeynuyu-ipoteku') {
    const capMln = formatNumber(familyLimitPrice() / 1e6);
    return page(
      [`${f.h1} в Подмосковье${B}`, `${f.h1} в Подмосковье: цены${B}`],
      { main: f.h1 },
      req(
        `${lotsText(s?.count ?? 0, c.townhouses)} ${where} до ${capMln} млн ₽ для покупки с семейной ипотекой. Расчёт — на странице программы, цены ${on(asOf())}.`,
      ),
      ['Планировки, сроки сдачи и вид из окна.'],
    );
  }
  const title = year
    ? [`Новостройки со сдачей в ${year} году в Подмосковье${B}`, `Новостройки со сдачей в ${year} году: цены${B}`]
    : facet === 'gotovye'
      ? [`Готовые квартиры от застройщика в Подмосковье${B}`, `Готовые квартиры в Подмосковье: цены${B}`]
      : facet === 'taunhausy'
        ? [`${f.h1} в Подмосковье от застройщика${B}`, `${f.h1} в Подмосковье: цены${B}`]
        : [`${f.h1} в новостройках Подмосковья: цены${B}`, `${f.h1} в Подмосковье: цены${B}`, `${f.h1b} в Подмосковье: цены`];
  const h1: H1Parts = facet === 'taunhausy' ? { main: f.h1, rest: 'в Подмосковье' } : { main: f.h1, rest: 'в новостройках Подмосковья' };
  return page(title, h1, req(`${h1Text(h1)}: ${line}`, `${f.h1} в Подмосковье: ${line}`), [
    'Планировки, сроки сдачи и вид из окна.',
    'Бесплатная бронь.',
  ]);
};

/** T18: способы покупки — title 50 §50.8, H1 08b §2, description без %, ₽/мес, взноса и срока */
const WAY_META: Readonly<Record<Way, [title: string[], h1: string, desc: string]>> = {
  ipoteka: [
    ['Ипотека на квартиру в новостройке: программы и расчёт', `Ипотека на квартиру в новостройке${B}`],
    'Ипотека на квартиру в новостройке',
    'Ипотека на квартиру в новостройке «Окоёма»: программы банка-партнёра, расчёт платежа в калькуляторе и заявка через ипотечный отдел.',
  ],
  'semeynaya-ipoteka': [
    [`Семейная ипотека на новостройку: условия и расчёт${B}`, `Семейная ипотека на новостройку${B}`],
    'Семейная ипотека на новостройки в Подмосковье',
    'Семейная ипотека на квартиру в новостройке «Окоёма»: кто может получить, какие квартиры подходят под лимит программы и как рассчитать платёж.',
  ],
  rassrochka: [
    [`Рассрочка на квартиру от застройщика${B}`],
    'Рассрочка от застройщика',
    'Рассрочка на квартиру от застройщика без банка: цена — как при полной оплате, график платежей до ввода дома, договор участия и эскроу-счёт.',
  ],
  'trade-in': [
    [`Обмен квартиры на новостройку (трейд-ин)${B}`],
    'Обмен квартиры (трейд-ин)',
    'Обмен квартиры на новостройку «Окоёма»: оценка и продажа вашей квартиры с агентством-партнёром, новая квартира закреплена за вами на время продажи.',
  ],
  eskrou: [
    [`Эскроу-счёт при покупке квартиры в новостройке${B}`, `Эскроу-счёт при покупке новостройки${B}`],
    'Эскроу-счёт: как защищены деньги',
    'Эскроу-счёт при покупке новостройки: как банк хранит деньги до ввода дома, когда их получает застройщик и что будет при остановке стройки.',
  ],
  bronirovanie: [
    [`Бесплатная бронь квартиры: условия и сроки${B}`],
    'Бесплатная бронь квартиры',
    'Бесплатная бронь квартиры в ЖК «Окоёма»: как забронировать, сколько действует бронь, как её продлить или снять. Без задатка и платы за резерв.',
  ],
  distancionno: [
    [`Покупка квартиры дистанционно, без визита в офис${B}`, `Как купить квартиру дистанционно${B}`],
    'Покупка квартиры дистанционно',
    'Как купить квартиру в новостройке «Окоёма» дистанционно: показ по видео, договор с электронной подписью, регистрация и оплата без визита в офис.',
  ],
};

/** T27: значения по умолчанию (title 50 §50.8, H1 08b §4); content и convert передают frontmatter в ctx.entry */
/** Значения по умолчанию шаблона: варианты title, H1 (строкой — только .main), обязательная часть description */
type Defaults = [title: string[], h1: string | H1Parts, desc: string];
function companyMeta(s: CompanyPage): Defaults {
  const founded = company.founded;
  const n = ZHK.length;
  const cp = company.partner;
  const T: Record<CompanyPage, Defaults> = {
    'o-kompanii': [
      [`О компании Окоём — застройщик в Подмосковье с ${founded} года`, 'О компании Окоём — застройщик в Подмосковье'],
      'О компании Окоём',
      `«Окоём» строит кварталы и клубные дома у воды и леса в Подмосковье с ${founded} года: ${plural(n, FORMS.complex)}, сданные дома, гарантии и реквизиты.`,
    ],
    'o-proekte': [
      ['О проекте: демо-сайт застройщика Окоём'],
      'Это демо-сайт',
      'Демонстрационный сайт вымышленного девелопера: что вымышлено, откуда легенда и цены, как работают формы и как созданы изображения.',
    ],
    dokumenty: [
      ['Документы застройщика Окоём по всем ЖК'],
      'Документы застройщика',
      'Документы застройщиков «Окоёма» по всем жилым комплексам: разрешения на строительство и ввод, проектные декларации и образцы договоров.',
    ],
    // .rest — пояснение в 2–4 строки на 360–412: LCP-узел — H1, а не подпись согласия формы (D113, convert)
    kontakty: [
      ['Контакты отдела продаж Окоём: офис и часы работы'],
      { main: 'Контакты', rest: 'Офис продаж в Москве, павильоны в жилых комплексах и демонстрационный зал' },
      `Контакты отдела продаж «Окоёма»: офис в Москве, павильоны в жилых комплексах, телефон и электронная почта. Работаем ${hoursText(company.hours)}.`,
    ],
    'zapis-na-prosmotr': [
      [`Записаться на показ квартиры в офисе или ЖК${B}`],
      {
        main: 'Запись на показ',
        // «павильоне ЖК» неразрывно: на 320–390 «ЖК» уезжал строкой ниже (ревью convert r3 design P2-12)
        rest: 'В офисе продаж, павильоне\u00a0ЖК или онлайн по видео. Нужны только имя и телефон — менеджер перезвонит',
      },
      'Запишитесь на показ квартиры в офисе продаж, павильоне жилого комплекса или по видео: выберите удобные дату и время, менеджер перезвонит.',
    ],
    partneram: [
      ['Агентам и брокерам: условия работы с Окоём'],
      // без «%» и «ставки»: полный H1 = name JSON-LD ([ad-meta]), в H1 — ни цен, ни ставок (seo.test)
      {
        main: 'Агентам и брокерам',
        rest: `Фиксация клиента на ${plural(cp.fixDays, FORMS.day)}, после показа — на ${cp.fixAfterViewingDays}. Комиссия — своя у каждого ЖК`,
      },
      `Условия работы «Окоёма» с агентами и брокерами: фиксация клиента на ${plural(cp.fixDays, FORMS.day)}, комиссия по каждому ЖК и как передать клиента.`,
    ],
    vladelcam: [
      ['Владельцам квартир: управляющая компания и гарантия'],
      'Владельцам квартир',
      'Владельцам квартир в домах «Окоёма»: управляющая компания и тарифы, приёмка квартиры с инженером, гарантийные сроки и гарантийный выезд.',
    ],
    faq: [
      [`Вопросы и ответы о покупке квартиры${B}`],
      'Вопросы и ответы',
      'Вопросы и ответы о покупке квартиры в «Окоёме»: цены и способы оплаты, ипотека, бронь, договор и эскроу, сроки сдачи, отделка, ключи и гарантия.',
    ],
    'karta-sayta': [
      [`Карта сайта: все разделы и жилые комплексы${B}`],
      // .rest — пояснение под H1 вместо лида: LCP-узел страницы — H1 (templates.json, D113)
      { main: 'Карта сайта', rest: 'Все разделы, жилые комплексы и их планировки' },
      'Карта сайта «Окоёма»: жилые комплексы и их разделы, подборки и планировки квартир, способы покупки, акции, новости, компания и правовая информация.',
    ],
  };
  return T[s];
}
const LEGAL_DESC: Readonly<Record<LegalDoc, string>> = {
  politika:
    'Политика обработки персональных данных на сайте «Окоёма»: какие данные собираем, зачем, кому передаём и как отозвать согласие.',
  'soglasie-pd':
    'Согласие на обработку персональных данных при заявке на сайте «Окоёма»: состав данных, цели, сроки хранения и порядок отзыва.',
  'soglasie-reklama':
    'Согласие на получение рекламы и новостей «Окоёма»: какие сообщения присылаем, по каким каналам и как отказаться от рассылки.',
  cookies:
    'Файлы cookie и данные в браузере на сайте «Окоёма»: что хранится для избранного и сравнения, когда включается аналитика и как её отключить.',
  dostupnost:
    'Доступность сайта «Окоёма»: работа с клавиатуры и экранными дикторами, контраст и масштаб, известные ограничения и как сообщить о проблеме.',
};
const SERVICE_META: Readonly<Record<ServicePage, [string[], string, string]>> = {
  izbrannoe: [
    [`Избранные квартиры${B}`],
    'Избранное',
    'Избранные квартиры и таунхаусы: сохраните понравившиеся варианты, сравните их и запишитесь на показ сразу нескольких квартир.',
  ],
  sravnenie: [
    [`Сравнение квартир${B}`],
    'Сравнение квартир',
    'Сравнение квартир: площади, этаж, отделка, вид из окна, срок сдачи и цена — до четырёх квартир в одной таблице, только различия по кнопке.',
  ],
  spasibo: [
    [`Заявка принята${B}`],
    'Заявка принята',
    'Заявка принята: менеджер отдела продаж перезвонит в рабочее время. Пока можно посмотреть квартиры, планировки и способы покупки.',
  ],
};

/** Frontmatter content поверх значений по умолчанию; токены дат легенды раскрываются (D7) */
function fromEntry(c: PageCtx, def: Defaults): PageMeta {
  const e = c.entry;
  if (!e) return page(def[0], typeof def[1] === 'string' ? { main: def[1] } : def[1], req(def[2]));
  const title = expand(e.title);
  const h1: H1Parts = e.h1Rest ? { main: expand(e.h1), rest: expand(e.h1Rest) } : { main: expand(e.h1) };
  return {
    ...page([title, ...def[0].filter((x) => x !== title)], h1, req(expand(e.description))),
    titleEntry: true,
    ...(e.date ? { published: e.date, modified: e.updatedDate ?? e.date } : {}),
  };
}

const BUILDERS: Readonly<Record<string, Builder>> = {
  T01: (c) => {
    const cc = c.stats ? c : { ...pageCtx('/'), ...c };
    return page(
      ['Окоём — новостройки у леса и воды в Подмосковье', 'Окоём — новостройки у леса и воды'],
      { main: 'Дом с горизонтом', rest: 'Новостройки бизнес- и премиум-класса в Подмосковье — у воды, леса и реки' },
      req(`${cap(plural(ZHK.length, FORMS.complex))} у воды и леса в Подмосковье: ${saleLine(cc)}`),
      ['Квартиры и таунхаусы бизнес- и премиум-класса.', 'Сданные и строящиеся дома.'],
    );
  },
  T02: (c) => {
    const n = ZHK.length;
    const built = ZHK.filter((z) => z.saleState === 'built').length;
    return page(
      [`Новостройки в Подмосковье от застройщика: ${n} ЖК${B}`, `Новостройки в Подмосковье: ${n} ЖК${B}`],
      { main: 'Жилые комплексы «Окоёма»', rest: 'Новостройки в Подмосковье — сданные и строящиеся' },
      req(`Жилые комплексы «Окоёма» в Подмосковье: ${plural(built, BUILT)} и ${plural(n - built, BUILDING)}, ${saleLine(c)}`),
      ['Квартиры и таунхаусы бизнес- и премиум-класса.'],
    );
  },
  T03: t03,
  T04: t04,
  T05: t05,
  T05t: t05,
  T06: t06,
  T07: t07,
  T08: t08,
  T08t: t08,
  T09: t09,
  T09k: t09,
  T10: t10,
  T11: t11,
  T12: t12,
  T13: t13,
  T14: t14,
  T15: (c) =>
    page(
      [`Квартиры в новостройках Подмосковья от застройщика${B}`, `Квартиры в новостройках Подмосковья: цены${B}`],
      { main: 'Квартиры в новостройках Подмосковья' },
      req(`Квартиры в новостройках Подмосковья от застройщика: ${c.zhkCount ?? 0} ЖК, ${saleLine(c)}`),
      ['Фильтры по цене, площади, сроку сдачи и виду из окна.', 'Бесплатная бронь.'],
    ),
  T16: t16,
  T17: () =>
    page(
      [`Как купить квартиру у застройщика: способы оплаты${B}`, `Как купить квартиру у застройщика${B}`],
      { main: 'Как купить квартиру' },
      req(
        'Как купить квартиру в новостройке «Окоёма»: ипотека, семейная ипотека, рассрочка, обмен, эскроу-счёт, бесплатная бронь и покупка без визита.',
      ),
    ),
  T18: (c) => {
    const w = WAY_META[c.way ?? 'ipoteka'];
    return page(w[0], { main: w[1] }, req(w[2]));
  },
  T19: () =>
    page(
      [`Акции на квартиры в новостройках Подмосковья${B}`],
      { main: 'Акции и специальные условия' },
      req(
        'Акции и специальные условия на квартиры, таунхаусы и машино-места в жилых комплексах «Окоёма»: сроки, условия и квартиры-участники.',
      ),
    ),
  T20: (c) => {
    const o = c.offer;
    if (!o) throw new Error(`[meta] T20 без акции: ${c.path}`);
    const z = ZHK.find((x) => x.id === o.appliesTo.projectIds[0]);
    const where = z ? Z(z) : 'ЖК «Окоёма»';
    return {
      ...page(
        [`${o.seoTitle} — ${where}`, `${o.seoTitle}${B}`],
        { main: o.title },
        req(
          `${o.seoTitle} в ${where}: условия, сроки и ${participants(o.appliesTo.kinds)}. Организатор — ${c.organizerName ?? z?.developerName ?? BRAND}.`,
        ),
      ),
      ogTitle: o.seoTitle,
    };
  },
  T21: () =>
    page(
      ['Новости застройщика Окоём'],
      { main: 'Новости' },
      req('Новости «Окоёма»: старт продаж, ход строительства, сданные дома и события компании.'),
      ['Новости о жилых комплексах в Подмосковье и о компании.'],
    ),
  T21p: (c) =>
    page(
      [`Новости застройщика Окоём — страница ${c.n ?? 2}`],
      { main: 'Новости', rest: `страница ${c.n ?? 2}` },
      req(`Новости «Окоёма», страница ${c.n ?? 2}: старт продаж, ход строительства, сданные дома и события компании.`),
      ['Новости о жилых комплексах в Подмосковье и о компании.'],
    ),
  T22: (c) => ({ ...fromEntry(c, [[c.label ?? 'Новость'], c.label ?? 'Новость', '']), ogType: 'article' }),
  T23: () =>
    page(
      ['Журнал Окоёма: как выбрать и купить квартиру'],
      { main: 'Журнал о покупке квартиры' },
      req(
        'Журнал «Окоёма» о покупке квартиры в новостройке: классы жилья, отделка, ипотека и семейная ипотека, рассрочка и проверка застройщика.',
      ),
    ),
  T23a: (c) => ({ ...fromEntry(c, [[c.label ?? 'Статья'], c.label ?? 'Статья', '']), ogType: 'article' }),
  T24: () => {
    const hod = ZHK.filter((z) => z.gates.hod);
    const last = lastConstruction();
    const names = hod.map((z) => `«${z.name}»`).join(' и ');
    return page(
      [`Ход строительства жилых комплексов в Подмосковье${B}`, `Ход строительства жилых комплексов${B}`],
      { main: 'Ход строительства' },
      req(
        `Ход строительства ${names ? `ЖК ${names}` : 'жилых комплексов «Окоёма»'}: фото и готовность по корпусам${last ? ` ${on(last)}` : ''}.`,
      ),
      ['Сроки ввода — по проектным декларациям.'],
    );
  },
  T25: () => {
    const s = commercialStats();
    const line =
      s.count && s.min !== null
        ? `${plural(s.count, PREMISES)} в продаже в ${s.zhkCount} ЖК от ${mln(s.min)} млн ₽ с НДС ${on(asOf())}.`
        : '';
    return page(
      [`Коммерческие помещения от застройщика в Подмосковье${B}`, `Коммерческие помещения в Подмосковье${B}`],
      { main: 'Коммерческие помещения в проектах «Окоёма»' }, // D134 п. 3
      req(
        `Коммерческие помещения на первых этажах ЖК «Окоёма» со входом с улицы: ${line}`,
        `Коммерческие помещения в ЖК «Окоёма»: ${line}`,
      ),
    );
  },
  T26: () => {
    // в продаже — только ЖК sale и built: у presale (ВЛ до старта) места «Со старта продаж» (70 §70.3.1, D9; ящик catalog 25.11)
    const open = ZHK.filter((z) => z.saleState === 'sale' || z.saleState === 'built');
    const p = open.reduce((s, z) => s + parking(z.id).free, 0);
    const st = open.reduce((s, z) => s + storage(z.id).free, 0);
    return page(
      [`Машино-места и кладовые в ЖК от застройщика${B}`],
      { main: 'Паркинг и кладовые' },
      req(
        `Машино-места и кладовые в жилых комплексах «Окоёма»: ${plural(p, PARKING)} и ${plural(st, STORAGE)} в продаже ${on(asOf())}, цены с НДС по каждому ЖК.`,
      ),
    );
  },
  T27: (c) => fromEntry(c, companyMeta((c.page ?? 'karta-sayta') as CompanyPage)),
  T28: (c) =>
    fromEntry(c, [
      [`Правовая информация: политика и согласия${B}`],
      'Правовая информация',
      'Правовая информация «Окоёма»: политика обработки персональных данных, согласия, файлы cookie, доступность и сведения о застройщиках.',
    ]),
  T28d: (c) => {
    const doc = (c.page ?? 'politika') as LegalDoc;
    const label = c.entry?.title ?? LEGAL_LABELS[doc];
    return fromEntry(c, [[`${label}${B}`], label, LEGAL_DESC[doc]]);
  },
  T29: (c) => {
    const m = SERVICE_META[(c.page ?? 'izbrannoe') as ServicePage];
    return page(m[0], { main: m[1] }, req(m[2]));
  },
  T29e: () => page([`Страница не найдена${B}`], { main: 'Страница не найдена' }, ''),
};

/**
 * Мета шаблона t (50 §50.8): варианты title, обязательная и необязательные части description, H1 `.main`/`.rest`.
 * ctx — pageCtx(path) или его часть: недостающее (проекции data, сводка выдачи) достаётся по пути страницы.
 */
export function meta(t: string, ctx: MetaCtx = {}): PageMeta {
  const build = BUILDERS[t];
  if (!build) throw new Error(`[meta] нет шаблона ${t}`);
  const base: PageCtx = ctx.path ? pageCtx(ctx.path) : {};
  const c: PageCtx = {
    ...base,
    ...(ctx as PageCtx),
    t,
    zhk: overlay(base.zhk, ctx.zhk),
    lot: overlay(base.lot, ctx.lot),
    plan: overlay(base.plan, ctx.plan),
    offer: overlay(base.offer, ctx.offer),
  };
  return build(c);
}

// ── Крошки (50 §50.12) = BreadcrumbList ──

/** Подпись крошки страницы: FACET.crumb, «{short} {S}», «Корпус {k}», T18 — H1 */
function crumbLabel(p: Pub): string {
  if ((p.t === 'T05' || p.t === 'T05t' || p.t === 'T16') && p.ctx.facet) return facetForms(p.ctx.facet).crumb;
  if (p.t === 'T07') {
    const c = pageCtx(p.path);
    if (c.plan) return `${typeForms(c.plan.slug, c.plan.roomsLegal).short} ${area(c.plan.areaNominal)}`;
  }
  if (p.t === 'T18') return meta('T18', { path: p.path }).h1.main;
  return p.label;
}
/** Крошки по цепочке canonical: Главная › … › страница (последняя — без ссылки); на главной и 404 — нет */
export function crumbs(path: string): Crumb[] {
  const p = pubOf(path);
  if (!p || p.t === 'T01') return [];
  const chain: Pub[] = [];
  for (let x: Pub | undefined = p; x; x = parentOf(x)) {
    if (chain.includes(x)) break;
    chain.unshift(x);
  }
  if (chain[0]?.t !== 'T01') {
    const home = pubOf('/');
    if (home) chain.unshift(home);
  }
  return chain.map((x, i) => (i === chain.length - 1 ? { label: crumbLabel(x) } : { label: crumbLabel(x), href: x.path }));
}

/** Все страницы реестра с мета — для тестов и гейтов */
export const allMeta = () => published().map((p) => ({ pub: p, meta: meta(p.t, { path: p.path }) }));

// ── Файлы индексации (50 §50.11, D60, D92): robots.txt, sitemap.xml, llms.txt ──

/** ИИ-боты группы `closed` (50 §50.11): по строке `User-agent:` */
export const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'YandexAdditional',
  'YandexAdditionalBot',
] as const;

/**
 * robots.txt режима: `closed` — ИИ-группа `Disallow: /`, затем `*` с пустым Disallow и двумя Clean-param; `open`/`prod` —
 * без ИИ-группы, с Sitemap. Общему агенту не закрываем ничего: робот должен видеть noindex (06 §3.7).
 */
export function robotsTxt(mode: IndexingMode, site: string, cleanParam: readonly string[]): string {
  const ai = mode === 'closed' ? [...AI_BOTS.map((b) => `User-agent: ${b}`), 'Disallow: /', ''] : [];
  const sitemap = mode === 'closed' ? [] : ['', `Sitemap: ${site.replace(/\/$/, '')}/sitemap.xml`];
  return [...ai, 'User-agent: *', 'Disallow:', ...cleanParam, ...sitemap, ''].join('\n');
}

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
  /** ≤ 10 картинок (JPEG 1440w кадров, PNG плана), абсолютные */
  images?: readonly string[];
}
const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Один /sitemap.xml (D60): без changefreq и priority, lastmod — дата YYYY-MM-DD (D93) */
export function sitemapXml(entries: readonly SitemapEntry[]): string {
  const rows = entries.map((e) => {
    const img = (e.images ?? [])
      .slice(0, 10)
      .map((i) => `<image:image><image:loc>${xmlEsc(i)}</image:loc></image:image>`)
      .join('');
    return `<url><loc>${xmlEsc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${img}</url>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...rows,
    '</urlset>',
    '',
  ].join('\n');
}

/** Класс жилья для llms.txt и описаний */
export const CLASS_LABEL: Readonly<Record<ZhkView['class'], string>> = {
  business: 'бизнес-класс',
  business_plus: 'бизнес-класс',
  premium: 'премиум-класс',
};
/** Потолок llms.txt (50 §50.11, D140: ≤ 8 КБ; гейт [llms] считает байты UTF-8) */
export const LLMS_MAX = 8192;
/** Способы покупки словами для строки T17 в llms.txt (D37: «обмен квартиры (трейд-ин)») */
const WAY_SHORT: Record<Way, string> = {
  ipoteka: 'ипотека',
  'semeynaya-ipoteka': 'семейная ипотека',
  rassrochka: 'рассрочка',
  'trade-in': 'обмен квартиры (трейд-ин)',
  eskrou: 'эскроу',
  bronirovanie: 'бронь',
  distancionno: 'сделка дистанционно',
};
const FLOOR: PluralForms = ['этажу', 'этажа', 'этажей']; // «по 4 этажа», «по 5 этажей»

/** Строка без неразрывных символов (llms.txt — text/plain) */
const plain = (s: string) => tpMeta(s);

/**
 * llms.txt (50 §50.11): `# Окоём`, цитата-резюме (демо), «Жилые комплексы» — по строке на ЖК с фактами и
 * feedDescription(zhk) (data), «Квартиры» (T15, T16), «Покупка» (T17, T18), «Компания». Только опубликованное; ≤ 4 КБ;
 * без ставок, платежей и «%» (lint-ads, `[ad-meta]`). В prod — описание компании вместо демо-строки.
 * ≤ 4 КБ — байты UTF-8 (гейт [llms]): ЖК — всегда; дальше по важности, пока влезает: пояснения T17 (способы словами),
 * T15, контактов, строки T18 и T16 (ссылкой без пояснения), пояснения о компании и демо.
 */
export function llmsTxt(site: string, mode: IndexingMode, o: { feedDescription: (zhk: ZhkView['id']) => string }): string {
  const s = site.replace(/\/$/, '');
  const link = (label: string, path: string, note?: string) =>
    pubOf(path) ? `- [${plain(label)}](${s}${path})${note ? `: ${plain(note)}` : ''}` : null;
  const zhkLine = (z: ZhkView) => {
    const f = zhkFacts(z.id);
    const homes = plural(f.buildings, z.format === 'club' ? HOUSE : FORMS.building);
    const floors = f.floors[0] === f.floors[1] ? `по ${plural(f.floors[0], FLOOR)}` : `${f.floors[0]}–${f.floors[1]} этажей`;
    const sale =
      z.saleState === 'presale'
        ? `старт продаж ${salesStart(z, dateLegal)}${z.priceFrom ? `, цены от ${mln(z.priceFrom)} млн ₽` : ''}`
        : z.priceFrom
          ? `${lotsText(z.counts.free, z.counts.freeTownhouses)} в продаже от ${mln(z.priceFrom)} млн ₽`
          : 'квартир в продаже нет';
    const when = z.readyQuarter ? `ввод ${quarterText(z.readyQuarter)} по декларации` : 'дома введены в эксплуатацию';
    return link(
      `ЖК «${z.name}»`,
      z.url,
      `${cap(z.seo.okrug)}, ${z.km} км от МКАД; ${CLASS_LABEL[z.class]}; ${homes} ${floors}; ${sale}; ${when}. ${o.feedDescription(z.id)}`,
    );
  };
  const has = (t: 'T16' | 'T18') => published().some((p) => p.t === t);
  const ways = WAYS.filter((w) => pubOf(url.way(w))).map((w) => WAY_SHORT[w]);
  const t18 = WAYS.map((w) => url.way(w)).filter((p) => pubOf(p));
  const t16 = facetsByWeight().map((p) => p.path); // по весу — так и добираются, выводятся — в порядке KV_FACET
  const t16Order = [...facetsByWeight()].sort(byFacet).map((p) => p.path);
  // необязательное по порядку важности: пояснение (ключ — раздел) или строка подстраницы (ключ — путь)
  const optional: [key: string, note: string][] = [
    ['kak-kupit', ways.length ? ways.join(', ') : 'способы оплаты, бронь и сделка'],
    ['kvartiry', has('T16') ? 'все в продаже; подборки по комнатам и сроку сдачи' : 'все квартиры и таунхаусы в продаже'],
    ['kontakty', `${company.phone}, ${hoursText(company.hours)}`],
    ...t18.map((p): [string, string] => [p, '']),
    ...t16.map((p): [string, string] => [p, '']),
    ['o-kompanii', 'сданные дома, гарантии, агент и застройщики'],
    ['o-proekte', 'что в демо вымышлено'],
  ];
  const label = (path: string) => pubOf(path)?.label ?? path;
  const sub = (on: Map<string, string>, paths: string[]) => paths.filter((p) => on.has(p)).map((p) => link(label(p), p));
  const render = (on: Map<string, string>) =>
    [
      `# ${BRAND}`,
      '',
      mode === 'prod' && !SITE_DEMO
        ? `> ${plain(company.idea)}: квартиры и таунхаусы бизнес- и премиум-класса у воды и леса в Подмосковье.`
        : '> Демо-проект: компания, ЖК и цены вымышлены.',
      '',
      '## Жилые комплексы',
      ...ZHK.map(zhkLine),
      '',
      '## Квартиры',
      link('Квартиры в новостройках Подмосковья', url.kvartiry(), on.get('kvartiry')),
      ...sub(on, t16Order),
      '',
      '## Покупка',
      link('Как купить квартиру', url.kakKupit(), on.get('kak-kupit')),
      ...sub(on, t18),
      link('Акции', url.akcii()),
      '',
      '## Компания',
      link('О компании', url.company('o-kompanii'), on.get('o-kompanii')),
      link('Контакты', url.company('kontakty'), on.get('kontakty')),
      link('Вопросы и ответы', url.company('faq')),
      link('О проекте', url.company('o-proekte'), on.get('o-proekte')),
    ]
      .filter((l): l is string => l !== null)
      .join('\n') + '\n';
  const fits = (m: Map<string, string>) => Buffer.byteLength(render(m), 'utf8') <= LLMS_MAX;
  const on = new Map<string, string>();
  if (!fits(on)) throw new Error(`[llms] обязательная часть llms.txt > ${LLMS_MAX} байт`);
  // по порядку важности без перескока (ревью r2): не влезло — дальше не добираем, иначе короткая строка вытесняет важную
  for (const [k, note] of optional) {
    if (!fits(new Map([...on, [k, note]]))) break;
    on.set(k, note);
  }
  return render(on);
}
