// Локальная ретушь (0 кр.): свести цвет правки к базе — линейно по каналам (out = a·in + b), a и b — МНК по средним
// значениям каналов в наборе неизменённых областей (одинаковых по содержанию в обоих кадрах; кадры совмещены).
// Запуск: node color-match.cjs <base.png> <edit.png> <out.png> x,y,w,h [x,y,w,h …]
const sharp = require('./node_modules/sharp');
const [, , basePath, editPath, outp, ...rects] = process.argv;
(async () => {
  const A = await sharp(basePath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const B = await sharp(editPath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = A.info.width; const R = rects.map((r) => r.split(',').map(Number));
  const coef = [0, 1, 2].map((k) => {
    // по каждой области — 9 подблоков: средние базы (y) и правки (x)
    const X = [], Y = [];
    for (const [x0, y0, w, h] of R) for (let by = 0; by < 3; by++) for (let bx = 0; bx < 3; bx++) {
      let sa = 0, sb = 0, n = 0;
      for (let y = y0 + Math.floor(by * h / 3); y < y0 + Math.floor((by + 1) * h / 3); y++) for (let x = x0 + Math.floor(bx * w / 3); x < x0 + Math.floor((bx + 1) * w / 3); x++) { const i = (y * W + x) * 3 + k; sa += A.data[i]; sb += B.data[i]; n++; }
      X.push(sb / n); Y.push(sa / n);
    }
    const n = X.length, mx = X.reduce((s, v) => s + v, 0) / n, my = Y.reduce((s, v) => s + v, 0) / n;
    const a = X.reduce((s, v, i) => s + (v - mx) * (Y[i] - my), 0) / X.reduce((s, v) => s + (v - mx) ** 2, 0);
    return { a: +a.toFixed(4), b: +(my - a * mx).toFixed(2) };
  });
  const out = Buffer.alloc(B.data.length);
  for (let i = 0; i < B.data.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, Math.round(coef[k].a * B.data[i + k] + coef[k].b)));
  await sharp(out, { raw: { width: B.info.width, height: B.info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, coef }));
})();
