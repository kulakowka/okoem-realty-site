// Пост-обработка HTML после сборки (60 §60.6; порт lib/postbuild.mjs «Сажени» 🔧). Шаги по каждой странице:
//  0. L1 boot инлайн: точка входа Base (<script type="module" src>) без статических импортов и ≤ 1,2 КБ br (D107) — в конец
//     <body> текстом, «./x.js» → «/_astro/x.js» (размер — того, что ушло в HTML); иначе предупреждение [boot-inline]
//     (внешний файл остаётся). Встроенная везде точка входа из dist удаляется — на хостинг не уезжает.
//  0b. Порядок слоёв (§7.3 В): первым правилом первого инлайн-<style> — `@layer reset, …, utilities;` — критический
//     CSS страницы зоны встаёт в инлайн раньше каркаса, а lightningcss выкидывает строку порядка из reset.css.
//  1. Дефисы: U+2011 в h1–h6 и <a> → span.nowrap с обычным дефисом, длинные составные слова — span.hy; в <title>,
//     JSON-LD и атрибутах — обычный дефис, U+2060 убираем. Номера документов («50-00-000003-2026», «25-67381-01850-Р»)
//     в тексте <body> — span.nowrap с обычным дефисом (D135: не рвутся и копируются в поиск наш.дом.рф как есть).
//  1b. H1: между `.main` и `.rest` — скрытый знак h1Sep() (lib/typograf.ts), как в полном H1 JSON-LD (h1Text, ревью r1 seo № 2).
//  2. Предохранитель дат (D83): правило вне слоёв в первый инлайн-<style> по data-start/data-end этой <html>:
//     data-before/data-after и [data-end="{d}"] (чипы, карточки и [data-ad="offer"] акций, 70 §70.6.4) после конца.
//  2b. CSS по месту (ревью core r2 perf п. 5): components/layout/critical/{hero,site-hero}.css — в инлайн только страниц,
//     где есть ◀ / фото-hero или служебный .site-hero (лоты не платят); в `astro dev` их дописывает к layout.css плагин
//     okoem:opt-css (astro.config). <style> в .astro запрещён ([no-style]) — поэтому здесь.
//  3. CSP по странице: хеши только своих инлайн-скриптов (L0, L1, speculationrules) и <style>.
//  4. modulepreload статических зависимостей внешних точек входа (глубина цепочки ≤ 2).
//  5. Неиспользуемые оригиналы кадров: Astro копирует в _astro/ каждый импортированный мастер и кроп, даже если страница
//     кодировала из него только AVIF/JPEG; файл, на который не ссылается ни один текстовый файл dist, удаляем.
//  6. <image:image> в sitemap.xml (50 §50.11): у T03, T13, T22, T23a — JPEG-кандидаты <img src> из <main> собранной
//     страницы (≤ 10, порядок DOM): в карте ровно те кадры, что видит робот на странице (урок «Сажени», раунд 2).
//  7. IPTC DigitalSourceType у кадров ИИ и OG (90 §90.15.4): scripts/media/iptc-dist.sh (media), нужен exiftool.
//  8. Scroll-driven анимации (40 §40.5): lightningcss сворачивает `animation` + `animation-timeline` в шорткат
//     «animation:… scroll(…)» или «animation:… --имя», а в шорткате timeline — reset-only: Chrome и WebKit отбрасывают всю
//     декларацию (M3 hero, маска крошек; ревью complex r1 design, r1 mobile P2-7). В _astro/*.css и инлайн-<style> —
//     обратно в шорткат + longhand.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { transform } from 'lightningcss';
import { match } from '../src/lib/routes.ts';
import { h1Sep } from '../src/lib/typograf.ts';

const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;
export const brSize = (s) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
export const BOOT_MAX = 1.3 * 1024; // D107, D126: карта 14 островов + pointerover и отклик радио intent (квота cookie 0,85 → 0,75)
/** Канон порядка слоёв (§7.3 В, base.css) — первым правилом инлайн-CSS страницы */
export const LAYER_ORDER = '@layer reset,tokens,base,layout,components,utilities;';

async function* files(dir, re) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p, re);
    else if (re.test(e.name)) yield p;
  }
}
const htmlFiles = (dir) => files(dir, /\.html$/);

// ── 5. Неиспользуемые оригиналы ──
const RASTER = /\.(?:jpe?g|png|avif|webp)$/i;
const TEXT = /\.(?:html|css|js|json|xml|txt|svg|webmanifest)$/i;
/** Имена растров _astro/, на которые не ссылается ни один текстовый файл */
export function orphans(names, texts) {
  return names.filter((n) => !texts.some((t) => t.includes(n)));
}
async function removeOrphans(dist) {
  const astro = join(dist, '_astro');
  const names = (await readdir(astro).catch(() => [])).filter((n) => RASTER.test(n));
  const texts = [];
  for await (const f of files(dist, TEXT)) texts.push(await readFile(f, 'utf8'));
  const dead = orphans(names, texts);
  await Promise.all(dead.map((n) => rm(join(astro, n))));
  return dead.length;
}

// ── 6. Картинки sitemap ──
const IMG_T = new Set(['T03', 'T13', 'T22', 'T23a']);
/** JPEG <img src> из <main> страницы, по порядку, без повторов */
export const mainJpegs = (html) => {
  const main = /<main\b[\s\S]*?<\/main>/.exec(html)?.[0] ?? '';
  return [...new Set([...main.matchAll(/<img\b[^>]*?\ssrc="(\/_astro\/[^"]+\.jpe?g)"/g)].map((m) => m[1]))];
};
/**
 * Дописывает <image:image> к <url> страниц T03, T13, T22, T23a; htmlOf(path) → HTML страницы или undefined.
 * Уже стоящие картинки (PNG плана T07 — от эндпоинта) не трогаем; всего ≤ 10 на URL.
 * @param {string} xml
 * @param {(path: string) => string | undefined} htmlOf
 */
export function sitemapImages(xml, htmlOf) {
  return xml.replace(/<url><loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g, (whole, loc, rest) => {
    const path = new URL(loc).pathname;
    if (!IMG_T.has(match(path)?.route.t ?? '')) return whole;
    const html = htmlOf(path);
    if (!html) return whole;
    const have = (rest.match(/<image:image>/g) ?? []).length;
    const origin = new URL(loc).origin;
    const add = mainJpegs(html)
      .slice(0, Math.max(0, 10 - have))
      .map((src) => `<image:image><image:loc>${origin}${src}</image:loc></image:image>`);
    return `<url><loc>${loc}</loc>${rest}${add.join('')}</url>`;
  });
}
async function injectSitemapImages(dist) {
  const file = join(dist, 'sitemap.xml');
  const xml = await readFile(file, 'utf8').catch(() => undefined);
  if (!xml) return 0;
  const pages = new Map();
  for await (const f of htmlFiles(dist)) pages.set(f, await readFile(f, 'utf8'));
  const out = sitemapImages(xml, (path) => pages.get(join(dist, path, 'index.html')));
  if (out !== xml) await writeFile(file, out);
  return (out.match(/<image:image>/g) ?? []).length;
}

/** Статические импорты минифицированного чанка: import"./a.js", from"./a.js"; import("…") — динамический, не считаем */
export const staticImportsOf = (code) => [...code.matchAll(/(?:\bimport|\bfrom)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)].map((m) => m[1]);

// ── 0. L1 boot ──
const ENTRY = /<script type="module" src="\/_astro\/([^"]+\.js)"><\/script>/;
/** Встраивает точку входа; read(file) → код чанка из dist/_astro. Возвращает { html, warn? } */
export function inlineBoot(html, read) {
  const m = ENTRY.exec(html);
  if (!m) return { html };
  const code = read(m[1]);
  if (code === undefined) return { html, warn: `нет файла ${m[1]}` };
  if (staticImportsOf(code).length) return { html, warn: `${m[1]}: статические импорты` };
  const body = code
    .replace(/(["'`])\.\/([^"'`]+\.js)\1/g, '$1/_astro/$2$1')
    .replace(/<\/script/gi, '<\\/script')
    .trim();
  const size = brSize(body); // то, что уходит в HTML (пути уже /_astro/…): так же меряет budget [frame]
  if (size > BOOT_MAX) return { html, warn: `${m[1]}: ${size} Б br > ${BOOT_MAX}` };
  return { html: html.replace(m[0], () => `<script type="module">${body}</script>`), size, entry: m[1] };
}

// ── 0b. Порядок слоёв ──
/** Строка порядка слоёв — в начало первого инлайн-<style> <head> (или своим <style>, если инлайн-CSS нет) */
export function injectLayerOrder(html) {
  const head = /<head\b[\s\S]*?<\/head>/.exec(html)?.[0];
  if (!head || head.includes(LAYER_ORDER)) return html;
  if (/<style\b[^>]*>/.test(head)) return html.replace(/(<style\b[^>]*>)/, (m) => m + LAYER_ORDER);
  return html.replace('</head>', `<style>${LAYER_ORDER}</style></head>`);
}

// ── 1. Дефисы ──
const plainHyphens = (s) => s.replace(/‑/g, '-').replace(/⁠/g, '');
const ATTR_PLAIN = /(\s(?:content|alt|title|placeholder|aria-[\w-]+)=")([^"]*)"/g;
const RAW_BLOCK = /<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const stash = (html) => {
  const blocks = [];
  const out = html.replace(RAW_BLOCK, (m) => `\u0000${blocks.push(m) - 1}\u0000`);
  return { out, restore: (s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]) };
};
const L = 'A-Za-zЀ-ӿ';
const compoundRe = (max) =>
  new RegExp(`(?<![${L}\\d@/._:#\\-‑])[${L}\\d]{1,${max}}(?:-[${L}\\d]{1,${max}}){1,2}(?![${L}\\d@/_\\-‑]|\\.[${L}\\d])`, 'g');
const SHORT_COMPOUND = compoundRe(10);
const ANY_COMPOUND = compoundRe(15);
const isNumeric = (w) => /^[\d-]+$/.test(w);
const wrapShort = (w) => (isNumeric(w) ? w : `<span class="nowrap">${w}</span>`);
const wrapLong = (w) => (isNumeric(w) || w.length > 24 || !w.split('-').some((x) => x.length > 10) ? w : `<span class="hy">${w}</span>`);
const restText = (t) => t.replace(/<span class="(?:nowrap|hy)">[^<]*<\/span>/g, '');
/** Номер документа (D135; = DOC_CODE lib/typograf.ts): цифры через ≥ 2 дефиса, в конце может быть заглавная буква */
const DOC_CODE = /(?<![\p{L}\d\u2011-])\d+(?:[-\u2011]\d+){2,}(?:[-\u2011]\p{Lu}+)?(?![\p{L}\d]|[-\u2011][\p{L}\d])/gu;

export function fixHyphens(html) {
  html = html
    .replace(/(<script type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (_, a, b, c) => a + plainHyphens(b) + c)
    .replace(/(<title>)([\s\S]*?)(<\/title>)/g, (_, a, b, c) => a + plainHyphens(b) + c);
  const { out, restore } = stash(html);
  const parts = out.split(/(<!--[\s\S]*?-->|<[^>]+>)/);
  let depth = 0; // открытые h1–h6 и a
  let inBody = false;
  let skip = 0; // svg (в <text> span недопустим), option, code, pre
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i % 2 === 1) {
      const m = /^<(\/?)([a-zA-Z][\w-]*)/.exec(p);
      if (!m) continue;
      const name = m[2].toLowerCase();
      if (!m[1] && /[‑⁠]/.test(p)) parts[i] = p.replace(ATTR_PLAIN, (_, a, v) => `${a}${plainHyphens(v)}"`);
      if (/^(h[1-6]|a)$/.test(name)) depth = Math.max(0, depth + (m[1] ? -1 : 1));
      if (name === 'body') inBody = !m[1];
      if (/^(svg|option|code|pre)$/.test(name) && !p.endsWith('/>')) skip = Math.max(0, skip + (m[1] ? -1 : 1));
      continue;
    }
    if (!p.trim() || skip) continue;
    let t = p;
    if (depth > 0) {
      if (t.includes('-') && parts[i - 1] !== '<span class="nowrap">') t = t.replace(SHORT_COMPOUND, wrapShort);
      if (t.includes('‑')) t = t.replace(/[^\s<>\u0000]*‑[^\s<>\u0000]*/g, (w) => `<span class="nowrap">${w.replace(/‑/g, '-')}</span>`);
    }
    if (inBody && /\d[-‑]\d/.test(t) && parts[i - 1] !== '<span class="nowrap">')
      t = t.replace(DOC_CODE, (w) => `<span class="nowrap">${w.replace(/‑/g, '-')}</span>`);
    if (inBody && t.includes('-') && parts[i - 1] !== '<span class="hy">') t = t.replace(ANY_COMPOUND, wrapLong);
    // во flex-родителе span делил бы текст на анонимные элементы и съедал пробелы — весь текстовый узел в один <span>
    if (t !== p && /\S/.test(restText(t))) {
      const [, lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(t);
      t = `${lead}<span${body.includes('class="hy"') ? ' class="hy-run"' : ''}>${body}</span>${trail}`;
    }
    parts[i] = t;
  }
  return restore(parts.join(''));
}

// ── 1b. Знак между частями H1 (ревью r1 seo № 2) ──
const plainText = (h) =>
  h
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&[#\w]+;/g, ' ');
/**
 * `<span class="main">…</span>` + `<span class="rest">` в <h1>: в конце `.main` — `<span class="h1-sep">{знак}</span>` по h1Sep(),
 * тому же правилу, что h1Text() для name/headline JSON-LD: textContent «Дом с горизонтом. Новостройки…», а не одна фраза
 * (`[jsonld-visible]` сверяет name с текстом <h1>). Зоны рисуют части без знака — он ставится здесь, один раз на сайт
 */
export function injectH1Sep(html) {
  return html.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/, (h1) => {
    const main = h1.indexOf('<span class="main">');
    const rest = h1.indexOf('<span class="rest">');
    if (main < 0 || rest < main) return h1;
    const head = h1.slice(0, rest).trimEnd();
    const sep = h1Sep(plainText(h1.slice(main, rest)), plainText(h1.slice(rest)));
    // знак — последним в `.main`, строчным `.h1-sep` (кегль 0): `.vh` (absolute) блокифицируется, и innerText давал
    // «Окоёма» . Новостройки» вместо textContent «Окоёма». Новостройки» (e2e pages-structure, 50 §50.14)
    return sep && head.endsWith('</span>')
      ? `${head.slice(0, -7)}<span class="h1-sep">${sep}</span></span>${h1.slice(head.length)}`
      : h1;
  });
}

// ── 2. Предохранитель дат ──
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** CSS переключения версий: started-/ended- на <html> прячут «до», отсутствие класса — «после» */
export function fuseRule(html) {
  const tag = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  const list = (k) => (new RegExp(`\\sdata-${k}="([^"]*)"`).exec(tag)?.[1] ?? '').split(' ').filter((x) => ISO.test(x));
  const rule = (d, cls) => {
    const c = `${cls}${d.replace(/-/g, '')}`;
    const ended = cls === 'ended-' ? `,.${c} [data-end="${d}"]` : ''; // акция кончилась — её чипы и карточки скрыты
    return `html:not(.${c}) [data-after="${d}"],.${c} [data-before="${d}"]${ended}{display:none}`;
  };
  return [...list('start').map((d) => rule(d, 'started-')), ...list('end').map((d) => rule(d, 'ended-'))].join('');
}
export function injectFuse(html) {
  const css = fuseRule(html);
  if (!css) return html;
  if (/<style\b[^>]*>/.test(html)) return html.replace(/(<style\b[^>]*>)/, (m) => m + css);
  return html.replace('</head>', `<style>${css}</style></head>`);
}

// ── 2b. CSS по месту ──
/** Цели lightningcss — одни у Vite (astro.config) и у CSS по месту */
export const CSS_TARGETS = {
  chrome: 123 << 16,
  edge: 123 << 16,
  firefox: 125 << 16,
  safari: (17 << 16) | (4 << 8),
  ios_saf: (17 << 16) | (4 << 8),
};
/** Класс в разметке: `class="… name …"` (не префикс другого класса и не текст) */
export const hasClass = (/** @type {string} */ name) => {
  const re = new RegExp(`\\sclass="(?:[^"]*\\s)?${name}[\\s"]`);
  return (/** @type {string} */ html) => re.test(html);
};
export const OPT_DIR = new URL('../src/components/layout/critical/', import.meta.url);
const STYLES = new URL('../src/styles/', import.meta.url);
/**
 * Критический CSS не всем страницам (шаг 2b): каркас — components/layout/critical/*.css, зоны — styles/<зона>/opt/<класс>.css
 * (в инлайн, только если класс есть в разметке; просьба content — таблицы текстов не в site.css). Шапка над фото-hero
 * и CTA по hero-passed — страницам с прозрачной шапкой или ◀ при нефиксированном CTA: лоты T07, T08, T08t с ◀ за них не
 * платят (CTA там всегда Secondary, ревью core r3 perf п. 1)
 * @type {{ file: string, url: URL, test: (html: string) => boolean }[]}
 */
export const OPT_CSS = [
  {
    file: 'hero.css',
    test: (html) => /\ssite-header--over[\s"]/.test(html) || (/\sdata-hero-cta[\s>=]/.test(html) && !/\shdr__cta--fixed[\s"]/.test(html)),
  },
  { file: 'site-hero.css', test: hasClass('site-hero') },
  { file: 'chips.css', test: hasClass('chips') }, // лента чипов: карта, подборки, фильтры — не лоты
  { file: 'cookie.css', test: (html) => /<cookie-banner[\s>]/.test(html) }, // только при PUBLIC_YM_ID (D42)
]
  .map((o) => ({ ...o, url: new URL(o.file, OPT_DIR) }))
  .concat(zoneOpt());
/** styles/<зона>/opt/<класс>.css → по классу в разметке */
function zoneOpt() {
  const root = fileURLToPath(STYLES);
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'opt')))
    .flatMap((d) =>
      readdirSync(join(root, d.name, 'opt'))
        .filter((f) => f.endsWith('.css'))
        .sort()
        .map((f) => ({ file: `${d.name}/opt/${f}`, url: new URL(`${d.name}/opt/${f}`, STYLES), test: hasClass(f.slice(0, -4)) })),
    );
}
const optMin = new Map();
/** Минифицированный модуль (как у Vite: lightningcss, те же цели); file — имя из OPT_CSS */
export function optCss(file) {
  if (!optMin.has(file)) {
    const o = OPT_CSS.find((x) => x.file === file);
    if (!o) throw new Error(`[opt-css] нет модуля ${file}`);
    optMin.set(file, transform({ filename: file, code: readFileSync(o.url), minify: true, targets: CSS_TARGETS }).code.toString());
  }
  return optMin.get(file);
}
/** Сразу за строкой порядка слоёв первого инлайн-<style> (раньше неё @layer layout переставил бы слои) */
export function injectOptCss(html, css = optCss) {
  const add = OPT_CSS.filter((o) => o.test(html))
    .map((o) => css(o.file))
    .join('');
  return add && html.includes(LAYER_ORDER) ? html.replace(LAYER_ORDER, LAYER_ORDER + add) : html;
}

// ── 3. CSP ──
export function pageHashes(html) {
  const scripts = new Set();
  const styles = new Set();
  for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] ?? '';
    if (/\ssrc\s*=/.test(attrs)) continue;
    const type = /\stype\s*=\s*"?([^"\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
    if (type && /json$/.test(type) && type !== 'speculationrules') continue; // ld+json — data-блок
    if (m[2].length) scripts.add(sha(m[2]));
  }
  for (const m of html.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi)) if (m[2].length) styles.add(sha(m[2]));
  return { scripts: [...scripts], styles: [...styles] };
}
function rewriteDirective(csp, name, hashes) {
  const re = new RegExp(`(^|;)\\s*${name}\\s+([^;]*)`);
  const m = re.exec(csp);
  const sources = (m?.[2] ?? "'self'").split(/\s+/).filter((t) => t && !/^'sha(256|384|512)-/.test(t));
  const value = `${name} ${[...sources, ...hashes].join(' ')}`;
  return m ? csp.replace(re, `${m[1]} ${value}`) : `${csp.replace(/;?\s*$/, '')}; ${value}`;
}
export function rewriteCsp(html) {
  const meta = /<meta http-equiv="content-security-policy" content="([^"]*)"\s*\/?>/i.exec(html);
  if (!meta) return html;
  const { scripts, styles } = pageHashes(html);
  let csp = rewriteDirective(meta[1], 'script-src', scripts);
  csp = rewriteDirective(csp, 'style-src', styles);
  return html.replace(meta[0], meta[0].replace(meta[1], csp));
}

// ── 4. modulepreload ──
export async function addModulepreload(html, deps) {
  const entries = [...html.matchAll(/<script type="module" src="\/_astro\/([^"]+\.js)"[^>]*><\/script>/g)].map((m) => m[1]);
  if (!entries.length) return html;
  const direct = new Set(entries);
  const all = new Set();
  const walk = async (f) => {
    for (const dep of await deps(f)) {
      if (direct.has(dep) || all.has(dep)) continue;
      all.add(dep);
      await walk(dep);
    }
  };
  for (const e of entries) await walk(e);
  const links = [...all].map((x) => `<link rel="modulepreload" href="/_astro/${x}">`).join('');
  if (!links) return html;
  const at = html.indexOf(`<script type="module" src="/_astro/${entries[0]}"`);
  return html.slice(0, at) + links + html.slice(at);
}

/** Запятые верхнего уровня (внутри cubic-bezier(), linear(), steps() не режем) */
const splitTop = (v) => {
  const out = [''];
  let depth = 0;
  for (const ch of v) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && !depth) out.push('');
    else out[out.length - 1] += ch;
  }
  return out;
};
const TIMELINE = /\b(?:scroll|view)\([^()]*\)/;
/** Слова значения вне скобок: `var(--x)` и `scroll(root)` — одним словом */
const wordsTop = (v) => {
  const out = [''];
  let depth = 0;
  for (const ch of v) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (/\s/.test(ch) && !depth) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.filter(Boolean);
};
/** Таймлайн одной анимации шортката: scroll()/view() или имя `--x` (scroll-timeline, timeline-scope) — вне var() */
const timelineOf = (part) => TIMELINE.exec(part)?.[0] ?? wordsTop(part).find((w) => /^--[\w-]+$/.test(w));
/**
 * Шаг 8: `animation:linear both x scroll(root)` → `animation:linear both x;animation-timeline:scroll(root)`; так же
 * именованный `animation:linear both crumbs-fade --crumbs` (маска крошек: Chrome и WebKit отбрасывали шорткат целиком —
 * ревью r1 mobile P2-7 «крошки без маски»)
 */
export function fixAnimationTimeline(css) {
  return css.replace(/([{;\s])animation:([^;{}]*)(?=[;}])/g, (m, pre, value) => {
    const parts = splitTop(value);
    const timelines = parts.map(timelineOf);
    if (!timelines.some(Boolean)) return m;
    const rest = parts.map((p, i) =>
      wordsTop(p.replace(TIMELINE, ''))
        .filter((w) => w !== timelines[i])
        .join(' '),
    );
    return `${pre}animation:${rest.join(',')};animation-timeline:${timelines.map((t) => t ?? 'auto').join(',')}`;
  });
}
const fixStyles = (html) => html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, b) => a + fixAnimationTimeline(css) + b);

export default function postbuild() {
  return {
    name: 'okoem:postbuild',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const astro = join(dist, '_astro');
        const code = new Map();
        const read = (f) => code.get(f);
        for (const e of await readdir(astro).catch(() => [])) if (e.endsWith('.js')) code.set(e, await readFile(join(astro, e), 'utf8'));
        const deps = async (f) => {
          const base = f.slice(0, f.lastIndexOf('/') + 1);
          return staticImportsOf(code.get(f) ?? '').map((u) => new URL(u, `http://x/${base}`).pathname.slice(1));
        };
        const warns = new Set();
        const inlined = new Set();
        const kept = new Set();
        let pages = 0;
        let boot = 0;
        for await (const file of htmlFiles(dist)) {
          let html = await readFile(file, 'utf8');
          const orig = html;
          const b = inlineBoot(html, read);
          html = b.html;
          if (b.warn) warns.add(b.warn);
          if (b.size) boot = b.size;
          if (b.entry) inlined.add(b.entry);
          const left = ENTRY.exec(html)?.[1];
          if (left) kept.add(left);
          html = injectLayerOrder(html);
          html = fixHyphens(html);
          html = injectH1Sep(html);
          html = injectFuse(html);
          html = injectOptCss(html);
          html = fixStyles(html);
          html = rewriteCsp(html);
          html = await addModulepreload(html, deps);
          if (html !== orig) await writeFile(file, html);
          pages++;
        }
        // встроенная на всех страницах точка входа L1 больше никому не нужна (ни одна страница не ссылается)
        const gone = [...inlined].filter((e) => !kept.has(e));
        // …и ни один чанк: импорт из неё (`__vitePreload`, общий код rolldown) после удаления — SyntaxError на клике
        // (ревью buy r2 design п. 7) — роняем сборку, а не выпускаем битый остров
        const users = [...code].filter(([f, src]) => !gone.includes(f) && gone.some((e) => src.includes(`./${e}`)));
        if (users.length) throw new Error(`[boot-inline] чанки импортируют встроенную точку входа L1: ${users.map(([f]) => f).join(', ')}`);
        await Promise.all(gone.flatMap((e) => [e, `${e}.map`].map((f) => rm(join(astro, f), { force: true }))));
        for (const e of await readdir(astro).catch(() => []))
          if (e.endsWith('.css')) {
            const css = await readFile(join(astro, e), 'utf8');
            const fixed = fixAnimationTimeline(css);
            if (fixed !== css) await writeFile(join(astro, e), fixed);
          }
        const images = await injectSitemapImages(dist);
        const dead = await removeOrphans(dist);
        for (const w of warns) logger.warn(`[boot-inline] ${w}`);
        // 7. IPTC кадров ИИ (media): без exiftool — предупреждение (метку проверяет iptc qa-gates)
        const iptc = spawnSync('bash', [fileURLToPath(new URL('./media/iptc-dist.sh', import.meta.url)), dist], { encoding: 'utf8' });
        if (iptc.status !== 0) logger.warn(`[iptc] ${(iptc.stdout + iptc.stderr).trim() || `exit ${iptc.status}`}`);
        logger.info(
          `страниц ${pages}; L1 инлайн ${boot} Б br (точек входа удалено ${gone.length}); CSP — хеши по странице; неиспользуемых оригиналов удалено ${dead}; картинок в sitemap ${images}; ${(iptc.stdout ?? '').trim().replace(/^✓ /, '') || 'iptc —'}`,
        );
      },
    },
  };
}
