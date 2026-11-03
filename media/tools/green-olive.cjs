// Грейд зелени (0 кр.): газон «гольф-поля» → оливковый тон серии (sl-YARD, sl-AER, vl-EXT: тон зелени ≈ 104–108°).
// В Lab: a* зелёных пикселей ×(1 − k·w), w = smoothstep(a0, a1, −a*); L* и b* не меняются (свет и тени — как были).
// Запуск: node green-olive.cjs <in.png> <out.png> [k=0.3] [a0=3] [a1=10]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, kA, a0A, a1A] = process.argv; const K = Number(kA || 0.3), A0 = Number(a0A || 3), A1 = Number(a1A || 10);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const fi = (t) => (t > 6 / 29 ? t ** 3 : 3 * (6 / 29) ** 2 * (t - 4 / 29));
const sm = (x) => { const t = Math.max(0, Math.min(1, (x - A0) / (A1 - A0))); return t * t * (3 - 2 * t); };
const LUT = new Float32Array(256).map((_, i) => lin(i));
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(data); let n = 0;
  for (let i = 0; i < data.length; i += 3) {
    const R = LUT[data[i]], G = LUT[data[i + 1]], B = LUT[data[i + 2]];
    const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
    const fx = f(X), fy = f(Y), fz = f(Z); const a = 500 * (fx - fy), b = 200 * (fy - fz);
    const w = sm(-a); if (w <= 0) continue; n++;
    const a2 = a * (1 - K * w);
    const fx2 = fy + a2 / 500; const X2 = fi(fx2) * 0.95047, Y2 = Y, Z2 = fi(fy - b / 200) * 1.08883;
    const r = 3.2406 * X2 - 1.5372 * Y2 - 0.4986 * Z2, g = -0.9689 * X2 + 1.8758 * Y2 + 0.0415 * Z2, bb = 0.0557 * X2 - 0.2040 * Y2 + 1.0570 * Z2;
    out[i] = enc(r); out[i + 1] = enc(g); out[i + 2] = enc(bb);
  }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, k: K, a0: A0, a1: A1, touchedFrac: +(n / (data.length / 3)).toFixed(3) }));
})();
