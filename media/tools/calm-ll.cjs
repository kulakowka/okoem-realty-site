// Локальная ретушь (0 кр.): «успокоить» нижний левый сектор hero (90 §90.14 п. 6) фотографическими средствами:
// 1) градиентный фильтр по низу кадра (подъём теней в линейном свете, вся ширина);
// 2) воздушная дымка на дальнем лесу слева (смешение к цвету дымки с растушёвкой по x и y).
// Запуск: node calm-ll.cjs <in.png> <params.json> <out.png>
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.alloc(data.length);
  const hz = P.haze.color.map((v) => lin[v]);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    const g = P.grad ? 1 + P.grad.gain * smooth(P.grad.y0, P.grad.y1, v) : 1;
    // подъём теней: сильнее в тенях, слабее в светах (shadow lift), чтобы не выжечь освещённый мох
    const hzY = P.haze ? smooth(P.haze.y[0], P.haze.y[1], v) * (1 - smooth(P.haze.y[2], P.haze.y[3], v)) : 0;
    for (let x = 0; x < W; x++) {
      const u = x / W; const i = (y * W + x) * 3;
      let r = lin[data[i]], gg = lin[data[i + 1]], b = lin[data[i + 2]];
      if (g !== 1) { const Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b; const k = 1 + (g - 1) * (1 - smooth(P.grad.protect[0], P.grad.protect[1], Y)); r *= k; gg *= k; b *= k; }
      const a = P.haze.alpha * hzY * (1 - smooth(P.haze.x[0], P.haze.x[1], u));
      if (a > 0) { r = r * (1 - a) + hz[0] * a; gg = gg * (1 - a) + hz[1] * a; b = b * (1 - a) + hz[2] * a; }
      out[i] = enc(r); out[i + 1] = enc(gg); out[i + 2] = enc(b);
    }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp }));
})();
