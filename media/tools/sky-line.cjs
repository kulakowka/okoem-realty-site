// Линия неба/земли плиты вида: поколоночно первая строка сверху с L* < thr; медиана (доля высоты) и наклон по МНК (°).
// Запуск: node sky-line.cjs <in.png> [thr=85]
const sharp = require('./node_modules/sharp');
const [, , inp, thrArg] = process.argv; const thr = Number(thrArg || 85);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const L = (r, g, b) => { const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height;
  const ys = [];
  for (let x = 0; x < W; x += 4) { let y = 0; for (; y < H; y++) { const i = (y * W + x) * 3; if (L(data[i], data[i + 1], data[i + 2]) < thr) break; } ys.push([x, y]); }
  const s = ys.map((p) => p[1]).sort((a, b) => a - b); const med = s[Math.floor(s.length / 2)];
  // наклон: по нижней огибающей (дальний лес) — МНК по точкам в пределах ±40 px от медианы
  const P = ys.filter((p) => Math.abs(p[1] - med) < 40); const n = P.length; const mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n;
  const k = P.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / P.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  console.log(JSON.stringify({ file: inp, horizonY: +(med / H).toFixed(3), medianPx: med, tiltDeg: +(Math.atan(k) * 180 / Math.PI).toFixed(2), used: n, of: ys.length }));
})();
