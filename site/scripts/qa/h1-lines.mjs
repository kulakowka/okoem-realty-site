#!/usr/bin/env node
// Число строк H1 с SS4 и с фолбэком (D40, SPEC §6.7; порт qa/h1-lines.mjs «Сажени» 🔧). На мобайле SS4 не в preload:
// H1 рисуется «SS4 Fallback» и меняется по swap — число строк не должно меняться (CLS). usage:
//   node scripts/qa/h1-lines.mjs <base> [T01 T03:tz /url … | urls.txt]   — по умолчанию все эталоны, ширины 360 / 390 / 412
//   WIDTHS="360 1440" MAX="360:4 1440:3" — плюс провал, если строк больше MAX
//   FALLBACK="SS4 Fallback T" — какой фолбэк проверять (по умолчанию «SS4 Fallback» = Georgia)
//   --dist <dir> --longest N — плюс лоты (T08, T08t) «по самым длинным nom» (§6.7): по лоту на каждый TYPE.nom с самым
//     длинным `h1 .main` (nom + «№ …»; `.rest` не в счёт), не больше N на шаблон — берём готовый текст страницы;
//   --json <file> — итог для verify. Страница с 404 (pending) — пропуск.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { longestLots } from './h1-lib.mjs';
import { loadTemplates, selectTemplates } from './templates.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const take = (/** @type {string} */ name) => {
  const i = argv.indexOf(name);
  return i < 0 ? undefined : argv.splice(i, 2)[1];
};
const json = take('--json');
const distArg = take('--dist');
const longest = Number(take('--longest') ?? 0);
const [base, ...rest] = argv;
if (!base) {
  console.error('usage: node scripts/qa/h1-lines.mjs <base> [T01 /url … | urls.txt] [--json file]');
  process.exit(2);
}
const all = loadTemplates();

const fromFile = rest.length === 1 && existsSync(rest[0]) ? readFileSync(rest[0], 'utf8').trim().split('\n').filter(Boolean) : null;
const items = (fromFile ?? rest).length
  ? (fromFile ?? rest).flatMap((a) => (a.startsWith('/') ? [{ key: a, url: a }] : selectTemplates(all, [a])))
  : all;
if (distArg && longest > 0) {
  const lots = longestLots(resolve(distArg), longest).filter((x) => !items.some((e) => e.url === x.url));
  for (const x of lots) console.log(`  + ${x.key} ${x.url} «${x.h1}» (${x.h1.length} зн.)`);
  items.push(...lots);
}
const widths = (process.env.WIDTHS ?? '360 390 412').split(' ').map(Number);
const MAX = Object.fromEntries(
  (process.env.MAX ?? '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p.split(':').map(Number)),
);
const FALLBACK = process.env.FALLBACK ?? 'SS4 Fallback';
const browser = await chromium.launch({ channel: 'chrome', headless: true });

/** Строки H1 по прямоугольникам текстовых узлов; block — SS4 заблокирован, стек сдвинут на FALLBACK */
async function measure(w, url, block) {
  const mobile = w < 768;
  const ctx = await browser.newContext({
    viewport: { width: w, height: mobile ? 800 : 900 },
    locale: 'ru-RU',
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
    ignoreHTTPSErrors: true,
    bypassCSP: true,
  });
  const page = await ctx.newPage();
  if (block) await page.route(/\/fonts\/ss4-[^/]*\.woff2/, (r) => r.abort());
  const res = await page.goto(base + url, { waitUntil: 'load' });
  if ((res?.status() ?? 0) >= 400 && url !== '/404.html') {
    await ctx.close();
    return null;
  }
  if (block) await page.addStyleTag({ content: `:root{--font-serif:"${FALLBACK}",serif !important}` });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  const r = await page.evaluate(() => {
    const el = document.querySelector('main h1');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const range = document.createRange();
    const tops = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentElement?.closest('.vh')) continue;
      range.selectNodeContents(n);
      for (const rect of range.getClientRects()) if (rect.width > 1) tops.add(Math.round(rect.top));
    }
    return { lines: tops.size, h: Math.round(el.getBoundingClientRect().height), font: cs.fontFamily.split(',')[0] };
  });
  await ctx.close();
  return r;
}

const bad = [];
let checked = 0;
try {
  for (const it of items)
    for (const w of widths) {
      const a = await measure(w, it.url, false);
      if (!a) {
        console.log(`– ${String(w).padEnd(4)} ${it.key} ${it.url}  нет страницы или H1 — пропуск`);
        continue;
      }
      const b = await measure(w, it.url, true);
      checked++;
      const max = MAX[w];
      const problems = [];
      if (b && a.lines !== b.lines) problems.push(`SS4 ${a.lines} ≠ ${FALLBACK} ${b.lines}`);
      if (max !== undefined && a.lines > max) problems.push(`${a.lines} > ${max} строк`);
      if (problems.length) bad.push({ key: it.key, url: it.url, w, problems });
      console.log(
        `${problems.length ? '✗' : '✓'} ${String(w).padEnd(4)} ${it.key} ${it.url}  ${a.font} ${a.lines} (${a.h}px) · ${FALLBACK} ${b?.lines ?? '—'} (${b?.h ?? '—'}px)${problems.length ? `  ${problems.join('; ')}` : ''}`,
      );
    }
} finally {
  await browser.close();
}
console.log(`проверено ${checked}, расхождений: ${bad.length}`);
if (json) writeFileSync(json, JSON.stringify({ checked, failed: bad.length, bad }, null, 2));
process.exit(bad.length ? 1 : 0);
