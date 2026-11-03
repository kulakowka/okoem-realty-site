#!/usr/bin/env node
// Доп. инструменты QA/ретуши группы vl (90 §90.14), sharp, без сети. Не заменяет tools.mjs.
// Запуск: node vl-qa.mjs <cmd> ...   (Node 24: export PATH=/opt/homebrew/opt/node@24/bin:$PATH)
//   labels <in> <out> [--step 100] [--crop x,y,w,h] [--w 1200]   — превью с подписанной сеткой (px превью и исходника)
//   check <in> --to <ref> [--region x0,y0,x1,y1] [--refRegion x0,y0,x1,y1] — Δa*, Δb* нейтралей, ΔL* p50 по областям (доли)
//   wb <in> --to <ref> --out f [--region ..] [--refRegion ..] [--gamma] — каналы по нейтралям (≤ ±3 %), гамма — только с --gamma
//   horizon <in> [--y0 0.12] [--y1 0.6]                          — линия неба/земли: медиана y (доля), наклон (°) по МНК
//   dodge <in> <out> --poly x,y;x,y;… --ref x,y,w,h [--lo 0.55] [--hi 0.9] [--feather 24] [--max 2.2]
//          — осветление тени в многоугольнике до уровня эталонного участка (линейный RGB, мягкая маска по яркости)
import sharp from 'sharp';
import fs from 'node:fs';

const argv = process.argv.slice(2);
const cmd = argv.shift();
const opts = {}; const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) { const k = a.slice(2); const n = argv[i + 1]; if (n === undefined || n.startsWith('--')) opts[k] = true; else { opts[k] = n; i++; } }
  else pos.push(a);
}
const num = (k, d) => (opts[k] === undefined ? d : Number(opts[k]));
const out = (s) => process.stdout.write(JSON.stringify(s, null, 1) + '\n');
const r2 = (v) => Math.round(v * 100) / 100;
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const fl = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
function lab(r, g, b) {
  const R = lin[r], G = lin[g], B = lin[b];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = fl(X), fy = fl(Y), fz = fl(Z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const pct = (arr, p) => { const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.max(0, Math.round(p / 100 * (a.length - 1))))]; };
async function load(p, w = 1600) {
  const img = sharp(p).removeAlpha(); const meta = await img.metadata();
  const W = Math.min(w, meta.width);
  const { data, info } = await img.resize({ width: W }).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels, W0: meta.width, H0: meta.height };
}
function stats(im, region) {
  const { data, w, h, ch } = im;
  const [x0, y0, x1, y1] = region ? [Math.round(region[0] * w), Math.round(region[1] * h), Math.round(region[2] * w), Math.round(region[3] * h)] : [0, 0, w, h];
  const L = []; let na = 0, nb = 0, nn = 0, sr = 0, sg = 0, sb = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * w + x) * ch; const [l, a, b] = lab(data[i], data[i + 1], data[i + 2]); L.push(l);
    if (Math.hypot(a, b) < 8 && l > 20 && l < 95) { na += a; nb += b; nn++; sr += lin[data[i]]; sg += lin[data[i + 1]]; sb += lin[data[i + 2]]; }
  }
  return { Lp50: pct(L, 50), Lp5: pct(L, 5), n: nn, a: nn ? na / nn : 0, b: nn ? nb / nn : 0, rgb: nn ? [sr / nn, sg / nn, sb / nn] : null };
}
const reg = (k) => (opts[k] ? String(opts[k]).split(',').map(Number) : null);

const CMDS = {
  async labels() {
    const [inp, o] = pos; const meta = await sharp(inp).metadata(); const W = num('w', 1200); const k = meta.width / W; const H = Math.round(meta.height / k);
    const step = num('step', 100); let s = '';
    for (let x = 0; x <= W; x += step) s += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#ff2d55" stroke-width="1"/><text x="${x + 2}" y="12" fill="#ff2d55" font-size="11" font-family="Helvetica">${x}|${Math.round(x * k)}</text>`;
    for (let y = 0; y <= H; y += step / 2) s += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#00e5ff" stroke-width="1"/><text x="2" y="${y - 2}" fill="#00e5ff" font-size="11" font-family="Helvetica">${y}|${Math.round(y * k)}</text>`;
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`);
    let img = sharp(await sharp(inp).resize(W, H).composite([{ input: svg }]).png().toBuffer());
    const c = reg('crop'); if (c) img = img.extract({ left: c[0], top: c[1], width: c[2], height: c[3] });
    await img.jpeg({ quality: 88 }).toFile(o); out({ file: o, scale: r2(k), size: [W, H] });
  },
  async check() {
    const A = stats(await load(pos[0]), reg('region')), S = stats(await load(opts.to), reg('refRegion'));
    out({ file: pos[0], to: opts.to, region: reg('region'), refRegion: reg('refRegion'), da: r2(A.a - S.a), db: r2(A.b - S.b), dLp50: r2(A.Lp50 - S.Lp50),
      pass: Math.abs(A.b - S.b) <= 4 && Math.abs(A.Lp50 - S.Lp50) <= 3, neutrals: [S.n, A.n] });
  },
  async wb() {
    const A = stats(await load(pos[0]), reg('region')), S = stats(await load(opts.to), reg('refRegion'));
    const clamp = (v) => Math.max(0.97, Math.min(1.03, v));
    const sm = (S.rgb[0] + S.rgb[1] + S.rgb[2]) / 3, cm = (A.rgb[0] + A.rgb[1] + A.rgb[2]) / 3;
    const g = [0, 1, 2].map((k) => clamp((S.rgb[k] / sm) / (A.rgb[k] / cm)));
    const y = (L) => (L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3);
    let gam = 1; if (opts.gamma) gam = Math.max(0.85, Math.min(1.15, Math.log(y(S.Lp50)) / Math.log(y(A.Lp50))));
    const { data, info } = await sharp(pos[0]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const ob = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) ob[i + k] = enc(Math.min(1, lin[data[i + k]] * g[k]) ** gam);
    await sharp(ob, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(opts.out);
    const B = stats(await load(opts.out), reg('region'));
    out({ file: opts.out, gains: g.map((v) => Math.round(v * 1000) / 1000), gamma: r2(gam), before: { db: r2(A.b - S.b), dLp50: r2(A.Lp50 - S.Lp50) }, after: { db: r2(B.b - S.b), dLp50: r2(B.Lp50 - S.Lp50) } });
  },
  async horizon() {
    const im = await load(pos[0], 1200); const { data, w, h, ch } = im;
    const y0 = Math.round(num('y0', 0.12) * h), y1 = Math.round(num('y1', 0.6) * h);
    const Y = (x, y) => { const i = (y * w + x) * ch; return 0.2126 * lin[data[i]] + 0.7152 * lin[data[i + 1]] + 0.0722 * lin[data[i + 2]]; };
    const ys = [], xs = [];
    for (let x = 4; x < w - 4; x += 4) {
      let best = 0, by = -1;
      for (let y = y0 + 3; y < y1 - 3; y++) {
        let up = 0, dn = 0; for (let d = 1; d <= 3; d++) for (let dx = -2; dx <= 2; dx++) { up += Y(x + dx, y - d); dn += Y(x + dx, y + d); }
        const gdiff = (up - dn) / 15; if (gdiff > best) { best = gdiff; by = y; }
      }
      if (by > 0 && best > 0.01) { xs.push(x); ys.push(by); }
    }
    const med = pct(ys, 50);
    // МНК по точкам у медианы (± 4 % высоты), чтобы отбросить кроны/деревья
    const P = xs.map((x, i) => [x, ys[i]]).filter(([, y]) => Math.abs(y - med) < 0.04 * h);
    const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n;
    const sl = P.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / P.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    out({ file: pos[0], horizonY: r2(med / h * 100) / 100, horizonY_fit_center: Math.round((my + sl * (w / 2 - mx)) / h * 1000) / 1000, tiltDeg: r2(Math.atan(sl) * 180 / Math.PI), inliers: n, columns: xs.length,
      pass: med / h >= 0.30 && med / h <= 0.36 && Math.abs(Math.atan(sl) * 180 / Math.PI) <= 0.5 });
  },
  async dodge() {
    const [inp, o] = pos; const meta = await sharp(inp).metadata(); const W = meta.width, H = meta.height;
    const poly = String(opts.poly).split(';').map((p) => p.split(',').map(Number));
    const [rx, ry, rw, rh] = reg('ref'); const fe = num('feather', 24);
    const { data } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const lum = (i) => 0.2126 * lin[data[i]] + 0.7152 * lin[data[i + 1]] + 0.0722 * lin[data[i + 2]];
    // эталон — освещённый участок
    let er = 0, eg = 0, eb = 0, en = 0;
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) { const i = (y * W + x) * 3; er += lin[data[i]]; eg += lin[data[i + 1]]; eb += lin[data[i + 2]]; en++; }
    const ref = [er / en, eg / en, eb / en]; const refY = 0.2126 * ref[0] + 0.7152 * ref[1] + 0.0722 * ref[2];
    // маска многоугольника (растушёвка)
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="black"/><polygon points="${poly.map((p) => p.join(',')).join(' ')}" fill="white"/></svg>`);
    const pm = await sharp(await sharp(svg).flatten({ background: '#000' }).png().toBuffer()).blur(fe / 2).removeAlpha().toColourspace('b-w').raw().toBuffer();
    // тень = яркость ниже lo·эталона → 1, выше hi·эталона → 0; цвет тени — средний по ядру маски
    const lo = num('lo', 0.55), hi = num('hi', 0.9);
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const lm = new Float32Array(W * H); let sr = 0, sg = 0, sb = 0, sn = 0;
    for (let p = 0, i = 0; p < W * H; p++, i += 3) { if (pm[p] < 8) continue; const v = 1 - sm(lo * refY, hi * refY, lum(i)); lm[p] = v * pm[p] / 255;
      if (lm[p] > 0.8) { sr += lin[data[i]]; sg += lin[data[i + 1]]; sb += lin[data[i + 2]]; sn++; } }
    const sh = [sr / sn, sg / sn, sb / sn]; const gmax = num('max', 2.2);
    const gain = [0, 1, 2].map((k) => Math.min(gmax, ref[k] / sh[k]));
    // мягкая маска яркости — размыть, чтобы не было ореолов по травинкам
    const lmU8 = Uint8Array.from(lm, (v) => Math.round(v * 255));
    const lmB = await sharp(Buffer.from(lmU8.buffer), { raw: { width: W, height: H, channels: 1 } }).blur(Math.max(1, fe / 3)).toColourspace('b-w').raw().toBuffer();
    if (lmB.length !== W * H) throw new Error('mask channels ' + lmB.length / (W * H));
    const ob = Buffer.alloc(W * H * 3); let area = 0;
    for (let p = 0, i = 0; p < W * H; p++, i += 3) { const m = Math.min(lmB[p], pm[p]) / 255; if (m > 0.5) area++;
      for (let k = 0; k < 3; k++) ob[i + k] = enc(lin[data[i + k]] * (1 + (gain[k] - 1) * m)); }
    await sharp(ob, { raw: { width: W, height: H, channels: 3 } }).png().toFile(o);
    out({ file: o, gain: gain.map(r2), rawRatio: [0, 1, 2].map((k) => r2(ref[k] / sh[k])), refY: Math.round(refY * 1000) / 1000, shadowCore: sn, areaPct: r2(area / (W * H) * 100) });
  },
};
if (!CMDS[cmd]) { out({ cmds: Object.keys(CMDS) }); process.exit(cmd ? 1 : 0); }
CMDS[cmd]().catch((e) => { console.error(e.message); process.exit(1); });
