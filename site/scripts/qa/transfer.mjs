#!/usr/bin/env node
// Трафик, DOM после load и JS по слоям (SPEC §6.1, D46, D76, 60 §60.14). usage:
//   node scripts/qa/transfer.mjs <base> [T01 T15 /url … | urls.txt] [--form mobile|desktop|both] [--no-intent] [--json file]
//   · окна: mobile 412 × 823 DPR 1,75 (touch), desktop 1440 × 900; каждый замер — новый контекст (холодный кеш),
//     хранилище — фикстура эталона (`fixture`, §6.1: T29 с 2 лотами), иначе пустое;
//   · старт: JS (внешний по проводу + br инлайн-скриптов L0/L1) до тишины сети — 3 с после load и 0 запросов в полёте;
//     DOM — document.getElementsByTagName('*') в этот момент (содержимое <template> не входит);
//   · трафик до футера: прокрутка 400 px / 100 мс, без видео; шрифты; сторонние хосты; CLS по окнам сессии;
//   · намерение (mobile): сценарии e2e/scenarios.ts эталона — прирост JS и JSON с прогревом острова (warm — часть
//     намерения); нет элемента: эталон pending — пропуск сценария, сдан — ошибка [scenario] «хук не найден»;
//   · заход с `?` (T15q, D46): JS сверх каркаса (инлайн + граф frame.*.js) до тишины сети — намерение `query`;
//   · бюджеты и вердикт — qa/transfer-lib.mjs (T15q — по T15); эталон pending — всё предупреждениями.
// --json: {checked, errors[], warnings[], rows[]}; код 1 — есть ошибки.
import { brotliCompressSync, constants } from 'node:zlib';
import { args, context, launch, line, seed, targets, writeReport } from './cli.mjs';
import { delivered, loadTemplates, zoneDone } from './templates.mjs';
import { clsOf, intentOf, isQuery, judge, kindOf, splitQuery, summarize } from './transfer-lib.mjs';
import { staticImports } from '../budget.mjs';
import { notApplicable, play, prepare, ScenarioSkip, scenariosFor, warmUp } from '../../e2e/scenarios.ts';

const a = args();
const json = a.opt('--json');
const formArg = a.opt('--form', 'both');
const noIntent = a.flag('--no-intent');
const [base, ...rest] = a.rest;
if (!base || !['mobile', 'desktop', 'both'].includes(formArg ?? '')) {
  console.error(
    'usage: node scripts/qa/transfer.mjs <base> [T01 /url … | urls.txt] [--form mobile|desktop|both] [--no-intent] [--json file]',
  );
  process.exit(2);
}
const forms = /** @type {('mobile' | 'desktop')[]} */ (formArg === 'both' ? ['mobile', 'desktop'] : [formArg]);
const WINDOW = { mobile: { w: 412, h: 823, dpr: 1.75 }, desktop: { w: 1440, h: 900, dpr: 1 } };
const origin = new URL(base).origin;
const br = (/** @type {string} */ s) => brotliCompressSync(Buffer.from(s), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

/** Сдвиги макета до первого скрипта страницы. Ввода в замере нет (прокрутка — scrollBy), а hadRecentInput под
 *  CDP-эмуляцией касаний бывает true без ввода — поэтому считаем все сдвиги, как при загрузке */
const SHIFTS = () => {
  /** @type {any} */ (window).__shifts = [];
  new PerformanceObserver((l) => {
    for (const e of /** @type {any[]} */ (l.getEntries()))
      /** @type {any} */ (window).__shifts.push({ value: e.value, time: e.startTime, input: false });
  }).observe({ type: 'layout-shift', buffered: true });
};

/**
 * Страница под CDP: запросы с фазой, ожидание тишины сети; хранилище — фикстура эталона до goto (T29 — cmp-2, fav-2)
 * @param {import('playwright').Browser} browser
 * @param {'mobile' | 'desktop'} form
 * @param {import('./cli.mjs').Target} it
 */
async function open(browser, form, it) {
  const { w, h, dpr } = WINDOW[form];
  const ctx = await context(browser, w, h, { deviceScaleFactor: dpr, isMobile: form === 'mobile', hasTouch: form === 'mobile' });
  await ctx.addInitScript(SHIFTS);
  const page = await ctx.newPage();
  await seed(page, it);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  /** @type {Map<string, import('./transfer-lib.mjs').Req>} */
  const reqs = new Map();
  const inflight = new Set();
  const state = { phase: /** @type {'start' | 'scroll' | 'intent'} */ ('start') };
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!/^https?:/.test(e.request.url)) return;
    inflight.add(e.requestId);
    if (!reqs.has(e.requestId))
      reqs.set(e.requestId, { url: e.request.url, type: e.type ?? 'Other', mime: '', bytes: 0, phase: state.phase });
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId);
    if (r) r.mime = (e.response.mimeType ?? '').split(';')[0];
  });
  /** @type {Map<string, Promise<string>>} — тексты JS (граф каркаса для захода с `?`) */
  const bodies = new Map();
  cdp.on('Network.loadingFinished', (e) => {
    inflight.delete(e.requestId);
    const r = reqs.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
    if (r && kindOf(r) === 'js')
      bodies.set(
        r.url,
        cdp
          .send('Network.getResponseBody', { requestId: e.requestId })
          .then((b) => (b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body))
          .catch(() => ''),
      );
  });
  cdp.on('Network.loadingFailed', (e) => inflight.delete(e.requestId));
  /** 0 запросов в полёте 500 мс подряд (не дольше max) */
  const quiet = async (max = 5000) => {
    const t0 = Date.now();
    let calm = 0;
    while (Date.now() - t0 < max && calm < 500) {
      await page.waitForTimeout(100);
      calm = inflight.size ? 0 : calm + 100;
    }
  };
  return { ctx, page, reqs, state, quiet, bodies };
}

/**
 * Каркас по проводу, КБ: граф статических импортов `frame.*.js` (L2) среди загруженного — без инлайна L0/L1
 * @param {Awaited<ReturnType<typeof open>>} o
 */
async function frameKb(o) {
  const js = [...o.reqs.values()].filter((r) => r.phase === 'start' && kindOf(r) === 'js');
  const byName = new Map(js.map((r) => [new URL(r.url).pathname.split('/').pop(), r]));
  const entry = [...byName.keys()].find((n) => /^frame\.[\w-]+\.js$/.test(n ?? ''));
  if (!entry) return 0;
  const seen = new Set();
  const go = async (/** @type {string} */ n) => {
    const r = byName.get(n);
    if (!r || seen.has(n)) return;
    seen.add(n);
    for (const d of staticImports((await o.bodies.get(r.url)) ?? '')) await go(d);
  };
  await go(entry);
  return [...seen].reduce((s, n) => s + (byName.get(n)?.bytes ?? 0), 0) / 1024;
}

/** До тишины сети после load: 3 с + 0 в полёте (D46: L2 на load + idle) */
async function settle(/** @type {Awaited<ReturnType<typeof open>>} */ o) {
  await o.page.waitForTimeout(3000);
  await o.quiet();
}

const errors = [];
const warnings = [];
const rows = [];
let checked = 0;
const entries = delivered(loadTemplates()); // сдача зон хуков (QA_DELIVERED)
const browser = await launch();
try {
  for (const it of targets(rest)) {
    for (const form of forms) {
      const tag = `${it.key} ${form}`;
      const o = await open(browser, form, it);
      const res = await o.page.goto(base + it.url, { waitUntil: 'load' }).catch((e) => e);
      if (!res || res instanceof Error || res.status() >= 400) {
        (it.pending ? warnings : errors).push(`[transfer] ${tag}: ${res instanceof Error ? res.message.split('\n')[0] : res?.status()}`);
        await o.ctx.close();
        continue;
      }
      await settle(o);
      const { dom, inline } = await o.page.evaluate(() => ({
        dom: document.getElementsByTagName('*').length,
        inline: [...document.querySelectorAll('script:not([src])')]
          .filter((s) => !/json|speculationrules/.test(/** @type {HTMLScriptElement} */ (s).type))
          .map((s) => s.textContent ?? ''),
      }));
      o.state.phase = 'scroll';
      await o.page.evaluate(async () => {
        for (let i = 0; i < 400; i++) {
          const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
          const foot = document.querySelector('footer')?.getBoundingClientRect();
          if (end || (foot && foot.bottom <= innerHeight)) break;
          scrollBy(0, 400);
          await new Promise((r) => setTimeout(r, 100));
        }
      });
      await o.page.waitForTimeout(1000);
      await o.quiet();
      const cls = clsOf(await o.page.evaluate(() => /** @type {any} */ (window).__shifts ?? []));
      const inlineB = inline.reduce((s, x) => s + br(x), 0);
      let sum = summarize([...o.reqs.values()], origin, inlineB);
      const intents = [];
      // заход с `?` (D46): движок по query — намерение, старт — каркас (инлайн + L2)
      if (isQuery(it.t)) {
        const q = splitQuery(sum, inlineB / 1024 + (await frameKb(o)));
        sum = q.sum;
        intents.push(q.intent);
      }
      await o.ctx.close();

      const skipped = [];
      if (form === 'mobile' && !noIntent)
        for (const s of scenariosFor(it.key, it.t)) {
          const p = await open(browser, form, it);
          try {
            await p.page.goto(base + it.url, { waitUntil: 'load' });
            await settle(p);
            // не относится к странице по спецификации (малый остаток T04/T05) — пропуск, а не «хук не найден»
            const na = await notApplicable(p.page, s);
            if (na) {
              skipped.push(`${s.id}: ${na}`);
              continue;
            }
            await prepare(p.page, s);
            await p.quiet();
            p.state.phase = 'intent';
            await warmUp(p.page, s); // прогрев острова — часть намерения: его JS в сумме
            await play(p.page, s);
            await p.page.waitForTimeout(1500);
            await p.quiet();
            intents.push({ id: s.id, ...intentOf([...p.reqs.values()]) });
          } catch (e) {
            // нет хука: pending — пропуск (шаблон не сдан), сдан — ошибка (регресс сдачи не прячется, P0-1)
            if (e instanceof ScenarioSkip && (it.pending || !zoneDone(s.owner, entries))) skipped.push(`${s.id}: ${e.message}`);
            else if (e instanceof ScenarioSkip) errors.push(`[scenario] ${s.id} · ${tag}: хук не найден — ${e.message}`);
            else (it.pending ? warnings : errors).push(`[scenario] ${s.id} · ${tag}: ${String(e).split('\n')[0]}`);
          } finally {
            await p.ctx.close();
          }
        }
      const j = judge({ t: it.t, form, dom, cls, sum, intents });
      const errs = j.errors.map((e) => `${e} · ${tag}${it.pending ? ' (pending, диагностика)' : ''}`);
      if (it.pending) warnings.push(...errs, ...j.warnings.map((e) => `${e} · ${tag}`));
      else (errors.push(...errs), warnings.push(...j.warnings.map((e) => `${e} · ${tag}`)));
      rows.push({ key: it.key, url: it.url, form, dom, cls: +cls.toFixed(4), ...sum, intents, skipped, errors: j.errors });
      checked++;
      const f = (/** @type {number} */ v) => v.toFixed(1);
      line(
        j.errors.length ? (it.pending ? 'warn' : 'fail') : j.warnings.length ? 'warn' : 'ok',
        `${tag.padEnd(24)} DOM ${dom} · JS старт ${f(sum.startJs)} КБ · шрифты ${f(sum.fonts)} · до футера ${f(sum.traffic)} КБ · CLS ${cls.toFixed(3)}` +
          `${intents.length ? ` · намерения ${intents.map((i) => `${i.id} ${f(i.js)}`).join(', ')}` : ''}${skipped.length ? ` · пропущено ${skipped.length}` : ''}` +
          `${j.errors.length ? ` — ${j.errors.join('; ')}` : ''}`,
      );
    }
  }
} finally {
  await browser.close();
}
console.log(`\ntransfer: замеров ${checked}, ошибок ${errors.length}, предупреждений ${warnings.length}`);
writeReport(json, { checked, errors, warnings, rows });
process.exit(errors.length ? 1 : 0);
