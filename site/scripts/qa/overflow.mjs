// Обрезка и переполнение по ширине (SPEC §6.7; порт qa/overflow.mjs «Сажени» 🔧). usage:
//   node overflow.mjs <base> <urls.txt | /path/> <widths> [height] [--words] [--shots <dir>]
//     widths — одна или несколько через запятую: 320,360,390,414 (по умолчанию высота 800)
// Проверки (провал → код выхода 1):
//   1. Поэлементный скан: элемент выходит за вьюпорт (rect.right > vw + 1 или left < −1) и НЕ обрезан предком
//      с overflow-x ≠ visible, который сам в вьюпорте. Раньше сравнивали только scrollWidth — при body { overflow-x: clip }
//      он всегда равен ширине окна, и P0 #22 (HomeEstimate шире экрана) прошёл как «73/73 без переполнения».
//      Печатаются внешние нарушители (у которых родитель в вьюпорте), до 6 на страницу.
//   2. Full-page шире вьюпорта (Page.getLayoutMetrics → cssContentSize) и scrollWidth > innerWidth — провал;
//      --shots сохраняет такой скриншот.
//   3. --words: слова в h1–h3, разорванные между строками без дефиса (overflow-wrap: break-word в узкой колонке,
//      #4). Запускать на 768, 820, 1024.
// Плюс ошибки консоли, pageerror и ответы ≥ 400 (в вывод; гейт — [no-console] e2e и LH).
// --json <file> — итог для verify: {checked, failed, bad: [{w, url, problems[], errs[]}]}.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, v && !v.startsWith('--') ? 2 : 1);
  return v && !v.startsWith('--') ? v : true;
};
const words = !!flag('--words');
const shots = flag('--shots');
const json = flag('--json');
const [base, list, widthsArg = '360', h = '800'] = args;
if (!base || !list) {
  console.error('usage: node overflow.mjs <base> <urls.txt | /path/> <widths> [height] [--words] [--shots <dir>]');
  process.exit(2);
}
const urls = existsSync(list) ? readFileSync(list, 'utf8').trim().split('\n').filter(Boolean) : list.split(',');
const widths = String(widthsArg).split(',').map(Number);
if (shots && typeof shots === 'string') mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
let failed = 0;
let checked = 0;
const report = [];
for (const w of widths) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: +h },
    locale: 'ru-RU',
    ignoreHTTPSErrors: true,
    deviceScaleFactor: 1,
    isMobile: w < 768,
    hasTouch: w < 768,
  });
  for (const u of urls) {
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160));
    });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 160)));
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().includes('favicon')) errs.push(r.status() + ' ' + r.url().slice(0, 120));
    });
    await page.goto(base + u, { waitUntil: 'load' });
    // прогон до низа: reveal, lazy-картинки, content-visibility
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
      scrollTo(0, 0);
    });
    await page.waitForTimeout(300);
    const res = await page.evaluate((checkWords) => {
      const vw = document.documentElement.clientWidth;
      const inView = (r) => r.right <= vw + 1 && r.left >= -1;
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const rc = el.getBoundingClientRect();
        if (rc.width === 0 || rc.height === 0 || inView(rc)) continue;
        if (el.closest('dialog:not([open]), [hidden], .vh, .sprite, .skip-link, [popover]:not(:popover-open), template')) continue;
        // спрятанное за левым краем намеренно (honeypot форм: inert + aria-hidden, left −10000 px) — не обрезка
        if (rc.right <= 0 && (el.closest('[inert], [aria-hidden="true"]') || rc.width <= 1)) continue;
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'contents') continue;
        let a = el.parentElement;
        let clipped = false;
        while (a && a !== document.documentElement) {
          if (a !== document.body && getComputedStyle(a).overflowX !== 'visible' && inView(a.getBoundingClientRect())) {
            clipped = true;
            break;
          }
          a = a.parentElement;
        }
        if (clipped) continue;
        const par = el.parentElement;
        if (par && par !== document.body && !inView(par.getBoundingClientRect())) continue; // только внешний нарушитель
        const cls = String(el.className?.baseVal ?? el.className ?? '')
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .join('.');
        out.push(
          `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} L${Math.round(rc.left)} R${Math.round(rc.right)} y${Math.round(rc.top + scrollY)}`,
        );
      }
      const broken = [];
      if (checkWords) {
        const range = document.createRange();
        for (const hd of document.querySelectorAll('main h1, main h2, main h3')) {
          if (!hd.getClientRects().length) continue;
          const walker = document.createTreeWalker(hd, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const n = walker.currentNode;
            const t = n.textContent;
            for (const m of t.matchAll(/[^\s  ]+/g)) {
              if (m[0].length < 4) continue;
              range.setStart(n, m.index);
              range.setEnd(n, m.index + m[0].length);
              const tops = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top)));
              if (tops.size < 2) continue;
              // перенос по дефису или мягкому переносу — допустим; разрыв посреди слова без знака — нет
              if (/[-‐­]/.test(m[0])) continue;
              broken.push(`${hd.tagName.toLowerCase()} «${m[0]}»`);
            }
          }
        }
      }
      return { vw, out: out.slice(0, 6), more: Math.max(0, out.length - 6), broken: broken.slice(0, 6) };
    }, words);
    const cdp = await ctx.newCDPSession(page);
    const metrics = await cdp.send('Page.getLayoutMetrics');
    const contentW = Math.round(metrics.cssContentSize?.width ?? metrics.contentSize.width);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const wide = contentW > res.vw + 1 || sw > 0;
    if (wide && typeof shots === 'string')
      await page.screenshot({ path: `${shots}/wide-${w}${u.replace(/\//g, '_')}.png`, fullPage: true });
    const bad = res.out.length > 0 || wide || res.broken.length > 0;
    checked++;
    if (bad) failed++;
    const parts = [];
    if (wide) parts.push(`FULL-PAGE ${contentW} > ${res.vw}`);
    if (res.out.length) parts.push(`OVERFLOW ${res.out.join(' | ')}${res.more ? ` (+${res.more})` : ''}`);
    if (res.broken.length) parts.push(`WORDS ${res.broken.join(' | ')}`);
    if (bad || errs.length) report.push({ w, url: u, problems: parts, errs: [...new Set(errs)] });
    console.log(
      `${bad ? '✗' : '✓'} ${w} ${u}${parts.length ? ' ' + parts.join(' ; ') : ''}${errs.length ? '\n   ' + [...new Set(errs)].join('\n   ') : ''}`,
    );
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(`итого: ${failed} из ${checked} с нарушениями${words ? ' (вкл. --words)' : ''}`);
if (typeof json === 'string') writeFileSync(json, JSON.stringify({ checked, failed, bad: report }, null, 2));
process.exit(failed ? 1 : 0);
