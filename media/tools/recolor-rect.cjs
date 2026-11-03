// Локальная ретушь (0 кр.): перекрасить мелкий объект в тон материала — пиксель = цвет образца × (яркость / яркость образца),
// внутри прямоугольника с растушёвкой fe px. node recolor-rect.cjs <in> <out> x,y,w,h sx,sy,sw,sh [fe=4]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, samp, feArg] = process.argv; const FE = Number(feArg || 4);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width; const out = Buffer.from(data);
  const [x0, y0, w, h] = rect.split(',').map(Number); const [sx, sy, sw, sh] = samp.split(',').map(Number);
  const L = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const m = [0, 0, 0]; let n = 0, ml = 0;
  for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) { const i = (y * W + x) * 3; for (let c = 0; c < 3; c++) m[c] += data[i + c]; ml += L(i); n++; }
  for (let c = 0; c < 3; c++) m[c] /= n; ml /= n;
  for (let y = y0 - FE; y < y0 + h + FE; y++) for (let x = x0 - FE; x < x0 + w + FE; x++) {
    const d = Math.min(x - (x0 - FE), x0 + w + FE - 1 - x, y - (y0 - FE), y0 + h + FE - 1 - y); const k = Math.min(1, d / (2 * FE));
    const i = (y * W + x) * 3; const l = L(i) / ml;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(data[i + c] * (1 - k) + Math.min(255, m[c] * l) * k);
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, sample: m.map((v) => +v.toFixed(1)), areaPct: +(100 * w * h / (W * info.height)).toFixed(3) }));
})();
