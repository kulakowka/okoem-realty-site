#!/usr/bin/env node
// Lighthouse 13.6 по эталонам templates.json или списку URL (60 §60.16; порт qa/lh.mjs «Сажени» 🔧). Только через h2.mjs.
// usage: node scripts/qa/lh.mjs <base> <outdir> [--form mobile|desktop|both] [--runs N] [--cats seo,…] [T01 T03:tz /url …]
//   · аргумент — ключ эталона (T08, T27:kontakty, all) или URL; у эталона сверяется [lcp-element] (п. 10);
//   · `fixture` эталона — localStorage из e2e/fixture-data.ts до замера (qa/lh-fixture.mjs, холодный кеш);
//   · один Chrome за раз — lock ${TMPDIR}/okoem-lh.lock (LH_LOCK), мёртвый PID снимается; перед серией — прогрев;
//   · --runs N: медиана по Performance, при равенстве — по LCP (п. 4); в строке — runs n/N (часть прогонов упала);
//     сбойный прогон (runtimeError, LCP не измерен, Performance 0 — lh-summary runFault) повторяется до 2 раз с причиной
//     в логе и в медиану не идёт (ревью core r1 perf: 1 сбой из 29 давал ложный ✗ при × 1); причины — `faults` строки
//     summary.jsonl: verify показывает их и в полном прогоне валит повтор (ревью qa r2 P2-16);
//   · порог (п. 5–7): категории ≥ 0,995 (404 — без SEO), CLS ≤ 0,01, критические байты mobile ≤ 130 / desktop ≤ 300 КБ,
//     LCP-узел = templates.json.lcp, пустые errors-in-console и inspector-issues;
//   · вывод (п. 11): <outdir>/<form>/<key>.json (медианный прогон) + строка в <outdir>/summary.jsonl. Провал — код 1;
//     сбой Lighthouse на эталоне (PROTOCOL_TIMEOUT, падение Chrome) — строка с ошибкой «[lh] сбой …», серия идёт дальше
//     (Chrome перезапускается), код 3: verify сверяет строки с набором «эталон × форма» (ревью qa r1 P0-3);
//   · исключение прогона и отказ CDP вне await (strayTrap; интеграция r2: Target.setAutoAttach timed out ронял скрипт) —
//     сбой в `faults` с перезапуском Chrome и повтором, как runFault (до 2 на эталон × форму).
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { FIXTURES, isFixture } from '../../e2e/fixture-data.ts';
import { seedStorage } from './lh-fixture.mjs';
import { CATS, median, runFault, strayTrap, summarize, verdict } from './lh-summary.mjs';
import { acquireLock, releaseLock } from './lock.mjs';
import { loadTemplates, selectTemplates } from './templates.mjs';

const require = createRequire(import.meta.url);
const chromeLauncher = await import(require.resolve('chrome-launcher'));
const lighthouse = (await import(require.resolve('lighthouse'))).default;
const desktopConfig = (await import(require.resolve('lighthouse/core/config/desktop-config.js'))).default;

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i < 0 ? def : argv.splice(i, 2)[1];
};
const runs = Math.max(1, Number(opt('--runs', '1')) || 1);
const formArg = opt('--form', 'both');
const cats = opt('--cats', CATS.join(',')).split(',');
const [base, out = 'dist-report/lh/open', ...rest] = argv;
if (!base || !['mobile', 'desktop', 'both'].includes(formArg)) {
  console.error('usage: node scripts/qa/lh.mjs <base> <outdir> [--form mobile|desktop|both] [--runs N] [--cats …] [T01 /url …]');
  process.exit(2);
}
const forms = formArg === 'both' ? ['mobile', 'desktop'] : [formArg];
const all = loadTemplates();
/** Пункты прогона: {key, url, lcp?, pending?} */
const items = (rest.length ? rest : ['/']).flatMap((a) => {
  if (!a.startsWith('/')) return selectTemplates(all, [a]);
  const e = all.find((x) => x.url === a);
  return [e ?? { key: a.replace(/\//g, '_') || '_', url: a }];
});

// один Chrome за раз (п. 3) — qa/lock.mjs
await acquireLock();
mkdirSync(out, { recursive: true });
const FLAGS = ['--headless=new', '--no-sandbox', '--ignore-certificate-errors'];
const stray = strayTrap(); // до первого Lighthouse: отказ в обработчике CDP не роняет серию
let chrome = await chromeLauncher.launch({ chromeFlags: FLAGS });
let failed = 0;
let crashed = 0;
/** Строка summary.jsonl без отчёта: сбой Lighthouse — ошибка эталона, а не пропуск */
const crashRow = (
  /** @type {{ key: string, url: string, pending?: boolean }} */ it,
  /** @type {string} */ form,
  /** @type {string} */ why,
  /** @type {string[]} */ faults,
) => ({
  key: it.key,
  url: it.url,
  form,
  pending: !!it.pending,
  scores: {},
  crash: why,
  errors: [`[lh] сбой Lighthouse: ${why}`],
  runs: [],
  faults,
});
try {
  // прогрев: первый запуск Chrome и кеш br на сервере (сбой прогрева — не повод не мерить)
  await lighthouse(base + items[0].url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] }).catch(
    (e) => console.log(`△ прогрев: ${String(e?.message ?? e).split('\n')[0]}`),
  );
  for (const it of items)
    for (const form of forms) {
      const its = it.url === '/404.html' ? cats.filter((k) => k !== 'seo') : cats;
      const done = [];
      // fixture (T29 /sravnenie/ — cmp-2): хранилище до замера, сброс хранилища LH выключен (qa/lh-fixture.mjs)
      const fx = it.fixture && isFixture(it.fixture) ? FIXTURES[it.fixture].local : null;
      let why = '';
      let retries = 0;
      /** @type {string[]} */
      const faults = []; // сбойные прогоны (runFault, исключения) — в строку summary.jsonl
      for (let i = 0; i < runs; i++)
        try {
          stray.take(); // отказ между прогонами (прогрев, перезапуск Chrome) — не этого прогона
          if (fx) await seedStorage(chrome.port, base, fx);
          const res = await lighthouse(
            base + it.url,
            { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: its, disableStorageReset: !!fx },
            form === 'desktop' ? desktopConfig : undefined,
          );
          const lost = stray.take();
          if (lost) throw new Error(`отказ CDP вне await: ${lost}`);
          if (!res?.lhr) {
            why = 'нет отчёта';
            continue;
          }
          const s = summarize(res.lhr);
          const fault = runFault(res.lhr, s);
          if (!fault) done.push({ report: res.report, s });
          else {
            why = fault;
            faults.push(fault);
            console.log(`△ ${form} ${it.key} прогон ${i + 1}: сбой LH — ${fault}${retries < 2 ? ', повтор' : ''}`);
            if (retries++ < 2) i--;
          }
        } catch (e) {
          why = String(/** @type {Error} */ (e)?.message ?? e).split('\n')[0];
          faults.push(why);
          console.log(`△ ${form} ${it.key} прогон ${i + 1}: сбой — ${why}${retries < 2 ? ', повтор' : ''}`);
          if (retries++ < 2) i--;
          // Chrome мог упасть: новый на следующий прогон
          await Promise.resolve(chrome.kill()).catch(() => {});
          chrome = await chromeLauncher.launch({ chromeFlags: FLAGS });
        }
      const med = median(done);
      if (!med) {
        failed++;
        crashed++;
        appendFileSync(join(out, 'summary.jsonl'), `${JSON.stringify(crashRow(it, form, why || 'нет отчёта', faults))}\n`);
        console.log(`✗ ${form.padEnd(7)} ${it.key} ${it.url}  сбой: ${why || 'нет отчёта'}`);
        continue;
      }
      const errors = verdict(med.s, { form, cats: its, lcp: it.lcp });
      if (errors.length) failed++;
      mkdirSync(join(out, form), { recursive: true });
      writeFileSync(join(out, form, `${it.key.replace(/[:/]/g, '-')}.json`), med.report);
      const line = {
        key: it.key,
        url: it.url,
        form,
        pending: !!it.pending,
        ...med.s,
        lcpOk: !errors.some((e) => e.startsWith('[lcp-element]')),
        errors,
        runs: done.map((d) => ({ perf: d.s.scores.performance, lcp: d.s.lcp, cls: d.s.cls })),
        runsAsked: runs, // медиана по неполной серии (сбои LH) — видна в verify: runs n/N
        faults,
      };
      appendFileSync(join(out, 'summary.jsonl'), `${JSON.stringify(line)}\n`);
      const sc = its.map((k) => `${k.slice(0, 4)} ${Math.round((med.s.scores[k] ?? 0) * 100)}`).join(' · ');
      const kb = med.s.critical == null ? '—' : (med.s.critical / 1024).toFixed(1);
      console.log(
        `${errors.length ? '✗' : '✓'} ${form.padEnd(7)} ${it.key.padEnd(10)} ${it.url}  ${sc} · LCP ${med.s.lcp} · TBT ${med.s.tbt} · CLS ${med.s.cls} · крит. ${kb} КБ${runs > 1 ? ` · runs ${done.length}/${runs}` : ''}`,
      );
      if (errors.length || med.s.fails.length) console.log(`   ${[...errors, ...med.s.fails].join(' ')}`);
    }
} finally {
  await Promise.resolve(chrome.kill()).catch(() => {});
  releaseLock();
}
process.exit(crashed ? 3 : failed ? 1 : 0);
