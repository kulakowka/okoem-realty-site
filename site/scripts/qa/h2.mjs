#!/usr/bin/env node
// HTTP/2 + brotli + заголовки прода для локальных проверок (60 §60.16 п. 1, SPEC §3 п. 21; порт h2.mjs «Сажени» 🔧).
// usage: node scripts/qa/h2.mjs <dist> <port> [--mode closed|open|prod]
//   · TLS — scripts/qa/{key,cert}.pem (npm run qa:cert); заголовки — hosting({mode, local: true}) без HSTS;
//   · br q11 с кешем .cache/br/{sha256}.br (сжатие в пуле libuv, повторный старт — без пересжатия);
//   · каталог без слэша → 301 на слэш; нет файла → 404 с 404.html; Range → 206; HEAD; dot-файлы → 404.
import http2 from 'node:http2';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import picomatch from 'picomatch';
import { hosting } from '../../hosting.config.mjs';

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
const headersFor = (path) => {
  const h = {};
  for (const r of rules) if (r.test(path)) for (const { key, value } of r.headers) h[key.toLowerCase()] = value;
  return h;
};

const brDir = join(site, '.cache', 'br');
mkdirSync(brDir, { recursive: true });
const br = promisify(brotliCompress);
const mem = new Map();
async function compressed(buf) {
  const key = createHash('sha256').update(buf).digest('hex');
  if (mem.has(key)) return mem.get(key);
  const file = join(brDir, `${key}.br`);
  let out;
  if (existsSync(file)) out = await readFile(file);
  else {
    out = await br(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, out);
    await rename(tmp, file);
  }
  mem.set(key, out);
  return out;
}

/** Путь запроса → файл dist; null — 404 */
function resolveFile(urlPath) {
  if (urlPath.split('/').some((s) => s.startsWith('.'))) return { status: 404 };
  const p = normalize(join(dist, urlPath));
  if (!p.startsWith(dist)) return { status: 404 };
  if (existsSync(p) && statSync(p).isDirectory()) {
    if (!urlPath.endsWith('/')) return { status: 301, location: `${urlPath}/` };
    const idx = join(p, 'index.html');
    return existsSync(idx) ? { status: 200, file: idx } : { status: 404 };
  }
  return existsSync(p) ? { status: 200, file: p } : { status: 404 };
}

/** Ответ на запрос: { status, headers, body? } — общий для HTTP/2 и HTTP/1.1 (linkinator, curl) */
async function handle(method, raw, reqHeaders) {
  const [pathPart = '/', query] = raw.split('?');
  const urlPath = decodeURIComponent(pathPart);
  const r = resolveFile(urlPath);
  if (r.status === 301) return { status: 301, headers: { location: r.location + (query ? `?${query}` : ''), ...headersFor(urlPath) } };
  const file = r.status === 200 ? r.file : join(dist, '404.html');
  const servedPath = r.status === 200 ? urlPath : '/404.html';
  const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
  let body = await readFile(file);
  let status = r.status;
  const h = { 'content-type': type, ...headersFor(servedPath) };
  const range = /^bytes=(\d*)-(\d*)$/.exec(reqHeaders.range ?? '');
  if (range && r.status === 200) {
    const size = body.length;
    const startAt = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    body = body.subarray(startAt, end + 1);
    status = 206;
    Object.assign(h, { 'content-range': `bytes ${startAt}-${end}/${size}`, 'accept-ranges': 'bytes' });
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
server.listen(port, () => console.log(`h2: https://localhost:${port}/ ← ${distArg} (${mode})`));
