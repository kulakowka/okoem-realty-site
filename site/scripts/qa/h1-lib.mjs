// Выбор страниц лотов по риску раскладки (SPEC §6.7) — чистые функции по сборке (тест h1-lib.test.ts):
//   · longestLots — h1-lines «на лоте — по самым длинным nom»: по лоту на каждый TYPE.nom (H1 лота — `.main` = nom + «№ …»,
//     `.rest` — площадь, этаж, корпус — не в счёт; ревью qa r1 P2-4), самые длинные `.main` первыми;
//   · riskLots — overflow в --zone: топ-N лотов по длине `.main`, `.rest` (адресная строка) и цены (ревью qa r1 P2-16).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { templateOf } from './templates.mjs';

const LOT_T = new Set(['T08', 'T08t']);

/** Текст фрагмента HTML: без тегов, скрытого `.vh`, с пробелами вместо &nbsp; */
export const textOf = (/** @type {string} */ html) =>
  html
    .replace(/<span class="vh">[\s\S]*?<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Части страницы лота: `main` — H1 до `.rest` (nom + №), `rest` — `.rest`, `nom` — `main` без «№ …», `price` — первая цена
 * `.lot-price` (иначе первый `[data-price]` в main)
 * @param {string} html
 * @returns {{ h1: string, main: string, rest: string, nom: string, price: string } | null}
 */
export function lotFacts(html) {
  const m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html);
  if (!m) return null;
  const at = m[1].search(/<span class="rest"/);
  const main = textOf(at < 0 ? m[1] : m[1].slice(0, at));
  const rest = at < 0 ? '' : textOf(m[1].slice(at));
  const mi = html.search(/<main\b/);
  const body = mi < 0 ? html : html.slice(mi);
  const pm = /class="lot-price"[^>]*>([\s\S]*?)<\/p>/.exec(body) ?? /data-price[^>]*>([\s\S]*?)<\/span>/.exec(body);
  return { h1: textOf(m[1]), main, rest, nom: main.replace(/\s*№\s*\S+$/, ''), price: pm ? textOf(pm[1]) : '' };
}

/**
 * Страницы лотов сборки (T08, T08t)
 * @param {string} dist
 * @returns {{ t: string, url: string, facts: NonNullable<ReturnType<typeof lotFacts>> }[]}
 */
export function lotPages(dist) {
  const out = [];
  for (const e of readdirSync(dist, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || e.name !== 'index.html') continue;
    const f = join(e.parentPath, e.name);
    const url = `/${relative(dist, f)
      .replace(/\\/g, '/')
      .replace(/index\.html$/, '')}`;
    const t = templateOf(url);
    if (!t || !LOT_T.has(t)) continue;
    const facts = lotFacts(readFileSync(f, 'utf8'));
    if (facts) out.push({ t, url, facts });
  }
  return out.sort((a, b) => a.url.localeCompare(b.url));
}

/**
 * h1-lines: по лоту на каждый nom шаблона (самый длинный `.main` этого nom), не больше n на шаблон — длинные первыми
 * @param {string} dist
 * @param {number} n
 * @returns {{ key: string, url: string, h1: string }[]}
 */
export function longestLots(dist, n) {
  /** @type {Map<string, Map<string, { url: string, main: string, h1: string }>>} шаблон → nom → лот */
  const byT = new Map();
  for (const { t, url, facts } of lotPages(dist)) {
    const noms = byT.get(t) ?? new Map();
    byT.set(t, noms);
    const cur = noms.get(facts.nom);
    if (!cur || facts.main.length > cur.main.length || (facts.main.length === cur.main.length && facts.h1.length > cur.h1.length))
      noms.set(facts.nom, { url, main: facts.main, h1: facts.h1 });
  }
  const out = [];
  for (const t of [...byT.keys()].sort())
    [...byT.get(t).values()]
      .sort((a, b) => b.main.length - a.main.length || a.url.localeCompare(b.url))
      .slice(0, n)
      .forEach((x, i) => out.push({ key: `${t}:h1-${i + 1}`, url: x.url, h1: x.main }));
  return out;
}

/**
 * overflow в --zone: лоты с самыми длинными `.main`, `.rest` и ценой — по n на признак и шаблон (без повторов)
 * @param {string} dist
 * @param {number} n
 * @returns {string[]}
 */
export function riskLots(dist, n) {
  const pages = lotPages(dist);
  const out = new Set();
  for (const t of LOT_T)
    for (const k of /** @type {const} */ (['main', 'rest', 'price'])) {
      const top = pages
        .filter((p) => p.t === t)
        .sort((a, b) => b.facts[k].length - a.facts[k].length || a.url.localeCompare(b.url))
        .slice(0, n);
      for (const p of top) out.add(p.url);
    }
  return [...out].sort();
}
