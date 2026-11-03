// Локальная ретушь (0 кр.): клон по цветовому ключу — заменить пиксели заданного цвета (напр. голубую воду бассейна)
// фактурой из другого места кадра (газон, мощение). Маска: в прямоугольнике пиксели, где B − R > dBR и G − R > dGR
// (вода), затем дилатация на grow px и растушёвка feather px.
// node key-clone.cjs <in> <out> x,y,w,h dx,dy [dBR=25] [dGR=8] [grow=3] [feather=2] [below=a,b] [notgreen=g]
// below=a,b — ключ только ниже линии y = a + b·x (кромка бортика); notgreen=g — вместо цветового ключа воды:
// всё, что не зелень (G − max(R, B) < g), ниже линии (вода с отражениями любого цвета, но не живая изгородь).
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, off, DBR, DGR, GR, FE, ...kv] = process.argv;
const opt = Object.fromEntries(kv.map((s) => s.split('=')));
const below = opt.below ? opt.below.split(',').map(Number) : null, notgreen = opt.notgreen !== undefined ? +opt.notgreen : null;
const [x0, y0, w, h] = rect.split(',').map(Number); const [dx, dy] = off.split(',').map(Number);
const dBR = +(DBR || 25), dGR = +(DGR || 8), grow = +(GR || 3), fe = +(FE || 2);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width; const out = Buffer.from(data);
  let m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * W + x + x0) * 3; const r = data[i], g = data[i + 1], b = data[i + 2]; const X = x + x0, Y = y + y0; if (below && Y < below[0] + below[1] * X) { m[y * w + x] = 0; continue; }
    m[y * w + x] = notgreen !== null ? (g - Math.max(r, b) < notgreen ? 1 : 0) : (b - r > dBR && g - r > dGR ? 1 : 0); }
  const dil = (src, r) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0;
    for (let k = -r; k <= r && !v; k++) for (let l = -r; l <= r; l++) { const yy = y + k, xx = x + l; if (yy >= 0 && yy < h && xx >= 0 && xx < w && src[yy * w + xx]) { v = 1; break; } } o[y * w + x] = v; } return o; };
  m = dil(m, grow);
  const blur = (src, r) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, n = 0;
    for (let k = -r; k <= r; k++) for (let l = -r; l <= r; l++) { const yy = y + k, xx = x + l; if (yy >= 0 && yy < h && xx >= 0 && xx < w) { a += src[yy * w + xx]; n++; } } o[y * w + x] = a / n; } return o; };
  if (fe > 0) m = blur(m, fe);
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = m[y * w + x]; if (k <= 0) continue; if (k > 0.5) n++;
    const di = ((y + y0) * W + x + x0) * 3, si = ((y + y0 + dy) * W + x + x0 + dx) * 3;
    for (let c = 0; c < 3; c++) out[di + c] = Math.round(data[di + c] * (1 - k) + data[si + c] * k); }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x0, y0, w, h], from: [dx, dy], keyedPx: n, areaPct: +(n / (W * info.height) * 100).toFixed(3) }));
})();
