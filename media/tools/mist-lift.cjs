// Локальная ретушь (0 кр.): утренний туман над водой в нижнем левом секторе hero (90 §90.14 п. 6).
// Смешение к цвету тумана только для тёмных пикселей (отражения домов в воде): альфа = A · окно(x, y) · тёмность,
// тёмность = smoothstep(Lhi → Llo) по L* пикселя; светлый туман не трогаем, поэтому средняя яркость кадра почти не растёт.
// Окно: по x — полная до x0, гаснет к x1; по y — нарастает y0 → y1, гаснет y2 → y3 (доли кадра).
// Запуск: node mist-lift.cjs <in.png> <params.json> <out.png>
// params: {color: [r, g, b], alpha, x: [x0, x1], y: [y0, y1, y2, y3], L: [Llo, Lhi] | null,
//          shore?: [[u, v], …] — линия уреза (доли кадра): окно по y считается от неё (y0, y1 — отступы ниже уреза)}
// L = null — равномерная дымка (без веса по тёмности).
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.from(data);
  const hz = P.color.map((v) => lin[v]); let touched = 0;
  const shoreV = (u) => { const S = P.shore; if (!S) return 0; if (u <= S[0][0]) return S[0][1];
    for (let k = 0; k < S.length - 1; k++) if (u <= S[k + 1][0]) return S[k][1] + (S[k + 1][1] - S[k][1]) * (u - S[k][0]) / (S[k + 1][0] - S[k][0]);
    return S[S.length - 1][1]; };
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W; const dv = P.shore ? v - shoreV(u) : v;
      const wy = smooth(P.y[0], P.y[1], dv) * (1 - smooth(P.y[2], P.y[3], v)); if (wy <= 0) continue;
      const wx = 1 - smooth(P.x[0], P.x[1], u); if (wx <= 0) continue;
      const i = (y * W + x) * 3; const r = lin[data[i]], g = lin[data[i + 1]], b = lin[data[i + 2]];
      const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b; const L = Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
      const a = P.alpha * wx * wy * (P.L ? 1 - smooth(P.L[0], P.L[1], L) : 1); if (a <= 0.002) continue;
      out[i] = enc(r * (1 - a) + hz[0] * a); out[i + 1] = enc(g * (1 - a) + hz[1] * a); out[i + 2] = enc(b * (1 - a) + hz[2] * a); touched++;
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, touchedPct: +(100 * touched / (W * H)).toFixed(2) }));
})();
