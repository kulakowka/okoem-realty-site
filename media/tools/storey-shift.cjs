// Локальная ретушь (0 кр.): добавить k этажей дому без аттика — всё выше линии разреза поднимается на s = k·шаг этажа.
// Для столбца x фасада: new[y] = old[y + s] при y ∈ [yT − s − m, yC − s); ниже — без изменений, поэтому k этажей
// над разрезом повторяются. yC — межэтажный пояс, s — k шагов этажа (оба линейно по грани: перспектива сохраняется,
// у камеры tilt-shift сдвиг по высоте в столбце постоянен). yT — верх силуэта дома (и всего, что над ним в этих столбцах):
// auto — первая строка ниже ylim темнее неба на delta; poly — ломаная [[x, y], …]. Выше yT − s − m кадр не трогаем.
// Запуск: node storey-shift.cjs <in.png> <segs.json> <out.png> [--debug dbg.jpg]
// segs.json: [{name, k, faces: [{x0, x1, cut: [ya, yb], s: [sa, sb]}], top: {mode: 'auto', ylim, delta, override?: [[x0, x1, y]]} | {mode: 'poly', pts}, m}]
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, segsFile, outp, dbgFlag, dbgFile] = process.argv;
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3;
  const out = Buffer.from(data);
  const gray = (x, y) => { const i = (y * W + x) * C; return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const segs = JSON.parse(fs.readFileSync(segsFile, 'utf8'));
  const dbg = [];
  const report = [];
  for (const sg of segs) {
    const cols = [];
    for (const f of sg.faces) for (let x = f.x0; x <= f.x1; x++) {
      if (cols.length && cols[cols.length - 1].x === x) continue;
      const t = (x - f.x0) / Math.max(1, f.x1 - f.x0);
      cols.push({ x, yC: lerp(f.cut[0], f.cut[1], t), s: lerp(f.s[0], f.s[1], t) });
    }
    // верх силуэта
    for (const c of cols) {
      if (sg.top.mode === 'poly') {
        const P = sg.top.pts; let y = P[0][1];
        for (let i = 0; i < P.length - 1; i++) if (c.x >= P[i][0] && c.x <= P[i + 1][0]) { y = lerp(P[i][1], P[i + 1][1], (c.x - P[i][0]) / Math.max(1, P[i + 1][0] - P[i][0])); break; }
        if (c.x > P[P.length - 1][0]) y = P[P.length - 1][1];
        c.yT = y;
      } else {
        const { ylim, delta } = sg.top; const ref = []; for (let y = ylim; y < ylim + 8; y++) ref.push(gray(c.x, y)); ref.sort((a, b) => a - b);
        const r = ref[4]; let yT = c.yC;
        for (let y = ylim + 8; y < c.yC; y++) if (gray(c.x, y) < r - delta && gray(c.x, y + 1) < r - delta) { yT = y; break; }
        c.yT = yT;
      }
    }
    if (sg.top.mode !== 'poly') { // медианный фильтр ±3 по x
      const raw = cols.map((c) => c.yT);
      cols.forEach((c, i) => { const w = raw.slice(Math.max(0, i - 3), i + 4).sort((a, b) => a - b); c.yT = w[Math.floor(w.length / 2)]; });
    }
    for (const [ox0, ox1, oy] of sg.top.override || []) for (const c of cols) if (c.x >= ox0 && c.x <= ox1) c.yT = oy; // ручная правка силуэта (соседний дом над кромкой)
    const m = sg.m ?? 2;
    for (const c of cols) {
      const y0 = Math.max(0, Math.floor(c.yT - c.s - m)), y1 = Math.ceil(c.yC - c.s);
      for (let y = y0; y < y1; y++) {
        const ys = y + c.s; const a = Math.floor(ys), tt = ys - a;
        const i = (y * W + c.x) * C, ia = (Math.min(H - 1, a) * W + c.x) * C, ib = (Math.min(H - 1, a + 1) * W + c.x) * C;
        for (let k = 0; k < 3; k++) out[i + k] = Math.round(data[ia + k] * (1 - tt) + data[ib + k] * tt);
      }
      dbg.push([c.x, c.yT, c.yC, c.s]);
    }
    const mid = cols[Math.floor(cols.length / 2)];
    report.push({ name: sg.name, k: sg.k, x: [cols[0].x, cols[cols.length - 1].x], mid: { x: mid.x, yT: +mid.yT.toFixed(1), yC: +mid.yC.toFixed(1), s: +mid.s.toFixed(1) },
      yTnew_min: Math.round(Math.min(...cols.map((c) => c.yT - c.s))) });
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  if (dbgFlag === '--debug' && dbgFile) {
    const pts = (f) => dbg.filter((_, i) => i % 3 === 0).map((d) => `${d[0]},${f(d).toFixed(1)}`).join(' ');
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <polyline points="${pts((d) => d[1])}" fill="none" stroke="#ff2d55" stroke-width="2"/>
      <polyline points="${pts((d) => d[2])}" fill="none" stroke="#00e5ff" stroke-width="2"/>
      <polyline points="${pts((d) => d[2] - d[3])}" fill="none" stroke="#ffd60a" stroke-width="2"/></svg>`);
    await sharp(data, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: svg }]).jpeg({ quality: 85 }).toFile(dbgFile);
  }
  console.log(JSON.stringify({ out: outp, segs: report }));
})();
