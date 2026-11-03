// Локальная ретушь (0 кр.): убрать постороннее здание у края кадра — заливка небом + клон кроны.
// node edge-fill.cjs <in> <out> <x0,y0,x1,y1 — область заливки> <sx0,sy0,sx1,sy1 — образец неба> [crown: srcX,srcY,dstY,h,feather]
// Небо: по каналам — линейная регрессия по y на образце, продлённая на область, + монохромный шум с σ образца.
// Крона: полосы шириной области из (srcX, srcY…srcY+h) в (x0, dstY…dstY+h). feather > 0 — верх растушёван по y;
// feather < 0 — ключ по яркости: пиксель источника светлее неба источника (средняя яркость полосы над кроной, |feather| px) − 4…30 → небо заливки.
// Левая граница области жёсткая (за ней — край дома), остальные — по краю кадра.
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, samp, crown] = process.argv;
const [x0, y0, x1, y1] = rect.split(',').map(Number);
const [sx0, sy0, sx1, sy1] = samp.split(',').map(Number);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width; const out = Buffer.from(data);
  // регрессия неба
  const fit = [0, 1, 2].map((c) => {
    let n = 0, sy = 0, sv = 0, syy = 0, syv = 0;
    for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) { const v = data[(y * W + x) * 3 + c]; n++; sy += y; sv += v; syy += y * y; syv += y * v; }
    const k = (n * syv - sy * sv) / (n * syy - sy * sy); const b = (sv - k * sy) / n;
    let e = 0; for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) { const v = data[(y * W + x) * 3 + c]; e += (v - (k * y + b)) ** 2; }
    return { k, b, sd: Math.sqrt(e / n) };
  });
  const sd = Math.min(...fit.map((f) => f.sd));
  let seed = 20261103; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const n = gauss() * sd; const i = (y * W + x) * 3; for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(fit[c].k * y + fit[c].b + n))); }
  let cr = null;
  if (crown) {
    const [srcX, srcY, dstY, h, fe] = crown.split(',').map(Number);
    const lum = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let skyL = 0; if (fe < 0) { let n = 0; for (let y = srcY + fe; y < srcY; y++) for (let x = srcX; x < srcX + (x1 - x0); x++) { skyL += lum((y * W + x) * 3); n++; } skyL /= n; }
    const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let yy = 0; yy < h; yy++) { const y = dstY + yy; if (y < y0 || y >= y1) continue;
      for (let x = x0; x < x1; x++) { const si = ((srcY + yy) * W + (srcX + (x - x0))) * 3, di = (y * W + x) * 3;
        const aa = fe >= 0 ? ss(0, Math.max(1, fe), yy) : ss(4, 30, skyL - lum(si));
        for (let c = 0; c < 3; c++) out[di + c] = Math.round(out[di + c] * (1 - aa) + data[si + c] * aa); } }
    cr = { srcX, srcY, dstY, h, fe };
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x0, y0, x1, y1], areaPct: +((x1 - x0) * (y1 - y0) / (W * info.height) * 100).toFixed(2), sky: fit.map((f) => ({ k: +f.k.toFixed(4), b: +f.b.toFixed(1) })), noiseSd: +sd.toFixed(2), crown: cr }));
})();
