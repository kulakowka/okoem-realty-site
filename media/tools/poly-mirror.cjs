// Локальная ретушь (0 кр.), группа oy: заливка многоугольника фоном, отражённым через вертикальную ось (лес/небо за срезанным углом).
// node poly-mirror.cjs <in> <out> <cfg.json>
// cfg: {"regions":[{"poly":[[x,y],…],"axisX":1128,"feather":3,"dy":0}]} — пиксель (x,y) берётся из (2·axisX − x, y + dy);
// растушёвка feather px внутрь от границы многоугольника (по расстоянию до ребра).
const sharp = require('./node_modules/sharp');
const fs = require('node:fs');
const [, , inp, outp, cfgP] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgP, 'utf8'));
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const segD = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3; const out = Buffer.from(data); let n = 0;
  for (const r of cfg.regions) {
    const P = r.poly; const fe = r.feather ?? 3; const dy = r.dy ?? 0;
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      if (!inside(P, x + 0.5, y + 0.5)) continue;
      const sx = Math.round(2 * r.axisX - x), sy = y + dy; if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
      let d = Infinity; for (let i = 0; i < P.length; i++) d = Math.min(d, segD(x, y, P[i], P[(i + 1) % P.length]));
      const a = fe > 0 ? Math.min(1, d / fe) : 1;
      const o = (y * W + x) * C, s = (sy * W + sx) * C;
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(data[o + k] * (1 - a) + data[s + k] * a);
      n++;
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, regions: cfg.regions.length, px: n, share: Math.round(n / (W * H) * 10000) / 100 + ' %' }));
})();
