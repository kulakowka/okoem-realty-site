// Грейд-норма группы sg (90 §90.5 п. 5): подъём экспозиции до L* p50 цели мягкой кривой с плечом
// f(Y) = kY / (1 + (k − 1)Y) по яркости (цветность сохраняется: RGB × f(Y)/Y), k — бинпоиском.
// Нужен там, где гамма tools.mjs grade упирается в ограничение 0,85 (лесные кадры темнее цели vl-EXT по содержанию).
// Запуск: node tone-lift.cjs <in.png> <out.png> --target <L*p50> | --to <ref.png> [--offset -1.5]
const sharp = require('./node_modules/sharp');
const argv = process.argv.slice(2); const [inp, outp] = argv; const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const Lof = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y);
async function Yarr(p, w) { const { data, info } = await sharp(p).removeAlpha().resize(w ? { width: w } : undefined).raw().toBuffer({ resolveWithObject: true }); const Y = new Float32Array(info.width * info.height); for (let i = 0; i < Y.length; i++) Y[i] = 0.2126 * lin[data[i * 3]] + 0.7152 * lin[data[i * 3 + 1]] + 0.0722 * lin[data[i * 3 + 2]]; return { Y, data, info }; }
const med = (a) => { const s = Float32Array.from(a).sort(); return s[Math.floor(s.length / 2)]; };
(async () => {
  let target = Number(opt('target', NaN));
  if (Number.isNaN(target)) { const r = await Yarr(opt('to'), 1600); target = Lof(med(r.Y)); }
  target += Number(opt('offset', 0));
  const small = await Yarr(inp, 1600); const m0 = med(small.Y);
  const fk = (k, Y) => k * Y / (1 + (k - 1) * Y);
  let lo = 1, hi = 8; for (let it = 0; it < 40; it++) { const k = (lo + hi) / 2; if (Lof(fk(k, m0)) < target) lo = k; else hi = k; }
  const k = (lo + hi) / 2;
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) { const r = lin[data[i]], g = lin[data[i + 1]], b = lin[data[i + 2]]; const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b; const s = Y > 1e-6 ? fk(k, Y) / Y : k; out[i] = enc(r * s); out[i + 1] = enc(g * s); out[i + 2] = enc(b * s); }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, k: Math.round(k * 1000) / 1000, Lp50_before: Math.round(Lof(m0) * 100) / 100, target: Math.round(target * 100) / 100 }));
})();
