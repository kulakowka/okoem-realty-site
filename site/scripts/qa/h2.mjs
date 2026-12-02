#!/usr/bin/env node
// HTTP/2 + brotli + заголовки прода для локальных проверок (60 §60.16 п. 1, SPEC §3 п. 21; порт h2.mjs «Сажени» 🔧).
// usage: node scripts/qa/h2.mjs <dist> <port> [--mode closed|open|prod]   (port 0 — свободный, печатается фактический)
//   · TLS — scripts/qa/{key,cert}.pem (npm run qa:cert); заголовки — hosting({mode, local: true}) без HSTS;
//   · br q11 с кешем .cache/br/{sha256}.br (qa/br-cache.mjs: сжатие в пуле libuv, одно обещание на файл, атомарная запись);
//   · редиректы hosting().redirects (source, regex RE2) — раньше файлов, как Firebase (ревью r1 seo P2-7);
//   · каталог без слэша → 301 на слэш; нет файла, другой регистр, файл со слэшем → 404 с 404.html (qa/h2-resolve.mjs);
//     битый %-код → 400; Range → 206, неудовлетворимый — 416; HEAD; dot-файлы → 404.
import http2 from 'node:http2';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import picomatch from 'picomatch';
import { hosting } from '../../hosting.config.mjs';
import { brCache } from './br-cache.mjs';
import { decodePath, parseRange, redirector, resolveFile } from './h2-resolve.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const site = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2);
const mi = args.indexOf('--mode');
const mode = mi >= 0 ? args.splice(mi, 2)[1] : 'closed';
const [distArg = 'dist', portArg = '4400'] = args;
const dist = resolve(site, distArg);
const port = Number(portArg);
if (!existsSync(join(dist, 'index.html'))) throw new Error(`h2: нет ${dist}/index.html — сначала сборка`);
if (!['closed', 'open', 'prod'].includes(mode)) throw new Error(`h2: --mode ${mode}`);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
};
const COMPRESS = /^(?:text\/|application\/(?:json|xml|manifest\+json)|image\/svg\+xml)/;

// Заголовки Firebase: source — глоб picomatch, regex — RegExp; позднее правило перекрывает раннее
const rules = hosting({ mode, local: true }).headers.map((r) => ({
  test: r.regex
    ? (
        (re) => (p) =>
          re.test(p)
      )(new RegExp(r.regex))
    : picomatch(r.source, { dot: true }),
  headers: r.headers,
}));
const redirectFor = redirector(hosting({ mode, local: true }).redirects ?? []);
const headersFor = (path) => {
  const h = {};
  for (const r of rules) if (r.test(path)) for (const { key, value } of r.headers) h[key.toLowerCase()] = value;
  return h;
};

const compressed = brCache(join(site, '.cache', 'br'));

/** Ответ на запрос: { status, headers, body? } — общий для HTTP/2 и HTTP/1.1 (linkinator, curl) */
async function handle(method, raw, reqHeaders) {
  const [pathPart = '/', query] = raw.split('?');
  const urlPath = decodePath(pathPart);
  if (urlPath === null) return { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: Buffer.from('400') };
  const rd = redirectFor(urlPath);
  if (rd) return { status: rd.status, headers: { location: rd.location + (query ? `?${query}` : ''), ...headersFor(urlPath) } };
  const r = resolveFile(dist, urlPath);
  if (r.status === 301) return { status: 301, headers: { location: r.location + (query ? `?${query}` : ''), ...headersFor(urlPath) } };
  const file = r.status === 200 ? r.file : join(dist, '404.html');
  const servedPath = r.status === 200 ? urlPath : '/404.html';
  const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
  let body = await readFile(file);
  let status = r.status;
  const h = { 'content-type': type, ...headersFor(servedPath) };
  const range = r.status === 200 ? parseRange(reqHeaders.range, body.length) : null;
  if (range === 'unsatisfiable') {
    Object.assign(h, { 'content-range': `bytes */${body.length}`, 'accept-ranges': 'bytes', 'content-length': '0' });
    return { status: 416, headers: h, body: undefined };
  } else if (range) {
    const size = body.length;
    body = body.subarray(range.start, range.end + 1);
    status = 206;
    Object.assign(h, { 'content-range': `bytes ${range.start}-${range.end}/${size}`, 'accept-ranges': 'bytes' });
  } else if (COMPRESS.test(type) && /\bbr\b/.test(reqHeaders['accept-encoding'] ?? '')) {
    body = await compressed(body);
    h['content-encoding'] = 'br';
    h.vary = 'Accept-Encoding';
  }
  h['content-length'] = String(body.length);
  return { status, headers: h, body: method === 'HEAD' ? undefined : body };
}

const server = http2.createSecureServer({
  key: readFileSync(join(here, 'key.pem')),
  cert: readFileSync(join(here, 'cert.pem')),
  allowHTTP1: true,
});
server.on('stream', async (stream, req) => {
  stream.on('error', () => {});
  const gone = () => stream.destroyed || stream.closed; // клиент отменил запрос (prefetch, переход) — отвечать некому
  try {
    const out = await handle(req[':method'], req[':path'] ?? '/', req);
    if (gone()) return;
    stream.respond({ ':status': out.status, ...out.headers }, { endStream: !out.body });
    if (out.body) stream.end(out.body);
  } catch (e) {
    if (!gone() && !stream.headersSent) stream.respond({ ':status': 500 }, { endStream: true });
    console.error('h2:', e);
  }
});
server.on('request', async (req, res) => {
  if (req.httpVersionMajor === 2) return; // HTTP/2 — в 'stream'
  try {
    const out = await handle(req.method, req.url ?? '/', req.headers);
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  } catch (e) {
    res.writeHead(500).end();
    console.error('h2:', e);
  }
});
server.on('sessionError', () => {});
// порт 0 — свободный от ОС (тесты гейтов на фикстурах, qa/serve.mjs): печатаем фактический
server.listen(port, () => console.log(`h2: https://localhost:${server.address().port}/ ← ${distArg} (${mode})`));
