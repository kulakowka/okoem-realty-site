// Локальная ретушь (0 кр.): совместить правку с базой — масштаб + сдвиг по осям, найденные по NCC-совпадениям
// неизменённых деталей (dx = ax + bx·x, dy = ay + by·y; base-пиксель (x, y) берётся из правки в (x + dx, y + dy)).
// Полосы, которых нет в правке (по краям кадра), берутся из базы с растушёвкой fe px.
// Запуск: node align-warp.cjs <base.png> <edit.png> <out.png> ax,bx,ay,by [fe=6]
const sharp = require('./node_modules/sharp');
const [, , basePath, editPath, outp, coefs, feArg] = process.argv;
const [ax, bx, ay, by] = coefs.split(',').map(Number); const FE = Number(feArg || 6);
(async () => {
  const A = await sharp(basePath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(editPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = A.info.width, H = A.info.height, WB = B.info.width, HB = B.info.height;
  const out = Buffer.alloc(W * H * 3); let filled = 0;
  for (let y = 0; y < H; y++) {
    const ys = y + ay + by * y; const y0 = Math.floor(ys), ty = ys - y0;
    for (let x = 0; x < W; x++) {
      const xs = x + ax + bx * x; const x0 = Math.floor(xs), tx = xs - x0;
      const i = (y * W + x) * 3;
      const inside = Math.min(xs, ys, WB - 1 - xs, HB - 1 - ys); // расстояние до края правки
      if (inside < 0) { for (let k = 0; k < 3; k++) out[i + k] = A.data[i + k]; filled++; continue; }
      const p = (yy, xx) => (Math.min(HB - 1, yy) * WB + Math.min(WB - 1, xx)) * 3;
      const a = p(y0, x0), b = p(y0, x0 + 1), c = p(y0 + 1, x0), d = p(y0 + 1, x0 + 1);
      const w = Math.min(1, inside / FE);
      for (let k = 0; k < 3; k++) {
        const v = (B.data[a + k] * (1 - tx) + B.data[b + k] * tx) * (1 - ty) + (B.data[c + k] * (1 - tx) + B.data[d + k] * tx) * ty;
        out[i + k] = Math.round(v * w + A.data[i + k] * (1 - w));
      }
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, coefs: { ax, bx, ay, by }, fromBasePct: +(100 * filled / (W * H)).toFixed(2) }));
})();
