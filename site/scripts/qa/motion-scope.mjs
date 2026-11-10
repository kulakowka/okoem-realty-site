// Гейт движения по HTML сборки (verify, шаг 4; 40 §40.12 п. 2 и 8, §40.6.3, §40.9; 30 §30.18):
//   · [motion-scope] — где можно `data-reveal` (витрины .page--show; на T08, T11, T24 — только draw), что под запретом
//     (hero — первая section в main, [data-lcp], h1, [data-ad], [data-disclaimer], [data-price], form, table, dialog,
//     [popover], шапка, подменю, бар, футер — на и внутри; абзацы), `frame` ≤ 6 и ровно один img, вложение — только draw
//     в up*; `<video>` — только T01 в `<hero-video>` (preload="none", muted, playsinline, aria-hidden="true", без src,
//     poster, autoplay), `<source>` видео — только в `<template>`, кнопка острова — `hidden` и `aria-pressed`;
//   · [lcp] — `loading="lazy"` у `[data-lcp]` (30 §30.18);
//   · [video-assets] — при записи V1 в манифесте: оба файла в dist в бюджетах §40.9.4, `media/qa/v1.json` — шов обоих
//     файлов ≥ порогов §40.9.6, `review.facade` и `review.loop` = "ok"; без записи — файлов /video/ быть не должно.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { closest, findAll, hasClass, parseHtml } from './html-tree.mjs';
import { templateOf } from './templates.mjs';

/** @typedef {import('./html-tree.mjs').Node} Node */

/** Шаблоны, где разрешено только рисование шкал (40 §40.1 п. 8) */
const DRAW_ONLY = new Set(['T08', 'T08t', 'T11', 'T24']);
/** Не больше кадров M2 на странице (40 §40.6.3) */
export const MAX_FRAMES = 6;
/** Запрещено на и внутри (40 §40.6.3): данные, формы, оверлеи, постоянные слои */
const FORBIDDEN = [
  ['[data-lcp]', (/** @type {Node} */ n) => 'data-lcp' in n.attrs],
  ['h1', (/** @type {Node} */ n) => n.tag === 'h1'],
  ['[data-ad]', (/** @type {Node} */ n) => 'data-ad' in n.attrs],
  ['[data-disclaimer]', (/** @type {Node} */ n) => 'data-disclaimer' in n.attrs],
  ['[data-price]', (/** @type {Node} */ n) => 'data-price' in n.attrs],
  ['form', (/** @type {Node} */ n) => n.tag === 'form'],
  ['table', (/** @type {Node} */ n) => n.tag === 'table'],
  ['dialog', (/** @type {Node} */ n) => n.tag === 'dialog'],
  ['[popover]', (/** @type {Node} */ n) => 'popover' in n.attrs],
  ['шапка', (/** @type {Node} */ n) => hasClass(n, 'site-header')],
  ['подменю', (/** @type {Node} */ n) => hasClass(n, 'subnav')],
  ['бар', (/** @type {Node} */ n) => hasClass(n, 'mobile-bar')],
  ['футер', (/** @type {Node} */ n) => n.tag === 'footer' && !closest(n.parent, (p) => p.tag === 'main')],
];
/** Бюджеты V1 (40 §40.9.4), МБ */
export const VIDEO_LIMIT = { av1: 0.9, h264: 1.5 };
/** Пороги шва «кадр 0 ↔ постер» (40 §40.9.6) */
export const SEAM = { ssim: 0.98, dE00: 2 };

const label = (/** @type {Node} */ n) =>
  `<${n.tag}${n.attrs.class ? `.${n.attrs.class.trim().split(/\s+/).join('.')}` : ''}${n.attrs['data-reveal'] ? `[data-reveal=${n.attrs['data-reveal']}]` : ''}>`;

/**
 * Нарушения одной страницы
 * @param {string} url
 * @param {string} html
 * @param {{ t?: string | null }} [o] — шаблон страницы (умолчание — routes.ts по URL)
 * @returns {string[]}
 */
export function motionScope(url, html, { t = templateOf(url) } = {}) {
  const out = new Set();
  const add = (/** @type {string} */ e) => out.add(e);
  const root = parseHtml(html);
  const body = findAll(root, (n) => n.tag === 'body')[0];
  const show = !!body && hasClass(body, 'page--show');
  const main = findAll(root, (n) => n.tag === 'main')[0];
  const hero = main ? findAll(main, (n) => n.tag === 'section' && !n.inTemplate)[0] : undefined;
  const reveals = findAll(root, (n) => 'data-reveal' in n.attrs && !n.inTemplate);
  let frames = 0;
  for (const n of reveals) {
    const v = n.attrs['data-reveal'];
    const at = `[motion-scope] ${url} ${label(n)}`;
    if (!show && !(DRAW_ONLY.has(t ?? '') && v === 'draw'))
      add(`${at}: ${v === 'draw' ? 'draw — только витрины (.page--show) и T08, T11, T24' : 'reveal — только витрины (.page--show)'}`);
    if (n.tag === 'p') add(`${at}: абзацы не раскрываются (40 §40.6.3)`);
    if (hero && closest(n, (p) => p === hero)) add(`${at}: в hero (первая section в main)`);
    for (const [what, is] of FORBIDDEN) if (closest(n, /** @type {(n: Node) => boolean} */ (is))) add(`${at}: на или внутри ${what}`);
    for (const x of findAll(n, (c) => c.tag === 'h1' || 'data-lcp' in c.attrs))
      add(`${at}: внутри LCP-кандидат ${label(x)} (40 §40.4 п. 3)`);
    const outer = closest(n.parent, (p) => 'data-reveal' in p.attrs);
    if (outer && !(v === 'draw' && /^up/.test(outer.attrs['data-reveal'])))
      add(`${at}: вложен в ${label(outer)} — можно только draw в up*`);
    if (v === 'frame') {
      frames++;
      const imgs = findAll(n, (c) => c.tag === 'img' && !c.inTemplate).length;
      if (imgs !== 1) add(`${at}: frame — ровно один img (их ${imgs})`);
    }
  }
  if (frames > MAX_FRAMES) add(`[motion-scope] ${url}: frame × ${frames} > ${MAX_FRAMES}`);
  for (const v of findAll(root, (n) => n.tag === 'video')) {
    const at = `[motion-scope] ${url} ${label(v)}`;
    if (t !== 'T01') add(`${at}: <video> — только T01 (V1, 40 §40.9)`);
    if (!closest(v, (p) => p.tag === 'hero-video')) add(`${at}: <video> вне <hero-video>`);
    if (v.attrs.preload !== 'none') add(`${at}: preload="${v.attrs.preload ?? ''}" ≠ none`);
    for (const a of ['muted', 'playsinline']) if (!(a in v.attrs)) add(`${at}: нет ${a}`);
    if (v.attrs['aria-hidden'] !== 'true') add(`${at}: нет aria-hidden="true"`);
    for (const a of ['src', 'poster', 'autoplay']) if (a in v.attrs) add(`${at}: ${a} запрещён (источники — в <template>)`);
  }
  for (const s of findAll(root, (n) => n.tag === 'source' && !n.inTemplate))
    if (
      closest(s, (p) => p.tag === 'video' || p.tag === 'hero-video') ||
      /^video\//.test(s.attrs.type ?? '') ||
      /\.mp4\b/.test(s.attrs.src ?? '')
    )
      add(`[motion-scope] ${url} <source src="${s.attrs.src ?? ''}">: источник видео — только внутри <template>`);
  for (const b of findAll(root, (n) => n.tag === 'button' && !!closest(n, (p) => p.tag === 'hero-video'))) {
    if (!('hidden' in b.attrs)) add(`[motion-scope] ${url} ${label(b)}: кнопка видео без hidden (показывает остров)`);
    if (!('aria-pressed' in b.attrs)) add(`[motion-scope] ${url} ${label(b)}: кнопка видео без aria-pressed`);
  }
  for (const n of findAll(root, (x) => 'data-lcp' in x.attrs && x.attrs.loading === 'lazy'))
    add(`[lcp] ${url} ${label(n)}: loading="lazy" у LCP (30 §30.18)`);
  return [...out];
}

/** Все страницы сборки */
export function motionScopeDist(/** @type {string} */ dist) {
  return readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .flatMap((e) => {
      const f = join(e.parentPath, e.name);
      const url = `/${relative(dist, f).replace(/\\/g, '/')}`.replace(/(^|\/)index\.html$/, '$1');
      return motionScope(url, readFileSync(f, 'utf8'));
    });
}

/**
 * @typedef {{ av1?: string, h264?: string, bytes?: { av1?: number, h264?: number } }} VideoRecord — запись V1 (§7.3 А5)
 * @typedef {{ seam?: Record<string, { ssim?: number, dE00?: number }>, review?: { facade?: string, loop?: string } | null }} VideoQa
 */

/**
 * [video-assets]: запись V1 ↔ файлы сборки ↔ приёмка media/qa/v1.json
 * @param {{ record?: VideoRecord | null, files: string[], size: (path: string) => number | null, qa?: VideoQa | null }} o
 *   files — пути /video/* в сборке; size — байты файла сборки по пути (null — нет файла)
 * @returns {{ errors: string[], note: string }}
 */
export function videoAssets({ record, files, size, qa }) {
  const errors = [];
  if (!record) {
    for (const f of files) errors.push(`[video-assets] ${f}: файл видео без записи V1 в media-manifest`);
    return { errors, note: 'записи V1 нет — фолбэк «без видео» (40 §40.9.6)' };
  }
  for (const k of /** @type {const} */ (['av1', 'h264'])) {
    const path = record[k];
    if (!path) {
      errors.push(`[video-assets] V1: нет поля ${k} (оба файла — D39)`);
      continue;
    }
    const b = size(path);
    if (b === null) errors.push(`[video-assets] V1 ${k}: ${path} нет в сборке`);
    else {
      if (b / (1024 * 1024) > VIDEO_LIMIT[k])
        errors.push(`[video-assets] V1 ${k}: ${(b / 1048576).toFixed(2)} МБ > ${VIDEO_LIMIT[k]} (40 §40.9.4)`);
      if (record.bytes?.[k] !== undefined && record.bytes[k] !== b)
        errors.push(`[video-assets] V1 ${k}: bytes в манифесте ${record.bytes[k]} ≠ файл ${b}`);
    }
    const s = qa?.seam?.[k];
    if (!qa) continue;
    if (!s || typeof s.ssim !== 'number' || typeof s.dE00 !== 'number') errors.push(`[video-assets] V1 ${k}: нет шва в media/qa/v1.json`);
    else {
      if (s.ssim < SEAM.ssim) errors.push(`[video-assets] V1 ${k}: шов SSIM ${s.ssim} < ${SEAM.ssim} (40 §40.9.6)`);
      if (s.dE00 > SEAM.dE00) errors.push(`[video-assets] V1 ${k}: шов ΔE00 ${s.dE00} > ${SEAM.dE00} (40 §40.9.6)`);
    }
  }
  if (!qa) errors.push('[video-assets] V1: нет media/qa/v1.json (шов и приёмка, 40 §40.9.6)');
  else if (qa.review?.facade !== 'ok' || qa.review?.loop !== 'ok')
    errors.push(
      `[video-assets] V1: приёмка арт-директора не записана (review.facade/loop = "ok", сейчас ${JSON.stringify(qa.review ?? null)})`,
    );
  return { errors, note: `V1: ${record.av1 ?? '—'}, ${record.h264 ?? '—'}` };
}

/**
 * [video-assets] по сборке и репозиторию
 * @param {string} dist
 * @param {{ manifest: Record<string, unknown>, qaFile: string }} o
 */
export function videoAssetsDist(dist, { manifest, qaFile }) {
  const dir = join(dist, 'video');
  const files = existsSync(dir) ? readdirSync(dir).map((f) => `/video/${f}`) : [];
  const size = (/** @type {string} */ p) => {
    const f = join(dist, p.replace(/^\//, ''));
    return existsSync(f) ? statSync(f).size : null;
  };
  const qa = existsSync(qaFile) ? /** @type {VideoQa} */ (JSON.parse(readFileSync(qaFile, 'utf8'))) : null;
  return videoAssets({ record: /** @type {VideoRecord | undefined} */ (manifest.V1) ?? null, files, size, qa });
}
