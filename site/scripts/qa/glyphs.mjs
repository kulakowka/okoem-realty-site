#!/usr/bin/env node
// Покрытие глифов (порт glyphs.mjs «Сажени» 🔧; 30 §30.4.1, D40): символ вне шрифта рисуется фолбэком — тихий брак.
//   node scripts/qa/glyphs.mjs [--dist dir] [<base> [T01 /url … | urls.txt] [--widths 360,1440]] [--json file]
//   · шрифты (всегда): каждый @font-face src/styles/fonts.css — unicode-range ⊆ cmap файла; в Onest и SS4-cyr есть
//     ₽ ё « » — № U+00A0 U+202F U+2011 (типограф, D40); курсива (font-style: italic) нет;
//   · --dist: <text> в /plans/*.svg и инлайн-SVG страниц ⊂ Onest (resvg и браузер, D77); строки scripts/media/og.config.mjs
//     ⊂ Onest ∪ SS4 (если файл есть);
//   · <base>: видимый текст эталонов — у узлов с первым семейством SS4 символы ⊂ unicode-range SS4 (cyr ∪ lat), с Onest —
//     ⊂ cmap Onest; вычисленный font-style italic/oblique у текста — ошибка («IV кв.» в SS4 — Onest-узлом, 30 §30.4.1).
// Код 1 — есть ошибки.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { args, eachPage, launch, line, targets, writeReport } from './cli.mjs';

const require = createRequire(import.meta.url);
const SITE = fileURLToPath(new URL('../..', import.meta.url));
/** Обязательные символы Onest и SS4-cyr (build-fonts.sh BASIC) */
export const BASIC = [0x20bd, 0x0451, 0x00ab, 0x00bb, 0x2014, 0x2116, 0x00a0, 0x202f, 0x2011];
const hexCp = (/** @type {number} */ cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

/** unicode-range → множество кодовых точек; нет — null (весь шрифт) */
export function parseRange(/** @type {string | undefined} */ s) {
  if (!s) return null;
  const set = new Set();
  for (const part of s.split(',')) {
    const [a, b = a] = part.trim().replace(/^U\+/i, '').split('-');
    for (let cp = parseInt(a, 16); cp <= parseInt(b, 16); cp++) set.add(cp);
  }
  return set;
}

/**
 * @font-face из CSS: {family, url, range, style}
 * @param {string} css
 */
export function fontFaces(css) {
  return [...css.matchAll(/@font-face\{([^}]*)\}/g)].map((m) => {
    const d = m[1];
    return {
      family: /font-family:"([^"]+)"/.exec(d)?.[1] ?? '',
      url: /src:url\("([^"]+)"\)/.exec(d)?.[1] ?? null,
      range: /unicode-range:([^;}]+)/.exec(d)?.[1]?.trim(),
      style: /font-style:([^;}]+)/.exec(d)?.[1]?.trim() ?? 'normal',
    };
  });
}

/** Символы шрифта (cmap) по пути WOFF2 или TTF */
export const cmapOf = (/** @type {string} */ file) => new Set(/** @type {number[]} */ (require('fontkit').openSync(file).characterSet));

/**
 * Проверка шрифтов: unicode-range ⊆ cmap, обязательные символы, без курсива
 * @param {ReturnType<typeof fontFaces>} faces
 * @param {(url: string) => Set<number>} cmap
 */
export function checkFaces(faces, cmap) {
  const errors = [];
  for (const f of faces.filter((x) => x.url)) {
    const name = `${f.family} ${/** @type {string} */ (f.url).split('/').pop()}`;
    if (f.style !== 'normal') errors.push(`[glyphs] ${name}: font-style ${f.style} — курсива нет (30 §30.4.1)`);
    const have = cmap(/** @type {string} */ (f.url));
    const range = parseRange(f.range);
    const miss = range ? [...range].filter((cp) => !have.has(cp)) : [];
    if (miss.length)
      errors.push(
        `[glyphs] ${name}: в unicode-range, но нет в шрифте — ${miss.slice(0, 8).map(hexCp).join(' ')}${miss.length > 8 ? ' …' : ''}`,
      );
    if (!range || range.has(0x0410)) {
      const need = BASIC.filter((cp) => !have.has(cp));
      if (need.length) errors.push(`[glyphs] ${name}: нет обязательных ${need.map(hexCp).join(' ')} (build-fonts.sh BASIC)`);
    }
  }
  return errors;
}

/** Символы строки вне набора: без управляющих, пробелов ASCII и невидимых форматных (\p{Cf}: U+2060, U+00AD — глиф не рисуется) */
export const outside = (/** @type {string} */ s, /** @type {Set<number>} */ set) => [
  ...new Set(
    [...s]
      .filter((c) => !/\p{Cf}/u.test(c))
      .map((c) => /** @type {number} */ (c.codePointAt(0)))
      .filter((cp) => cp > 0x20 && !set.has(cp)),
  ),
];

/** Текст в браузере: узлы с первым семейством и стилем (сериализуется Playwright) */
export function probeText() {
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || !n.textContent?.trim() || p.closest('script, style, template, noscript, svg')) return NodeFilter.FILTER_REJECT;
      return p.getClientRects().length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  while (walker.nextNode()) {
    const el = /** @type {Element} */ (walker.currentNode.parentElement);
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : '';
    out.push({
      family: cs.fontFamily
        .split(',')[0]
        .trim()
        .replace(/^["']|["']$/g, ''),
      style: cs.fontStyle,
      text: walker.currentNode.textContent ?? '',
      el: `${el.tagName.toLowerCase()}${cls}`,
    });
  }
  return out;
}

/**
 * Вердикт по тексту страницы
 * @param {ReturnType<typeof probeText>} nodes
 * @param {Record<string, Set<number>>} sets — семейство → допустимые символы
 */
export function judgeText(nodes, sets) {
  const errors = new Set();
  for (const n of nodes) {
    if (/italic|oblique/.test(n.style)) errors.add(`[glyphs] курсив в ${n.el}: «${n.text.trim().slice(0, 24)}»`);
    const set = sets[n.family];
    if (!set) continue;
    const miss = outside(n.text, set);
    if (miss.length)
      errors.add(
        `[glyphs] ${n.family} в ${n.el}: ${miss.map((cp) => `«${String.fromCodePoint(cp)}» ${hexCp(cp)}`).join(', ')} — нет в шрифте`,
      );
  }
  return [...errors];
}

/** Все строковые значения объекта (og.config.mjs) */
const strings = (/** @type {unknown} */ v) =>
  typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const distArg = a.opt('--dist');
  const widths = a.opt('--widths', '360,1440').split(',').map(Number);
  const [base, ...rest] = a.rest;
  const faces = fontFaces(readFileSync(join(SITE, 'src/styles/fonts.css'), 'utf8'));
  const cache = new Map();
  const cmap = (/** @type {string} */ url) => cache.get(url) ?? cache.set(url, cmapOf(join(SITE, 'public', url))).get(url);
  const errors = checkFaces(faces, cmap);
  const warnings = [];
  // семейство → допустимые символы: SS4 — объединение unicode-range ∩ cmap граней, Onest — cmap
  /** @type {Record<string, Set<number>>} */
  const sets = {};
  for (const f of faces.filter((x) => x.url)) {
    const have = cmap(/** @type {string} */ (f.url));
    const range = parseRange(f.range);
    const s = (sets[f.family] ??= new Set());
    for (const cp of have) if (!range || range.has(cp)) s.add(cp);
  }
  if (distArg) {
    const dist = resolve(SITE, distArg);
    const svgText = (/** @type {string} */ src) => [...src.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    const files = readdirSync(dist, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && /\.(svg|html)$/.test(e.name));
    const miss = new Map();
    for (const e of files) {
      if (e.name.endsWith('.svg') && !e.parentPath.includes('/plans')) continue;
      for (const t of svgText(readFileSync(join(e.parentPath, e.name), 'utf8')))
        for (const cp of outside(t, sets.Onest ?? new Set())) miss.set(cp, e.name);
    }
    for (const [cp, f] of miss) errors.push(`[glyphs] подпись плана «${String.fromCodePoint(cp)}» ${hexCp(cp)} нет в Onest (${f})`);
    const og = join(SITE, 'scripts/media/og.config.mjs');
    if (existsSync(og)) {
      const all = new Set([...(sets.Onest ?? []), ...(sets.SS4 ?? [])]);
      for (const s of strings(await import(pathToFileURL(og).href)))
        for (const cp of outside(s, all))
          errors.push(`[glyphs] og.config: «${String.fromCodePoint(cp)}» ${hexCp(cp)} — нет в Onest и SS4 («${s.slice(0, 24)}»)`);
    } else warnings.push('[glyphs] scripts/media/og.config.mjs ещё нет (media) — строки OG не проверены');
  }
  if (base) {
    const browser = await launch();
    const r = await eachPage(
      browser,
      widths.map((w) => /** @type {const} */ ([w, w < 768 ? 800 : 900])),
      targets(rest),
      async (page) => {
        await page.evaluate(() => document.fonts.ready);
        return judgeText(await page.evaluate(probeText), sets);
      },
      { baseURL: base, reducedMotion: 'reduce' },
    );
    await browser.close();
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }
  for (const e of errors) line('fail', e);
  line(
    errors.length ? 'fail' : 'ok',
    `glyphs: граней ${faces.length}, ошибок ${errors.length}${warnings.length ? `, предупреждений ${warnings.length}` : ''}`,
  );
  writeReport(json, { errors, warnings });
  process.exit(errors.length ? 1 : 0);
}
