// Смешение двух версий кадра с растушёвкой по x (и опционально по y): out = a·(1 − w) + b·w,
// w = (1 − smoothstep(x0, x1, x)) · smoothstep(y0, y1, y). Для локализации «газонных» правок слева (0 кр.).
// Запуск: node xblend.cjs <a.png> <b.png> <out.png> x0,x1 [y0,y1]
const sharp = require('./node_modules/sharp');
const [, , A, B, O, xs, ys] = process.argv;
const [x0, x1] = xs.split(',').map(Number); const [y0, y1] = (ys || '0,1').split(',').map(Number);
const ss = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
(async () => {
  const a = await sharp(A).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const b = await sharp(B).removeAlpha().raw().toBuffer();
  const W = a.info.width, H = a.info.height, out = Buffer.from(a.data);
  for (let y = 0; y < H; y++) { const wy = ys ? ss(y0, y1, y) : 1; for (let x = 0; x < W; x++) { const w = (1 - ss(x0, x1, x)) * wy; if (w <= 0) continue;
    const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) out[i + k] = Math.round(a.data[i + k] * (1 - w) + b[i + k] * w); } }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(O);
  console.log(JSON.stringify({ out: O, x: [x0, x1], y: ys ? [y0, y1] : null }));
})();
