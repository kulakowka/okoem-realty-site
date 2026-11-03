// Локальная ретушь (0 кр.): вклеить пиксели донора (совмещённого кадра того же места) внутри многоугольника.
// Запуск: node paste-poly.cjs <donor.png> <target.png> <out.png> "x,y;x,y;…" [feather=2] [dy=0]
// dy ≠ 0 — донор берётся со сдвигом по y (для синтеза полосы этажа из соседнего этажа того же фасада).
const sharp = require('./node_modules/sharp');
const [, , donorPath, targetPath, outp, polyArg, feArg, dyArg] = process.argv;
const FE = Number(feArg || 2), DY = Number(dyArg || 0);
const P = polyArg.split(';').map((s) => s.split(',').map(Number));
(async () => {
  const D = await sharp(donorPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const T = await sharp(targetPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = T.info.width, H = T.info.height;
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="black"/><polygon points="${P.map((p) => p.join(',')).join(' ')}" fill="white"/></svg>`);
  let m = sharp(svg).flatten({ background: '#000' });
  if (FE > 0) m = sharp(await m.png().toBuffer()).blur(Math.max(0.3, FE / 2));
  const M = await m.removeAlpha().toColourspace('b-w').raw().toBuffer();
  const out = Buffer.from(T.data); let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = M[y * W + x] / 255; if (k <= 0) continue; const ys = Math.max(0, Math.min(H - 1, y + DY));
    const i = (y * W + x) * 3, j = (ys * W + x) * 3; n++;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(T.data[i + c] * (1 - k) + D.data[j + c] * k);
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, points: P.length, areaPct: +(100 * n / (W * H)).toFixed(2), feather: FE, dy: DY }));
})();
