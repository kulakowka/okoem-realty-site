// Локальная ретушь (0 кр.), группа oy: утренний туман в овраге — «успокоить» нижний левый сектор hero (90 §90.14 п. 6).
// Смешение с цветом дымки в линейном свете: α = A · smoothstep(v0, v1, v) · (1 − smoothstep(u0, u1, u)) · (1 + nAmp·шум),
// шум — гладкий низкочастотный (ячейка cell px, фиксированное зерно), чтобы туман лёг пятнами, а не плоской плёнкой.
// node mist-ll.cjs <in.png> <params.json> <out.png>
// params: {color:[r,g,b] | "sky:x0,y0,x1,y1", A, v:[v0,v1], u:[u0,u1], nAmp, cell, seed}
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const ss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.from(data);
  let col = P.color;
  if (typeof col === 'string' && col.startsWith('sky:')) {
    const [x0, y0, x1, y1] = col.slice(4).split(',').map(Number); const s = [0, 0, 0]; let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) s[k] += lin[data[i + k]]; n++; }
    col = s.map((v) => v / n);
  } else col = col.map((v) => lin[v]);
  // гладкий шум: решётка случайных значений, бикубическая (smoothstep) интерполяция
  let seed = P.seed || 2611; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const cell = P.cell || 180, gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
  const g = Array.from({ length: gw * gh }, () => rnd() * 2 - 1);
  const noise = (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = ss(0, 1, fx - ix), ty = ss(0, 1, fy - iy);
    const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty; };
  let amax = 0;
  for (let y = 0; y < H; y++) {
    const my = ss(P.v[0], P.v[1], y / H); if (my <= 0) continue;
    for (let x = 0; x < W; x++) {
      const mx = 1 - ss(P.u[0], P.u[1], x / W); if (mx <= 0) continue;
      const a = Math.max(0, P.A * my * mx * (1 + (P.nAmp || 0) * noise(x, y))); if (a > amax) amax = a;
      const i = (y * W + x) * 3;
      for (let k = 0; k < 3; k++) out[i + k] = enc(lin[data[i + k]] * (1 - a) + col[k] * a);
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, color: col.map((v) => enc(v)), A: P.A, v: P.v, u: P.u, nAmp: P.nAmp, cell, alphaMax: +amax.toFixed(3) }));
})();
