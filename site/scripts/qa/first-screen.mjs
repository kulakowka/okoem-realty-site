#!/usr/bin/env node
// Первый экран — инварианты (гейт, SPEC §6.7, D98 п. 4, 20 §20.25 п. 5, 40 [motion-1e]). usage:
//   node scripts/qa/first-screen.mjs <base> [T01 T08:free /url … | urls.txt] [--viewports 360x640,…] [--engine webkit] [--json file]
//   · --engine webkit — WebKit Playwright, телефон как iPhone 15 Pro (ревью r1 mobile P2-11: verify — 320×568); в строках
//     окно с префиксом «webkit», координаты 20 — только Chromium;
//   · окна — 11 вьюпортов 03 §4 (+ 1024×768 для [header-fit], 1280×800 — координаты каталога); prefers-reduced-motion:
//     no-preference (40 §40.4: LH и first-screen — без reduce); замер через 1 с после load, старты анимаций — с начала
//     навигации (recordMotion: animationstart, transitionstart, Element.animate);
//   · инварианты (ошибки): [cta] ◀ целиком в окне или бар с CTA; [h1] верх H1 выше середины; [price] на лоте цена в 1Э
//     или в баре; [lcp] LCP-узел в 1Э; [dz] Dz по D89 п. 7 на /zhk/**; [motion-1e] 0 анимаций, 0 .reveal-on и /video/;
//     [bar-fit] 320/360/390/412; [header-fit] 1024 и 1280, номер в шапке 1280 и 1440; [dialog] кнопка формы показа
//     видна в #lead на 360×640 и 375×553 (пока convert не сдан, «#lead не открылся» и «нет кнопки» — предупреждения,
//     после сдачи — ошибки; ревью qa r2 P2-5; форма показа на самой странице — проверять нечего); [overflow];
//     [page-length] на 360×640 — длина T01, T03, T08, T08t после прокрутки до конца (D131: 15 500 · 16 500 · 11 000),
//     замер — предупреждением; храповик с величиной: запись known.json с `max` глушит, пока длина
//     ≤ max + 2 % (ревью qa r3 P2-3);
//   · --length url,… — только [page-length] на 360×640 (verify: все ЖК и самые длинные лоты, ревью qa r3 P2-2);
//   · [header-fit] с text-spacing 1.4.12 на 1024–1600 по странице на шаблон (без --viewports; просьба core r2 design):
//     у прогона чужой зоны (QA_ZONE) — предупреждение (шапка — core), иначе ошибка;
//   · эталон pending — всё предупреждениями (диагностика); координаты 20 — first-screen.coords.json, > 24 px — diag.
// --json: {checked, errors[], warnings[], diag[]} для verify; код 1 — есть ошибки.
import { readFileSync } from 'node:fs';
import { args, context, delivered, engineOf, launch, line, seed, targets, VIEWPORTS_1E, writeReport } from './cli.mjs';
import { match } from '../../src/lib/routes.ts';
import {
  BAR_FIT_WIDTHS,
  coordsDiag,
  dialogVerdict,
  DIALOG_VIEWPORTS,
  HEADER_FIT_WIDTHS,
  judge,
  judgeBar,
  judgeHeader,
  judgeLength,
  lengthGrowth,
  LENGTH_VIEWPORT,
  PHONE_WIDTHS,
  probe,
  recordMotion,
} from './first-screen-lib.mjs';
import { keyOf, loadKnown } from './known.mjs';
import { loadTemplates, pendingAt, zoneDone } from './templates.mjs';

const a = args();
const json = a.opt('--json');
const vpArg = a.opt('--viewports');
const lengthArg = a.opt('--length');
const engine = engineOf(a.opt('--engine'));
/** Подпись окна в строках: WebKit — с префиксом (те же ключи эталонов и окна в обоих движках) */
const vpTag = (/** @type {string} */ vp) => (engine === 'webkit' ? `webkit ${vp}` : vp);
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
/** WCAG 1.4.12: переопределение интервалов (букмарклет W3C) — шапка не должна вылезать */
const TEXT_SPACING =
  '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}';
const TEXT_SPACING_WIDTHS = [1024, 1280, 1440, 1600];
const entries = delivered(loadTemplates());
const items = rest.length || !lengthArg ? targets(rest) : [];
/** convert сдан (QA_DELIVERED): форма показа в #lead — уже не заглушка каркаса, её отсутствие — ошибка [dialog] */
const convertDone = zoneDone('convert', entries);
/** Храповик [page-length]: записи known.json «layout» с max */
const knownLayout = loadKnown().layout ?? {};
const keySet = new Set(items.map((x) => x.url));
/** Только длина: URL вне эталонов прогона (pending — по шаблону страницы) */
const lengthOnly = [...new Set((lengthArg ?? '').split(','))]
  .filter((u) => u && !keySet.has(u))
  .map((url) => {
    // ключ храповика не зависит от зоны прогона и от того, какой лот оказался длиннейшим: эталон — его ключ, лот вне
    // эталонов — «T08 длиннейший в {ЖК}» (URL — в предупреждении с замером), прочее — URL
    const e = entries.find((x) => x.url === url);
    const t = e?.t ?? match(url)?.route.t ?? null;
    const zk = /^\/zhk\/([^/]+)\//.exec(url)?.[1];
    const lot = !e && !!t && /^T08t?$/.test(t) && !!zk;
    return {
      key: e?.key ?? (lot ? `${t} длиннейший в ${zk}` : url),
      url,
      lot,
      t,
      pending: e ? !!e.pending : pendingAt(entries, url),
    };
  });

const errors = [];
const warnings = [];
const diag = [];
let checked = 0;
const browser = await launch(engine);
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
          `[first-screen] ${vpTag(vp)} ${it.key}: ${res instanceof Error ? res.message.split('\n')[0] : res?.status()}`,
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
        const d = dialogVerdict(await viewingDialog(page), { convert: convertDone });
        got.errors.push(...d.errors);
        got.warnings.push(...d.warnings);
      }
      // длина — последней: прокрутка до конца меняет состояние страницы (бар, reveal)
      if (w === LENGTH_VIEWPORT[0] && h === LENGTH_VIEWPORT[1]) {
        const docH = await fullLength(page);
        const l = judgeLength({ ...m, docH }, t);
        got.errors.push(...l.errors);
        got.warnings.push(...l.warnings);
        got.errors.push(
          ...lengthGrowth(
            l.errors.map((e) => `${e} · ${vp} ${it.key} ${it.url}`),
            docH,
            knownLayout,
            keyOf,
          ).map((e) => e.split(' · ')[0]),
        );
      }
      const coordVp = t && CATALOG_D.has(t) && w >= 1024 ? '1280x800' : vp;
      if (vp === coordVp && engine === 'chromium') for (const s of coordsDiag(m, COORDS[t ?? '']?.[vp])) diag.push(`${it.key} ${vp} ${s}`);

      const tag = `${vpTag(vp)} ${it.key} ${it.url}`;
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
  // [header-fit] с text-spacing WCAG 1.4.12 (просьба core r2 design): шапка на 1024–1600 не вылезает и при межстрочном 1,5,
  // трекинге .12em и межсловном .16em — по странице на шаблон; стиль инлайном — контекст с bypassCSP (CSP режет его).
  // Шапка — каркас core: у прогона чужой зоны (QA_ZONE) — предупреждение, у core и в полном прогоне — ошибка
  if (!vpArg) {
    const soft = !!process.env.QA_ZONE && process.env.QA_ZONE !== 'core';
    const seen = new Set();
    const pick = items.filter((it) => !it.pending && !seen.has(it.t) && seen.add(it.t));
    for (const w of TEXT_SPACING_WIDTHS) {
      const ctx = await context(browser, w, 900, { reducedMotion: 'no-preference', bypassCSP: true });
      for (const it of pick) {
        const page = await ctx.newPage();
        await seed(page, it);
        const res = await page.goto(base + it.url, { waitUntil: 'load' }).catch((e) => e);
        if (!res || res instanceof Error || res.status() >= 400) {
          await page.close();
          continue;
        }
        await page.addStyleTag({ content: TEXT_SPACING });
        await page.waitForTimeout(600); // ступени шапки по ResizeObserver
        const m = await page.evaluate(probe, { lcpSel: null, waitLcp: 0 });
        const errs = judgeHeader(m, { fit: true, phone: false }).map((e) => `${e} (1.4.12 text-spacing) · ${w}x900 ${it.key} ${it.url}`);
        if (soft) warnings.push(...errs.map((e) => `${e} — каркас core, правка у core`));
        else errors.push(...errs);
        checked++;
        line(errs.length ? (soft ? 'warn' : 'fail') : 'ok', `${w}x900 ${it.key} text-spacing${errs.length ? ` — ${errs.length}` : ''}`);
        await page.close();
      }
      await ctx.close();
    }
  }
  // только длина (360×640): прочие инварианты на неэталонных страницах не судим
  if (lengthOnly.length) {
    const [w, h] = LENGTH_VIEWPORT;
    const vp = `${w}x${h}`;
    const ctx = await context(browser, w, h, { reducedMotion: 'no-preference' });
    for (const it of lengthOnly) {
      const page = await ctx.newPage();
      const res = await page.goto(base + it.url, { waitUntil: 'load' }).catch((e) => e);
      if (!res || res instanceof Error || res.status() >= 400) {
        (it.pending ? warnings : errors).push(
          `[page-length] ${vp} ${it.url}: ${res instanceof Error ? res.message.split('\n')[0] : res?.status()}`,
        );
        await page.close();
        continue;
      }
      await page.waitForTimeout(1000);
      const docH = await fullLength(page);
      const tag = it.lot ? `${vp} ${it.key}` : `${vp} ${it.key} ${it.url}`;
      const l = judgeLength(/** @type {any} */ ({ vw: w, docH }), it.t);
      const errs = [...l.errors.map((e) => `${e} · ${tag}`)];
      errs.push(...lengthGrowth(errs, docH, knownLayout, keyOf));
      const warns = l.warnings.map((e) => `${e} · ${tag}${it.lot ? ` ${it.url}` : ''}`);
      if (it.pending) warnings.push(...errs.map((e) => `${e} (pending, диагностика)`), ...warns);
      else (errors.push(...errs), warnings.push(...warns));
      checked++;
      line(errs.length ? (it.pending ? 'warn' : 'fail') : 'ok', `${tag}${it.lot ? ` ${it.url}` : ''} — длина ${docH}`);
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
 * [page-length] (D131): высота документа с футером **после прокрутки до конца** — блоки `content-visibility: auto`
 * (`contain-intrinsic-size: auto 800px`) до отрисовки стоят заглушкой, после — запоминают реальную высоту. Шаг 600 px
 * с паузой (кадр отрисовки), конец — пересчитанный scrollHeight (растёт по ходу); затем наверх
 * @param {import('playwright').Page} page
 */
async function fullLength(page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    const H = () => document.documentElement.scrollHeight;
    for (let y = 0, i = 0; y < H() && i < 200; y += 600, i++) {
      scrollTo({ top: y, behavior: 'instant' });
      await frame();
    }
    scrollTo({ top: H(), behavior: 'instant' });
    await frame();
    await frame();
    const h = H();
    scrollTo({ top: 0, behavior: 'instant' });
    return h;
  });
}

/**
 * Форма показа (80 §80.6, D98 п. 4): замер кнопки отправки в #lead; вердикт — dialogVerdict()
 * @param {import('playwright').Page} page
 * @returns {Promise<import('./first-screen-lib.mjs').DialogProbe>}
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
  if (opened === 'no-trigger')
    return {
      opened,
      link: (await page.locator('a[href="/zapis-na-prosmotr/"]').count()) > 0,
      // форма показа прямо на странице (вне <dialog>): /zapis-na-prosmotr/ — ◇ и ссылка на себя там не нужны
      inPage: await page.evaluate(() =>
        [...document.querySelectorAll('main form [name="lead"][value^="viewing"]')].some((i) => !i.closest('dialog')),
      ),
    };
  if (opened === 'closed') return { opened };
  await page.waitForTimeout(400); // шаблон формы и шторка
  const btn = await page.evaluate(() => {
    const dlg = /** @type {HTMLDialogElement} */ (document.querySelector('dialog#lead[open]'));
    const b = [...dlg.querySelectorAll('button[type="submit"], form button:not([type])')].at(-1);
    const out = b ? b.getBoundingClientRect() : null;
    const res = out ? { top: Math.round(out.top), bottom: Math.round(out.bottom), vh: innerHeight } : null;
    dlg.close();
    return res;
  });
  return { opened, btn };
}
