// SEO-основа (50 §50.6–50.8, D33, D79, D101): режимы индексации, bot-meta, canonical, title и description по длине,
// привязка OG. Полный meta() всех шаблонов и graph() — фаза 1 (D79). Режим и сайт передаёт вызывающий (Head.astro):
// модуль без astro:env, его читают тесты и скрипты.
import type { IndexingMode, Ix } from './routes.ts';
import { tpMeta } from './typograf.ts';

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
 */
export function fitTitle(variants: readonly string[], mode: IndexingMode, h1?: string): string {
  const limit = titleBudget(mode);
  const full = h1 ? tpMeta(h1) : undefined;
  for (const v of variants) {
    const t = tpMeta(v);
    if (graphemes(t) > limit) continue;
    if (full && t.replace(B, '') === full) continue;
    return mode === 'open' ? t + DEMO_SUFFIX : t;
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

export type OgFile = `zhk-${string}` | 'razdel-kvartiry' | 'razdel-kak-kupit' | 'razdel-novosti' | 'razdel-o-kompanii' | 'default';
/** Привязка OG (D62, 50 §50.7): 10 файлов /og/*.jpg */
export function ogFile(t: string, zhkSlug?: string): OgFile {
  if (zhkSlug && /^T(0[3-9]|1[0-4])/.test(t)) return `zhk-${zhkSlug}`;
  if (/^T(15|16|25|26)$/.test(t)) return 'razdel-kvartiry';
  if (/^T(17|18|19|20)$/.test(t)) return 'razdel-kak-kupit';
  if (/^T2[123]/.test(t)) return 'razdel-novosti';
  if (t === 'T27') return 'razdel-o-kompanii';
  return 'default';
}
/** og:image:alt кадров ИИ начинается с «ИИ-» (D80) */
export const OG_ALT: Record<string, string> = {
  default: 'ИИ-визуализация: дома «Высокого луга» над долиной Москвы-реки',
  'razdel-kvartiry': 'Квартиры в жилых комплексах «Окоёма»',
  'razdel-kak-kupit': 'Как купить квартиру в «Окоёме»',
  'razdel-novosti': 'Новости и журнал «Окоёма»',
  'razdel-o-kompanii': 'О компании «Окоём»',
};
