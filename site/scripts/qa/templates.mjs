// Эталоны src/data/templates.json (D98, §7.3 А6, 60 §60.15.3): ключи, выборка, гейт [templates].
// Запись: {t, url, variant, lcp, states?, fixture?, pending?}; pending — шаблон зона ещё не сдала (URL — план).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { match } from '../../src/lib/routes.ts';

export const TEMPLATES_FILE = fileURLToPath(new URL('../../src/data/templates.json', import.meta.url));
/** Селекторы LCP-узла (D98 п. 3, D113): один или список через запятую */
export const LCP = ['img[data-lcp]', 'h1', '[data-price]', '[data-disclaimer]'];
const lcpOk = (v) => typeof v === 'string' && v.split(',').every((x) => LCP.includes(x.trim()));

/** @typedef {{ t: string, url: string, variant: string, lcp: string, states?: string[], fixture?: string, pending?: boolean }} TemplateEntry */
/** @typedef {TemplateEntry & { key: string }} Template */

/**
 * Записи с ключом: `T01` для единственной записи шаблона, иначе `T03:tz`
 * @param {TemplateEntry[]} [list]
 * @returns {Template[]}
 */
export function loadTemplates(list = JSON.parse(readFileSync(TEMPLATES_FILE, 'utf8'))) {
  const count = new Map();
  for (const e of list) count.set(e.t, (count.get(e.t) ?? 0) + 1);
  return list.map((e) => ({ ...e, key: count.get(e.t) > 1 ? `${e.t}:${e.variant}` : e.t }));
}

/**
 * Выборка по спискам `T08`, `T27:kontakty`, `all`; неизвестный ключ — ошибка
 * @param {Template[]} entries
 * @param {readonly string[]} specs
 * @returns {Template[]}
 */
export function selectTemplates(entries, specs) {
  if (!specs.length || specs.includes('all')) return entries;
  const out = new Set();
  for (const s of specs) {
    const hit = entries.filter((e) => e.key === s || e.t === s || `${e.t}:${e.variant}` === s);
    if (!hit.length) throw new Error(`templates: нет эталона «${s}»`);
    hit.forEach((e) => out.add(e));
  }
  return entries.filter((e) => out.has(e));
}

/**
 * Путь URL → файл dist: `/a/` → a/index.html, `/404.html` → 404.html; query отбрасывается
 * @param {string} dist
 * @param {string} url
 */
export function distFile(dist, url) {
  const path = decodeURIComponent(url.split(/[?#]/)[0]);
  return join(dist, path.endsWith('/') ? `${path}index.html` : path);
}

/** Шаблон URL по routes.ts; `T15q` — заход с `?`, сверяется без суффикса */
export const templateOf = (/** @type {string} */ url) => match(url)?.route.t ?? null;
const base = (/** @type {string} */ t) => t.replace(/q$/, '');

/**
 * Гейт [templates] (60 §60.15.3): схема записи, match(url).t = t, URL есть в dist.
 * pending-запись без файла — пропуск, с файлом — предупреждение «снять pending».
 * @param {Template[]} entries
 * @param {string | null} dist — null: без проверки файлов
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkTemplates(entries, dist) {
  const errors = [];
  const warnings = [];
  const urls = new Set();
  for (const e of entries) {
    const at = `${e.key} ${e.url}`;
    if (!/^T\d{2}[a-z]?$/.test(e.t) || !e.url?.startsWith('/') || !e.variant) errors.push(`[templates] ${at}: схема записи`);
    if (!lcpOk(e.lcp)) errors.push(`[templates] ${at}: lcp «${e.lcp}» вне ${LCP.join(' · ')}`);
    if (urls.has(e.url)) errors.push(`[templates] ${at}: URL повторяется`);
    urls.add(e.url);
    const t = templateOf(e.url);
    if (t !== base(e.t)) errors.push(`[templates] ${at}: match(url).t = ${t ?? '—'}`);
    if (!dist) continue;
    const has = existsSync(distFile(dist, e.url));
    if (!has && !e.pending) errors.push(`[templates] ${at}: нет в dist`);
    if (has && e.pending) warnings.push(`[templates] ${at}: страница есть — снять pending после сдачи зоны`);
  }
  return { errors, warnings };
}
