// Локальная правка плиты вида (0 кр.): «подъём объектива» (rise, как у tilt-shift) — кадр сдвигается вниз на d px,
// сверху достраивается чистое небо (поколоночная линейная экстраполяция строк [0, fitRows) + шум неба), низ обрезается.
// Годится, только если верхние fitRows строк — чистое небо (ничего не касается верхнего края). Вертикали не меняются.
// Запуск: node view-rise.cjs <in.png> <out.png> <d> [fitRows=160]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, dArg, frArg] = process.argv; const d = Number(dArg), FR = Number(frArg || 160);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.alloc(data.length);
  // копия со сдвигом
  data.copy(out, d * W * 3, 0, (H - d) * W * 3);
  // поколоночная подгонка c + k·y по строкам [0, FR) с горизонтальным сглаживанием
  const c = [new Float32Array(W), new Float32Array(W), new Float32Array(W)], k = [new Float32Array(W), new Float32Array(W), new Float32Array(W)];
  const ym = (FR - 1) / 2; let syy = 0; for (let y = 0; y < FR; y++) syy += (y - ym) ** 2;
  for (let x = 0; x < W; x++) for (let ch = 0; ch < 3; ch++) { let s = 0, sy = 0; for (let y = 0; y < FR; y++) { const v = data[(y * W + x) * 3 + ch]; s += v; sy += (y - ym) * v; } c[ch][x] = s / FR; k[ch][x] = sy / syy; }
  const R = 60; const sm = (a) => { const o = new Float32Array(W); for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let j = Math.max(0, x - R); j <= Math.min(W - 1, x + R); j++) { s += a[j]; n++; } o[x] = s / n; } return o; };
  for (let ch = 0; ch < 3; ch++) { c[ch] = sm(c[ch]); k[ch] = sm(k[ch]); }
  // шум неба: остаток в строках [0, FR)
  let s2 = 0, n2 = 0; for (let y = 0; y < FR; y++) for (let x = 0; x < W; x += 3) for (let ch = 0; ch < 3; ch++) { const v = data[(y * W + x) * 3 + ch] - (c[ch][x] + k[ch][x] * (y - ym)); s2 += v * v; n2++; }
  const sigma = Math.min(3, Math.sqrt(s2 / n2));
  let seed = 4242; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  for (let y = 0; y < d; y++) { const yy = y - d; // строка исходника (отрицательная)
    for (let x = 0; x < W; x++) { const nz = gauss() * sigma; for (let ch = 0; ch < 3; ch++) { const kk = Math.max(-0.02, Math.min(0.02, k[ch][x])); const v = c[ch][x] + kk * (yy - ym) + nz; out[(y * W + x) * 3 + ch] = Math.max(0, Math.min(255, Math.round(v))); } } }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, d, sigma: +sigma.toFixed(2) }));
})();
