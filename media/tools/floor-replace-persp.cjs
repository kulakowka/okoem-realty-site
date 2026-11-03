// Локальная ретушь (0 кр.): «сплющенный» этаж (генератор сделал один этаж ниже соседних) → копия нормального этажа.
// Этажи по верхам стёкол рядов: r2 (ряд выше), r3 (верх сплющенного), r4 (ряд ниже); p = r3 − r2 — нормальный шаг,
// q = r4 − r3 — сплющенный, Δ = p − q. Полоса [r4 − m − p, r4 − m) ← in(y − q) (копия этажа над сплющенным),
// всё выше r4 − m − p поднимается на Δ (выше линии yCut = r2 − 1,3p — карниз, верхний этаж — сглаженный Δ по ±smooth).
// Ниже r4 − m ничего не меняется. Небо: где сдвинутый пиксель ≈ исходному (ΣΔRGB < thr) — исходный.
// Стык копии с нижним этажом — тоновый рамп (как storey-insert-persp.cjs).
// Колонки «только верх» (edgeTop: [{x0, x1, yMax, d}]) — сдвиг на d только выше yMax (крона перед фасадом не трогается).
// node floor-replace-persp.cjs <in> <cfg.json> <out>
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, cfgFile, outp] = process.argv;
(async () => {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const THR = cfg.thr ?? 14, SM = cfg.smooth ?? 40, DC = cfg.rampClamp ?? 10, RX = cfg.rampX ?? 10;
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3; const out = Buffer.from(data);
  const lerp = (a, b, t) => a + (b - a) * t;
  const col = new Array(W).fill(null);
  for (const s of cfg.segs) for (let x = s.x0; x <= s.x1; x++) {
    const t = (x - s.x0) / (s.x1 - s.x0); const r2 = lerp(s.r2[0], s.r2[1], t), r3 = lerp(s.r3[0], s.r3[1], t), r4 = lerp(s.r4[0], s.r4[1], t);
    const p = r3 - r2, q = r4 - r3; col[x] = { r2, r3, r4, p, q, d: p - q, yB: r4 - s.m, seg: s.name };
  }
  const dS = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { if (!col[x]) continue; let a = 0, n = 0; for (let k = -SM; k <= SM; k++) { const c = col[x + k]; if (c) { a += c.d; n++; } } dS[x] = a / n; }
  const sample = (x, y) => { const y0 = Math.floor(y), t = y - y0; const a = (Math.max(0, Math.min(H - 1, y0)) * W + x) * C, b = (Math.max(0, Math.min(H - 1, y0 + 1)) * W + x) * C;
    return [0, 1, 2].map((k) => data[a + k] * (1 - t) + data[b + k] * t); };
  const put = (x, y, v) => { const i = (y * W + x) * C; for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, Math.round(v[k]))); };
  const px = (x, y) => { const i = (y * W + x) * C; return [data[i], data[i + 1], data[i + 2]]; };
  const d3 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  // рамп: d = in(yB…yB+3) − in(yB − q … ) (то, что копия «продолжила бы» ниже) — по каналам, медиана ±RX, |d| ≤ DC
  const dRaw = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { const c = col[x]; if (!c) continue; const d = [0, 0, 0];
    for (let k = 0; k < 4; k++) { const a = sample(x, c.yB + k), b = sample(x, c.yB - c.q + k); for (let z = 0; z < 3; z++) d[z] += (a[z] - b[z]) / 4; } dRaw[x] = d; }
  const dR = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { if (!dRaw[x]) continue; const vs = [[], [], []];
    for (let k = -RX; k <= RX; k++) { const v = dRaw[x + k]; if (v && col[x + k].seg === col[x].seg) for (let z = 0; z < 3; z++) vs[z].push(v[z]); }
    dR[x] = vs.map((a) => { a.sort((m, n) => m - n); return Math.max(-DC, Math.min(DC, a[a.length >> 1])); }); }
  const first = {};
  for (let x = 0; x < W; x++) {
    const c = col[x]; if (!c) continue;
    for (let y = Math.ceil(c.yB - c.p); y < Math.ceil(c.yB); y++) { const v = sample(x, y - c.q);
      if (cfg.ramp) { const t = (y - (c.yB - c.p)) / c.p; for (let z = 0; z < 3; z++) v[z] += dR[x][z] * t; } put(x, y, v); }
    const yCut = c.r2 - 1.3 * c.p;
    for (let y = 0; y < Math.ceil(c.yB - c.p); y++) { const sh = y + c.d < yCut ? dS[x] : c.d; const v = sample(x, y + sh); if (d3(v, px(x, y)) < THR) continue; put(x, y, v); }
    if (!first[c.seg]) first[c.seg] = { x, p: +c.p.toFixed(1), q: +c.q.toFixed(1), d: +c.d.toFixed(1), yB: +c.yB.toFixed(1) };
  }
  for (const e of cfg.edgeTop || []) for (let x = e.x0; x <= e.x1; x++) for (let y = 0; y < e.yMax; y++) { const v = sample(x, y + e.d); if (d3(v, px(x, y)) < THR) continue; put(x, y, v); }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, THR, SM, ramp: !!cfg.ramp, first }));
})();
