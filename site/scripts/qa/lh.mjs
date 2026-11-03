#!/usr/bin/env node
// Lighthouse 13.6 по эталонам templates.json или списку URL (60 §60.16; порт qa/lh.mjs «Сажени» 🔧). Только через h2.mjs.
// usage: node scripts/qa/lh.mjs <base> <outdir> [--form mobile|desktop|both] [--runs N] [--cats seo,…] [T01 T03:tz /url …]
//   · аргумент — ключ эталона (T08, T27:kontakty, all) или URL; у эталона сверяется [lcp-element] (п. 10);
//   · один Chrome за раз — lock ${TMPDIR}/okoem-lh.lock (LH_LOCK), мёртвый PID снимается; перед серией — прогрев;
//   · --runs N: медиана по Performance, при равенстве — по LCP (п. 4);
//   · порог (п. 5–7): категории ≥ 0,995 (404 — без SEO), CLS ≤ 0,01, критические байты mobile ≤ 130 / desktop ≤ 300 КБ,
//     LCP-узел = templates.json.lcp, пустые errors-in-console и inspector-issues;
//   · вывод (п. 11): <outdir>/<form>/<key>.json (медианный прогон) + строка в <outdir>/summary.jsonl. Провал — код 1.
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { CATS, median, summarize, verdict } from './lh-summary.mjs';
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

// ── lock: один Chrome за раз (п. 3) ──
const LOCK = process.env.LH_LOCK ?? join(tmpdir(), 'okoem-lh.lock');
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
async function acquire() {
  const started = Date.now();
  for (;;) {
    try {
      const fd = openSync(LOCK, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const pid = Number(readFileSync(LOCK, 'utf8').trim());
      if (!pid || !alive(pid)) {
        try {
          unlinkSync(LOCK);
        } catch {}
        continue;
      }
      if (Date.now() - started > 30 * 60_000) throw new Error(`lh: lock ${LOCK} занят дольше 30 мин (PID ${pid})`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
const release = () => {
  try {
    if (Number(readFileSync(LOCK, 'utf8').trim()) === process.pid) unlinkSync(LOCK);
  } catch {}
};
process.on('exit', release);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => (release(), process.exit(130)));

await acquire();
mkdirSync(out, { recursive: true });
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--ignore-certificate-errors'] });
let failed = 0;
try {
  // прогрев: первый запуск Chrome и кеш br на сервере
  await lighthouse(base + items[0].url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
  for (const it of items)
    for (const form of forms) {
      const its = it.url === '/404.html' ? cats.filter((k) => k !== 'seo') : cats;
      const done = [];
      for (let i = 0; i < runs; i++) {
        const res = await lighthouse(
          base + it.url,
          { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: its },
          form === 'desktop' ? desktopConfig : undefined,
        );
        if (res?.lhr) done.push({ report: res.report, s: summarize(res.lhr) });
      }
      const med = median(done);
      if (!med) {
        failed++;
        console.log(`✗ ${form.padEnd(7)} ${it.key} ${it.url}  нет отчёта`);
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
      };
      appendFileSync(join(out, 'summary.jsonl'), `${JSON.stringify(line)}\n`);
      const sc = its.map((k) => `${k.slice(0, 4)} ${Math.round((med.s.scores[k] ?? 0) * 100)}`).join(' · ');
      const kb = med.s.critical == null ? '—' : (med.s.critical / 1024).toFixed(1);
      console.log(
        `${errors.length ? '✗' : '✓'} ${form.padEnd(7)} ${it.key.padEnd(10)} ${it.url}  ${sc} · LCP ${med.s.lcp} · TBT ${med.s.tbt} · CLS ${med.s.cls} · крит. ${kb} КБ${runs > 1 ? ` · ×${done.length}` : ''}`,
      );
      if (errors.length || med.s.fails.length) console.log(`   ${[...errors, ...med.s.fails].join(' ')}`);
    }
} finally {
  await chrome.kill();
  release();
}
process.exit(failed ? 1 : 0);
