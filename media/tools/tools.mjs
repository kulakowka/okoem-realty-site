#!/usr/bin/env node
// Инструменты зоны media (90 §90.14): sharp, без сети.
// Запуск: node tools.mjs <cmd> ...   (Node 24: export PATH=/opt/homebrew/opt/node@24/bin:$PATH)
//   preview <in> [out] [--w 1200]                 — превью JPEG для просмотра глазами
//   board <z> <src> [--patches x,y,s;…] [--out f] — 4 патча → сетка 1024², координаты в media/boards/{z}-BOARD.json
//   grade <in> --to <ref> [--out f] [--check] [--gamma g] — нормализация к цели цвета (каналы по нейтралям, гамма по L* p50, ≤ ±3 %; --gamma — фикс.)
//   grade <in> --style [--out f] [--sat -0.1] [--lift 0.02] [--s 0.06] [--grain 0.01] [--temp 0] — «домашний» грейд §90.2 п. 4
//   zones <in>                                    — верх 22 % L* p5 ≥ 70; нижний левый 45×50 % RMS L* ≤ 12
//   overlay <a> <b> [--out f]                     — наложение 50 % + разность контуров (p95, px на 1600w; порог 4)
//   grid <in> [--out f]                           — сетка поверх кадра + оценка завала вертикалей (°; порог 0,5)
//   mask <in> x,y,w,h [x,y,w,h…] [--feather 8] [--out f] — маска ретуши (белое — правка), доля площади
//   patch <orig> <edited> <mask> [--out f]        — вклейка правки только по маске
//   grain <in> [--sigma 0.01] [--out f]           — монохромное зерно
// Разовые локальные ретуши (0 кр.), CommonJS рядом: storey-measure.cjs / storey-insert.cjs (+ storey-segs.*.json) —
// вставка недостающего этажа по линиям фасада; clone-patch.cjs — клон с растушёвкой (убрать мелкий объект).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ZONE = path.resolve(HERE, '..');                 // .wt/media/media
const REPO = path.resolve(ZONE, '..', '..', '..');     // realty-site
const RAW = path.join(REPO, 'media', 'raw');

const argv = process.argv.slice(2);
const cmd = argv.shift();
const opts = {}; const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2); const n = argv[i + 1];
    if (n === undefined || n.startsWith('--')) opts[k] = true; else { opts[k] = n; i++; }
  } else pos.push(a);
}
const num = (k, d) => (opts[k] === undefined ? d : Number(opts[k]));
const out = (s) => process.stdout.write(typeof s === 'string' ? s + '\n' : JSON.stringify(s, null, 1) + '\n');
const resolveImg = (p) => {
  if (fs.existsSync(p)) return p;
  for (const c of [path.join(RAW, p + '.png'), path.join(RAW, p), path.join(RAW, p + '.jpg')]) if (fs.existsSync(c)) return c;
  throw new Error('нет файла: ' + p);
};
const sib = (inp, suffix, ext = '.png') => path.join(path.dirname(inp), path.basename(inp).replace(/\.(png|jpe?g)$/i, '') + suffix + ext);

// ---------- цвет ----------
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
function lab(r, g, b) { // r,g,b 0..255
  const R = lin[r], G = lin[g], B = lin[b];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
async function load(p, w = 1600) {
  const img = sharp(resolveImg(p)).removeAlpha();
  const meta = await img.metadata();
  const W = Math.min(w, meta.width);
  const { data, info } = await img.resize({ width: W }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels, W0: meta.width, H0: meta.height };
}
const pct = (arr, p) => { const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.max(0, Math.round(p / 100 * (a.length - 1))))]; };
function labStats(im, region) {
  const { data, w, h, ch } = im;
  const [x0, y0, x1, y1] = region ? [Math.round(region[0] * w), Math.round(region[1] * h), Math.round(region[2] * w), Math.round(region[3] * h)] : [0, 0, w, h];
  const L = []; let na = 0, nb = 0, nn = 0; let sr = 0, sg = 0, sb = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * ch; const [l, a, b] = lab(data[i], data[i + 1], data[i + 2]);
    L.push(l);
    if (Math.hypot(a, b) < 8 && l > 20 && l < 95) { na += a; nb += b; nn++; sr += lin[data[i]]; sg += lin[data[i + 1]]; sb += lin[data[i + 2]]; }
  }
  const mean = L.reduce((s, v) => s + v, 0) / L.length;
  const rms = Math.sqrt(L.reduce((s, v) => s + (v - mean) ** 2, 0) / L.length);
  return { n: L.length, Lp5: pct(L, 5), Lp50: pct(L, 50), Lp95: pct(L, 95), Lmean: mean, Lrms: rms,
    neutral: { n: nn, a: nn ? na / nn : 0, b: nn ? nb / nn : 0, rgb: nn ? [sr / nn, sg / nn, sb / nn] : null } };
}
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- команды ----------
const CMDS = {
  async preview() {
    const inp = resolveImg(pos[0]); const o = pos[1] || sib(inp, '.prev', '.jpg');
    await sharp(inp).resize({ width: num('w', 1200), withoutEnlargement: true }).jpeg({ quality: 85 }).toFile(o);
    out(o);
  },

  async zones() {
    const im = await load(pos[0]);
    const top = labStats(im, [0, 0, 1, 0.22]);
    const ll = labStats(im, [0, 0.5, 0.45, 1]);
    const res = { file: pos[0], size: [im.W0, im.H0],
      top22: { Lp5: r2(top.Lp5), Lp50: r2(top.Lp50), pass: top.Lp5 >= 70 },
      lowerLeft45x50: { Lrms: r2(ll.Lrms), Lp50: r2(ll.Lp50), pass: ll.Lrms <= 12 } };
    res.pass = res.top22.pass && res.lowerLeft45x50.pass;
    out(res);
  },

  async grade() {
    const inp = resolveImg(pos[0]);
    if (opts.style) return gradeStyle(inp);
    if (!opts.to) throw new Error('--to <ref> или --style');
    const ref = await load(opts.to); const im = await load(inp);
    const S = labStats(ref), C = labStats(im);
    const report = (s, c) => ({ db: r2(c.neutral.b - s.neutral.b), da: r2(c.neutral.a - s.neutral.a), dLp50: r2(c.Lp50 - s.Lp50),
      pass: Math.abs(c.neutral.b - s.neutral.b) <= 4 && Math.abs(c.Lp50 - s.Lp50) <= 3 });
    if (opts.check) return out({ file: pos[0], to: opts.to, ...report(S, C), neutrals: [S.neutral.n, C.neutral.n] });
    // каналы: подгоняем средний нейтраль кадра к нейтралям цели (в линейном RGB), ≤ ±3 %
    const clamp = (v) => Math.max(0.97, Math.min(1.03, v));
    let gains = [1, 1, 1];
    if (S.neutral.rgb && C.neutral.rgb) {
      const sm = (S.neutral.rgb[0] + S.neutral.rgb[1] + S.neutral.rgb[2]) / 3, cm = (C.neutral.rgb[0] + C.neutral.rgb[1] + C.neutral.rgb[2]) / 3;
      gains = [0, 1, 2].map((k) => clamp((S.neutral.rgb[k] / sm) / (C.neutral.rgb[k] / cm)));
    }
    // гамма по L* p50 (≤ ±3 % по выходу середины)
    const y = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3);
    let gam = Math.log(y(S.Lp50)) / Math.log(y(C.Lp50));
    gam = Math.max(0.85, Math.min(1.15, gam));
    if (opts.gamma !== undefined) gam = Number(opts.gamma); // --gamma 1: только каналы (кадр светлее цели по содержанию — белый фасад, небо)
    const o = opts.out || sib(inp, '.graded');
    await applyLinear(inp, o, (r, g, b) => [r * gains[0], g * gains[1], b * gains[2]].map((v) => Math.min(1, v) ** gam));
    const after = labStats(await load(o));
    out({ file: o, gains: gains.map((v) => r2(v * 100) / 100), gamma: r2(gam), before: report(S, C), after: report(S, after) });
  },

  async board() {
    const z = pos[0]; const src = resolveImg(pos[1]);
    const meta = await sharp(src).metadata();
    // по умолчанию — 4 квадрата: камень, ламели+рама, стекло, посадки (координаты подбираются вручную)
    const patches = (opts.patches || '').split(';').filter(Boolean).map((s) => s.split(',').map(Number));
    if (patches.length !== 4) throw new Error('--patches "x,y,s;x,y,s;x,y,s;x,y,s" (px исходника, s — сторона квадрата)');
    const tiles = await Promise.all(patches.map(([x, y, s]) => sharp(src).extract({ left: x, top: y, width: s, height: s }).resize(512, 512, { kernel: 'lanczos3' }).png().toBuffer()));
    const o = opts.out || path.join(RAW, `${z}-BOARD.png`);
    await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' } })
      .composite(tiles.map((t, i) => ({ input: t, left: (i % 2) * 512, top: Math.floor(i / 2) * 512 }))).png().toFile(o);
    const meta2 = { id: `${z}-BOARD`, source: path.basename(src), sourceSize: [meta.width, meta.height], size: [1024, 1024],
      patches: patches.map(([x, y, s], i) => ({ cell: i, x, y, s, label: (opts.labels || '').split(',')[i] || null })), file: o };
    const bdir = path.join(ZONE, 'boards'); fs.mkdirSync(bdir, { recursive: true });
    fs.writeFileSync(path.join(bdir, `${z}-BOARD.json`), JSON.stringify(meta2, null, 1) + '\n');
    out(meta2);
  },

  async overlay() {
    const A = await load(pos[0]); const B = await sharp(resolveImg(pos[1])).removeAlpha().resize(A.w, A.h, { fit: 'fill' }).raw().toBuffer();
    const Bm = { data: B, w: A.w, h: A.h, ch: 3 };
    const ea = edges(A), eb = edges(Bm);
    const dtB = chamfer(eb, A.w, A.h), dtA = chamfer(ea, A.w, A.h);
    const da = [], db = [];
    for (let i = 0; i < ea.length; i++) { if (ea[i]) da.push(dtB[i]); if (eb[i]) db.push(dtA[i]); }
    const p95 = Math.max(pct(da, 95), pct(db, 95));
    const o = opts.out || sib(resolveImg(pos[0]), '.overlay', '.jpg');
    const blend = Buffer.alloc(A.w * A.h * 3);
    for (let i = 0; i < A.w * A.h; i++) for (let k = 0; k < 3; k++) blend[i * 3 + k] = (A.data[i * 3 + k] + B[i * 3 + k]) >> 1;
    for (let i = 0; i < ea.length; i++) { if (ea[i] && !eb[i]) { blend[i * 3] = 255; blend[i * 3 + 1] = 0; blend[i * 3 + 2] = 0; } else if (eb[i] && !ea[i]) { blend[i * 3] = 0; blend[i * 3 + 1] = 200; blend[i * 3 + 2] = 255; } }
    await sharp(blend, { raw: { width: A.w, height: A.h, channels: 3 } }).jpeg({ quality: 85 }).toFile(o);
    out({ a: pos[0], b: pos[1], width: A.w, edgeP95px: r2(p95), pass: p95 <= 4, file: o });
  },

  async grid() {
    const im = await load(pos[0]);
    const { data, w, h, ch } = im;
    // оценка завала вертикалей: градиенты почти горизонтальны (линии почти вертикальны), взвешенная медиана угла
    const g = gray(im); const angs = []; const ws = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
      const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
      const m = Math.hypot(gx, gy); if (m < 120) continue;
      const a = Math.atan2(gy, gx) * 180 / Math.PI; // 0 / ±180 — вертикальная линия
      let d = a; if (d > 90) d -= 180; if (d < -90) d += 180;
      if (Math.abs(d) < 5) { angs.push(d); ws.push(m); }
    }
    const idx = angs.map((_, i) => i).sort((p, q) => angs[p] - angs[q]);
    const tot = ws.reduce((s, v) => s + v, 0); let acc = 0, med = 0;
    for (const i of idx) { acc += ws[i]; if (acc >= tot / 2) { med = angs[i]; break; } }
    const o = opts.out || sib(resolveImg(pos[0]), '.grid', '.jpg');
    const lines = [];
    for (let k = 1; k < 16; k++) lines.push(`<line x1="${(k * w) / 16}" y1="0" x2="${(k * w) / 16}" y2="${h}" stroke="#ff2d55" stroke-width="1" opacity="0.7"/>`);
    for (let k = 1; k < 9; k++) lines.push(`<line x1="0" y1="${(k * h) / 9}" x2="${w}" y2="${(k * h) / 9}" stroke="#00e5ff" stroke-width="1" opacity="0.6"/>`);
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${lines.join('')}</svg>`);
    await sharp(data, { raw: { width: w, height: h, channels: ch } }).composite([{ input: svg }]).jpeg({ quality: 85 }).toFile(o);
    out({ file: pos[0], verticalTiltDeg: r2(med), samples: angs.length, pass: Math.abs(med) <= 0.5, grid: o,
      note: 'медиана наклона почти вертикальных градиентов; кадр с tilt-shift ≈ 0; финальная приёмка — глазами по сетке' });
  },

  async mask() {
    const inp = resolveImg(pos[0]); const meta = await sharp(inp).metadata();
    const rects = pos.slice(1).map((s) => s.split(',').map(Number));
    const fe = num('feather', 8);
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}" height="${meta.height}"><rect width="100%" height="100%" fill="black"/>${rects.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white"/>`).join('')}</svg>`);
    const o = opts.out || sib(inp, '.mask');
    let img = sharp(svg).resize(meta.width, meta.height).flatten({ background: '#000000' });
    if (fe > 0) img = sharp(await img.png().toBuffer()).blur(fe / 2);
    await img.removeAlpha().toColourspace('b-w').png().toFile(o);
    const area = rects.reduce((s, [, , w, h]) => s + w * h, 0) / (meta.width * meta.height);
    out({ file: o, rects, areaPct: r2(area * 100), ok: area <= 0.03 });
  },

  async patch() {
    const orig = resolveImg(pos[0]); const meta = await sharp(orig).metadata();
    const W = meta.width, H = meta.height;
    const A = await sharp(orig).removeAlpha().raw().toBuffer();
    const B = await sharp(resolveImg(pos[1])).removeAlpha().resize(W, H, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
    const M = await sharp(resolveImg(pos[2])).greyscale().resize(W, H, { fit: 'fill' }).raw().toBuffer();
    const o = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) { const k = M[i] / 255; for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(A[i * 3 + c] * (1 - k) + B[i * 3 + c] * k); }
    const of = opts.out || sib(orig, '.patched');
    await sharp(o, { raw: { width: W, height: H, channels: 3 } }).png().toFile(of);
    out({ file: of, size: [W, H] });
  },

  async grain() {
    const inp = resolveImg(pos[0]); const o = opts.out || sib(inp, '.grain');
    await addGrain(inp, o, num('sigma', 0.01));
    out({ file: o });
  },
};

// ---------- общие ----------
function gray(im) { const { data, w, h, ch } = im; const g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = 0.299 * data[i * ch] + 0.587 * data[i * ch + 1] + 0.114 * data[i * ch + 2]; return g; }
function edges(im) { // Собель + порог по p90 модуля
  const g = gray(im); const { w, h } = im; const m = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x;
    const gx = (g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - 1] + g[i + w - 1]);
    const gy = (g[i + w - 1] + 2 * g[i + w] + g[i + w + 1]) - (g[i - w - 1] + 2 * g[i - w] + g[i - w + 1]);
    m[i] = Math.hypot(gx, gy); }
  const sample = []; for (let i = 0; i < m.length; i += 7) sample.push(m[i]);
  const th = Math.max(80, pct(sample, 92)); const e = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) e[i] = m[i] >= th ? 1 : 0; return e;
}
function chamfer(e, w, h) { // 3-4 chamfer DT
  const INF = 1e9; const d = new Float32Array(w * h).fill(INF); for (let i = 0; i < e.length; i++) if (e[i]) d[i] = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - w] + 3); if (x > 0) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x > 0) v = Math.min(v, d[i + w - 1] + 4); } d[i] = v; }
  for (let i = 0; i < d.length; i++) d[i] /= 3; return d;
}
async function applyLinear(inp, o, fn) {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
  const outb = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) { const [r, g, b] = fn(lin[data[i]], lin[data[i + 1]], lin[data[i + 2]]); outb[i] = enc(r); outb[i + 1] = enc(g); outb[i + 2] = enc(b); }
  await sharp(outb, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(o);
}
async function gradeStyle(inp) {
  // §90.2 п. 4: ≈ 5200 K (тёплый нейтральный), насыщенность −10 %, приподнятые тени, мягкая S-кривая, зерно.
  const sat = num('sat', -0.1), lift = num('lift', 0.02), s = num('s', 0.06), temp = num('temp', 0), gr = num('grain', 0.01);
  const o = opts.out || sib(inp, '.graded');
  const tmp = o + '.tmp.png';
  const wb = [1 + temp, 1, 1 - temp];
  await applyLinear(inp, tmp, (r, g, b) => {
    r *= wb[0]; b *= wb[2];
    const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = Y + (r - Y) * (1 + sat); g = Y + (g - Y) * (1 + sat); b = Y + (b - Y) * (1 + sat);
    // S-кривая в перцептивном пространстве (gamma 2.2), подъём чёрного
    const curve = (v) => { let p = Math.max(0, v) ** (1 / 2.2); p = p + s * Math.sin(2 * Math.PI * p) * -0.5 * (1 - p) * 2 * p; p = lift + (1 - lift) * p; return p ** 2.2; };
    return [curve(r), curve(g), curve(b)];
  });
  if (gr > 0) await addGrain(tmp, o, gr); else fs.renameSync(tmp, o);
  if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  out({ file: o, sat, lift, s, temp, grain: gr });
}
async function addGrain(inp, o, sigma) {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let seed = 1234567; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const outb = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) { const n = gauss() * sigma * 255; for (let k = 0; k < 3; k++) outb[i + k] = Math.max(0, Math.min(255, Math.round(data[i + k] + n))); }
  await sharp(outb, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(o);
}

if (!CMDS[cmd]) { out('команды: ' + Object.keys(CMDS).join(', ')); process.exit(cmd ? 1 : 0); }
CMDS[cmd]().catch((e) => { console.error(e.message); process.exit(1); });
