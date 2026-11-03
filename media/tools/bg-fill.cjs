// Локальная ретушь (0 кр.): заливка прямоугольника гладким фоном по строкам — линейная интерполяция между
// полосами-образцами слева и справа (по 4 px), шум σ по образцам; растушёвка сверху/слева/справа, низ — жёсткий
// (новая линия кровли). Опционально — тонкий блик кромки кровли на заданных отрезках нижней строки.
//   node bg-fill.cjs <in> <out> x0,y0,x1,y1 [feather=3] [rim=x0-x1;x0-x1…]
// Для G-OFFICE: срезать башни макета до кровель соседних корпусов (паспорт бренда — 4–9 эт.).
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, feArg, rimArg] = process.argv;
const [X0, Y0, X1, Y1] = rect.split(',').map(Number); const fe = Number(feArg || 3);
const rims = (rimArg || '').split(';').filter(Boolean).map((s) => s.split('-').map(Number));
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, C = info.channels; const px = (x, y, k) => data[(y * W + x) * C + k];
  let seed = 9071; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // шум фона: σ отклонений от среднего по образцам (по строкам)
  let s2 = 0, n = 0;
  for (let y = Y0; y <= Y1; y++) for (const xs of [X0 - 4, X1 + 1]) { let m = 0; for (let d = 0; d < 4; d++) m += px(xs + d, y, 1); m /= 4; for (let d = 0; d < 4; d++) { s2 += (px(xs + d, y, 1) - m) ** 2; n++; } }
  const sigma = Math.sqrt(s2 / n);
  const out = Buffer.from(data);
  for (let y = Y0 - fe; y <= Y1; y++) {
    const L = [0, 1, 2].map((k) => { let m = 0; for (let d = 1; d <= 4; d++) m += px(X0 - fe - d, y, k); return m / 4; });
    const R = [0, 1, 2].map((k) => { let m = 0; for (let d = 1; d <= 4; d++) m += px(X1 + fe + d, y, k); return m / 4; });
    for (let x = X0 - fe; x <= X1 + fe; x++) {
      const t = (x - (X0 - fe - 2.5)) / ((X1 + fe + 2.5) - (X0 - fe - 2.5));
      const wx = Math.min(1, (x - (X0 - fe)) / fe, ((X1 + fe) - x) / fe); const wy = Math.min(1, (y - (Y0 - fe)) / fe);
      const w = Math.max(0, Math.min(1, wx, wy)); if (w <= 0) continue;
      const nz = gauss() * sigma;
      for (let k = 0; k < 3; k++) { const bg = L[k] + (R[k] - L[k]) * t + nz; const i = (y * W + x) * C + k; out[i] = Math.max(0, Math.min(255, Math.round(data[i] * (1 - w) + bg * w))); }
    }
  }
  // блик кромки кровли на строке Y1 + 1 (верх оставшейся части), 35 % к светлому тону макета
  for (const [a, b] of rims) for (let x = a; x <= b; x++) { const i = ((Y1 + 1) * W + x) * C; const tone = [242, 234, 224]; for (let k = 0; k < 3; k++) out[i + k] = Math.round(out[i + k] * 0.65 + tone[k] * 0.35); }
  await sharp(out, { raw: { width: W, height: info.height, channels: C } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [X0, Y0, X1, Y1], feather: fe, sigma: Math.round(sigma * 100) / 100, rims, areaPct: Math.round((X1 - X0 + 1) * (Y1 - Y0 + 1) / (W * info.height) * 10000) / 100 }));
})();
