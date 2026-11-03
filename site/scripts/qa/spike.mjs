#!/usr/bin/env node
// Спайки фазы 0 (60 §60.19, D99) одним прогоном: сборка /_spike/{t01,t04,t08}/ (SPIKE=1), варианты страниц,
// Lighthouse через h2.mjs (медиана N), FOUC, h1-lines, тест антиквы. usage:
//   node scripts/qa/spike.mjs [a] [fouc] [b] [crawl] [serif] [--runs 3] [--port 4420] [--no-build]
//   · a     — канал CSS: main (D76) · head · sazhen (фолбэк 60 §60.7) · inline; t01, t04, t08; FOUC при CSS +1,5 с;
//             время появления бара при троттлинге LH (слой бара — до <main>, Base);
//   · b     — preload шрифтов: spec (D40) · onest · none · ss4all; t01, t04; h1-lines 360/390/412 (+1440);
//   · crawl — is-crawlable: сборка closed + robots.txt 50 §50.11; LH SEO на /, t01, t08 (и open — D106);
//   · serif — тест антиквы 04 §4.1: SS4 48 · Literata 72pt · Noto Serif Display 300/400 — байты cyr и скриншоты
//             qa/shot.mjs 320–1600 (PYTHON с fonttools и brotli, google/fonts по коммиту fonts.json).
//   Вывод: dist-spike-report/{lh,fouc,shots}/ + spike.json (не в dist-report: его стирает verify); сборки — dist-spike,
//   dist-spike-closed (всё вне git).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { KB, cssChannel, fontPreload, foucDiff, lcpCandidates, padIsobmff, robotsTxt, standinCss, weightOf } from './spike-lib.mjs';
import { lcpMatches } from './lh-summary.mjs';
import { cleanParam } from '../../src/lib/query.ts';

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i < 0 ? def : argv.splice(i, 2)[1];
};
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 && !!argv.splice(i, 1);
};
const runs = Number(opt('--runs', '3'));
const port = Number(opt('--port', '4420'));
const noBuild = flag('--no-build');
const steps = new Set(argv.length ? argv : ['a', 'b', 'crawl', 'serif']); // fouc — только FOUC и бар спайка a
const OUT = join(SITE, 'dist-spike-report');
const DIST = join(SITE, 'dist-spike');
const DIST_CLOSED = join(SITE, 'dist-spike-closed');
const BASE = `https://localhost:${port}`;
const EPOCH = '2026-11-01';
const T = { t01: 'img[data-lcp]', t04: 'h1', t08: 'h1' }; // LCP-узел по templates.json (T01, T04, T08)
const CHANNELS = ['main', 'head', 'sazhen', 'inline'];
const FONTS = ['spec', 'onest', 'none', 'ss4all'];
mkdirSync(OUT, { recursive: true });
const report = existsSync(join(OUT, 'spike.json')) ? JSON.parse(readFileSync(join(OUT, 'spike.json'), 'utf8')) : {};
const save = () => writeFileSync(join(OUT, 'spike.json'), JSON.stringify(report, null, 2));

function sh(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { cwd: SITE, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 << 20 });
  return { code: r.status ?? 1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

// ── сборка ──
function build(mode, out) {
  const css = join(SITE, '.cache/spike');
  mkdirSync(css, { recursive: true });
  writeFileSync(join(css, 'catalog.css'), standinCss('cat', 8 * KB)); // бюджеты D76: catalog ≤ 8, buy ≤ 5
  writeFileSync(join(css, 'buy.css'), standinCss('buy', 5 * KB));
  const env = { SPIKE: '1', PUBLIC_SITE_ENV: 'audit', INDEXING_MODE: mode, LEGEND_EPOCH: EPOCH, OUT_DIR: out, PUBLIC_YM_ID: '' };
  const r = sh('npm', ['run', 'build'], env);
  if (r.code) throw new Error(`сборка ${mode}:\n${r.out.slice(-3000)}`);
  weigh(out);
}
/** Весовой LCP (D95): плейсхолдеры AVIF добиваются до бюджета кадра SPEC §6.1 */
function weigh(dist) {
  for (const page of ['/', '/_spike/t01/', '/_spike/t04/', '/_spike/t08/']) {
    const html = readFileSync(join(dist, page, 'index.html'), 'utf8');
    for (const c of lcpCandidates(html)) {
      const f = join(dist, c.url);
      const buf = readFileSync(f);
      const size = weightOf(c.cls, c.w);
      if (buf.length < size) writeFileSync(f, padIsobmff(buf, size, c.url));
    }
  }
}
const pagePath = (dist, p) => join(dist, p, 'index.html');
const readPage = (dist, p) => readFileSync(pagePath(dist, p), 'utf8');
function writePage(dist, p, html) {
  mkdirSync(join(dist, p), { recursive: true });
  writeFileSync(pagePath(dist, p), html);
}
/** Варианты страниц спайков a и b рядом с исходной: /_spike/t01-a-head/, /_spike/t04-b-none/ … */
function variants(dist) {
  const io = {
    read: (href) => readFileSync(join(dist, href), 'utf8'),
    write: (css) => {
      const href = `/_astro/critical.${createHash('sha256').update(css).digest('hex').slice(0, 8)}.css`;
      writeFileSync(join(dist, href), css);
      return href;
    },
  };
  for (const t of Object.keys(T)) {
    const html = readPage(dist, `/_spike/${t}/`);
    for (const ch of CHANNELS.slice(1)) writePage(dist, `/_spike/${t}-a-${ch}/`, cssChannel(html, ch, io));
    for (const f of FONTS.slice(1)) writePage(dist, `/_spike/${t}-b-${f}/`, fontPreload(html, f));
  }
}

// ── сервер ──
let server = null;
async function serve(dist, mode) {
  await stop();
  server = spawn(process.execPath, ['scripts/qa/h2.mjs', dist, String(port), '--mode', mode], {
    cwd: SITE,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error(`h2.mjs не поднялся на ${port}`)), 20_000);
    server.stdout.on('data', (b) => String(b).includes('h2: https://localhost') && (clearTimeout(timer), ok()));
    server.on('exit', (c) => (clearTimeout(timer), fail(new Error(`h2.mjs вышел с кодом ${c}`))));
  });
}
async function stop() {
  if (!server) return;
  const s = server;
  server = null;
  s.removeAllListeners('exit');
  if (s.exitCode === null) await new Promise((r) => (s.once('exit', r), s.kill()));
}
process.on('exit', () => server?.kill());

// ── Lighthouse ──
/** lh.mjs по URL → строки summary.jsonl (медианный прогон + все прогоны) */
function lh(name, urls, { cats } = {}) {
  const out = join(OUT, 'lh', name);
  rmSync(out, { recursive: true, force: true });
  const args = ['scripts/qa/lh.mjs', BASE, out, '--form', 'both', '--runs', String(runs), ...(cats ? ['--cats', cats] : []), ...urls];
  const r = sh(process.execPath, args);
  console.log(r.out.trim());
  const f = join(out, 'summary.jsonl');
  if (!existsSync(f)) throw new Error(`lh ${name}: нет summary.jsonl`);
  return readFileSync(f, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
    .map((s) => {
      const t = /\/_spike\/(t0\d)/.exec(s.url)?.[1];
      const lcp = t && s.scores.performance !== undefined ? T[t] : undefined; // SEO-only — без LCP
      return {
        key: s.key,
        url: s.url,
        form: s.form,
        scores: Object.fromEntries(Object.entries(s.scores).map(([k, v]) => [k, Math.round(v * 100)])),
        fcp: s.fcp,
        lcp: s.lcp,
        tbt: s.tbt,
        cls: s.cls,
        criticalKb: s.critical == null ? null : +(s.critical / KB).toFixed(1),
        lcpElement: s.lcpElement,
        lcpOk: lcp ? !!(s.lcpElement && lcpMatches(lcp, s.lcpElement, s.lcpPath ?? '')) : null,
        errors: s.errors.filter((e) => !e.startsWith('[lcp-element]')),
        runs: s.runs,
        lcpRange: lcp ? [Math.min(...s.runs.map((x) => x.lcp)), Math.max(...s.runs.map((x) => x.lcp))] : null,
      };
    });
}

// ── FOUC: внешний CSS задержан на 1,5 с, AVIF — на 2 с (бокс кадра до загрузки); снимок до и после ──
async function fouc(urls) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const dir = join(OUT, 'fouc');
  mkdirSync(dir, { recursive: true });
  const out = [];
  try {
    for (const [form, vp] of [
      ['mobile', { width: 412, height: 823, isMobile: true, hasTouch: true, deviceScaleFactor: 1.75 }],
      ['desktop', { width: 1350, height: 940, isMobile: false, hasTouch: false, deviceScaleFactor: 1 }],
    ])
      for (const url of urls) {
        const { width, height, ...dev } = vp;
        const ctx = await browser.newContext({ viewport: { width, height }, ...dev, ignoreHTTPSErrors: true, locale: 'ru-RU' });
        const page = await ctx.newPage();
        await page.addInitScript(() => {
          window.__cls = 0;
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
        });
        const late = (re, ms) => page.route(re, async (r) => (await new Promise((ok) => setTimeout(ok, ms)), r.continue()));
        await late(/\/_astro\/[^/]+\.css$/, 1500);
        await late(/\/_astro\/[^/]+\.avif$/, 2000);
        await page.goto(BASE + url, { waitUntil: 'commit' });
        await page.waitForFunction(() => performance.getEntriesByType('paint').some((e) => e.name === 'first-contentful-paint'));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(200);
        const snap = () =>
          page.evaluate(() => {
            const link = document.querySelector('body link[rel="stylesheet"]');
            const PROPS = [
              'display',
              'position',
              'color',
              'background-color',
              'font-family',
              'font-size',
              'font-weight',
              'padding',
              'margin',
              'border-width',
              'list-style-type',
            ];
            const path = (el) => {
              const p = [];
              for (let e = el; e && e !== document.body; e = e.parentElement)
                p.unshift(`${e.tagName.toLowerCase()}:nth-child(${[...e.parentElement.children].indexOf(e) + 1})`);
              return p.join('>');
            };
            // до первого <link> в <body>, без его предков (их высота растёт с остатком страницы) и без слоя бара:
            // его прячет L2 (html.cta-in-view при ◀ во вьюпорте), видимость до CSS — отдельно (bar)
            const els = [...document.body.querySelectorAll('*')].filter(
              (e) =>
                (!link || (e.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING && !e.contains(link))) &&
                !e.closest('template, dialog, [hidden], [data-nosnippet]'),
            );
            const bar = document.querySelector('.mobile-bar')?.getBoundingClientRect();
            return {
              cssLoaded: [...document.styleSheets].filter((s) => s.href).length,
              bar: !!bar && bar.height > 0,
              items: els
                .map((e) => ({ e, r: e.getBoundingClientRect() }))
                .filter(({ r }) => r.width > 0 && r.height > 0 && r.top < innerHeight)
                .map(({ e, r }) => {
                  const cs = getComputedStyle(e);
                  return {
                    sel: path(e),
                    rect: [r.x, r.y, r.width, r.height].map(Math.round),
                    style: Object.fromEntries(PROPS.map((k) => [k, cs.getPropertyValue(k)])),
                  };
                }),
            };
          });
        const key = `${url.replace(/\//g, '_')}${form}`;
        const before = await snap();
        await page.screenshot({ path: join(dir, `${key}-before.png`) });
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        const after = await snap();
        await page.screenshot({ path: join(dir, `${key}-after.png`) });
        const diff = foucDiff(before.items, after.items);
        const cls = await page.evaluate(() => +window.__cls.toFixed(4));
        const bar = form === 'mobile' ? await barTiming(browser, url, vp) : null;
        out.push({ url, form, painted: before.items.length, cssBefore: before.cssLoaded, barBefore: before.bar, diff, cls, bar });
        console.log(
          `${diff.length ? '✗' : '✓'} fouc ${form.padEnd(7)} ${url}  элементов 1Э до CSS ${before.items.length}, расхождений ${diff.length}, бар до CSS ${before.bar}, CLS ${cls}${bar ? `; троттлинг LH: FCP ${bar.fcp} мс, бар ${bar.barAt} мс` : ''}`,
        );
        for (const d of diff.slice(0, 6)) console.log(`   ${d.sel.split('>').slice(-3).join('>')} ${d.prop}: ${d.before} → ${d.after}`);
        await ctx.close();
      }
  } finally {
    await browser.close();
  }
  return out;
}

/**
 * Когда виден бар при троттлинге LH mobile (150 мс, 1,6 Мбит/с, CPU × 4): <link> в <main> останавливает парсер,
 * бар (после футера) появляется в DOM только с приходом site.css — сдвиг относительно FCP. Медиана 3.
 */
async function barTiming(browser, url, vp) {
  const { width, height, ...dev } = vp;
  const res = [];
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width, height }, ...dev, ignoreHTTPSErrors: true, locale: 'ru-RU' });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 204800,
      uploadThroughput: 96000,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      const tick = () => {
        const b = document.querySelector('.mobile-bar')?.getBoundingClientRect();
        if (b && b.height > 0) window.__barAt = performance.now();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__barAt);
    res.push(
      await page.evaluate(() => ({
        fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? NaN),
        barAt: Math.round(window.__barAt),
      })),
    );
    await ctx.close();
  }
  res.sort((a, b) => a.barAt - a.fcp - (b.barAt - b.fcp));
  return res[1];
}

// ── тест антиквы (04 §4.1) ──
const SS4_CYR =
  'U+0020-0040,U+00A0,U+00AB,U+00B2,U+00B7,U+00BB,U+0401,U+0410-044F,U+0451,U+2011,U+2013-2014,U+201C-201E,U+2026,U+202F,U+20BD,U+2116';
const SERIF = [
  { id: 'ss4', name: 'Source Serif 4 · opsz 48 / 400', file: 'sourceserif4/SourceSerif4[opsz,wght].ttf', axes: ['opsz=48', 'wght=400'] },
  { id: 'literata', name: 'Literata · 72pt / 400', file: 'literata/Literata[opsz,wght].ttf', axes: ['opsz=72', 'wght=400'] },
  {
    id: 'nsd300',
    name: 'Noto Serif Display · 300',
    file: 'notoserifdisplay/NotoSerifDisplay[wdth,wght].ttf',
    axes: ['wdth=100', 'wght=300'],
  },
  {
    id: 'nsd400',
    name: 'Noto Serif Display · 400',
    file: 'notoserifdisplay/NotoSerifDisplay[wdth,wght].ttf',
    axes: ['wdth=100', 'wght=400'],
  },
];
function serifFonts(dist) {
  const py = process.env.PYTHON ?? (existsSync(join(SITE, '../.venv/bin/python')) ? join(SITE, '../.venv/bin/python') : 'python3');
  const { commit } = JSON.parse(readFileSync(join(SITE, 'src/assets/fonts/fonts.json'), 'utf8'));
  const src = join(SITE, '.cache/spike/gf'); // скачанное — данные: отдельная папка, fontTools — с -I
  const pub = join(dist, '_spike/fonts');
  mkdirSync(src, { recursive: true });
  mkdirSync(pub, { recursive: true });
  return SERIF.map((f) => {
    const ttf = join(src, f.file.replace(/[/[\],]/g, '_'));
    if (!existsSync(ttf)) {
      const url = `https://raw.githubusercontent.com/google/fonts/${commit}/ofl/${encodeURI(f.file).replace(/\[/g, '%5B').replace(/\]/g, '%5D')}`;
      const r = sh('curl', ['-fsSL', '-o', ttf, url]);
      if (r.code) throw new Error(`serif: ${url}\n${r.out}`);
    }
    const inst = join(src, `${f.id}.ttf`);
    const woff = join(pub, `${f.id}-cyr.woff2`);
    for (const [cmd, args] of [
      ['fontTools.varLib.instancer', [ttf, ...f.axes, '-q', '-o', inst]],
      [
        'fontTools.subset',
        [
          inst,
          `--unicodes=${SS4_CYR}`,
          '--layout-features=kern,tnum,lnum,case,ccmp,mark,mkmk',
          '--flavor=woff2',
          '--no-hinting',
          '--desubroutinize',
          `--output-file=${woff}`,
        ],
      ],
    ]) {
      const r = sh(py, ['-I', '-m', cmd, ...args]);
      if (r.code) throw new Error(`serif ${f.id}: ${cmd}\n${r.out}`);
    }
    return { ...f, kb: +(readFileSync(woff).length / KB).toFixed(1) };
  });
}
/** Две страницы-образца в dist: /_spike/serif/ (36 · 80 · 110 px) и /_spike/serif-fluid/ (токены --fs-h1/h2/stat) */
function specimens(dist, fonts) {
  const crit = /<style>([\s\S]*?)<\/style>/.exec(readPage(dist, '/_spike/t01/'))?.[1] ?? ''; // токены, Onest, base
  const SIZES = [36, 80, 110];
  const css = [
    crit,
    ...fonts.map(
      (f) =>
        `@font-face{font-family:"X-${f.id}";src:url("/_spike/fonts/${f.id}-cyr.woff2") format("woff2");font-display:block}.x-${f.id}{font-family:"X-${f.id}"}`,
    ),
    ...[...SIZES, 30, 32].map((px) => `.px${px}{font-size:${px}px}`),
    'body{margin:0;padding:24px 16px;background:var(--color-surface);color:var(--color-text)}',
    '.f{border-block-start:1px solid var(--chalk-300);padding-block:16px}',
    '.f>p:first-child{font:500 13px/1.3 var(--font-sans);color:var(--color-text-2);margin:0 0 8px}',
    '.s{margin:0;font-weight:400;line-height:1.08;letter-spacing:-.015em;white-space:nowrap}',
    '.smoke{margin:8px 0 0;line-height:1.2}',
    '.h1{margin:0;font-family:inherit;font-weight:400;font-size:var(--fs-h1);line-height:var(--lh-h1);letter-spacing:-.015em;text-wrap:balance}',
    '.h1 span{display:block;margin-block-start:var(--space-3);font:500 var(--fs-h4)/var(--lh-h4) var(--font-sans);letter-spacing:0;color:var(--color-text-2)}',
    '.h2{margin:16px 0 0;font-size:var(--fs-h2);line-height:var(--lh-h2);letter-spacing:-.01em}',
    '.stat{margin:8px 0 0;font-size:var(--fs-stat);line-height:1;font-variant-numeric:lining-nums}',
  ].join('');
  const page = (title, body) =>
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}</style></head><body>${body}</body></html>`;
  const fixed = fonts.map(
    (f) =>
      `<section class="f"><p>${f.name} · cyr ${String(f.kb).replace('.', ',')} КБ</p>` +
      SIZES.map((px) => `<p class="s x-${f.id} px${px}">Дом с горизонтом · Ольховый яр · 25–30</p>`).join('') +
      [30, 32].map((px) => `<p class="smoke x-${f.id} px${px}">ЁЙЩЪЫ ГА ТА Окоём ₽ № «2‑комн.» — 18,4</p>`).join('') +
      '</section>',
  );
  const fluid = fonts.map(
    (f) =>
      `<section class="f x-${f.id}"><p>${f.name}</p><h1 class="h1">Дом с горизонтом<span>Новостройки бизнес- и премиум-класса в Подмосковье</span></h1>` +
      '<p class="h2">Ольховый яр — лес у порога</p><p class="stat">25–30 мин</p></section>',
  );
  writePage(dist, '/_spike/serif/', page('Антиква: кегли', fixed.join('')));
  writePage(dist, '/_spike/serif-fluid/', page('Антиква: шкала', fluid.join('')));
}

// ── прогон ──
const md = (rows) =>
  rows
    .map(
      (r) =>
        `${r.form.padEnd(7)} ${r.url.padEnd(26)} ${Object.values(r.scores).join('/')} FCP ${r.fcp} LCP ${r.lcp} [${r.lcpRange?.join('–') ?? '—'}] TBT ${r.tbt} CLS ${r.cls} крит. ${r.criticalKb} lcpOk ${r.lcpOk}`,
    )
    .join('\n');
try {
  const openBuild = ['a', 'fouc', 'b', 'serif'].some((x) => steps.has(x));
  if (!noBuild && openBuild) {
    console.log('→ сборка open (SPIKE=1)');
    build('open', DIST);
    variants(DIST);
  }
  if (openBuild) await serve(DIST, 'open');
  if (steps.has('a')) {
    const urls = Object.keys(T).flatMap((t) => CHANNELS.map((ch) => (ch === 'main' ? `/_spike/${t}/` : `/_spike/${t}-a-${ch}/`)));
    report.a = { ...report.a, lh: lh('a', urls) };
    console.log(md(report.a.lh));
  }
  if (steps.has('a') || steps.has('fouc')) {
    report.a = { ...report.a, fouc: await fouc(Object.keys(T).map((t) => `/_spike/${t}/`)) };
    save();
  }
  if (steps.has('b')) {
    const urls = ['t01', 't04'].flatMap((t) => FONTS.map((f) => (f === 'spec' ? `/_spike/${t}/` : `/_spike/${t}-b-${f}/`)));
    const json = join(OUT, 'h1-lines.json');
    const h1 = sh(process.execPath, ['scripts/qa/h1-lines.mjs', BASE, '/_spike/t01/', '--json', json], { WIDTHS: '360 390 412 1440' });
    console.log(h1.out.trim());
    report.b = { lh: lh('b', urls), h1lines: { log: h1.out.trim().split('\n'), ...JSON.parse(readFileSync(json, 'utf8')) } };
    save();
    console.log(md(report.b.lh));
  }
  if (steps.has('serif')) {
    const fonts = serifFonts(DIST);
    specimens(DIST, fonts);
    const shots = join(OUT, 'shots');
    rmSync(shots, { recursive: true, force: true });
    const w = '320,360,390,768,1024,1280,1440,1600';
    const serif = join(shots, 'serif');
    const shot = (dir, widths, ...rest) => sh(process.execPath, ['scripts/qa/shot.mjs', BASE, dir, '--widths', widths, ...rest]).out.trim();
    console.log(shot(shots, w, '--viewport', '/_spike/t01/')); // первый экран T01
    console.log(shot(serif, w, '/_spike/serif-fluid/')); // шкала токенов, вся страница
    console.log(shot(serif, '1440', '/_spike/serif/')); // кегли 36 · 80 · 110
    report.serif = {
      fonts: fonts.map(({ id, name, kb }) => ({ id, name, kb })),
      shots: [...readdirSync(shots), ...readdirSync(serif).map((f) => `serif/${f}`)].filter((f) => f.endsWith('.png')),
    };
    save();
  }
  if (steps.has('crawl')) {
    const site = 'https://localhost';
    if (!noBuild) {
      console.log('→ сборка closed (SPIKE=1)');
      build('closed', DIST_CLOSED);
    }
    writeFileSync(join(DIST_CLOSED, 'robots.txt'), robotsTxt('closed', cleanParam(), site));
    await serve(DIST_CLOSED, 'closed');
    const closed = lh('crawl-closed', ['/', '/_spike/t01/', '/_spike/t08/'], { cats: 'seo' });
    writeFileSync(join(DIST, 'robots.txt'), robotsTxt('open', cleanParam(), site));
    await serve(DIST, 'open');
    const open = lh('crawl-open', ['/', '/_spike/t01/', '/_spike/t08/'], { cats: 'seo' });
    const audit = (r) => {
      const j = JSON.parse(readFileSync(join(OUT, 'lh', 'crawl-closed', r.form, `${r.key.replace(/[:/]/g, '-')}.json`), 'utf8'));
      const a = j.audits['is-crawlable'];
      return { isCrawlable: a.score, warnings: a.warnings ?? [], robotsTxt: j.audits['robots-txt'].score };
    };
    report.crawl = { closed, open, audits: closed.map((r) => ({ url: r.url, form: r.form, ...audit(r) })) };
    save();
    console.log(md([...closed, ...open]));
    for (const a of report.crawl.audits)
      console.log(`${a.form} ${a.url} is-crawlable ${a.isCrawlable} robots-txt ${a.robotsTxt} ${a.warnings.join(' ')}`);
  }
} finally {
  await stop();
}
console.log(`→ ${join(OUT, 'spike.json')}`);
