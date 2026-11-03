// Локальная ретушь (0 кр.): вставка недостающего этажа в дома кадра vl-EXT (паспорт: 4 эт. + ДнК).
// Для каждого столбца фасада: этаж под аттиком [y4, y3) дублируется над собой; от аттика [yb, y4) остаётся
// верхняя доля PAR (парапет), всё выше (терраса, ДнК, деревья) поднимается на s = p + PAR·b − b.
// Выше ограждения террасы сдвиг сглажен по x (±SM px), чтобы ДнК не ломались на углах фасада.
// Небо не трогаем: где сдвинутый пиксель ≈ исходному (ΣΔRGB < THR), остаётся исходный.
// Запуск: node storey-insert.cjs <in.png> <segs.json> <out.png> [PAR=0.35] [THR=14] [SM=40]
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, segsFile, outp, parArg, thrArg, smArg] = process.argv;
const PAR = Number(parArg || 0.35), THR = Number(thrArg || 14), SM = Number(smArg || 40);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3;
  const out = Buffer.from(data);
  const segs = JSON.parse(fs.readFileSync(segsFile, 'utf8'));
  const lerp = (a, b, t) => a + (b - a) * t;
  // поколоночные параметры
  const col = new Array(W).fill(null);
  for (const s of segs) {
    for (let x = s.x0; x <= s.x1; x++) {
      const t = (x - s.x0) / (s.x1 - s.x0);
      const y4 = lerp(s.y4[0], s.y4[1], t), yb = lerp(s.yb[0], s.yb[1], t), y3 = s.y3;
      const p = y3 - y4, b = y4 - yb;
      col[x] = { y4, yb, p, b, s: p + PAR * b - b, seg: s.name, edge: false };
    }
    const fe = s.feather || 0; // затухание сдвига за свободным краем дома (только выше верха аттика)
    for (let d = 1; d <= fe; d++) for (const x of s.featherSide === 'left' ? [s.x0 - d] : [s.x1 + d]) {
      if (x < 0 || x >= W || col[x]) continue;
      const ref = col[s.featherSide === 'left' ? s.x0 : s.x1];
      col[x] = { ...ref, s: ref.s * (1 - d / (fe + 1)), edge: true };
    }
  }
  // сглаженный сдвиг для зоны выше ограждения
  const sHigh = new Array(W).fill(null);
  for (let x = 0; x < W; x++) {
    if (!col[x]) continue; let a = 0, n = 0;
    for (let k = -SM; k <= SM; k++) { const c = col[x + k]; if (c) { a += c.s; n++; } }
    sHigh[x] = a / n;
  }
  const sample = (x, y) => {
    const y0 = Math.floor(y), t = y - y0; const a = (Math.max(0, Math.min(H - 1, y0)) * W + x) * C, b = (Math.max(0, Math.min(H - 1, y0 + 1)) * W + x) * C;
    return [data[a] * (1 - t) + data[b] * t, data[a + 1] * (1 - t) + data[b + 1] * t, data[a + 2] * (1 - t) + data[b + 2] * t];
  };
  const mids = {};
  for (let x = 0; x < W; x++) {
    const c = col[x]; if (!c) continue;
    if (!c.edge) {
      for (let y = Math.ceil(c.y4 - c.p); y < Math.ceil(c.y4); y++) { // копия этажа
        const v = sample(x, y + c.p); const i = (y * W + x) * C; for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]);
      }
    }
    const yRail = c.yb - 0.3 * c.p; // верх ограждения террасы (≈ 1,1 м)
    const yEnd = c.edge ? Math.floor(c.yb - c.s) : Math.ceil(c.y4 - c.p);
    for (let y = Math.max(0, Math.floor(c.yb - c.s - 300)); y < yEnd; y++) {
      const sh = (y + c.s < yRail) ? sHigh[x] : c.s;
      const v = sample(x, y + sh); const i = (y * W + x) * C;
      const dv = Math.abs(v[0] - data[i]) + Math.abs(v[1] - data[i + 1]) + Math.abs(v[2] - data[i + 2]);
      if (dv < THR) continue;
      for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]);
    }
    if (!mids[c.seg]) mids[c.seg] = { x, y4: +c.y4.toFixed(1), yb: +c.yb.toFixed(1), p: +c.p.toFixed(1), s: +c.s.toFixed(1) };
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, PAR, THR, SM, first: mids }));
})();
