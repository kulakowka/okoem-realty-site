#!/usr/bin/env node
// INP ≤ 100 мс и LoAF ≤ 50 мс (SPEC §6.1, D98 п. 5, 60 §60.16). usage:
//   node scripts/qa/inp.mjs <base> [filter-open chip-2k … scroll:T01 …] [--runs 3] [--url /path/] [--json file]
//   · Chrome stable 412 × 823 touch DPR 1,75, CPU × 4 (CDP); замер — Event Timing и LoAF (qa/inp-lib.mjs observers);
//     web-vitals attribution (addInitScript, bypassCSP — только здесь) — отдельным прогоном у провалившегося сценария:
//     его наблюдатели под CPU × 4 сами удлиняют кадр взаимодействия (тривиальный клик 56 → 128 мс);
//   · сценарии с полем inp в e2e/scenarios.ts: filter-open, chip-2k, show-n, more-24 (T15), chess-cell (T09k — ТЗ К4,
//     самая тяжёлая), calc-slider (T18), plan-open (T08); pre и warm (прогрев острова) — без замера; окно — от act()
//     до +1 с, ответ UI (ready) — после окна; действие — касанием по координатам после паузы в кадр (setTapInput:
//     проверки Playwright не в кадре взаимодействия, интеграция r1);
//   · scroll:T01, scroll:T03:tz, scroll:T15 — LoAF на прокрутке до футера (400 px / 100 мс);
//   · медиана × runs; нет страницы или элемента: эталон pending — пропуск (шаблон не сдан), сдан — ошибка [scenario];
//     эталон pending — предупреждения;
//   · --url — мерить сценарии на другом URL (зона проверяет свою страницу до записи в templates.json);
//   · touch-cls[:#hash] — диагностика (предупреждения): заход с состоянием в hash (умолчание #prog=market&down=50&term=10),
//     сеть 1,6 Мбит/с RTT 600, касание ползунка калькулятора T18 до прихода острова; CLS без hadRecentInput за 3 с после
//     касания > 0,01 — предупреждение (ревью buy r2 perf: 0,198–0,216, остров приходит через 710–826 мс);
//   · один замерный Chrome на машину — qa/lock.mjs (как LH).
// --json: {errors[], warnings[], rows[]}; код 1 — есть ошибки.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { args, context, launch, line, seed, targets, writeReport } from './cli.mjs';
import { judge, observers, RUNS, windowInp, windowLoaf } from './inp-lib.mjs';
import { acquireLock, releaseLock } from './lock.mjs';
import { delivered, loadTemplates, zoneDone } from './templates.mjs';
import { prepare, SCENARIOS, ScenarioSkip, setTapInput, warmUp } from '../../e2e/scenarios.ts';

const require = createRequire(import.meta.url);
// IIFE рядом с CJS-сборкой (путь dist/ закрыт полем exports пакета); init-скрипт Playwright исполняется в своей
// области видимости — `var webVitals` выносим в window явно
const WEB_VITALS = `${readFileSync(join(dirname(require.resolve('web-vitals/attribution')), 'web-vitals.attribution.iife.js'), 'utf8')}
;window.webVitals = webVitals;`;
const SCROLL = ['T01', 'T03:tz', 'T15']; // D98 п. 5

const a = args();
const json = a.opt('--json');
const runs = Math.max(1, Number(a.opt('--runs', String(RUNS))) || RUNS);
const urlArg = a.opt('--url');
const [base, ...rest] = a.rest;
if (!base) {
  console.error('usage: node scripts/qa/inp.mjs <base> [scenario … scroll:T01 …] [--runs 3] [--url /path/] [--json file]');
  process.exit(2);
}
const wanted = rest.length ? rest : [...SCENARIOS.filter((s) => s.inp).map((s) => s.id), ...SCROLL.map((k) => `scroll:${k}`), 'touch-cls'];
/** Касание при медленной сети (диагностика CLS на взаимодействии): эталон и hash захода */
const TOUCH = { key: 'T18:semeynaya-ipoteka', hash: '#prog=market&down=50&term=10', slider: 'mortgage-calc input[type="range"]' };
/** Задания: сценарий × эталон или прокрутка эталона */
const jobs = wanted.map((w) => {
  if (w.startsWith('touch-cls')) {
    const [it] = targets([urlArg ?? TOUCH.key]);
    return { id: w, it, s: null, touch: w.includes(':') ? w.slice(w.indexOf(':') + 1) : TOUCH.hash };
  }
  if (w.startsWith('scroll:')) {
    const [it] = urlArg ? targets([urlArg]) : targets([w.slice(7)]);
    return { id: w, it, s: null };
  }
  const s = SCENARIOS.find((x) => x.id === w);
  if (!s) throw new Error(`inp: нет сценария «${w}»`);
  if (!s.inp && !urlArg) throw new Error(`inp: у сценария «${w}» нет эталона INP (поле inp)`);
  const [it] = targets([urlArg ?? /** @type {string} */ (s.inp)]);
  return { id: w, it, s };
});

/**
 * Один прогон: свежий контекст, CPU × 4, наблюдатели; окно — сценарий или прокрутка до футера
 * @param {import('playwright').Browser} browser
 * @param {(typeof jobs)[number]} job
 * @param {boolean} [vitals] — подключить web-vitals attribution (подпись худшего взаимодействия)
 */
async function once(browser, { it, s }, vitals = false) {
  const ctx = await context(browser, 412, 823, { deviceScaleFactor: 1.75, bypassCSP: vitals });
  if (vitals) await ctx.addInitScript({ content: WEB_VITALS });
  await ctx.addInitScript(observers);
  const page = await ctx.newPage();
  await seed(page, it); // фикстура эталона (T29)
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const res = await page.goto(base + it.url, { waitUntil: 'load' });
    if (!res || res.status() >= 400) throw new ScenarioSkip(`${it.url} → ${res?.status()}`);
    await page.waitForTimeout(3000); // L2 и острова по idle (D46)
    if (s) await prepare(page, s);
    if (s) await warmUp(page, s); // остров определён: меряем его ответ, а не нативный контрол (ревью buy r1 perf)
    await page.waitForTimeout(300);
    const t0 = await page.evaluate(() => performance.now());
    /** @type {import('../../e2e/scenarios.ts').Ready | null} */
    let ready = null;
    // действие замера — касанием по координатам после паузы в кадр (задачи CDP — вне кадра взаимодействия)
    if (s) {
      setTapInput(true);
      try {
        ready = await s.act(page);
      } finally {
        setTapInput(false);
      }
    } else
      await page.evaluate(async () => {
        for (let i = 0; i < 400 && scrollY + innerHeight < document.documentElement.scrollHeight - 2; i++) {
          scrollBy(0, 400);
          await new Promise((r) => setTimeout(r, 100));
        }
      });
    await page.waitForTimeout(1000); // окно замера — без опросов страницы
    // web-vitals отдаёт INP в idle: под нагрузкой — позже окна; ждём после замера
    if (vitals) await page.waitForFunction(() => /** @type {any} */ (window).__inp, null, { timeout: 5000, polling: 200 }).catch(() => {});
    const w = await page.evaluate(() => ({
      ev: /** @type {any} */ (window).__ev,
      loaf: /** @type {any} */ (window).__loaf,
      inp: /** @type {any} */ (window).__inp,
    }));
    if (ready) await ready(); // ответ UI проверяем после окна: сценарий не сработал — ошибка прогона
    return { inp: s ? windowInp(w.ev, t0) : null, loaf: windowLoaf(w.loaf, t0, s ? w.ev : undefined), worst: w.inp ?? null };
  } finally {
    await ctx.close();
  }
}

/**
 * CLS на взаимодействии (ревью buy r2 perf): RTT 600 и 1,6 Мбит/с, CPU × 4; ползунок в окне — касание сразу, до острова;
 * сдвиги без hadRecentInput в 3 с после касания (остров перерисовывает калькулятор) — сумма
 * @param {import('playwright').Browser} browser
 * @param {{ it: { url: string }, touch: string }} job
 */
async function touchCls(browser, { it, touch }) {
  const ctx = await context(browser, 412, 823, { deviceScaleFactor: 1.75 });
  await ctx.addInitScript(() => {
    const w = /** @type {any} */ (window);
    w.__ls = [];
    new PerformanceObserver((l) => {
      for (const e of /** @type {any[]} */ (l.getEntries())) if (!e.hadRecentInput) w.__ls.push({ t: e.startTime, v: e.value });
    }).observe({ type: 'layout-shift', buffered: true });
  });
  const page = await ctx.newPage();
  try {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: (1.6e6 / 8) | 0,
      uploadThroughput: (750e3 / 8) | 0,
    });
    const res = await page.goto(base + it.url + touch, { waitUntil: 'commit' });
    if (!res || res.status() >= 400) throw new ScenarioSkip(`${it.url} → ${res?.status()}`);
    const slider = page.locator(TOUCH.slider).first();
    await slider.waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {
      throw new ScenarioSkip(`нет видимого ${TOUCH.slider}`);
    });
    await slider.scrollIntoViewIfNeeded();
    const t0 = await page.evaluate(() => performance.now());
    await slider.tap();
    await page.waitForTimeout(3000);
    const ls = /** @type {{ t: number, v: number }[]} */ (await page.evaluate(() => /** @type {any} */ (window).__ls));
    return ls.filter((x) => x.t >= t0 && x.t <= t0 + 3000).reduce((a, x) => a + x.v, 0);
  } finally {
    await ctx.close();
  }
}

const errors = [];
const warnings = [];
const rows = [];
const entries = delivered(loadTemplates()); // сдача зон хуков (QA_DELIVERED)
await acquireLock();
const browser = await launch();
try {
  for (const job of jobs) {
    const tag = `${job.id} · ${job.it.key} ${job.it.url}`;
    if ('touch' in job && job.touch) {
      // диагностика: только предупреждения (порог CLS 0,01 — §6.1; замер шумит от сети и нагрузки)
      const cls = await touchCls(browser, /** @type {any} */ (job)).catch((e) =>
        e instanceof ScenarioSkip ? e.message : String(e).split('\n')[0],
      );
      if (typeof cls === 'number') {
        if (cls > 0.01)
          warnings.push(`[inp] ${tag}${job.touch}: CLS на касании ${cls.toFixed(3)} > 0,01 (RTT 600, без hadRecentInput за 3 с)`);
        rows.push({ id: job.id, key: job.it.key, url: job.it.url, cls });
        line(cls > 0.01 ? 'warn' : 'ok', `${tag}${job.touch} — CLS на касании ${cls.toFixed(3)}`);
      } else {
        rows.push({ id: job.id, key: job.it.key, url: job.it.url, skip: cls });
        line('warn', `${tag} — пропуск: ${cls}`);
      }
      continue;
    }
    const done = [];
    let skip = '';
    let fault = '';
    for (let i = 0; i < runs && !skip && !fault; i++)
      try {
        done.push(await once(browser, job));
      } catch (e) {
        if (e instanceof ScenarioSkip) skip = e.message;
        else fault = String(e).split('\n')[0];
      }
    // сбой прогона — ошибка с причиной (в r2 строка была «△ … ошибка: ошибка», а verify считал её «пропуском: шаблон не сдан»)
    if (fault) {
      (job.it.pending ? warnings : errors).push(`[inp] ${tag}: ${fault}`);
      rows.push({ id: job.id, key: job.it.key, url: job.it.url, error: fault });
      line(job.it.pending ? 'warn' : 'fail', `${tag} — ошибка: ${fault}`);
      continue;
    }
    if (skip) {
      // нет страницы или хука у сданного эталона — ошибка, а не тихий пропуск (ревью qa r1 P0-1)
      const waits = job.it.pending || (!!job.s && !zoneDone(job.s.owner, entries));
      if (!waits) errors.push(`[scenario] ${tag}: хук не найден — ${skip}`);
      rows.push({ id: job.id, key: job.it.key, url: job.it.url, skip });
      line(waits ? 'warn' : 'fail', `${tag} — ${waits ? 'пропуск' : 'ошибка'}: ${skip}`);
      continue;
    }
    const j = judge(job.id, done, { inp: !!job.s });
    const errs = j.errors.map((e) => `${e} · ${job.it.key}${job.it.pending ? ' (pending, диагностика)' : ''}`);
    (job.it.pending ? warnings : errors).push(...errs);
    const worst = j.errors.length && job.s ? (await once(browser, job, true).catch(() => null))?.worst : undefined;
    rows.push({ id: job.id, key: job.it.key, url: job.it.url, inp: j.inp, loaf: j.loaf, runs: done, worst, errors: j.errors });
    line(
      j.errors.length ? (job.it.pending ? 'warn' : 'fail') : 'ok',
      `${tag} — INP ${j.inp === null ? '—' : `${Math.round(j.inp)} мс`} · LoAF ${Math.round(j.loaf ?? 0)} мс${worst?.target ? ` · ${worst.type} ${worst.target} [${worst.phases.join('/')}]` : ''}` +
        `${j.errors.length ? ` — ${j.errors.join('; ')}` : ''}`,
    );
  }
} finally {
  await browser.close();
  releaseLock();
}
console.log(`\ninp: сценариев ${rows.length}, ошибок ${errors.length}, предупреждений ${warnings.length}`);
writeReport(json, { errors, warnings, rows });
process.exit(errors.length ? 1 : 0);
