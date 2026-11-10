#!/usr/bin/env node
// Перенос строки сразу после дефиса внутри слова (порт qa/hyphen.mjs «Сажени» 🔧; SPEC §6.7 «переносы»): «2-/комнатная»,
// «ЖК-/квартал», «3D-/тур». Типограф ставит U+2011 — его не ищем (не переносится). И `[data-price]` в одну строку
// ([price-line], §6.7; verify — на 320–412). usage:
//   node scripts/qa/hyphen.mjs <base> [T01 /url … | urls.txt] [--widths 320,360,390,412] [--json file]
//   · видимый текст <body> без script/style/template/.vh/[hidden]; для каждого «-» между буквами или цифрами —
//     прямоугольники дефиса и следующего знака: следующий ниже на ≥ ½ строки — провал. Закрытые диалоги не отрисованы.
//   · [sep-lead] на 320/360/390 (просьба complex, ревью complex r1 design P2-1): разделитель «·» или тире «—» первым
//     видимым знаком строки внутри блока — перенос перед ним (в конце строки — норма, правило тире); первый знак блока —
//     не перенос; блок flex/grid-элемента — контейнер, разделитель в ::before/::after — тоже (ревью qa r3 P2-13).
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
 * на ≥ ½ строки. Блок — ближайший предок с display не inline*; у элемента flex- или grid-контейнера блок — контейнер
 * (мета-строка `display: flex; flex-wrap: wrap` — элементы в одной строке, ревью qa r3 P2-13). Предыдущий знак ищется
 * и в соседних текстовых узлах. Разделитель в `::before`/`::after` (`li + li::before { content: '·' }`) — по первому
 * (последнему) фрагменту элемента, в нём псевдоэлемент. Выполняется в странице, без внешних ссылок
 */
export function probeSepLead() {
  const out = [];
  const SEP = /[·—]/;
  const SKIP = 'script, style, template, noscript, .vh, [hidden], dialog:not([open])';
  const blockOf = (/** @type {Element} */ el) => {
    for (let p = /** @type {Element | null} */ (el); p; p = p.parentElement) {
      const d = getComputedStyle(p).display;
      if (d.startsWith('inline') || d === 'contents') continue;
      const pd = p.parentElement ? getComputedStyle(p.parentElement).display : '';
      if (/flex|grid/.test(pd)) continue; // элемент flex/grid — строки у контейнера
      return p;
    }
    return document.body;
  };
  const label = (/** @type {Element} */ el) =>
    `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || p.closest(SKIP)) return NodeFilter.FILTER_REJECT;
      return n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const rect = (/** @type {Text} */ n, /** @type {number} */ i) => {
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + 1);
    return r.getClientRects()[0] ?? null;
  };
  /** Ниже на ≥ ½ строки: перенос */
  const below = (/** @type {DOMRect} */ a, /** @type {DOMRect} */ b) => a.top >= b.top + b.height / 2;
  /** @type {{ n: Text, i: number, block: Element, r: DOMRect | null }[]} видимые знаки по порядку документа */
  const chars = [];
  /** @type {{ n: Text, i: number, block: Element } | null} последний видимый знак */
  let prev = null;
  while (walker.nextNode()) {
    const n = /** @type {Text} */ (walker.currentNode);
    const block = blockOf(/** @type {Element} */ (n.parentElement));
    const s = n.data;
    for (let i = 0; i < s.length; i++) {
      if (/\s/.test(s[i])) continue;
      if (SEP.test(s[i]) && prev && prev.block === block) {
        const a = rect(n, i);
        const b = rect(prev.n, prev.i);
        if (a && b && a.width > 0 && below(a, b))
          out.push(
            `[sep-lead] «${s
              .slice(i, i + 24)
              .replace(/\s+/g, ' ')
              .trim()}» в начале строки — ${label(/** @type {Element} */ (n.parentElement))}`,
          );
      }
      prev = { n, i, block };
      chars.push({ n, i, block, r: null });
    }
  }
  // псевдоэлементы с разделителем: знак до элемента (::before) или последний внутри (::after) — того же блока
  const lastBefore = (/** @type {Element} */ el, /** @type {Element} */ block, /** @type {boolean} */ inside) => {
    for (let k = chars.length - 1; k >= 0; k--) {
      const c = chars[k];
      if (c.block !== block) continue;
      const pos = el.compareDocumentPosition(c.n);
      const contained = !!(pos & Node.DOCUMENT_POSITION_CONTAINED_BY);
      if ((inside && contained) || (!contained && pos & Node.DOCUMENT_POSITION_PRECEDING)) return c;
    }
    return null;
  };
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest(SKIP)) continue;
    for (const which of /** @type {const} */ (['::before', '::after'])) {
      const st = getComputedStyle(el, which);
      if (st.display === 'none' || !SEP.test(st.content) || /^(?:none|normal)$/.test(st.content)) continue;
      const frags = [...el.getClientRects()].filter((r) => r.width > 0 || r.height > 0);
      if (!frags.length) continue;
      const block = blockOf(el);
      if (block === el) continue; // псевдоэлемент открывает или закрывает свой блок — не перенос
      const ref = which === '::before' ? lastBefore(el, block, false) : (lastBefore(el, block, true) ?? lastBefore(el, block, false));
      const b = ref ? rect(ref.n, ref.i) : null;
      const a = which === '::before' ? frags[0] : frags[frags.length - 1];
      if (b && below(a, b))
        out.push(`[sep-lead] «${st.content.replace(/^"|"$/g, '').replace(/\s+/g, ' ').trim()}» (${which}) в начале строки — ${label(el)}`);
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
