#!/usr/bin/env node
// CLS загрузки под DevTools-троттлингом (ревью r1 perf-a11y P1-2, просьба core 02.12): 1,6 Мбит/с, RTT 150, CPU × 4,
// холодный кеш (контекст на страницу) — шрифты приходят после FCP, подмена фолбэка двигает строки; LH (simulate) это
// не видит. Окна сессии — clsOf (transfer-lib), все сдвиги от старта до load + fonts.ready + 1,5 с: ввода гейт не шлёт,
// а Chromium с эмуляцией телефона (isMobile, hasTouch) метит сдвиги загрузки hadRecentInput — фильтр по нему дал бы 0
// там, где без эмуляции 0,115 (`/kvartiry/2-komnatnye/` 412 на rc-1).
// usage: node scripts/qa/cls-load.mjs <base> [T01 /url … | urls.txt] [--sizes 412x823,1440x900] [--json file]
//   ✗ [cls-load] CLS > 0,1 («good» Web Vitals); △ > 0,01 (§6.1, CLS_MAX); без аргументов — сданные эталоны.
//   Один замерный Chrome на машину — lock LH/INP (qa/lock.mjs).
import { args, context, launch, line, targets, writeReport } from './cli.mjs';
import { acquireLock, releaseLock } from './lock.mjs';
import { CLS_MAX, clsOf } from './transfer-lib.mjs';

/** «good» Web Vitals — ошибка выше; предупреждение — выше CLS_MAX §6.1 */
export const CLS_LOAD_MAX = 0.1;
/** DevTools «Fast 3G»-подобный профиль ревью: 1,6 Мбит/с вниз, 750 Кбит/с вверх, RTT 150 мс, CPU × 4 */
export const THROTTLE = { latency: 150, down: 1.6e6, up: 750e3, cpu: 4 };
/** Ожидание после load и fonts.ready: поздние сдвиги (L2 кадр, подмена второго начертания) */
export const SETTLE_MS = 1500;

/**
 * Вердикт по CLS загрузки страницы
 * @param {number} cls
 * @param {string} tag
 * @param {string} [nodes] узлы самого большого сдвига
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function judgeLoad(cls, tag, nodes = '') {
  const v = cls.toFixed(3).replace('.', ',');
  const why = `(1,6 Мбит/с, RTT 150, CPU × 4${nodes ? `; сдвиг: ${nodes}` : ''})`;
  if (cls > CLS_LOAD_MAX) return { errors: [`[cls-load] ${tag}: CLS загрузки ${v} > 0,1 ${why}`], warnings: [] };
  if (cls > CLS_MAX) return { errors: [], warnings: [`[cls-load] ${tag}: CLS загрузки ${v} > 0,01 ${why}`] };
  return { errors: [], warnings: [] };
}

/**
 * Одна страница в своём контексте (холодный кеш) под троттлингом → сдвиги
 * @param {import('playwright').Browser} browser
 * @param {string} url
 * @param {[number, number]} size
 */
async function measure(browser, url, [w, h]) {
  const ctx = await context(browser, w, h, w < 768 ? { deviceScaleFactor: 1.75 } : {});
  await ctx.addInitScript(() => {
    const win = /** @type {any} */ (window);
    win.__shifts = [];
    new PerformanceObserver((l) => {
      for (const e of /** @type {any[]} */ (l.getEntries())) {
        const nodes = (e.sources ?? [])
          .slice(0, 2)
          .map((/** @type {any} */ s) => {
            const n = s.node;
            if (!n) return '?';
            if (n.nodeType === 3) return `«${(n.textContent ?? '').trim().slice(0, 20)}»`;
            const c = typeof n.className === 'string' ? n.className.trim().split(/\s+/)[0] : '';
            return `${n.nodeName.toLowerCase()}${c ? `.${c}` : ''}`;
          })
          .join(', ');
        win.__shifts.push({ time: e.startTime, value: e.value, input: false, nodes });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE.cpu });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: THROTTLE.latency,
      downloadThroughput: (THROTTLE.down / 8) | 0,
      uploadThroughput: (THROTTLE.up / 8) | 0,
    });
    const res = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
    if (!res || res.status() >= 400) return { status: res?.status() ?? 0, shifts: [] };
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(SETTLE_MS);
    const shifts = /** @type {{ time: number, value: number, input: boolean, nodes: string }[]} */ (
      await page.evaluate(() => /** @type {any} */ (window).__shifts)
    );
    return { status: res.status(), shifts };
  } finally {
    await ctx.close().catch(() => {});
  }
}

if (import.meta.main) {
  const a = args();
  const json = a.opt('--json');
  const sizes = /** @type {[number, number][]} */ (
    a
      .opt('--sizes', '412x823,1440x900')
      .split(',')
      .map((s) => s.split('x').map(Number))
  );
  const [base, ...rest] = a.rest;
  if (!base) {
    console.error('usage: node scripts/qa/cls-load.mjs <base> [T01 /url … | urls.txt] [--sizes WxH,…] [--json file]');
    process.exit(2);
  }
  const items = targets(rest);
  const errors = [];
  const warnings = [];
  const rows = [];
  await acquireLock();
  const browser = await launch();
  let checked = 0;
  try {
    for (const size of sizes)
      for (const it of items) {
        const tag = `${size[0]}x${size[1]} ${it.key}${it.key === it.url ? '' : ` ${it.url}`}`;
        let r;
        for (let n = 1; n <= 2 && !r; n++)
          r = await measure(browser, `${base}${it.url}`, size).catch((e) => {
            if (n === 2) (it.pending ? warnings : errors).push(`[page] ${tag}: сбой × 2 — ${String(e).split('\n')[0]}`);
            return undefined;
          });
        if (!r) continue;
        if (r.status >= 400 || !r.status) {
          if (!it.pending) errors.push(`[page] ${tag}: ${r.status}`);
          continue;
        }
        checked++;
        const cls = clsOf(r.shifts);
        const top = r.shifts.reduce((m, s) => (s.value > (m?.value ?? 0) ? s : m), /** @type {any} */ (null));
        const j = judgeLoad(cls, tag, top?.nodes);
        // шаблон не сдан — диагностика
        (it.pending ? warnings : errors).push(...j.errors);
        warnings.push(...j.warnings);
        rows.push({ key: it.key, url: it.url, size: `${size[0]}x${size[1]}`, cls: +cls.toFixed(4) });
        line(j.errors.length ? (it.pending ? 'warn' : 'fail') : j.warnings.length ? 'warn' : 'ok', `${tag} — CLS ${cls.toFixed(3)}`);
      }
  } finally {
    await browser.close();
    releaseLock();
  }
  const max = rows.reduce((m, r) => Math.max(m, r.cls), 0);
  line(
    errors.length ? 'fail' : 'ok',
    `cls-load: страниц × окон ${checked}, max CLS ${max.toFixed(3)}, > 0,01 — ${rows.filter((r) => r.cls > CLS_MAX).length}, ошибок ${errors.length}`,
  );
  writeReport(json, { checked, errors, warnings, rows });
  process.exit(errors.length ? 1 : 0);
}
