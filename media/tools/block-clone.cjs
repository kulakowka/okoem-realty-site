// Локальная ретушь (0 кр.), группа oy: перенос блока фона (лес/небо) в прямоугольник с опц. зеркалом по x и тоном.
// node block-clone.cjs <in> <out> x,y,w,h srcX,srcY [flip=0] [gain=1] [feather=6] [featherSides=lrtb]
// Источник — прямоугольник того же размера от (srcX, srcY); gain — множитель источника (одно число или r,g,b — подгонка тона неба);
// растушёвка только по перечисленным сторонам (l, r, t, b), чтобы ровный край здания оставался чётким.
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, src, flipA, gainA, feA, sidesA] = process.argv;
const [x0, y0, w, h] = rect.split(',').map(Number); const [sx0, sy0] = src.split(',').map(Number);
const FLIP = Number(flipA || 0), G = String(gainA || '1').split(',').map(Number), FE = Number(feA || 6), SIDES = sidesA || 'lrtb';
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, C = 3; const out = Buffer.from(data);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i, y = y0 + j; const si = FLIP ? (w - 1 - i) : i; const sx = sx0 + si, sy = sy0 + j;
    let a = 1;
    if (FE > 0) {
      if (SIDES.includes('l')) a = Math.min(a, (i + 1) / FE);
      if (SIDES.includes('r')) a = Math.min(a, (w - i) / FE);
      if (SIDES.includes('t')) a = Math.min(a, (j + 1) / FE);
      if (SIDES.includes('b')) a = Math.min(a, (h - j) / FE);
      a = Math.max(0, Math.min(1, a));
    }
    const o = (y * W + x) * C, s = (sy * W + sx) * C;
    for (let k = 0; k < 3; k++) out[o + k] = Math.round(data[o + k] * (1 - a) + Math.min(255, data[s + k] * (G.length === 3 ? G[k] : G[0])) * a);
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x0, y0, w, h], src: [sx0, sy0], flip: FLIP, gain: G, feather: FE, sides: SIDES }));
})();
