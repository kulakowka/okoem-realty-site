// Локальная ретушь (0 кр.): +1 этаж дому по перспективе фасадов (две грани, общий угол).
// Линии фасада: y(x) = yh + (yc − yh)·k(x), k = (x − xvL)/(xc − xvL) слева от угла, (xvR − x)/(xvR − xc) справа.
// Полоса верхнего этажа [y4, y4 + p) копируется над собой, парапет [ytop − m, y4) поднимается на p; выше — без изменений.
// Где задан foreground (полигоны деревьев перед домом): листва исходника остаётся поверх (вес по L* и зелёности).
// Запуск: node storey-persp.cjs <in.png> <params.json> <out.png>
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const Lstar = (r, g, b) => { const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const out = Buffer.from(data);
  const { xL, xR, xc, xvL, xvR, yh, ytopC, y4C, pC, m } = P;
  const k = (x) => (x <= xc ? (x - xvL) / (xc - xvL) : (xvR - x) / (xvR - xc));
  const line = (x, yc) => yh + (yc - yh) * k(x);
  const sample = (x, y) => { const y0 = Math.floor(y), t = y - y0; const a = (Math.min(H - 1, Math.max(0, y0)) * W + x) * 3, b = (Math.min(H - 1, Math.max(0, y0 + 1)) * W + x) * 3; return [0, 1, 2].map((c) => data[a + c] * (1 - t) + data[b + c] * t); };
  const fgW = (x, y) => {
    if (!P.foreground || !P.foreground.some((poly) => inPoly([x, y], poly))) return 0;
    const i = (y * W + x) * 3; const r = data[i], g = data[i + 1], b = data[i + 2];
    const f = smooth(P.fgL[0], P.fgL[1], Lstar(r, g, b)) * smooth(P.fgRG[0], P.fgRG[1], r - g);
    return P.fgChoke ? smooth(P.fgChoke[0], P.fgChoke[1], f) : f;
  };
  let changed = 0;
  for (let x = xL; x <= xR; x++) {
    const p = pC * k(x), y4 = line(x, y4C), yt = line(x, ytopC) - m;
    const F = P.seamFeather || 0;
    for (let y = Math.floor(yt - p); y < Math.ceil(y4 + F); y++) {
      if (y < 0) continue;
      // доля покрытия строки (антиалиас по верхней кромке)
      let cov = Math.max(0, Math.min(1, (y + 1) - (yt - p)));
      if (F > 0 && y > y4 - F) cov *= Math.max(0, Math.min(1, (y4 + F - y) / (2 * F))); // плавный шов копии и исходного этажа
      const v = sample(x, y + p);
      const f = fgW(x, y);
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) { const nv = v[c] * cov + data[i + c] * (1 - cov); out[i + c] = Math.round(data[i + c] * f + nv * (1 - f)); }
      changed++;
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, changed, pAtL: +(pC * k(xL)).toFixed(1), pAtR: +(pC * k(xR)).toFixed(1), roofNewAtC: +(line(xc, ytopC) - pC).toFixed(1) }));
})();
