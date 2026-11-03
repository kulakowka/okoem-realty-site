// Локальная ретушь (0 кр.): залить прямоугольник интерполяцией его рамки (среднее горизонтальной и вертикальной
// линейных интерполяций) + монохромное зерно σ; для мелких дефектов на ровном фоне (табло, табличка).
// node border-fill.cjs <in> <out> x,y,w,h [sigma=2] [seed=7]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, sgA, sdA] = process.argv;
const [x0, y0, w, h] = rect.split(',').map(Number); const SG = Number(sgA || 2); let seed = Number(sdA || 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, C = 3; const out = Buffer.from(data);
  const px = (x, y, k) => data[(y * W + x) * C + k];
  const x1 = x0 + w, y1 = y0 + h; // рамка: столбцы x0−1, x1; строки y0−1, y1
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const tx = (x - x0 + 1) / (w + 1), ty = (y - y0 + 1) / (h + 1); const n = gauss() * SG;
    for (let k = 0; k < 3; k++) {
      const hv = px(x0 - 1, y, k) * (1 - tx) + px(x1, y, k) * tx;
      const vv = px(x, y0 - 1, k) * (1 - ty) + px(x, y1, k) * ty;
      out[(y * W + x) * C + k] = Math.max(0, Math.min(255, Math.round((hv + vv) / 2 + n)));
    }
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x0, y0, w, h], sigma: SG }));
})();
