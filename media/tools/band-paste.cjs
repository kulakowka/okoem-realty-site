// Локальная ретушь (0 кр.): перенос горизонтальной полосы фактуры (напр. освещённый верх стриженой изгороди)
// под заданную линию: для столбца x назначения полоса [top(x), top(x) + h) ← источник (x + dx, srcY…srcY + h).
// top(x) — ломаная по точкам; низ полосы растушёван на fade px в исходник; края по x — на xfade px.
// node band-paste.cjs <in> <out> <cfg.json>
//   cfg: {tiles: [{x0, x1, dx, srcY}], top: [[x, y], …], h, fade, xfade}
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, outp, cfgFile] = process.argv;
(async () => {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.from(data);
  const top = (x) => { const P = cfg.top; if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const t = (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t; } return P[P.length - 1][1]; };
  const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  let n = 0;
  for (const tl of cfg.tiles) for (let x = tl.x0; x <= tl.x1; x++) {
    const kx = Math.min(ss(tl.x0 - 1, tl.x0 + (tl.xfadeL ?? 0), x), 1 - ss(tl.x1 - (tl.xfadeR ?? 0), tl.x1 + 1, x));
    const t0 = Math.round(top(x));
    for (let k = 0; k < cfg.h; k++) { const y = t0 + k; if (y < 0 || y >= H) continue;
      const ky = 1 - ss(cfg.h - cfg.fade, cfg.h, k); const a = kx * ky; if (a <= 0) continue;
      const si = ((tl.srcY + k) * W + x + tl.dx) * 3, di = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) out[di + c] = Math.round(out[di + c] * (1 - a) + data[si + c] * a); n++; }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, px: n, areaPct: +(n / (W * H) * 100).toFixed(2) }));
})();
