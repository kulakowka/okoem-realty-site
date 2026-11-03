// Локальная ретушь (0 кр.): убрать листву из полосы неба, заменить синтезом неба (2D-полином по пикселям неба + шум).
// Маска: выше кромки кроны y_c(x) — небо; в переходе [y_c − T0, y_c + T1] плотная листва (вес по L* и зелёности) остаётся;
// столбцы keep[] (ствол) — без изменений. Запуск: node sky-fill.cjs <in.png> <params.json> <out.png>
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const Lstar = (r, g, b) => { const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } } const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; } return x; }
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.from(data);
  const [fx0, fy0, fx1, fy1] = P.fitBox; // где искать пиксели неба для подгонки
  const basis = (x, y) => { const u = x / W, v = y / H; return [1, u, v, u * u, u * v, v * v, u * u * v, u * v * v]; };
  const nb = 8; const AtA = Array.from({ length: nb }, () => new Array(nb).fill(0)); const Atb = [0, 1, 2].map(() => new Array(nb).fill(0));
  let n = 0;
  for (let y = fy0; y < fy1; y += 2) for (let x = fx0; x < fx1; x += 2) {
    const i = (y * W + x) * 3; const r = data[i], g = data[i + 1], b = data[i + 2];
    const L = Lstar(r, g, b); if (L < P.skyMinL || Math.max(r, g, b) - Math.min(r, g, b) > P.skyMaxSpread) continue;
    // окрестность 5×5 должна быть небом (не просвет в листве со смесью)
    let ok = true; for (let dy = -2; dy <= 2 && ok; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || xx >= W || yy >= H) continue; const j = (yy * W + xx) * 3; if (Lstar(data[j], data[j + 1], data[j + 2]) < P.skyMinL - 2) { ok = false; break; } }
    if (!ok) continue;
    const f = basis(x, y); for (let a = 0; a < nb; a++) { for (let c = 0; c < nb; c++) AtA[a][c] += f[a] * f[c]; for (let k = 0; k < 3; k++) Atb[k][a] += f[a] * data[i + k]; } n++;
  }
  const coef = [0, 1, 2].map((k) => solve(AtA.map((r) => r.slice()), Atb[k].slice()));
  const sky = (x, y) => { const f = basis(x, y); return coef.map((c) => c.reduce((s, v, i) => s + v * f[i], 0)); };
  // шум неба: СКО остатка в чистом окне
  let s2 = 0, ns = 0; const [nx0, ny0, nx1, ny1] = P.noiseBox;
  for (let y = ny0; y < ny1; y++) for (let x = nx0; x < nx1; x++) { const i = (y * W + x) * 3; const sv = sky(x, y); const d = (data[i] + data[i + 1] + data[i + 2] - sv[0] - sv[1] - sv[2]) / 3; s2 += d * d; ns++; }
  const sigma = Math.sqrt(s2 / ns);
  let seed = 2611; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // кромка кроны: кусочно-линейная по точкам + низкочастотный шум
  const edge = (x) => { const pts = P.edge; if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1]); } return pts[pts.length - 1][1]; };
  const wob = (x) => P.wobble * (Math.sin(x / 23.0) * 0.5 + Math.sin(x / 9.3 + 1.7) * 0.3 + Math.sin(x / 41 + 0.4) * 0.2);
  const keep = (x) => P.keep.some(([a, b]) => x >= a && x <= b);
  // карта плотности листвы (размытая), чтобы кромка шла по комкам, а не по отдельным пикселям
  const fm = Buffer.alloc(W * H);
  for (let j = 0; j < W * H; j++) { const r = data[j * 3], g = data[j * 3 + 1], b = data[j * 3 + 2]; fm[j] = Math.round(255 * smooth(P.fgL[0], P.fgL[1], Lstar(r, g, b)) * smooth(P.fgRG[0], P.fgRG[1], r - g)); }
  const D = await sharp(fm, { raw: { width: W, height: H, channels: 1 } }).blur(P.densitySigma || 2.5).extractChannel(0).raw().toBuffer();
  const lobes = P.lobes || [];
  const env = (x) => { let e = P.envDefault; for (const [c, top, rad] of lobes) { const d = Math.abs(x - c); if (d < rad) e = Math.min(e, top + rad - Math.sqrt(rad * rad - d * d)); } return e; };
  const [X0, X1] = P.xRange; let changed = 0;
  for (let x = X0; x <= X1; x++) {
    if (keep(x)) continue;
    const yc = (lobes.length ? env(x) : edge(x)) + wob(x);
    for (let y = 0; y < Math.min(H, yc + (P.levelSet ? P.levelSet[0] * 2 : P.T1)); y++) {
      const i = (y * W + x) * 3; const r = data[i], g = data[i + 1], b = data[i + 2];
      const fol = D[y * W + x] / 255;
      // 1 — небо, 0 — исходник
      let m;
      if (P.levelSet) { const [T, A] = P.levelSet; const phi = (yc - y) / T + A * (0.5 - fol); m = smooth(-0.5, 0.5, phi); }
      else if (y < yc - P.T0) m = 1; else { const t = (y - (yc - P.T0)) / (P.T0 + P.T1); m = 1 - smooth(0, 1, t); m = m * (1 - smooth(P.dense[0], P.dense[1], fol)); }
      // мягкий край у сохранённых столбцов
      for (const [a, bb] of P.keep) { const d = x < a ? a - x : x - bb; if (d > 0 && d < P.keepFeather) m *= d / P.keepFeather; }
      if (m <= 0) continue;
      const sv = sky(x, y); const nz = gauss() * sigma;
      for (let k = 0; k < 3; k++) out[i + k] = Math.round(Math.max(0, Math.min(255, data[i + k] * (1 - m) + (sv[k] + nz) * m)));
      changed++;
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, skySamples: n, sigma: +sigma.toFixed(2), changed }));
})();
