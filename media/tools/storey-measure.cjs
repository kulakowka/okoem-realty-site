// Замер линий фасада для вставки этажа: y4 (низ аттика), yb (верх аттика), y3 (низ межэтажного пояса)
const sharp = require('./node_modules/sharp');
const [, , file, segJson] = process.argv;
(async () => {
  const { data, info } = await sharp(file).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width; const L = (x, y) => data[y * W + x];
  const segs = JSON.parse(segJson);
  for (const s of segs) {
    const pts = [];
    for (let x = s.x0 + 3; x <= s.x1 - 3; x += 4) {
      const y4e = s.y4a + (s.y4b - s.y4a) * (x - s.x0) / (s.x1 - s.x0);
      const p = s.y3 - y4e;
      let best = 0, by = null;
      for (let y = Math.round(y4e - 1.0 * p); y <= Math.round(y4e - 0.3 * p); y++) {
        let a = 0, b = 0; for (let dx = -3; dx <= 3; dx++) { a += L(x + dx, y - 2) + L(x + dx, y - 1); b += L(x + dx, y + 1) + L(x + dx, y + 2); }
        const g = (b - a) / 14; if (g > best) { best = g; by = y; }
      }
      if (by !== null && best > 12) pts.push([x, by, Math.round(best)]);
    }
    // robust line fit: iterate LSQ with outlier rejection
    let P = pts.slice();
    for (let it = 0; it < 4; it++) {
      const n = P.length; const mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n;
      const k = P.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / P.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
      const c = my - k * mx; const res = P.map((p) => Math.abs(p[1] - (k * p[0] + c)));
      const med = res.slice().sort((a, b) => a - b)[Math.floor(res.length / 2)];
      s.fit = { k: +k.toFixed(4), c: +c.toFixed(2), n: P.length, med: +med.toFixed(2), ybA: +(k * s.x0 + c).toFixed(1), ybB: +(k * s.x1 + c).toFixed(1) };
      P = P.filter((p, i) => res[i] <= Math.max(2, 2.5 * med));
    }
    console.log(s.name, JSON.stringify(s.fit));
  }
})();
