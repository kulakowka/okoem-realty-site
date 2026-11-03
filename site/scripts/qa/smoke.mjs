#!/usr/bin/env node
// Живой хост против hosting({mode}) (60 §60.17, D72, D101): после деплоя и локально по h2.mjs. usage:
//   node scripts/qa/smoke.mjs <url> --mode closed|open|prod [--local] [--json file]
//   · /zhk → 301 /zhk/; чужой URL → 404; Range у видео → 206 (если на главной есть ссылка на /video/*.mp4);
//   · заголовки страницы и файлов по строкам FILES (Content-Type, X-Robots-Tag, Cache-Control) и общие (nosniff, XFO, COOP,
//     CSP frame-ancestors; HSTS — кроме --local: h2.mjs его не шлёт, 60 §60.16 п. 1);
//   · robots.txt — 200, строка Sitemap только в open/prod; /sitemap.xml и /llms.txt в closed → 404;
//   · фавиконы и манифест из <link> главной — 200; на зеркалах (*.web.app, *.firebaseapp.com, preview) canonical — основной домен.
// Код 1 — есть ошибки, строки «✗ …».
import https from 'node:https';
import picomatch from 'picomatch';
import { DOMAIN, hosting } from '../../hosting.config.mjs';
import { args, line, writeReport } from './cli.mjs';

/**
 * Ожидаемые заголовки пути: правила hosting() по порядку, позднее перекрывает раннее (как Firebase и h2.mjs)
 * @param {string} path
 * @param {{ mode: 'closed' | 'open' | 'prod', local?: boolean }} o
 * @returns {Record<string, string>}
 */
export function expectedHeaders(path, { mode, local = false }) {
  const out = {};
  for (const r of hosting({ mode, local }).headers) {
    const hit = r.regex ? new RegExp(r.regex).test(path) : picomatch(r.source, { dot: true })(path);
    if (hit) for (const { key, value } of r.headers) out[key.toLowerCase()] = value;
  }
  return out;
}

/**
 * Пути для проверки из HTML главной: картинки планов, OG, видео, JSON каталога, фавиконы и манифест
 * @param {string} html
 */
export function samplePaths(html) {
  const refs = [...html.matchAll(/(?:href|src|content|imagesrcset)="([^"]+)"/g)].flatMap((m) =>
    m[1].split(',').map((s) => s.trim().split(/\s+/)[0]),
  );
  const path = (/** @type {string} */ u) => {
    try {
      return new URL(u, 'https://x').pathname;
    } catch {
      return '';
    }
  };
  const paths = [...new Set(refs.map(path).filter(Boolean))];
  const first = (/** @type {RegExp} */ re) => paths.find((p) => re.test(p));
  return {
    plan: first(/^\/plans\/.+\.(svg|png)$/),
    og: first(/^\/og\/.+\.jpg$/),
    video: first(/^\/video\/.+\.mp4$/),
    json: first(/^\/_astro\/catalog\..+\.json$/),
    icons: paths.filter((p) => /^\/(?:favicon[^/]*|apple-touch-icon[^/]*|icon-[^/]*|site\.webmanifest)$/.test(p)),
    canonical: /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? null,
  };
}

/**
 * Запрос без следования редиректам; insecure — самоподписанный сертификат h2.mjs
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string }>}
 */
export function get(/** @type {string} */ url, { method = 'GET', headers = {}, insecure = false } = {}) {
  return new Promise((ok, fail) => {
    const req = https.request(
      url,
      { method, headers: { 'accept-encoding': 'identity', ...headers }, rejectUnauthorized: !insecure },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.length < 64 && chunks.push(c));
        res.on('end', () =>
          ok({
            status: res.statusCode ?? 0,
            headers: Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)])),
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('error', fail);
    req.setTimeout(15_000, () => req.destroy(new Error(`таймаут ${url}`)));
    req.end();
  });
}

/**
 * Сверка заголовков ответа с ожидаемыми
 * @param {string} path
 * @param {Record<string, string>} got
 * @param {Record<string, string>} want
 */
export function headerIssues(path, got, want) {
  const out = [];
  for (const [k, v] of Object.entries(want)) {
    const g = got[k];
    if (g === undefined) out.push(`[smoke] ${path}: нет ${k} (ждём «${v}»)`);
    else if (g.toLowerCase().replace(/\s+/g, '') !== v.toLowerCase().replace(/\s+/g, '')) out.push(`[smoke] ${path}: ${k} «${g}» ≠ «${v}»`);
  }
  if (!want['x-robots-tag'] && got['x-robots-tag']) out.push(`[smoke] ${path}: лишний x-robots-tag «${got['x-robots-tag']}»`);
  return out;
}

if (import.meta.main) {
  const a = args();
  const mode = /** @type {'closed' | 'open' | 'prod'} */ (a.opt('--mode', 'closed'));
  const local = a.flag('--local');
  const json = a.opt('--json');
  const [base] = a.rest;
  if (!base || !['closed', 'open', 'prod'].includes(mode)) {
    console.error('usage: node scripts/qa/smoke.mjs <url> --mode closed|open|prod [--local] [--json file]');
    process.exit(2);
  }
  const origin = new URL(base).origin;
  const insecure = local || /^https:\/\/localhost[:/]/.test(origin);
  const errors = [];
  const check = async (/** @type {string} */ path, /** @type {number} */ status, o = {}) => {
    const r = await get(origin + path, { insecure, ...o }).catch((e) => ({ status: 0, headers: {}, body: '', err: String(e.message) }));
    if (r.status !== status) errors.push(`[smoke] ${path}: ${r.status || /** @type {any} */ (r).err} вместо ${status}`);
    return r;
  };

  const home = await check('/', 200);
  errors.push(...headerIssues('/', home.headers, expectedHeaders('/', { mode, local })));
  const redirect = await check('/zhk', 301);
  if (redirect.status === 301 && new URL(redirect.headers.location ?? '', origin).pathname !== '/zhk/')
    errors.push(`[smoke] /zhk: Location «${redirect.headers.location}» ≠ /zhk/`);
  await check('/qa-smoke-net-takoy-stranicy/', 404);

  const robots = await check('/robots.txt', 200);
  errors.push(...headerIssues('/robots.txt', robots.headers, expectedHeaders('/robots.txt', { mode, local })));
  const sitemapLine = /^sitemap:/im.test(robots.body);
  if (mode === 'closed' && sitemapLine) errors.push('[smoke] /robots.txt: строка Sitemap в closed');
  if (mode !== 'closed' && !sitemapLine) errors.push(`[smoke] /robots.txt: нет строки Sitemap в ${mode}`);
  for (const p of ['/sitemap.xml', '/llms.txt']) {
    const r = await check(p, mode === 'closed' ? 404 : 200);
    if (mode !== 'closed' && r.status === 200) errors.push(...headerIssues(p, r.headers, expectedHeaders(p, { mode, local })));
  }

  const s = samplePaths(home.body);
  const files = [s.plan, s.og, s.json, ...s.icons].filter(Boolean);
  for (const p of /** @type {string[]} */ (files)) {
    const r = await check(p, 200);
    if (r.status === 200) errors.push(...headerIssues(p, r.headers, expectedHeaders(p, { mode, local })));
  }
  for (const p of ['/feeds/yml-realty.xml', '/feeds/yrl-realty.xml']) {
    const r = await get(origin + p, { insecure }).catch(() => null);
    if (r?.status === 200) errors.push(...headerIssues(p, r.headers, expectedHeaders(p, { mode, local })));
  }
  if (s.video) {
    const r = await check(s.video, 206, { headers: { range: 'bytes=0-99' } });
    if (r.status === 206 && !/^bytes 0-99\//.test(r.headers['content-range'] ?? ''))
      errors.push(`[smoke] ${s.video}: content-range «${r.headers['content-range']}»`);
  }
  if (!local && new URL(origin).host !== DOMAIN && s.canonical && new URL(s.canonical).host !== DOMAIN)
    errors.push(`[smoke] зеркало ${new URL(origin).host}: canonical ${s.canonical} — не ${DOMAIN} (D101)`);

  for (const e of errors) line('fail', e);
  line(
    errors.length ? 'fail' : 'ok',
    `smoke ${origin} (${mode}${local ? ', local' : ''}): файлов ${files.length + (s.video ? 1 : 0)}, ошибок ${errors.length}`,
  );
  writeReport(json, { errors });
  process.exit(errors.length ? 1 : 0);
}
