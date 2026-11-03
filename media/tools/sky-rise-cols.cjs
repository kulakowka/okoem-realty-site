// Локальная правка плиты вида (0 кр.): «подъём» объектива (shift) — горизонт опускается к нужной доле кадра (группа sl).
// (Отдельный файл: sky-extend.cjs — версия другой группы с МНК-поверхностью; эта — по столбцам.)
// Кадр сдвигается вниз на pad px (низ обрезается), сверху дописывается небо: по столбцам — среднее верхних rows строк
// (сглажено по x ±sx), к верху — затемнение на darken уровней (линейно), монохромный шум σ (как у неба исходника);
// первые 12 строк исходника смешиваются с продолжением неба. Годится, когда верх исходника — ровное небо без объектов.
// node sky-rise-cols.cjs <in> <out> <pad> [rows=40] [darken=6] [sx=24]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, PAD, ROWS, DK, SX] = process.argv;
const pad = +PAD, rows = +(ROWS || 40), dk = +(DK || 6), sx = +(SX || 24);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.alloc(data.length);
  const colMean = new Float32Array(W * 3); let sd = 0, n = 0;
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let a = 0; for (let y = 0; y < rows; y++) a += data[(y * W + x) * 3 + c]; colMean[x * 3 + c] = a / rows; }
  for (let x = 0; x < W; x++) for (let y = 0; y < rows; y++) { const v = data[(y * W + x) * 3 + 1] - colMean[x * 3 + 1]; sd += v * v; n++; }
  sd = Math.sqrt(sd / n);
  const sm = new Float32Array(W * 3);
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let a = 0, m = 0; for (let k = -sx; k <= sx; k++) { const xx = x + k; if (xx >= 0 && xx < W) { a += colMean[xx * 3 + c]; m++; } } sm[x * 3 + c] = a / m; }
  let seed = 135; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  for (let y = 0; y < pad; y++) { const d = dk * (1 - y / pad); for (let x = 0; x < W; x++) { const g = gauss() * sd; const i = (y * W + x) * 3; for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(sm[x * 3 + c] - d + g))); } }
  for (let y = pad; y < H; y++) { const sy = y - pad; for (let x = 0; x < W; x++) { const i = (y * W + x) * 3, si = (sy * W + x) * 3;
    const k = sy < 12 ? sy / 12 : 1; for (let c = 0; c < 3; c++) out[i + c] = Math.round(data[si + c] * k + sm[x * 3 + c] * (1 - k)); } }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, pad, rows, darken: dk, noiseSd: +sd.toFixed(2), croppedBottomPx: pad }));
})();
