#!/usr/bin/env node
// QA рамы (90 §90.14 п. 12, поля — §90.9): то, что в tools.mjs называлось бы `zones --frame`.
// Отдельный файл группы G, чтобы не трогать общий tools.mjs параллельно с другими группами.
//   node frame-zones.mjs <in> [--out overlay.jpg] [--json]
// Ключ — как в import-media (§90.9): k = smoothstep(40, 100, G − max(R, B)).
// Меряем по профилям доли ключа (k ≥ 0,5) в строках/столбцах:
//   правая вертикаль рамы 8–12 % ширины, перекладина (верх) 12–17 % высоты,
//   подоконник (низ стекла) 84–88 %, штора слева 6–9 % ширины.
// Ровность ключа: внутри стекла (эрозия 12 px) доля k < 0,98, ΔE разброс, «дыры» (k < 0,5).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const inp = argv[0];
const opt = (k) => { const i = argv.indexOf('--' + k); return i < 0 ? undefined : argv[i + 1]; };
if (!inp || !fs.existsSync(inp)) { console.error('usage: frame-zones.mjs <in> [--out f]'); process.exit(1); }

const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, C = info.channels;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const K = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) { const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2]; K[i] = ss(40, 100, g - Math.max(r, b)); }
const key = (i) => K[i] >= 0.5;

// профили: доля ключа в столбце (по средней полосе строк 25–75 %) и в строке (по средней полосе столбцов 25–75 %)
const colFrac = new Float32Array(W), rowFrac = new Float32Array(H);
const ry0 = Math.round(H * 0.25), ry1 = Math.round(H * 0.75), cx0 = Math.round(W * 0.25), cx1 = Math.round(W * 0.75);
for (let x = 0; x < W; x++) { let n = 0; for (let y = ry0; y < ry1; y++) if (key(y * W + x)) n++; colFrac[x] = n / (ry1 - ry0); }
for (let y = 0; y < H; y++) { let n = 0; for (let x = cx0; x < cx1; x++) if (key(y * W + x)) n++; rowFrac[y] = n / (cx1 - cx0); }
const first = (arr, th) => { for (let i = 0; i < arr.length; i++) if (arr[i] >= th) return i; return -1; };
const last = (arr, th) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] >= th) return i; return -1; };
const x0 = first(colFrac, 0.5), x1 = last(colFrac, 0.5), y0 = first(rowFrac, 0.5), y1 = last(rowFrac, 0.5);
const r1 = (v) => Math.round(v * 1000) / 10; // %
const fields = {
  curtainLeftPct: { v: r1(x0 / W), range: [6, 9] },
  frameRightPct: { v: r1((W - 1 - x1) / W), range: [8, 12] },
  transomTopPct: { v: r1(y0 / H), range: [12, 17] },
  sillPct: { v: r1((y1 + 1) / H), range: [84, 88] },
};
for (const f of Object.values(fields)) f.pass = f.v >= f.range[0] && f.v <= f.range[1];

// внутренние перемычки/импосты внутри стекла: провалы профиля столбцов/строк внутри [x0, x1] / [y0, y1]
const gaps = (arr, a, b) => { const g = []; let s = -1; for (let i = a; i <= b; i++) { if (arr[i] < 0.5) { if (s < 0) s = i; } else if (s >= 0) { g.push([s, i - 1]); s = -1; } } return g.filter(([p, q]) => q - p >= 3); };
const innerCols = gaps(colFrac, x0, x1), innerRows = gaps(rowFrac, y0, y1);

// ровность ключа: внутри прямоугольника стекла, отступ 12 px от краёв
const m = 12; let n = 0, soft = 0, holes = 0; let sr = 0, sg = 0, sb = 0, sr2 = 0, sg2 = 0, sb2 = 0;
for (let y = y0 + m; y <= y1 - m; y++) for (let x = x0 + m; x <= x1 - m; x++) {
  const i = y * W + x; n++;
  if (K[i] < 0.98) soft++; if (K[i] < 0.5) holes++;
  const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2];
  sr += r; sg += g; sb += b; sr2 += r * r; sg2 += g * g; sb2 += b * b;
}
const mean = [sr / n, sg / n, sb / n].map((v) => Math.round(v * 10) / 10);
const sd = [Math.sqrt(sr2 / n - (sr / n) ** 2), Math.sqrt(sg2 / n - (sg / n) ** 2), Math.sqrt(sb2 / n - (sb / n) ** 2)].map((v) => Math.round(v * 10) / 10);
const keyQ = { glassBox: [x0, y0, x1, y1], meanRGB: mean, sdRGB: sd, softPct: r1(soft / n), holesPct: r1(holes / n),
  innerMullionsCols: innerCols, innerMullionsRows: innerRows };
keyQ.pass = keyQ.softPct <= 0.5 && keyQ.holesPct <= 0.2 && innerCols.length === 0 && innerRows.length === 0;

// зелёный спилл на раме/шторе вне ключа (k = 0, но G заметно > max(R,B))
let spill = 0, nonKey = 0;
for (let i = 0; i < W * H; i++) if (K[i] === 0) { nonKey++; const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2]; if (g - Math.max(r, b) > 15) spill++; }
const spillPct = r1(spill / nonKey);

const res = { file: inp, size: [W, H], fields, key: keyQ, spillOutsideKeyPct: spillPct,
  pass: Object.values(fields).every((f) => f.pass) && keyQ.pass };

// оверлей: ключ — пурпур, измеренные линии и допуски
const o = opt('out') || inp.replace(/\.(png|jpe?g)$/i, '') + '.frame.jpg';
const sw = 1600, sc = sw / W, sh = Math.round(H * sc);
const L = (x1_, y1_, x2_, y2_, c, w = 2) => `<line x1="${x1_ * sc}" y1="${y1_ * sc}" x2="${x2_ * sc}" y2="${y2_ * sc}" stroke="${c}" stroke-width="${w}"/>`;
const band = (ax, a, b, c) => ax === 'x' ? `<rect x="${a * sw}" y="0" width="${(b - a) * sw}" height="${sh}" fill="${c}" opacity="0.18"/>` : `<rect x="0" y="${a * sh}" width="${sw}" height="${(b - a) * sh}" fill="${c}" opacity="0.18"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}">`
  + band('x', 0.06, 0.09, '#ffcc00') + band('x', 0.88, 0.92, '#ffcc00') + band('y', 0.12, 0.17, '#ffcc00') + band('y', 0.84, 0.88, '#ffcc00')
  + L(x0, 0, x0, H, '#ff0055') + L(x1 + 1, 0, x1 + 1, H, '#ff0055') + L(0, y0, W, y0, '#ff0055') + L(0, y1 + 1, W, y1 + 1, '#ff0055') + '</svg>';
const vis = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { const k = K[i]; const soft_ = k > 0.02 && k < 0.98;
  vis[i * 3] = soft_ ? 255 : data[i * C]; vis[i * 3 + 1] = soft_ ? 0 : data[i * C + 1]; vis[i * 3 + 2] = soft_ ? 255 : data[i * C + 2]; }
await sharp(vis, { raw: { width: W, height: H, channels: 3 } }).resize(sw, sh).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 85 }).toFile(o);
res.overlay = o;
process.stdout.write(JSON.stringify(res, null, 1) + '\n');
