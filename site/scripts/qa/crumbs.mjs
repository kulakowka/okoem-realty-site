#!/usr/bin/env node
// Крошки под шапкой в низком окне (порт qa/crumbs.mjs «Сажени» 🔧; SPEC §6.2 2.4.11, D102 п. 4). usage:
//   node scripts/qa/crumbs.mjs <base> [T04 /url … | urls.txt] [--sizes 320x256,844x390] [--no-focus] [--json file]
//   · альбомная ориентация и зум 400 % (320 × 256, 844 × 390); страницы без .crumbs — пропуск;
//   · провал: верх первой видимой ссылки .crumbs выше низа шапки и подменю ЖК (sticky-слои сверху); фокус по Tab на ней
//     перекрыт — elementFromPoint в трёх точках средней линии попадает не в ссылку (2.4.11 Focus Not Obscured).
// Код 1 — есть ошибки.
import { args, eachPage, launch, line, targets, writeReport } from './cli.mjs';

/** Геометрия первой видимой крошки и низ верхних sticky-слоёв (шапка, подменю) */
export function probeCrumbs() {
  const a = [...document.querySelectorAll('.crumbs a')].find((el) => el.getClientRects().length > 0);
  if (!a) return null;
  const layers = [...document.querySelectorAll('.site-header, .subnav')].filter((el) => {
    const cs = getComputedStyle(el);
    return el.getClientRects().length && cs.visibility !== 'hidden' && /sticky|fixed/.test(cs.position);
  });
  const bottom = Math.max(0, ...layers.map((el) => el.getBoundingClientRect().bottom));
  return { top: a.getBoundingClientRect().top, bottom, text: (a.textContent ?? '').trim() };
}

/** Фокус на крошке: сколько из трёх точек средней линии попадают в ссылку; не крошка — null */
export function probeFocus() {
  const el = document.activeElement;
  if (!el?.matches('.crumbs a')) return null;
  const r = el.getBoundingClientRect();
  const y = r.top + r.height / 2;
  let ok = 0;
  for (const x of [r.left + 2, r.left + r.width / 2, r.right - 2]) {
    const hit = document.elementFromPoint(x, y);
    if (hit && (hit === el || el.contains(hit))) ok++;
  }
  return { ok, top: Math.round(r.top) };
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const sizes = /** @type {[number, number][]} */ (
    a
      .opt('--sizes', '320x256,844x390')
      .split(',')
      .map((s) => s.split('x').map(Number))
  );
  const focus = !a.flag('--no-focus');
  const [base, ...rest] = a.rest;
  if (!base) {
    console.error('usage: node scripts/qa/crumbs.mjs <base> [T04 /url … | urls.txt] [--sizes 320x256,844x390] [--no-focus] [--json file]');
    process.exit(2);
  }
  const browser = await launch();
  let skipped = 0;
  const r = await eachPage(
    browser,
    sizes,
    targets(rest),
    async (page) => {
      await page.waitForTimeout(100);
      const g = await page.evaluate(probeCrumbs);
      if (!g) return (skipped++, []);
      const errs = [];
      if (g.top < g.bottom - 0.5) errs.push(`[crumbs] крошка «${g.text}» y=${Math.round(g.top)} выше низа шапки ${Math.round(g.bottom)}`);
      if (focus) {
        let f = null;
        for (let i = 0; i < 40 && !f; i++) {
          await page.keyboard.press('Tab');
          f = await page.evaluate(probeFocus);
        }
        if (!f) errs.push('[crumbs] фокус не дошёл до крошек за 40 Tab');
        else if (f.ok < 3) errs.push(`[crumbs] фокус на «${g.text}» перекрыт: видно ${f.ok} из 3 точек (y=${f.top})`);
      }
      return errs;
    },
    { baseURL: base },
  );
  await browser.close();
  line(r.errors.length ? 'fail' : 'ok', `crumbs: страниц × окон ${r.checked} (без крошек ${skipped}), ошибок ${r.errors.length}`);
  for (const e of r.errors) line('fail', e);
  writeReport(json, r);
  process.exit(r.errors.length ? 1 : 0);
}
