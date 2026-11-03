// Локальная ретушь (0 кр.): гладкая вертикальная заливка однородного элемента (пилястра, торец стены) по столбцам —
// линейная интерполяция между средним по полосе-образцу сверху [a0, a1) и снизу [b0, b1) того же столбца + шум σ образца.
// sl-EXT r4: концевая пилястра торца К1 (x 1891–1907) в нижней части вставленного этажа.
// Запуск: node col-interp.cjs <in.png> <out.png> x0,x1 y0,y1 a0,a1 b0,b1 [seed=3]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, xs, ys, as, bs, seedS] = process.argv;
const [x0, x1] = xs.split(',').map(Number), [y0, y1] = ys.split(',').map(Number);
const [a0, a1] = as.split(',').map(Number), [b0, b1] = bs.split(',').map(Number);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, out = Buffer.from(data);
  let seed = +(seedS || 3); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  let sAll = 0, nAll = 0;
  for (let x = x0; x <= x1; x++) {
    const mean = (r0, r1) => { const m = [0, 0, 0]; for (let y = r0; y < r1; y++) for (let k = 0; k < 3; k++) m[k] += data[(y * W + x) * 3 + k]; return m.map((v) => v / (r1 - r0)); };
    const ma = mean(a0, a1), mb = mean(b0, b1);
    let s2 = 0; for (let y = a0; y < a1; y++) { const L = data[(y * W + x) * 3 + 1]; s2 += (L - ma[1]) ** 2; } const sig = Math.sqrt(s2 / (a1 - a0));
    sAll += sig; nAll++;
    const ya = (a0 + a1) / 2, yb = (b0 + b1) / 2;
    for (let y = y0; y < y1; y++) { const t = Math.max(0, Math.min(1, (y - ya) / (yb - ya))); const g = gauss() * Math.min(sig, 3);
      for (let k = 0; k < 3; k++) out[(y * W + x) * 3 + k] = Math.max(0, Math.min(255, Math.round(ma[k] * (1 - t) + mb[k] * t + g))); }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, cols: x1 - x0 + 1, rows: y1 - y0, sigmaMean: +(sAll / nAll).toFixed(2) }));
})();
