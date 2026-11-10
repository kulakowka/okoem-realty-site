// Выбор страниц для h1-lines (SPEC §6.7): лоты с самым длинным H1 — чистая функция по сборке (тест h1-lib.test.ts).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { templateOf } from './templates.mjs';

/**
 * Лоты сборки с самым длинным H1 (текст без тегов и пробелов по краям), по N на шаблон T08 и T08t
 * @param {string} dist
 * @param {number} n
 * @returns {{ key: string, url: string, h1: string }[]}
 */
export function longestLots(dist, n) {
  const out = [];
  const files = readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name === 'index.html')
    .map((e) => join(e.parentPath, e.name));
  /** @type {Map<string, { url: string, h1: string }[]>} */
  const byT = new Map();
  for (const f of files) {
    const url = `/${relative(dist, f)
      .replace(/\\/g, '/')
      .replace(/index\.html$/, '')}`;
    const t = templateOf(url);
    if (t !== 'T08' && t !== 'T08t') continue;
    const m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(readFileSync(f, 'utf8'));
    if (!m) continue;
    const h1 = m[1]
      .replace(/<span class="vh">[\s\S]*?<\/span>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    byT.set(t, [...(byT.get(t) ?? []), { url, h1 }]);
  }
  for (const [t, list] of byT)
    list
      .sort((a, b) => b.h1.length - a.h1.length || a.url.localeCompare(b.url))
      .slice(0, n)
      .forEach((x, i) => out.push({ key: `${t}:h1-${i + 1}`, ...x }));
  return out;
}
