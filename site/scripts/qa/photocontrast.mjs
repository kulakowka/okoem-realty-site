#!/usr/bin/env node
// Контраст текста на фото (порт photocontrast.mjs «Сажени», docs/reviews/lh/round-2/scripts 🔧; SPEC §6.2, 30 §30.1 п. 2):
// над кадром — только прозрачная шапка над небом (T01, T03), метки ИИ и бейджи — со своей плашкой. usage:
//   node scripts/qa/photocontrast.mjs <base> [T01 /url … | urls.txt] [--sizes 390x844,360x740,1440x900,1280x720] [--json file]
//   · по умолчанию — эталоны с кадром (lcp img[data-lcp]); reduced motion (40 §40.4: снимок без reveal);
//   · участок текста считается «на фото», если ≥ половины его прямоугольника лежит на видимом <img> в окне;
//   · фон — снимок окна с прозрачным текстом; контраст цвета текста с каждым 2-м пикселем; p5 ≥ 4,5 (крупный ≥ 24 px
//     или ≥ 18,66 px полужирный — ≥ 3). Код 1 — есть ошибки.
import sharp from 'sharp';
import { args, eachPage, launch, line, targets, writeReport } from './cli.mjs';
import { ratio } from './contrast.mjs';

/** Участки текста поверх видимых картинок в окне (сериализуется Playwright) */
export function probeRuns() {
  /** Над текстом в точке — слой position: fixed | sticky, не содержащий текст (стек elementsFromPoint до самого текста) */
  const underLayer = (/** @type {Element} */ el, /** @type {number} */ x, /** @type {number} */ y) => {
    for (const s of document.elementsFromPoint(x, y)) {
      if (s === el || el.contains(s) || s.contains(el)) return false;
      for (let a = /** @type {Element | null} */ (s); a; a = a.parentElement)
        if (/^(?:fixed|sticky)$/.test(getComputedStyle(a).position)) {
          if (!a.contains(el)) return true;
          break;
        }
    }
    return false;
  };
  const vh = innerHeight;
  const imgs = [...document.querySelectorAll('img')]
    .filter((i) => i.getClientRects().length && getComputedStyle(i).visibility !== 'hidden')
    .map((i) => i.getBoundingClientRect())
    .filter((r) => r.bottom > 0 && r.top < vh && r.width > 40 && r.height > 40);
  const out = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    const t = n.textContent?.trim();
    const el = n.parentElement;
    if (!t || !el || el.closest('script, style, template, .vh')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 4 || r.bottom < 0 || r.top > vh) continue;
      // текст под фиксированным слоем (бар, шапка, подменю) пользователь сейчас не видит: в снимке «фон» — сам слой
      // (просьба complex 10.11: метка ИИ T11 под MobileBar на 360 × 740)
      if (underLayer(el, r.left + r.width / 2, Math.min(vh - 1, Math.max(0, r.top + r.height / 2)))) continue;
      const over = imgs.some((i) => {
        const w = Math.min(r.right, i.right) - Math.max(r.left, i.left);
        const h = Math.min(r.bottom, i.bottom) - Math.max(r.top, i.top);
        return w > 0 && h > 0 && w * h >= 0.5 * r.width * r.height;
      });
      if (over)
        out.push({
          t: t.slice(0, 24),
          x: r.left,
          y: r.top,
          w: r.width,
          h: r.height,
          color: cs.color,
          fs: parseFloat(cs.fontSize),
          fw: Number(cs.fontWeight),
        });
    }
  }
  return out;
}

/**
 * p5 контраста цвета текста с пикселями фона под участком
 * @param {{ data: Buffer, width: number, height: number, channels: number }} img
 * @param {ReturnType<typeof probeRuns>[number]} run
 */
export function p5(img, run) {
  const m = (run.color.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
  const vals = [];
  for (let y = Math.max(0, Math.floor(run.y)); y < Math.min(img.height, run.y + run.h); y += 2)
    for (let x = Math.max(0, Math.floor(run.x)); x < Math.min(img.width, run.x + run.w); x += 2) {
      const i = (y * img.width + x) * img.channels;
      vals.push(ratio(m, [img.data[i], img.data[i + 1], img.data[i + 2]]));
    }
  vals.sort((a, b) => a - b);
  return vals.length ? vals[Math.floor(vals.length * 0.05)] : 21;
}
/** Порог участка: крупный текст ≥ 3, прочий ≥ 4,5 (WCAG 1.4.3) */
export const need = (/** @type {{ fs: number, fw: number }} */ r) => (r.fs >= 24 || (r.fs >= 18.66 && r.fw >= 700) ? 3 : 4.5);

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const sizes = /** @type {[number, number][]} */ (
    a
      .opt('--sizes', '390x844,360x740,1440x900,1280x720')
      .split(',')
      .map((s) => s.split('x').map(Number))
  );
  const [base, ...rest] = a.rest;
  if (!base) {
    console.error('usage: node scripts/qa/photocontrast.mjs <base> [T01 /url … | urls.txt] [--sizes WxH,…] [--json file]');
    process.exit(2);
  }
  const items = rest.length ? targets(rest) : targets([]).filter((e) => e.lcp?.includes('img[data-lcp]'));
  const browser = await launch();
  let runs = 0;
  const r = await eachPage(
    browser,
    sizes,
    items,
    async (page) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500); // кадр hero: декодирование AVIF
      const list = await page.evaluate(probeRuns);
      if (!list.length) return [];
      runs += list.length;
      await page.addStyleTag({
        content: '*{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important}',
      });
      await page.waitForTimeout(100);
      const shot = await sharp(await page.screenshot())
        .raw()
        .toBuffer({ resolveWithObject: true });
      const img = { data: shot.data, width: shot.info.width, height: shot.info.height, channels: shot.info.channels };
      return list
        .map((x) => ({ x, v: p5(img, x), n: need(x) }))
        .filter((o) => o.v < o.n)
        .map((o) => `[photocontrast] «${o.x.t}» ${o.x.fs} px: p5 ${o.v.toFixed(2)} < ${o.n}`);
    },
    { baseURL: base, reducedMotion: 'reduce', bypassCSP: true },
  );
  await browser.close();
  line(r.errors.length ? 'fail' : 'ok', `photocontrast: страниц × окон ${r.checked}, участков на фото ${runs}, ошибок ${r.errors.length}`);
  writeReport(json, r);
  process.exit(r.errors.length ? 1 : 0);
}
