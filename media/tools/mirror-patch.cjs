// Локальная ретушь (0 кр.): продолжить фон зеркалом через вертикальную ось.
// node mirror-patch.cjs <in> <out> axisX x0,y0,x1,y1 [fadeX=30] [fadeY=6] [skyL=0]
// skyL > 0: заменяются только светлые пиксели (небо, яркость > skyL) — тонкие тёмные детали (ограждения) остаются.
// Пиксель (x,y) прямоугольника берётся из (2·axisX − x, y); альфа гаснет к x1 (fadeX) и к y1 (fadeY).
const sharp = require('./node_modules/sharp');
const [, , inp, outp, axisArg, rect, fxArg, fyArg, skyArg] = process.argv;
const SKY = Number(skyArg || 0);
const ax = Number(axisArg); const [x0, y0, x1, y1] = rect.split(',').map(Number);
const FX = Number(fxArg || 30), FY = Number(fyArg || 6);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, C = 3; const out = Buffer.from(data);
  const sgn = x1 >= x0 ? 1 : -1;
  for (let y = y0; y < y1; y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    const sx = Math.round(2 * ax - x); if (sx < 0 || sx >= W) continue;
    const dx = Math.abs(x - x0), L = Math.abs(x1 - x0);
    let a = dx > L - FX ? Math.max(0, (L - dx) / FX) : 1;
    if (y > y1 - FY) a *= Math.max(0, (y1 - y) / FY);
    const i = (y * W + x) * C, j = (y * W + sx) * C;
    if (SKY > 0 && 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < SKY) continue;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(data[i + k] * (1 - a) + data[j + k] * a);
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, axis: ax, rect: [x0, y0, x1, y1], FX, FY, dir: sgn }));
})();
