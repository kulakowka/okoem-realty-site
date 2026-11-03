// Локальная ретушь (0 кр.): залить многоугольник ровным цветом образца (среднее + шум σ образца), растушёвка края.
// vl-INT2: обложка книги с псевдотекстом. Запуск: node poly-fill.cjs <in.png> <out.png> "x,y;x,y;…" sx,sy,sw,sh [feather=1.5] [noise=1 — доля σ образца]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, polyArg, sArg, feArg, nzArg] = process.argv;
const P = polyArg.split(';').map((s) => s.split(',').map(Number));
const [sx, sy, sw, sh] = sArg.split(',').map(Number); const FE = Number(feArg || 1.5);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, out = Buffer.from(data);
  const m = [0, 0, 0], q = [0, 0, 0]; let n = 0;
  for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) { const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) { m[k] += data[i + k]; q[k] += data[i + k] ** 2; } n++; }
  const mean = m.map((v) => v / n), sd = q.map((v, k) => Math.sqrt(Math.max(0, v / n - mean[k] ** 2)));
  const sdL = ((sd[0] + sd[1] + sd[2]) / 3) * Number(nzArg || 1);
  const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const dEdge = (x, y) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [x1, y1] = P[j], [x2, y2] = P[i]; const dx = x2 - x1, dy = y2 - y1; const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))); d = Math.min(d, Math.hypot(x - x1 - t * dx, y - y1 - t * dy)); } return d; };
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); let cnt = 0;
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
    if (x < 0 || y < 0 || x >= W || y >= H || !inside(x + 0.5, y + 0.5)) continue;
    const a = Math.min(1, dEdge(x + 0.5, y + 0.5) / FE); const g = gauss() * sdL; const i = (y * W + x) * 3; cnt++;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(Math.max(0, Math.min(255, (mean[k] + g) * a + data[i + k] * (1 - a))));
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, mean: mean.map(Math.round), sd: Math.round(sdL * 10) / 10, px: cnt, share: Math.round((cnt / (W * H)) * 1e5) / 1e3 + ' %' }));
})();
