// Локальная ретушь (0 кр.), sl-EXT r4: дорисовать нижнюю часть вставленного этажа на торце К1 там, где источник полосы
// (x, y + p) закрыт кроной липы перед торцом. Торец — плоскость в перспективе: s(x) = (xv − x)/D, глубина u = 1/s − 1,
// высота «на углу» Yc = yh + (y − yh)/s. Простенки торца периодичны по u: пиксель простенка j берётся из того же Yc
// в простенке-образце (ближнем к углу, видимом целиком): u' = a + b·(u − u0) (для окон b = 1, a − u0 = −сдвиг).
// Полоса и шаг — те же линии y4(x), p(x), что у storey-insert-persp-fol.cjs (сегмент торца); верх кроны — та же эвристика.
// Запуск: node side-bay-fill.cjs <orig.png> <inserted.png> <cfg.json> <out.png>
//   cfg: {vp: [xv, yh], D, seg: {x0, x1, y4: [a, b], p: [a, b]}, folY0, folMargin, bays: [{name, x0, x1, u0, a, b}]}
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , origP, insP, cfgFile, outp] = process.argv;
(async () => {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const o = await sharp(origP).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ins = await sharp(insP).removeAlpha().raw().toBuffer();
  const W = o.info.width, H = o.info.height, data = o.data, out = Buffer.from(ins);
  const [xv, yh] = cfg.vp, D = cfg.D, sg = cfg.seg;
  const px = (x, y) => { const i = (y * W + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  const isFol = (q) => { const L = 0.299 * q[0] + 0.587 * q[1] + 0.114 * q[2]; return q[1] - q[2] >= 16 && q[0] - q[1] <= 12 && L < 205; };
  const folTop = (x) => { for (let y = cfg.folY0; y < H - 2; y++) { let k = 0;
    for (let d = 0; d < 3; d++) for (let dx = -1; dx <= 1; dx++) if (isFol(px(x + dx, y + d))) k++; if (k >= 2) return y; } return H; };
  const bil = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0; const r = [0, 0, 0];
    for (const [dx, dy, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]]) {
      const q = px(x0 + dx, y0 + dy); for (let k = 0; k < 3; k++) r[k] += q[k] * w; } return r; };
  const M = cfg.folMargin ?? 3; let n = 0, miss = 0; const stats = {};
  for (const b of cfg.bays) { stats[b.name] = 0;
    for (let x = b.x0; x <= b.x1; x++) {
      const t = (x - sg.x0) / (sg.x1 - sg.x0); const y4 = sg.y4[0] + (sg.y4[1] - sg.y4[0]) * t, p = sg.p[0] + (sg.p[1] - sg.p[0]) * t;
      const ft = folTop(x); const s = (xv - x) / D, u = 1 / s - 1;
      const u2 = b.a + b.b * (u - b.u0), s2 = 1 / (1 + u2), x2 = xv - D * s2; const ft2 = folTop(Math.round(x2));
      for (let y = Math.ceil(y4 - p); y < Math.ceil(y4); y++) {
        if (y + p < ft - M) continue;
        const Yc = yh + (y + p - yh) / s, y2 = yh + (Yc - yh) * s2;
        if (y2 >= ft2 - M) { miss++; continue; }
        const v = bil(x2, y2); const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]); n++; stats[b.name]++;
      }
    } }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, filled: n, missed: miss, perBay: stats }));
})();
