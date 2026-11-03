#!/usr/bin/env node
// Токены и контраст (30 §30.2, §30.3.4, §30.4.2, §30.20 п. 1; SPEC §6.2): статично, шаг 2 verify. usage:
//   node scripts/qa/contrast.mjs [--json file]
//   · [tokens-css] — каждая переменная tokens.json есть в src/styles/tokens.css с тем же значением; кегли — clamp() по формуле
//     30 §30.4.2 (значение на 360 = min, на 1440 = max, ±0,05 px), под-темы ЖК `.zhk--{id}`, `--ad-warn-fs-*` = ad.warnFs;
//   · [contrast] — каждая пара contrast[] (WCAG 2.x) ≥ своего минимума; производные пары: `--zhk-fg` на тинте, chalk-50
//     и chalk-200 (30 §30.3.4, 4,5);
//   · [var] — var(--x) в CSS и .astro без объявления (опечатка тихо ломает стиль); setProperty('--x') в TS — объявление.
// Код 1 — есть ошибки, строки «✗ …».
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeReport } from './cli.mjs';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const TOL_PX = 0.05;

// ── цвет и контраст WCAG 2.x ──
/** #RGB / #RRGGBB → [r, g, b] 0–255; иначе null */
export function hex(/** @type {string} */ s) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const lin = (/** @type {number} */ c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = (/** @type {number[]} */ [r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
/** Контраст двух цветов, 1–21 */
export function ratio(/** @type {number[]} */ a, /** @type {number[]} */ b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/**
 * Пары contrast[] и производные пары под-тем ЖК
 * @param {any} T — tokens.json
 * @returns {{ errors: string[], pairs: { fg: string, bg: string, min: number, ratio: number }[] }}
 */
export function checkContrast(T) {
  const errors = [];
  const pairs = [];
  const derived = Object.values(/** @type {Record<string, string[]>} */ (T.zhk)).flatMap(([tint, fg]) =>
    [tint, 'chalk-50', 'chalk-200'].map((bg) => [fg, bg, 4.5]),
  );
  const seen = new Set();
  for (const [fg, bg, min] of [...T.contrast, ...derived]) {
    if (seen.has(`${fg}|${bg}`)) continue;
    seen.add(`${fg}|${bg}`);
    const a = hex(T.color[fg] ?? '');
    const b = hex(T.color[bg] ?? '');
    if (!a || !b) {
      errors.push(`[contrast] ${fg} на ${bg}: нет цвета в tokens.json color (${!a ? fg : bg})`);
      continue;
    }
    const r = ratio(a, b);
    pairs.push({ fg, bg, min, ratio: +r.toFixed(2) });
    if (r < min) errors.push(`[contrast] ${fg} на ${bg}: ${r.toFixed(2)} < ${min}`);
  }
  return { errors, pairs };
}

// ── tokens.css ↔ tokens.json ──
/** Объявления `--x:v` первого блока :root (примитивы и семантика @layer tokens) и правила `.zhk--{id}` */
export function parseTokensCss(/** @type {string} */ css) {
  /** @type {Map<string, string>} */
  const root = new Map();
  for (const block of css.matchAll(/:root\{([^}]*)\}/g))
    for (const m of block[1].matchAll(/(--[\w-]+):([^;]+)/g)) if (!root.has(m[1])) root.set(m[1], m[2].trim());
  /** @type {Map<string, Map<string, string>>} */
  const zhk = new Map();
  for (const m of css.matchAll(/\.zhk--([a-z]+)\{([^}]*)\}/g))
    zhk.set(m[1], new Map([...m[2].matchAll(/(--[\w-]+):([^;]+)/g)].map((d) => [d[1], d[2].trim()])));
  return { root, zhk };
}

/**
 * clamp(a rem, b rem + c vw, d rem) → px при ширине окна w; не clamp — null
 * @param {string} v
 * @param {number} w
 */
export function clampAt(v, w) {
  const m = /^clamp\(([-\d.]+)rem,\s*([-\d.]+)rem\s*\+\s*([-\d.]+)vw,\s*([-\d.]+)rem\)$/.exec(v.replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const [lo, base, slope, hi] = m.slice(1).map(Number);
  return Math.min(hi * 16, Math.max(lo * 16, base * 16 + (slope * w) / 100));
}

/**
 * Расхождения tokens.css с tokens.json
 * @param {any} T
 * @param {string} css
 */
export function checkTokensCss(T, css) {
  const { root, zhk } = parseTokensCss(css);
  const errors = [];
  const px = (/** @type {number} */ n) => (n === 0 ? '0' : `${n}px`);
  const rem = (/** @type {number} */ n) => `${+(n / 16).toFixed(4)}rem`;
  const want = (/** @type {string} */ name, /** @type {string} */ value, norm = (/** @type {string} */ s) => s) => {
    const got = root.get(name);
    if (got === undefined) errors.push(`[tokens-css] ${name}: нет в tokens.css (tokens.json — ${value})`);
    else if (norm(got) !== norm(value)) errors.push(`[tokens-css] ${name}: ${got} ≠ ${value} (tokens.json)`);
  };
  for (const [k, v] of Object.entries(T.color)) want(`--${k}`, /** @type {string} */ (v), (s) => s.toLowerCase());
  for (const [k, v] of Object.entries(T.alpha)) want(`--${k}`, /** @type {string} */ (v), (s) => s.replace(/\s+/g, ' '));
  for (const [k, [lo, hi]] of Object.entries(/** @type {Record<string, [number, number]>} */ (T.fs))) {
    const v = root.get(`--fs-${k}`);
    if (v === undefined) {
      errors.push(`[tokens-css] --fs-${k}: нет в tokens.css`);
      continue;
    }
    const at360 = clampAt(v, 360);
    const at1440 = clampAt(v, 1440);
    if (at360 === null || at1440 === null) errors.push(`[tokens-css] --fs-${k}: ${v} — не clamp(rem, rem + vw, rem)`);
    else if (Math.abs(at360 - lo) > TOL_PX || Math.abs(at1440 - hi) > TOL_PX)
      errors.push(
        `[tokens-css] --fs-${k}: на 360 — ${+at360.toFixed(2)} px, на 1440 — ${+at1440.toFixed(2)} px ≠ ${lo}→${hi} (30 §30.4.2)`,
      );
  }
  for (const [k, v] of Object.entries(T.lh)) want(`--lh-${k}`, String(v));
  T.space.forEach((/** @type {number} */ s, /** @type {number} */ i) => want(`--space-${i + 1}`, px(s)));
  for (const [k, v] of Object.entries(T.radius)) want(`--r-${k}`, px(/** @type {number} */ (v)));
  for (const [k, v] of Object.entries(T.z)) want(`--z-${k}`, String(v));
  for (const [k, v] of Object.entries(T.control)) want(`--control-${k}`, px(/** @type {number} */ (v)));
  for (const [k, v] of Object.entries(T.section)) want(`--section-${k}`, /** @type {string} */ (v), (s) => s.replace(/\s+/g, ''));
  want('--demo-h', px(T.layer['demo-h']));
  want('--header-h', px(T.layer['header-h'][0]));
  want('--bar-slot', px(T.layer['bar-slot']));
  want('--cookie-max', px(T.layer['cookie-max']));
  want('--container-max', px(T.container));
  want('--measure', T.measure);
  for (const [k, v] of Object.entries(T.motion.dur)) want(`--dur-${k}`, `${v}ms`);
  for (const [k, v] of Object.entries(T.motion.ease)) want(`--ease-${k}`, /** @type {string} */ (v), (s) => s.replace(/\s+/g, ''));
  want('--stagger', `${T.motion.stagger}ms`);
  want('--reveal-shift', px(T.motion.revealShift));
  for (const [k, v] of Object.entries(T.ad.warnFs)) want(`--ad-warn-fs-${k}`, rem(/** @type {number} */ (v)));
  const psk = root.get('--ad-psk') ?? '';
  if (!psk.includes(`${rem(T.ad.psk[0])}/${rem(T.ad.psk[1])}`))
    errors.push(`[tokens-css] --ad-psk: ${psk || 'нет'} ≠ ${T.ad.psk.join('/')} px (D85)`);
  for (const [id, [tint, fg, line]] of Object.entries(/** @type {Record<string, string[]>} */ (T.zhk))) {
    const decl = id === 'sg' ? root : zhk.get(id);
    const exp = { '--zhk-tint': tint, '--zhk-fg': fg, '--zhk-line': line };
    for (const [n, c] of Object.entries(exp))
      if (decl?.get(n) !== `var(--${c})`)
        errors.push(`[tokens-css] ${id === 'sg' ? ':root' : `.zhk--${id}`} ${n}: ${decl?.get(n) ?? 'нет'} ≠ var(--${c})`);
  }
  return errors;
}

// ── var(--x) без объявления ──
const walk = (/** @type {string} */ dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/**
 * Использованные и объявленные custom properties
 * @param {{ file: string, src: string }[]} files — CSS, .astro, TS
 */
export function undeclaredVars(files) {
  const declared = new Set();
  const used = [];
  for (const { file, src } of files) {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of code.matchAll(/(?<![\w-])(--[a-z][\w-]*)\s*:/g)) declared.add(m[1]);
    for (const m of code.matchAll(/setProperty\(\s*['"`](--[\w-]+)/g)) declared.add(m[1]);
    for (const m of code.matchAll(/var\(\s*(--[a-z][\w-]*)(\s*,)?/g))
      if (!m[2]) used.push({ name: m[1], file, at: code.slice(0, m.index).split('\n').length });
  }
  return used
    .filter((u) => !declared.has(u.name))
    .map((u) => `[var] ${u.file}:${u.at}: var(${u.name}) без объявления и без запасного значения`);
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const ji = argv.indexOf('--json');
  const T = JSON.parse(readFileSync(join(SITE, 'src/data/tokens.json'), 'utf8'));
  const css = readFileSync(join(SITE, 'src/styles/tokens.css'), 'utf8');
  const c = checkContrast(T);
  const files = walk(join(SITE, 'src'))
    .filter((f) => /\.(css|astro|ts)$/.test(f) && !/\.test\.ts$|\/\.generated\//.test(f))
    .map((f) => ({ file: relative(SITE, f), src: readFileSync(f, 'utf8') }));
  const errors = [...checkTokensCss(T, css), ...c.errors, ...undeclaredVars(files)];
  for (const e of errors) console.log(`✗ ${e}`);
  const low = [...c.pairs].sort((a, b) => a.ratio - a.min - (b.ratio - b.min)).slice(0, 3);
  console.log(
    `${errors.length ? '✗' : '✓'} contrast: пар ${c.pairs.length}, ближе всего к порогу — ${low.map((p) => `${p.fg}/${p.bg} ${p.ratio}`).join(', ')}; ошибок ${errors.length}`,
  );
  if (ji >= 0) writeReport(argv[ji + 1], { errors, pairs: c.pairs });
  process.exit(errors.length ? 1 : 0);
}
