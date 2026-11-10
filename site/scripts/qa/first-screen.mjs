#!/usr/bin/env node
// Первый экран — инварианты (гейт, SPEC §6.7, D98 п. 4, 20 §20.25 п. 5, 40 [motion-1e]). usage:
//   node scripts/qa/first-screen.mjs <base> [T01 T08:free /url … | urls.txt] [--viewports 360x640,…] [--json file]
//   · окна — 11 вьюпортов 03 §4 (+ 1024×768 для [header-fit], 1280×800 — координаты каталога); prefers-reduced-motion:
//     no-preference (40 §40.4: LH и first-screen — без reduce); замер через 1 с после load, старты анимаций — с начала
//     навигации (recordMotion: animationstart, transitionstart, Element.animate);
//   · инварианты (ошибки): [cta] ◀ целиком в окне или бар с CTA; [h1] верх H1 выше середины; [price] на лоте цена в 1Э
//     или в баре; [lcp] LCP-узел в 1Э; [dz] Dz по D89 п. 7 на /zhk/**; [motion-1e] 0 анимаций, 0 .reveal-on и /video/;
//     [bar-fit] 320/360/390/412; [header-fit] 1024 и 1280, номер в шапке 1280 и 1440; [dialog] кнопка формы показа
//     видна в #lead на 360×640 и 375×553; [overflow];
//   · эталон pending — всё предупреждениями (диагностика); координаты 20 — first-screen.coords.json, > 24 px — diag.
// --json: {checked, errors[], warnings[], diag[]} для verify; код 1 — есть ошибки.
import { readFileSync } from 'node:fs';
import { args, context, launch, line, seed, targets, VIEWPORTS_1E, writeReport } from './cli.mjs';
import { match } from '../../src/lib/routes.ts';
import {
  BAR_FIT_WIDTHS,
  coordsDiag,
  DIALOG_VIEWPORTS,
  HEADER_FIT_WIDTHS,
  judge,
  judgeBar,
  judgeHeader,
  PHONE_WIDTHS,
  probe,
  recordMotion,
} from './first-screen-lib.mjs';

const a = args();
const json = a.opt('--json');
const vpArg = a.opt('--viewports');
const [base, ...rest] = a.rest;
if (!base) {
  console.error('usage: node scripts/qa/first-screen.mjs <base> [T01 /url … | urls.txt] [--viewports 360x640,…] [--json file]');
  process.exit(2);
}
const COORDS = JSON.parse(readFileSync(new URL('first-screen.coords.json', import.meta.url), 'utf8'));
const CATALOG_D = new Set(['T04', 'T05', 'T15', 'T16']);
/** @type {[number, number][]} */
const viewports = vpArg
  ? vpArg.split(',').map((s) => /** @type {[number, number]} */ (s.split('x').map(Number)))
  : [...VIEWPORTS_1E, [1024, 768], [1280, 800]];
const EXTRA = new Set(vpArg ? [] : ['1024x768', '1280x800']); // только шапка и координаты
const items = targets(rest);

const errors = [];
const warnings = [];
const diag = [];
let checked = 0;
const browser = await launch();
try {
  for (const [w, h] of viewports) {
    const vp = `${w}x${h}`;
    const ctx = await context(browser, w, h, { reducedMotion: 'no-preference' });
    await ctx.addInitScript(recordMotion);
    for (const it of items) {
      const page = await ctx.newPage();
      await seed(page, it); // фикстура эталона (T29)
      let video = 0;
      page.on('request', (r) => /\/video\//.test(new URL(r.url()).pathname) && video++);
      const res = await page.goto(base + it.url, { waitUntil: 'load' }).catch((e) => e);
      if (!res || res instanceof Error || res.status() >= 400) {
        (it.pending ? warnings : errors).push(
          `[first-screen] ${vp} ${it.key}: ${res instanceof Error ? res.message.split('\n')[0] : res?.status()}`,
        );
        await page.close();
        continue;
      }
      await page.waitForTimeout(1000); // [motion-1e]: через 1 с после load
      const m = await page.evaluate(probe, { lcpSel: it.lcp ?? null, waitLcp: 200 });
      const t = it.t ?? match(it.url.split('?')[0])?.route.t ?? null;
      const zhkPage = !!match(it.url.split('?')[0])?.params?.zhk;
      const got = { errors: /** @type {string[]} */ ([]), warnings: /** @type {string[]} */ ([]) };
      if (!EXTRA.has(vp)) {
        const j = judge(m, { t, zhkPage, video });
        got.errors.push(...j.errors);
        got.warnings.push(...j.warnings);
        if (BAR_FIT_WIDTHS.includes(w)) got.errors.push(...judgeBar(m));
      }
      if (HEADER_FIT_WIDTHS.includes(w) || PHONE_WIDTHS.includes(w))
        got.errors.push(...judgeHeader(m, { fit: HEADER_FIT_WIDTHS.includes(w), phone: PHONE_WIDTHS.includes(w) }));
      if (DIALOG_VIEWPORTS.some(([dw, dh]) => dw === w && dh === h)) {
        const d = await viewingDialog(page);
        (d.error ? got.errors : got.warnings).push(...(d.error ? [d.error] : d.warn ? [d.warn] : []));
      }
      const coordVp = t && CATALOG_D.has(t) && w >= 1024 ? '1280x800' : vp;
      if (vp === coordVp) for (const s of coordsDiag(m, COORDS[t ?? '']?.[vp])) diag.push(`${it.key} ${vp} ${s}`);

      const tag = `${vp} ${it.key} ${it.url}`;
      const errs = got.errors.map((e) => `${e} · ${tag}${it.pending ? ' (pending, диагностика)' : ''}`);
      const warns = got.warnings.map((e) => `${e} · ${tag}`);
      if (it.pending) warnings.push(...errs, ...warns);
      else (errors.push(...errs), warnings.push(...warns));
      checked++;
      line(
        errs.length ? (it.pending ? 'warn' : 'fail') : warns.length ? 'warn' : 'ok',
        `${tag}${errs.length ? ` — ${got.errors.join('; ')}` : ''}`,
      );
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(
  `\nfirst-screen: проверок ${checked}, ошибок ${errors.length}, предупреждений ${warnings.length}, координаты > 24 px: ${diag.length}`,
);
writeReport(json, { checked, errors, warnings, diag });
process.exit(errors.length ? 1 : 0);

/**
 * Форма показа (80 §80.6, D98 п. 4): кнопка отправки видна в #lead без прокрутки
 * @param {import('playwright').Page} page
 * @returns {Promise<{ error?: string, warn?: string }>}
 */
async function viewingDialog(page) {
  const opened = await page.evaluate(async () => {
    const trigger = document.querySelector('[commandfor="lead"][value="viewing"]');
    if (!trigger) return 'no-trigger';
    /** @type {HTMLElement} */ (trigger).click();
    for (let i = 0; i < 30; i++) {
      if (document.querySelector('dialog#lead[open]')) return 'open';
      await new Promise((r) => setTimeout(r, 50));
    }
    return 'closed';
  });
  // 80 §80.1: без формы viewing на странице «Записаться на показ» — ссылка /zapis-na-prosmotr/, проверять нечего
  if (opened === 'no-trigger')
    return (await page.locator('a[href="/zapis-na-prosmotr/"]').count())
      ? {}
      : { warn: '[dialog] нет ни кнопки [commandfor="lead"][value="viewing"], ни ссылки /zapis-na-prosmotr/' };
  if (opened === 'closed') return { warn: '[dialog] #lead не открылся по команде (convert ещё не сдан?)' };
  await page.waitForTimeout(400); // шаблон формы и шторка
  const r = await page.evaluate(() => {
    const dlg = /** @type {HTMLDialogElement} */ (document.querySelector('dialog#lead[open]'));
    const btn = [...dlg.querySelectorAll('button[type="submit"], form button:not([type])')].at(-1);
    const out = btn ? btn.getBoundingClientRect() : null;
    const res = out ? { top: Math.round(out.top), bottom: Math.round(out.bottom), vh: innerHeight } : null;
    dlg.close();
    return res;
  });
  if (!r) return { warn: '[dialog] в #lead нет кнопки отправки формы viewing (convert ещё не сдан?)' };
  if (r.top < 0 || r.bottom > r.vh) return { error: `[dialog] кнопка формы показа ${r.top}–${r.bottom} вне окна ${r.vh}` };
  return {};
}
