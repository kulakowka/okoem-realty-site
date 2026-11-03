// Общее для e2e/legal/** (70 §70.19 п. 4): сборка OUT_DIR, страницы по признаку в HTML, эталоны templates.json.
// Спеки идут по тому, что есть в сборке: нет страниц с признаком — skip с причиной (шаблон ещё не сдан, D112).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { loadTemplates } from '../../scripts/qa/templates.mjs';

export const SITE_DIR = fileURLToPath(new URL('../..', import.meta.url));
export const DIST = resolve(SITE_DIR, process.env.OUT_DIR ?? 'dist-audit');

let cache: { path: string; html: string }[] | null = null;
/** HTML-страницы сборки: путь URL и разметка */
export function distPages(): { path: string; html: string }[] {
  if (cache) return cache;
  try {
    cache = readdirSync(DIST, { withFileTypes: true, recursive: true })
      .filter((e) => e.isFile() && e.name.endsWith('.html'))
      .map((e) => relative(DIST, join(e.parentPath, e.name)).split(sep).join('/'))
      .sort()
      .map((f) => ({ path: `/${f.replace(/(^|\/)index\.html$/, '$1')}`, html: readFileSync(join(DIST, f), 'utf8') }));
  } catch {
    cache = [];
  }
  return cache;
}

/**
 * Страницы с признаком: сначала эталоны templates.json (по порядку), потом прочие; не больше limit
 * @param test — признак по HTML
 */
export function pagesWith(test: (html: string) => boolean, limit = 6): string[] {
  const all = distPages().filter((p) => test(p.html));
  const etalons = loadTemplates().map((e: { url: string }) => e.url);
  const first = etalons.filter((u: string) => all.some((p) => p.path === u));
  const rest = all.map((p) => p.path).filter((p) => !first.includes(p));
  return [...new Set([...first, ...rest])].slice(0, limit);
}

/** Эталоны шаблонов (T01, T03:vl…), которые есть в сборке */
export function etalonsIn(keys: string[]): { key: string; url: string }[] {
  const have = new Set(distPages().map((p) => p.path));
  return loadTemplates()
    .filter((e: { key: string; t: string }) => keys.includes(e.key) || keys.includes(e.t))
    .filter((e: { url: string }) => have.has(e.url))
    .map((e: { key: string; url: string }) => ({ key: e.key, url: e.url }));
}

/** Текст страницы без [data-ad] — для AD_RE вне блока раскрытия */
export const textOutsideAd = (page: Page) =>
  page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll('[data-ad], script, style, template').forEach((n) => n.remove());
    return body.textContent ?? '';
  });

/** Ширины раскрытия (70 §70.4.8) */
export const WIDTHS = [360, 390, 768, 1280, 1440];
