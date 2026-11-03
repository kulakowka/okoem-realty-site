// Локальная ретушь (0 кр.): смягчить горизонтальный шов достроенного неба — в полосе [y0, y1) кадр смешивается
// с размытой копией (σ, только небо), вес — треугольник с пиком на шве; затем монохромный шум σn.
// node seam-soften.cjs <in> <out> y0 y1 [sigma=24] [noise=0.9]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, y0a, y1a, sa, na] = process.argv; const Y0 = +y0a, Y1 = +y1a, SG = +(sa || 24), NS = +(na || 0.9);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const pad = Math.ceil(SG * 3); const t = Math.max(0, Y0 - pad), b = Math.min(H, Y1 + pad);
  const band = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).extract({ left: 0, top: t, width: W, height: b - t }).blur(SG).raw().toBuffer();
  const out = Buffer.from(data); let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const mid = (Y0 + Y1) / 2, half = (Y1 - Y0) / 2;
  for (let y = Y0; y < Y1; y++) { const k = 1 - Math.abs(y - mid) / half; for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, j = ((y - t) * W + x) * 3; const n = (rnd() + rnd() + rnd() - 1.5) * 2 * NS * k;
    for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(data[i + c] * (1 - k) + band[j + c] * k + n)));
  } }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, band: [Y0, Y1], sigma: SG }));
})();
