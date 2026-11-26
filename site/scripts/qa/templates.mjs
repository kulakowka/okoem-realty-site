// Эталоны src/data/templates.json (D98, §7.3 А6, 60 §60.15.3): ключи, выборка, сдача, гейт [templates].
// Запись: {t, url, variant, lcp, states?, fixture?, pending?}; pending — шаблон зона ещё не сдала (URL — план).
// Сдача зоны (verify --zone, D112): QA_DELIVERED="T04:tz,T05" снимает pending у этих ключей и шаблонов.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { match } from '../../src/lib/routes.ts';

/**
 * Живой список эталонов. QA_TEMPLATES — фикстура списка для CLI-тестов (интеграция r1: тесты держались за `pending`
 * живого файла и сломались, когда интегратор его снял); действует только под vitest (VITEST в env) — verify и accept
 * её не видят
 */
export const TEMPLATES_FILE =
  process.env.QA_TEMPLATES && process.env.VITEST
    ? resolve(process.env.QA_TEMPLATES)
    : fileURLToPath(new URL('../../src/data/templates.json', import.meta.url));
/** Селекторы LCP-узла (D98 п. 3, D113, D133 — лид hero `.lede`): один или список через запятую */
export const LCP = ['img[data-lcp]', 'h1', '[data-price]', '[data-disclaimer]', '.lede'];
const lcpOk = (v) => typeof v === 'string' && v.split(',').every((x) => LCP.includes(x.trim()));
/** Состояния эталона (`states`): a11y меряет axe в каждом (e2e/a11y.spec.ts), first-screen — нет (это не 1Э) */
export const STATE_IDS = ['filters-open', 'tab-floor', 'tab-genplan'];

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
 * Выборка по спискам `T08`, `T27:kontakty`, `all`; пустой список — ни одного (у зоны нет эталонов), все — только `all`;
 * неизвестный ключ — ошибка
 * @param {Template[]} entries
 * @param {readonly string[]} specs
 * @returns {Template[]}
 */
export function selectTemplates(entries, specs) {
  if (specs.includes('all')) return entries;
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
/** Шаблон без суффикса захода с `?` (`T15q` → `T15`): бюджеты, routes.ts */
export const base = (/** @type {string} */ t) => t.replace(/q$/, '');

/**
 * Сданные эталоны: QA_DELIVERED="T04:tz,T05" снимает pending у этих ключей и шаблонов — их провалы становятся ошибками
 * @template {Template} E
 * @param {E[]} entries
 * @returns {E[]}
 */
export function delivered(entries, env = process.env) {
  const keys = new Set(
    (env.QA_DELIVERED ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return keys.size
    ? entries.map((e) => (keys.has(e.key) || keys.has(e.t) || keys.has(`${e.t}:${e.variant}`) ? { ...e, pending: false } : e))
    : entries;
}

const ZONES_FILE = fileURLToPath(new URL('../zones.json', import.meta.url));
/**
 * Зона сдала все свои эталоны (zones.json `templates`, с учётом QA_DELIVERED): её острова и хуки на чужих страницах —
 * уже не заглушки core; зона без эталонов — сдана
 * @param {string} zone
 * @param {readonly Template[]} entries — после delivered()
 */
let zonesCache = /** @type {Record<string, { templates?: string[] }> | null} */ (null);
export function zoneDone(zone, entries) {
  zonesCache ??= JSON.parse(readFileSync(ZONES_FILE, 'utf8'));
  const z = zonesCache?.[zone];
  const own = new Set(z?.templates ?? []);
  return entries.filter((e) => own.has(e.key) || own.has(e.t) || own.has(`${e.t}:${e.variant}`)).every((e) => !e.pending);
}

/**
 * Ждёт ли страница сдачи: эталон с этим URL (путь + query) — по нему; иначе по шаблону routes.ts — pending любой его
 * записи (T27: варианты разных зон). URL вне эталонов и шаблонов — сдан (строго: пропуска нет)
 * @param {readonly Template[]} entries
 * @param {string} url путь или путь?query
 */
export function pendingAt(entries, url) {
  const [path, query = ''] = url.split('#')[0].split('?');
  const exact = entries.find((e) => e.url === (query ? `${path}?${query}` : path));
  if (exact) return !!exact.pending;
  const t = templateOf(path);
  const same = t ? entries.filter((e) => base(e.t) === t) : [];
  return same.some((e) => e.pending);
}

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
    for (const st of e.states ?? [])
      if (!STATE_IDS.includes(st)) errors.push(`[templates] ${at}: состояние «${st}» вне ${STATE_IDS.join(' · ')}`);
    if (urls.has(e.url)) errors.push(`[templates] ${at}: URL повторяется`);
    urls.add(e.url);
    const t = templateOf(e.url);
    if (t !== base(e.t)) errors.push(`[templates] ${at}: match(url).t = ${t ?? '—'}`);
    if (!dist) continue;
    const has = existsSync(distFile(dist, e.url));
    if (!has && !e.pending) errors.push(`[templates] ${at}: сдан, нет в dist`);
    if (has && e.pending) warnings.push(`[templates] ${at}: страница есть — снять pending после сдачи зоны`);
  }
  return { errors, warnings };
}
