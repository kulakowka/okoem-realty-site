#!/usr/bin/env node
// Перенос строки сразу после дефиса внутри слова (порт qa/hyphen.mjs «Сажени» 🔧; SPEC §6.7 «переносы»): «2-/комнатная»,
// «ЖК-/квартал», «3D-/тур». Типограф ставит U+2011 — его не ищем (не переносится). И `[data-price]` в одну строку
// ([price-line], §6.7; verify — на 320–412). usage:
//   node scripts/qa/hyphen.mjs <base> [T01 /url … | urls.txt] [--widths 320,360,390,412] [--json file]
//   · видимый текст <body> без script/style/template/.vh/[hidden]; для каждого «-» между буквами или цифрами —
//     прямоугольники дефиса и следующего знака: следующий ниже на ≥ ½ строки — провал. Закрытые диалоги не отрисованы.
// Код 1 — есть ошибки.
import { args, eachPage, launch, line, targets, writeReport } from './cli.mjs';

/** Переносы после дефиса на странице: «слово» в теге */
export function probeHyphens() {
  const out = [];
  const re = /[\p{L}\p{N}]-(?=[\p{L}\p{N}])/gu;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || p.closest('script, style, template, noscript, .vh, [hidden]')) return NodeFilter.FILTER_REJECT;
      return n.textContent?.includes('-') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const r1 = document.createRange();
  const r2 = document.createRange();
  while (walker.nextNode()) {
    const n = /** @type {Text} */ (walker.currentNode);
    re.lastIndex = 0;
    for (let m = re.exec(n.data); m; m = re.exec(n.data)) {
      const i = m.index + m[0].length - 1;
      r1.setStart(n, i);
      r1.setEnd(n, i + 1);
      r2.setStart(n, i + 1);
      r2.setEnd(n, i + 2);
      const a = r1.getClientRects()[0];
      const b = r2.getClientRects()[0];
      if (!a || !b || a.width === 0 || b.top <= a.top + a.height / 2) continue;
      const s = n.data;
      const from = Math.max(0, s.lastIndexOf(' ', i - 1) + 1);
      const to = s.indexOf(' ', i) < 0 ? s.length : s.indexOf(' ', i);
      const el = /** @type {Element} */ (n.parentElement);
      const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : '';
      out.push(`[hyphen] «${s.slice(from, to).trim()}» в ${el.tagName.toLowerCase()}${cls}`);
    }
  }
  return out;
}

/** Цены `[data-price]` в несколько строк (видимые, вне закрытых диалогов): прямоугольники текста по разным строкам */
export function probePrices() {
  const out = [];
  const range = document.createRange();
  for (const el of document.querySelectorAll('[data-price]')) {
    if (!el.checkVisibility() || el.closest('template, dialog:not([open]), .vh')) continue;
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1).sort((a, b) => a.top - b.top);
    let lines = 0;
    let bottom = -Infinity;
    for (const r of rects) if (r.top >= bottom - 2) ((lines += 1), (bottom = r.bottom));
    if (lines > 1) {
      const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : '';
      out.push(
        `[price-line] «${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}» в ${el.tagName.toLowerCase()}${cls}: ${lines} строки`,
      );
    }
  }
  return out;
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const widths = a.opt('--widths', '320,360,390,412').split(',').map(Number);
  const [base, ...rest] = a.rest;
  if (!base) {
    console.error('usage: node scripts/qa/hyphen.mjs <base> [T01 /url … | urls.txt] [--widths 360,390,1440] [--json file]');
    process.exit(2);
  }
  const browser = await launch();
  const r = await eachPage(
    browser,
    widths.map((w) => /** @type {const} */ ([w, w < 768 ? 800 : 900])),
    targets(rest),
    async (page) => {
      // content-visibility: auto не даёт прямоугольников вне экрана — раскрываем; шрифты — дождаться
      await page.addStyleTag({ content: '*{content-visibility:visible!important}' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(100);
      return [...(await page.evaluate(probeHyphens)), ...(await page.evaluate(probePrices))];
    },
    { baseURL: base, reducedMotion: 'reduce', bypassCSP: true },
  );
  await browser.close();
  line(
    r.errors.length ? 'fail' : 'ok',
    `hyphen: страниц × ширин ${r.checked}, переносов после дефиса и цен в 2+ строки ${r.errors.length}`,
  );
  writeReport(json, r);
  process.exit(r.errors.length ? 1 : 0);
}
