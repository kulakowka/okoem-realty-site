// Спайки фазы 0 (60 §60.19, D99) — чистые функции для scripts/qa/spike.mjs: заглушки CSS-входов зон, весовой LCP,
// варианты страницы (канал CSS — спайк a, preload шрифтов — спайк b), robots.txt `closed` (50 §50.11), FOUC.
import { createHash } from 'node:crypto';
import { brotliCompressSync, constants } from 'node:zlib';

export const KB = 1024;
export const br = (s) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

/** mulberry32 от строки: детерминированные заглушки */
export function rng(seed) {
  let a = [...seed].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── заглушки catalog.css и buy.css ──
const PROPS = [
  ['display', ['grid', 'flex', 'block', 'inline-flex', 'none']],
  ['gap', ['var(--space-2)', 'var(--space-3)', 'var(--space-4)', 'var(--space-5)', '4px 8px']],
  ['padding', ['var(--space-3)', 'var(--space-2) var(--space-4)', '0', '12px 16px']],
  ['color', ['var(--color-text)', 'var(--color-text-2)', 'var(--ink-800)', 'var(--pine-700)']],
  ['background', ['var(--color-surface)', 'var(--color-surface-alt)', 'var(--chalk-50)', 'transparent']],
  ['font', ['500 var(--fs-sm)/var(--lh-sm) var(--font-sans)', '600 var(--fs-price)/1.2 var(--font-sans)']],
  ['border-radius', ['var(--radius-s)', 'var(--radius-m)', '999px']],
  ['grid-template-columns', ['repeat(2,minmax(0,1fr))', '1fr auto', 'repeat(auto-fill,minmax(270px,1fr))']],
  ['inline-size', ['100%', 'auto', 'max-content', '44px']],
  ['align-items', ['start', 'center', 'baseline', 'end']],
];
/**
 * Синтетический CSS-вход зоны в `@layer components`: правила с уникальными классами `.{prefix}-…` до целевого веса br.
 * Классы на странице не встречаются — меряем байты и блокировку отрисовки, а не каскад.
 * @param {string} prefix
 * @param {number} targetBr — байты br q11
 */
export function standinCss(prefix, targetBr) {
  const r = rng(prefix);
  const name = () => `${prefix}-${Math.floor(r() * 36 ** 5).toString(36)}`;
  const rule = () => {
    const decl = PROPS.filter(() => r() < 0.45).map(([p, vs]) => `${p}:${vs[Math.floor(r() * vs.length)]}`);
    const state = r() < 0.2 ? ':is(:hover,[aria-pressed=true])' : '';
    return `.${name()}${state}{${decl.join(';') || 'display:block'}}`;
  };
  const css = (n) => `@layer components{${rules.slice(0, n).join('')}}`;
  const rules = [];
  while (br(css(rules.length)) < targetBr) for (let i = 0; i < 200; i++) rules.push(rule());
  let [lo, hi] = [0, rules.length]; // наибольшее n с br ≤ цели
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (br(css(mid)) <= targetBr) lo = mid;
    else hi = mid - 1;
  }
  return `/* spike: заглушка ${prefix}.css ≈ ${(targetBr / KB).toFixed(1)} КБ br */\n${css(lo)}\n`;
}

// ── весовой LCP ──
/**
 * Добивает файл ISOBMFF (AVIF) до size байт верхнеуровневым боксом `free` — декодер его пропускает.
 * Содержимое — псевдослучайное: по сети картинки не сжимаются, но так честно и при сжатии.
 * @param {Buffer} buf
 * @param {number} size
 */
export function padIsobmff(buf, size, seed = 'free') {
  const extra = size - buf.length;
  if (extra < 8) return buf;
  const box = Buffer.alloc(extra);
  box.writeUInt32BE(extra, 0);
  box.write('free', 4, 'latin1');
  const r = rng(seed);
  for (let i = 8; i < extra; i++) box[i] = Math.floor(r() * 256);
  return Buffer.concat([buf, box]);
}

/** Бюджет LCP-кадра (SPEC §6.1, D76): AVIF 768w ≤ 42 КБ (мобайл), 1920w ≤ 150 (десктоп); прочие ширины — по площади */
export const LCP_WEIGHT = { mobile: { w: 768, kb: 42 }, tablet: { w: 1080, kb: 83 }, desktop: { w: 1920, kb: 150 } };
/** Класс источника по media: `(width < 37.5em)` — мобайл, `(width >= 64em)` — десктоп, прочее — планшет */
export const sourceClass = (media = '') =>
  /width\s*<\s*37\.5em/.test(media) ? 'mobile' : /width\s*>=\s*64em/.test(media) ? 'desktop' : 'tablet';
export const weightOf = (cls, w) => Math.round(LCP_WEIGHT[cls].kb * KB * (w / LCP_WEIGHT[cls].w) ** 2);

/** <link …> с кавычками: в значениях media бывает «>=» */
const TAG_LINK = /<link\b(?:[^>"]|"[^"]*")*>/g;
/**
 * Кандидаты LCP из preload страницы: [{url, w, cls}] (Base кладёт preload из <Img priority>)
 * @param {string} html
 */
export function lcpCandidates(html) {
  const out = [];
  for (const [tag] of html.matchAll(TAG_LINK)) {
    if (!/\brel="preload"/.test(tag) || !/\bas="image"/.test(tag)) continue;
    const set = /\bimagesrcset="([^"]+)"/.exec(tag)?.[1] ?? '';
    const cls = sourceClass(/\bmedia="([^"]+)"/.exec(tag)?.[1]);
    for (const c of set.split(',')) {
      const [url, w] = c.trim().split(/\s+/);
      if (url && w) out.push({ url, w: Number.parseInt(w, 10), cls });
    }
  }
  return out;
}

// ── варианты страницы ──
const STYLESHEET = /<link\b(?:[^>"]|"[^"]*")*\brel="stylesheet"(?:[^>"]|"[^"]*")*>/g;
const hrefOf = (tag) => /\bhref="([^"]+)"/.exec(tag)?.[1];
const inHead = (html, what) => html.replace('</head>', () => `${what}</head>`);
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

/** Внешние стили страницы: href по порядку */
export const stylesheets = (html) => [...html.matchAll(STYLESHEET)].map((m) => hrefOf(m[0]));

/**
 * Спайк a. Канал CSS:
 *  · main   — как в сборке: критический инлайн в <head>, <link> site/catalog/buy в <main> после hero (D76);
 *  · head   — те же <link> в конце <head> (блокируют первую отрисовку);
 *  · sazhen — схема «Сажени» (фолбэк 60 §60.7): критический — тоже файлом, все <link> в <head>;
 *  · inline — всё инлайн в <head> одним <style>, внешних файлов нет (хеш CSP пересчитан).
 * @param {string} html
 * @param {'main' | 'head' | 'sazhen' | 'inline'} channel
 * @param {{ read: (href: string) => string, write: (css: string) => string }} io — чтение CSS и запись файла (→ href)
 */
export function cssChannel(html, channel, io) {
  if (channel === 'main') return html;
  const links = [...html.matchAll(STYLESHEET)].map((m) => m[0]);
  let out = html.replace(STYLESHEET, '');
  if (channel === 'head') return inHead(out, links.join(''));
  const style = /<style>([\s\S]*?)<\/style>/.exec(out);
  if (!style) throw new Error('spike: нет инлайн-<style> в <head>');
  if (channel === 'sazhen') {
    out = out.replace(style[0], () => `<link rel="stylesheet" href="${io.write(style[1])}">`);
    return inHead(out, links.join(''));
  }
  const all = style[1] + links.map((l) => io.read(hrefOf(l))).join('');
  out = out.replace(style[0], () => `<style>${all}</style>`);
  return out.replace(sha(style[1]), sha(all)); // CSP meta: style-src с хешем нового <style>
}

/**
 * Спайк b. Preload шрифтов:
 *  · spec   — как в сборке (D40): Onest везде, SS4-cyr `media="(min-width: 64em)"` только на .page--show;
 *  · onest  — только Onest; · none — без шрифтовых preload; · ss4all — SS4-cyr и на мобайле (без media).
 * @param {string} html
 * @param {'spec' | 'onest' | 'none' | 'ss4all'} mode
 */
export function fontPreload(html, mode) {
  if (mode === 'spec') return html;
  return html.replace(TAG_LINK, (tag) => {
    if (!/\brel="preload"/.test(tag) || !/\bas="font"/.test(tag)) return tag;
    const ss4 = /\/fonts\/ss4-/.test(tag);
    if (mode === 'none' || (mode === 'onest' && ss4)) return '';
    if (mode === 'ss4all' && ss4) return tag.replace(/\s+media="[^"]*"/, '');
    return tag;
  });
}

// ── is-crawlable ──
/** ИИ-боты группы `closed` (50 §50.11) */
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
];
/**
 * robots.txt режима (50 §50.11): `closed` — ИИ-группа `Disallow: /`, затем `*` с пустым Disallow и Clean-param;
 * `open` — без ИИ-группы, с Sitemap. До `pages/robots.txt.ts` (core, фаза 1) спайк пишет файл сам.
 * @param {'closed' | 'open'} mode
 * @param {string[]} cleanParam — строки `Clean-param: …` из lib/query.ts
 * @param {string} site
 */
export function robotsTxt(mode, cleanParam, site) {
  const ai = mode === 'closed' ? [...AI_BOTS.map((b) => `User-agent: ${b}`), 'Disallow: /', ''] : [];
  const sitemap = mode === 'closed' ? [] : ['', `Sitemap: ${site}/sitemap.xml`];
  return [...ai, 'User-agent: *', 'Disallow:', ...cleanParam, ...sitemap, ''].join('\n');
}

// ── FOUC ──
/**
 * Снимки элементов до и после прихода внешнего CSS → расхождения: [{sel, prop, before, after}].
 * Сдвиг ≤ 1 px — шум растеризации.
 * @param {{sel: string, rect: number[], style: Record<string, string>}[]} before
 * @param {{sel: string, rect: number[], style: Record<string, string>}[]} after
 */
export function foucDiff(before, after) {
  const map = new Map(after.map((e) => [e.sel, e]));
  const out = [];
  for (const b of before) {
    const a = map.get(b.sel);
    if (!a) continue;
    if (b.rect.some((v, i) => Math.abs(v - a.rect[i]) > 1))
      out.push({ sel: b.sel, prop: 'rect', before: b.rect.join(','), after: a.rect.join(',') });
    for (const [k, v] of Object.entries(b.style)) if (a.style[k] !== v) out.push({ sel: b.sel, prop: k, before: v, after: a.style[k] });
  }
  return out;
}
