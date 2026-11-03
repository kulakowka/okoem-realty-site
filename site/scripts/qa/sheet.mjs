#!/usr/bin/env node
// Контактный лист скриншот-матрицы (SPEC §6.7): артефакт CI и вход ревью дизайна. usage:
//   node scripts/qa/sheet.mjs [dir=dist-report/shots] [--crop 2]
//   · читает <dir>/shots.json (qa/shot.mjs), строит <dir>/index.html (строки — эталоны, колонки — ширины)
//     и <dir>/sheet.png (снимок листа); --crop N — высота превью в экранах ширины (0 — страница целиком).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const ci = argv.indexOf('--crop');
const crop = ci < 0 ? 2 : Number(argv.splice(ci, 2)[1]);
const dir = resolve(argv[0] ?? 'dist-report/shots');
const manifest = join(dir, 'shots.json');
if (!existsSync(manifest)) {
  console.error(`sheet: нет ${manifest} — сначала qa/shot.mjs`);
  process.exit(2);
}
const { base, widths, shots } = JSON.parse(readFileSync(manifest, 'utf8'));
const keys = [...new Set(shots.map((s) => s.key))];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const THUMB = 220; // ширина превью, px
const screen = (w) => (w < 390 ? 800 : w < 768 ? 844 : 900) / w; // высота окна qa/shot.mjs к ширине
const cell = (s, w) => {
  if (!s) return '<td></td>';
  if (!s.file) return `<td class="miss">${s.status}</td>`;
  const h = crop ? `${Math.round(THUMB * crop * screen(w))}px` : 'auto';
  return `<td><a href="${esc(s.file)}"><img src="${esc(s.file)}" alt="" width="${THUMB}" style="height:${h}"></a></td>`;
};
const rows = keys
  .map((k) => {
    const url = shots.find((s) => s.key === k)?.url ?? '';
    return `<tr><th><b>${esc(k)}</b><br><small>${esc(url)}</small></th>${widths
      .map((w) =>
        cell(
          shots.find((s) => s.key === k && s.w === w),
          w,
        ),
      )
      .join('')}</tr>`;
  })
  .join('\n');
// Лист — служебный артефакт вне dist: инлайн-стили здесь допустимы (lint-styles смотрит только src/)
const html = `<!doctype html><html lang="ru"><meta charset="utf-8"><title>Контактный лист · ${esc(base)}</title>
<style>body{font:13px/1.35 system-ui,sans-serif;margin:16px;background:#f4f2ec;color:#1d2321}table{border-collapse:collapse}
th,td{border:1px solid #d8d4ca;padding:6px;vertical-align:top;background:#fff}th{text-align:left;width:220px;font-weight:400}
thead th{background:#e9e6de;font-weight:600}img{display:block;object-fit:cover;object-position:top}.miss{color:#a33;text-align:center}</style>
<h1>Контактный лист</h1><p>${esc(base)} · ${new Date().toISOString().slice(0, 16)} · снимков ${shots.filter((s) => s.file).length}</p>
<table><thead><tr><th>Эталон</th>${widths.map((w) => `<th>${w}</th>`).join('')}</tr></thead><tbody>
${rows}
</tbody></table></html>`;
writeFileSync(join(dir, 'index.html'), html);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 280 + widths.length * 236, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(dir, 'index.html')).href, { waitUntil: 'load' });
  await page.screenshot({ path: join(dir, 'sheet.png'), fullPage: true });
} finally {
  await browser.close();
}
console.log(`✓ ${join(dir, 'index.html')} · ${join(dir, 'sheet.png')} (${keys.length} × ${widths.length})`);
