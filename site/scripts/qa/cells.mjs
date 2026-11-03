#!/usr/bin/env node
// Высокие ячейки таблиц на мобайле (порт qa/cells.mjs «Сажени» 🔧; SPEC §6.7): .data-table, «на других этажах» лота,
// коммерция T25, паркинг T26, документы. usage:
//   node scripts/qa/cells.mjs <base> [T25 /url … | urls.txt] [--widths 360,390] [--max-lines 4] [--max-chars 60] [--json file]
//   · провал: ячейка main table (th/td) с текстом короче max-chars занимает больше max-lines строк; строки — разные top
//     прямоугольников текстовых узлов (без .vh); мобильная «карточка» (td не table-cell, подпись ::before с
//     attr(data-label)) — высота содержимого / line-height. Шахматка (.c--*: 30 §30.3.3) — своя сетка, вне проверки.
// Код 1 — есть ошибки.
import { args, eachPage, launch, line, targets, writeReport } from './cli.mjs';

/**
 * Ячейки выше max строк
 * @param {{ maxLines: number, maxChars: number }} o
 * @returns {{ n: number, bad: string[] }}
 */
export function probeCells({ maxLines, maxChars }) {
  const bad = [];
  let n = 0;
  const range = document.createRange();
  for (const cell of document.querySelectorAll('main table :is(th, td)')) {
    if (cell.closest('[class*="c--"]') || !cell.getClientRects().length) continue;
    const text = `${/** @type {HTMLElement} */ (cell).dataset.label ?? ''} ${cell.textContent}`.replace(/\s+/g, ' ').trim();
    if (!text || text.length >= maxChars) continue;
    n++;
    const tops = new Set();
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (t.parentElement?.closest('.vh')) continue;
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) if (r.width > 1) tops.add(Math.round(r.top));
    }
    let lines = tops.size;
    const cs = getComputedStyle(cell);
    if (cs.display !== 'table-cell') {
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
      const box =
        cell.getBoundingClientRect().height -
        parseFloat(cs.paddingTop) -
        parseFloat(cs.paddingBottom) -
        parseFloat(cs.borderTopWidth) -
        parseFloat(cs.borderBottomWidth);
      lines = Math.max(lines, Math.round(box / lh));
    }
    if (lines > maxLines) bad.push(`[cells] ${lines} стр. «${text}» (${Math.round(cell.getBoundingClientRect().width)} px)`);
  }
  return { n, bad };
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const widths = a.opt('--widths', '360,390').split(',').map(Number);
  const maxLines = Number(a.opt('--max-lines', '4'));
  const maxChars = Number(a.opt('--max-chars', '60'));
  const [base, ...rest] = a.rest;
  if (!base) {
    console.error(
      'usage: node scripts/qa/cells.mjs <base> [T25 /url … | urls.txt] [--widths 360,390] [--max-lines 4] [--max-chars 60] [--json file]',
    );
    process.exit(2);
  }
  const browser = await launch();
  let cells = 0;
  const r = await eachPage(
    browser,
    widths.map((w) => /** @type {const} */ ([w, 800])),
    targets(rest),
    async (page) => {
      await page.evaluate(() => document.fonts.ready);
      const res = await page.evaluate(probeCells, { maxLines, maxChars });
      cells += res.n;
      return res.bad;
    },
    { baseURL: base, reducedMotion: 'reduce' },
  );
  await browser.close();
  line(r.errors.length ? 'fail' : 'ok', `cells: ячеек < ${maxChars} зн. — ${cells}, выше ${maxLines} строк — ${r.errors.length}`);
  writeReport(json, r);
  process.exit(r.errors.length ? 1 : 0);
}
