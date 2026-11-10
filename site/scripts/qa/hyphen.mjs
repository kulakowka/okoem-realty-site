#!/usr/bin/env node
// Перенос строки сразу после дефиса внутри слова (порт qa/hyphen.mjs «Сажени» 🔧; SPEC §6.7 «переносы»): «2-/комнатная»,
// «ЖК-/квартал», «3D-/тур». Типограф ставит U+2011 — его не ищем (не переносится). И `[data-price]` в одну строку
// ([price-line], §6.7; verify — на 320–412). usage:
//   node scripts/qa/hyphen.mjs <base> [T01 /url … | urls.txt] [--widths 320,360,390,412] [--json file]
//   · видимый текст <body> без script/style/template/.vh/[hidden]; для каждого «-» между буквами или цифрами —
//     прямоугольники дефиса и следующего знака: следующий ниже на ≥ ½ строки — провал. Закрытые диалоги не отрисованы.
//   · [sep-lead] на 320/360/390 (просьба complex, ревью complex r1 design P2-1): разделитель «·» или тире «—» первым
//     видимым знаком строки внутри блока — перенос перед ним (в конце строки — норма, правило тире); первый знак блока —
//     не перенос.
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

/** Ширины [sep-lead] — телефонные 320/360/390 (просьба complex; на 412 — только дефис и цена) */
export const SEP_WIDTHS = [320, 360, 390];

/**
 * Разделитель в начале строки (`[sep-lead]`): «·» (U+00B7) и «—» (U+2014) ниже предыдущего видимого знака того же блока
 * на ≥ ½ строки. Блок — ближайший предок с display не inline*; предыдущий знак ищется и в соседних текстовых узлах
 * (мета-строки собраны из `<span>`). Выполняется в странице, без внешних ссылок
 */
export function probeSepLead() {
  const out = [];
  const blockOf = (/** @type {Element} */ el) => {
    for (let p = /** @type {Element | null} */ (el); p; p = p.parentElement)
      if (!getComputedStyle(p).display.startsWith('inline') && getComputedStyle(p).display !== 'contents') return p;
    return document.body;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || p.closest('script, style, template, noscript, .vh, [hidden], dialog:not([open])')) return NodeFilter.FILTER_REJECT;
      return n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const rect = (/** @type {Text} */ n, /** @type {number} */ i) => {
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + 1);
    return r.getClientRects()[0] ?? null;
  };
  /** @type {{ n: Text, i: number, block: Element } | null} последний видимый знак */
  let prev = null;
  while (walker.nextNode()) {
    const n = /** @type {Text} */ (walker.currentNode);
    const block = blockOf(/** @type {Element} */ (n.parentElement));
    const s = n.data;
    for (let i = 0; i < s.length; i++) {
      if (/\s/.test(s[i])) continue;
      if ((s[i] === '·' || s[i] === '—') && prev && prev.block === block) {
        const a = rect(n, i);
        const b = rect(prev.n, prev.i);
        if (a && b && a.width > 0 && a.top >= b.top + b.height / 2) {
          const el = /** @type {Element} */ (n.parentElement);
          const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : '';
          out.push(
            `[sep-lead] «${s
              .slice(i, i + 24)
              .replace(/\s+/g, ' ')
              .trim()}» в начале строки — ${el.tagName.toLowerCase()}${cls}`,
          );
        }
      }
      prev = { n, i, block };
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
    async (page, _it, [w]) => {
      // content-visibility: auto не даёт прямоугольников вне экрана — раскрываем; шрифты — дождаться
      await page.addStyleTag({ content: '*{content-visibility:visible!important}' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(100);
      const sep = SEP_WIDTHS.includes(w) ? await page.evaluate(probeSepLead) : [];
      return [...(await page.evaluate(probeHyphens)), ...(await page.evaluate(probePrices)), ...sep];
    },
    { baseURL: base, reducedMotion: 'reduce', bypassCSP: true },
  );
  await browser.close();
  line(
    r.errors.length ? 'fail' : 'ok',
    `hyphen: страниц × ширин ${r.checked}, переносов после дефиса, цен в 2+ строки и «·»/«—» в начале строки ${r.errors.length}`,
  );
  writeReport(json, r);
  process.exit(r.errors.length ? 1 : 0);
}
