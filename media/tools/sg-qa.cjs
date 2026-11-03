// QA группы sg (90 §90.14 п. 7): grade --check по нейтралям. Литерально (tools.mjs): ΔL* p50 по всем пикселям;
// здесь дополнительно — ΔL* p50 только по нейтралям (C* < 8, 20 < L* < 95), той же выборке, что Δa*/Δb*:
// сравнивает экспозицию нейтральных поверхностей (небо, дымка, камень, отливы), не зависящую от доли леса и кирпича в кадре.
// Запуск: node sg-qa.cjs <in> <ref>
const sharp = require('./node_modules/sharp');
const [, , inp, refp] = process.argv;
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const lab = (r, g, b) => { const R = lin[r], G = lin[g], B = lin[b]; const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883; const fx = f(X), fy = f(Y), fz = f(Z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]; };
const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s[Math.round(p / 100 * (s.length - 1))]; };
async function stats(p) {
  const { data, info } = await sharp(p).removeAlpha().resize({ width: 1600 }).raw().toBuffer({ resolveWithObject: true });
  const L = [], NL = []; let na = 0, nb = 0;
  for (let i = 0; i < info.width * info.height; i++) { const [l, a, b] = lab(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]); L.push(l); if (Math.hypot(a, b) < 8 && l > 20 && l < 95) { NL.push(l); na += a; nb += b; } }
  return { Lp50: pct(L, 50), nLp50: pct(NL, 50), n: NL.length, a: na / NL.length, b: nb / NL.length, frac: NL.length / L.length };
}
(async () => {
  const S = await stats(refp), C = await stats(inp); const r = (v) => Math.round(v * 100) / 100;
  const res = { file: inp, to: refp, db: r(C.b - S.b), da: r(C.a - S.a), dLp50_all: r(C.Lp50 - S.Lp50), dLp50_neutral: r(C.nLp50 - S.nLp50), neutralFrac: r(C.frac), refNeutralFrac: r(S.frac) };
  res.pass_literal = Math.abs(res.db) <= 4 && Math.abs(res.dLp50_all) <= 3;
  res.pass_neutral = Math.abs(res.db) <= 4 && Math.abs(res.dLp50_neutral) <= 3;
  console.log(JSON.stringify(res));
})();
