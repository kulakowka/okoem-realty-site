// Баланс белого в светах (0 кр.): охлаждение неба/дымки к нейтрали цели (vl-EXT), тени и средние не трогаются.
// w = smoothstep(y0, y1, Y_lin); R ×(1 − r·w), B ×(1 + b·w). Запуск: node hl-wb.cjs <in> <out> [r=0.03] [b=0.05] [y0=0.45] [y1=0.8]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rA, bA, y0A, y1A] = process.argv; const rr = Number(rA || 0.03), bb = Number(bA || 0.05), y0 = Number(y0A || 0.45), y1 = Number(y1A || 0.8);
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const sm = (x) => { const t = Math.max(0, Math.min(1, (x - y0) / (y1 - y0))); return t * t * (3 - 2 * t); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) { const r = lin[data[i]], g = lin[data[i + 1]], b = lin[data[i + 2]]; const w = sm(0.2126 * r + 0.7152 * g + 0.0722 * b); out[i] = enc(r * (1 - rr * w)); out[i + 1] = enc(g); out[i + 2] = enc(b * (1 + bb * w)); }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, r: rr, b: bb, y0, y1 }));
})();
