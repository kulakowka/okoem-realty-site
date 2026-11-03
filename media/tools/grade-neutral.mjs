#!/usr/bin/env node
// Грейд интерьера «по нейтралям» (группа G): только каналы — средний нейтраль кадра (C* < 8, 20 < L* < 95) к нейтралям
// цели в линейном RGB, ≤ ±3 % на канал, без гаммы по L* p50 (светлота интерьера зависит от сюжета) + опционально
// насыщенность домашнего грейда (§90.2 п. 4; у цели vl-EXT — −8 %). Математика каналов = tools.mjs grade.
//   node grade-neutral.mjs <in> --to <ref> [--sat -0.08] [--out f]
import sharp from 'sharp';
const a = process.argv.slice(2); const inp = a[0]; const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const ref = opt('to'); const sat = Number(opt('sat', 0)); const outp = opt('out', inp.replace(/\.png$/i, '') + '.gn.png');
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const lab = (r, g, b) => { const R = lin[r], G = lin[g], B = lin[b]; const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883; const fx = f(X), fy = f(Y), fz = f(Z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]; };
async function neutrals(p) { const { data, info } = await sharp(p).removeAlpha().resize({ width: 1600 }).raw().toBuffer({ resolveWithObject: true }); let n = 0, s = [0, 0, 0];
  for (let i = 0; i < info.width * info.height; i++) { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; const [L, A, B] = lab(r, g, b); if (Math.hypot(A, B) < 8 && L > 20 && L < 95) { s[0] += lin[r]; s[1] += lin[g]; s[2] += lin[b]; n++; } }
  return s.map((v) => v / n); }
const S = await neutrals(ref), Cn = await neutrals(inp);
const sm = (S[0] + S[1] + S[2]) / 3, cm = (Cn[0] + Cn[1] + Cn[2]) / 3;
const gains = [0, 1, 2].map((k) => Math.max(0.97, Math.min(1.03, (S[k] / sm) / (Cn[k] / cm))));
const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const o = Buffer.alloc(data.length);
for (let i = 0; i < data.length; i += 3) { let r = lin[data[i]] * gains[0], g = lin[data[i + 1]] * gains[1], b = lin[data[i + 2]] * gains[2];
  if (sat) { const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b; r = Y + (r - Y) * (1 + sat); g = Y + (g - Y) * (1 + sat); b = Y + (b - Y) * (1 + sat); }
  o[i] = enc(r); o[i + 1] = enc(g); o[i + 2] = enc(b); }
await sharp(o, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toFile(outp);
console.log(JSON.stringify({ out: outp, gains: gains.map((v) => Math.round(v * 1000) / 1000), sat }));
