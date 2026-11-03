// Локальная ретушь (0 кр.): найти совмещение правки с базой по NCC-патчам и подогнать dx = ax + bx·x, dy = ay + by·y
// (формат коэффициентов align-warp.cjs). Грубый поиск на 1/4, уточнение на полном разрешении.
// Запуск: node ncc-fit.cjs <base.png> <edit.png> "x,y;x,y;…" [patch=96] [coarseR=40]
const sharp = require('./node_modules/sharp');
const [, , basePath, editPath, ptsArg, pArg, rArg] = process.argv;
const P = Number(pArg || 96), CR = Number(rArg || 40);
const pts = ptsArg.split(';').map((s) => s.split(',').map(Number));
async function gray(p, scale) {
  const m = await sharp(p).metadata();
  const w = Math.round(m.width * scale);
  const { data, info } = await sharp(p).removeAlpha().resize({ width: w }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height, sx: info.width / m.width, sy: info.height / m.height };
}
function ncc(A, ax, ay, B, bx, by, n) {
  let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, k = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X1 = ax + x, Y1 = ay + y, X2 = bx + x, Y2 = by + y;
    if (X1 < 0 || Y1 < 0 || X1 >= A.w || Y1 >= A.h || X2 < 0 || Y2 < 0 || X2 >= B.w || Y2 >= B.h) return -2;
    const a = A.d[Y1 * A.w + X1], b = B.d[Y2 * B.w + X2];
    sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; k++;
  }
  const va = saa - sa * sa / k, vb = sbb - sb * sb / k; if (va < 1e-6 || vb < 1e-6) return -2;
  return (sab - sa * sb / k) / Math.sqrt(va * vb);
}
function search(A, B, cx, cy, gx, gy, n, R) {
  let best = [-3, 0, 0];
  const ax = Math.round(cx - n / 2), ay = Math.round(cy - n / 2);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const v = ncc(A, ax, ay, B, Math.round(gx - n / 2) + dx, Math.round(gy - n / 2) + dy, n);
    if (v > best[0]) best = [v, Math.round(gx) + dx - cx, Math.round(gy) + dy - cy];
  }
  return best;
}
(async () => {
  const mA = await sharp(basePath).metadata(), mB = await sharp(editPath).metadata();
  const sx0 = mB.width / mA.width, sy0 = mB.height / mA.height;
  const A4 = await gray(basePath, 0.25), B4 = await gray(editPath, 0.25);
  const A1 = await gray(basePath, 1), B1 = await gray(editPath, 1);
  const res = [];
  for (const [x, y] of pts) {
    const c = search(A4, B4, x * 0.25, y * 0.25, x * 0.25 * sx0, y * 0.25 * sy0, Math.round(P / 4), CR);
    const gx = x + c[1] * 4 + x * (sx0 - 1), gy = y + c[2] * 4 + y * (sy0 - 1);
    const f = search(A1, B1, x, y, gx, gy, P, 6);
    res.push({ x, y, dx: f[1], dy: f[2], ncc: +f[0].toFixed(3) });
  }
  const good = res.filter((r) => r.ncc > 0.6);
  const fit = (key, axis) => { // МНК d = a + b·t
    const n = good.length; let st = 0, sd = 0, stt = 0, std = 0;
    for (const r of good) { const t = r[axis], d = r[key]; st += t; sd += d; stt += t * t; std += t * d; }
    const b = (n * std - st * sd) / (n * stt - st * st); const a = (sd - b * st) / n; return [a, b];
  };
  const [ax, bx] = fit('dx', 'x'), [ay, by] = fit('dy', 'y');
  for (const r of res) { r.resid = +Math.hypot(r.dx - (ax + bx * r.x), r.dy - (ay + by * r.y)).toFixed(2); }
  console.log(JSON.stringify({ base: [mA.width, mA.height], edit: [mB.width, mB.height], used: good.length, coefs: [ax, bx, ay, by].map((v) => +v.toFixed(5)).join(','), matches: res }, null, 0));
})();
