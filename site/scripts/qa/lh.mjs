#!/usr/bin/env node
// Lighthouse 13.6 по списку URL (60 §60.16; порт qa/lh.mjs «Сажени» 🔧). Только через h2.mjs (HTTP/2 + br).
// usage: node scripts/qa/lh.mjs <base> <outdir> [--form mobile|desktop|both] [--runs N] [url…]   (url по умолчанию — /)
//   · один Chrome за раз — lock ${TMPDIR}/okoem-lh.lock (LH_LOCK), мёртвый PID снимается;
//   · --runs N: медиана по Performance, при равенстве — по LCP; JSON медианного прогона — <outdir>/<form>/<url>.json;
//   · порог (п. 5): каждая категория ≥ 0,995, CLS ≤ 0,01; у /404.html — без SEO. Провал — код выхода 1.
import { mkdir, writeFile } from 'node:fs/promises';
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const chromeLauncher = await import(require.resolve('chrome-launcher'));
const lighthouse = (await import(require.resolve('lighthouse'))).default;
const desktopConfig = (await import(require.resolve('lighthouse/core/config/desktop-config.js'))).default;

const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  if (i < 0) return def;
  const [, v] = argv.splice(i, 2);
  return v;
};
const runs = Math.max(1, Number(opt('--runs', '1')) || 1);
const formArg = opt('--form', 'both');
const [base, out = 'dist-report/lh', ...rest] = argv;
if (!base) {
  console.error('usage: node scripts/qa/lh.mjs <base> <outdir> [--form mobile|desktop|both] [--runs N] [url…]');
  process.exit(2);
}
const urls = rest.length ? rest : ['/'];
const forms = formArg === 'both' ? ['mobile', 'desktop'] : [formArg];
const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
const PASS = 0.995;

// ── lock: один Chrome за раз ──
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

const summary = (lhr) => {
  const { categories: c, audits: a } = lhr;
  const fails = Object.values(a)
    .filter((x) => x.score !== null && x.score < 0.9 && !['informative', 'manual', 'notApplicable'].includes(x.scoreDisplayMode))
    .map((x) => `${x.id}(${x.score})`);
  // LH 13: узел LCP — элемент type: node в деталях lcp-breakdown-insight ([lcp-element], п. 10)
  const lcpNode = (a['lcp-breakdown-insight']?.details?.items ?? []).find((x) => x.type === 'node');
  return {
    ...Object.fromEntries(CATS.map((k) => [k, c[k]?.score ?? 0])),
    fcp: Math.round(a['first-contentful-paint'].numericValue),
    lcp: Math.round(a['largest-contentful-paint'].numericValue),
    tbt: Math.round(a['total-blocking-time'].numericValue),
    cls: +(a['cumulative-layout-shift'].numericValue ?? 1).toFixed(3),
    lcpElement: lcpNode?.selector ?? lcpNode?.nodeLabel,
    console: (a['errors-in-console']?.details?.items ?? []).length,
    fails,
  };
};

await acquire();
await mkdir(out, { recursive: true });
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox', '--ignore-certificate-errors'] });
let failed = 0;
try {
  // прогрев: первый запуск Chrome и кеш br на сервере
  await lighthouse(base + urls[0], { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'] });
  for (const url of urls)
    for (const form of forms) {
      const done = [];
      for (let i = 0; i < runs; i++) {
        const res = await lighthouse(
          base + url,
          { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: CATS },
          form === 'desktop' ? desktopConfig : undefined,
        );
        if (res) done.push({ report: res.report, s: summary(res.lhr) });
      }
      const med = [...done].sort((a, b) => b.s.performance - a.s.performance || a.s.lcp - b.s.lcp)[Math.floor((done.length - 1) / 2)];
      if (!med) continue;
      const cats = url === '/404.html' ? CATS.filter((k) => k !== 'seo') : CATS;
      const ok = cats.every((k) => med.s[k] >= PASS) && med.s.cls <= 0.01;
      if (!ok) failed++;
      await mkdir(join(out, form), { recursive: true });
      await writeFile(join(out, form, `${url.replace(/\//g, '_') || '_'}.json`), med.report);
      const sc = cats.map((k) => `${k.slice(0, 4)} ${Math.round(med.s[k] * 100)}`).join(' · ');
      console.log(
        `${ok ? '✓' : '✗'} ${form.padEnd(7)} ${url}  ${sc} · FCP ${med.s.fcp} · LCP ${med.s.lcp} · TBT ${med.s.tbt} · CLS ${med.s.cls} · LCP-узел ${med.s.lcpElement}`,
      );
      if (!ok || med.s.fails.length) console.log(`   ${med.s.fails.join(' ')}`);
    }
} finally {
  await chrome.kill();
  release();
}
process.exit(failed ? 1 : 0);
