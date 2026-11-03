// Локальная ретушь (0 кр.): закрасить мелкую деталь (баннер с псевдотекстом) ровным цветом с шумом, как экран ограждения.
// Запуск: node fill-flat.cjs <in.png> <out.png> "#rrggbb" x,y,w,h [x,y,w,h …] — шум σ 4, растушёвка 1 px по краю
const sharp = require('./node_modules/sharp');
const [, , inp, outp, hex, ...rects] = process.argv;
const col = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width; const out = Buffer.from(data); let seed = 99;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const r of rects) {
    const [x0, y0, w, h] = r.split(',').map(Number);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const e = Math.min(x - x0, x0 + w - 1 - x, y - y0, y0 + h - 1 - y); const k = e >= 1 ? 1 : 0.5;
      const n = (rnd() - 0.5) * 8 + (y - y0) / h * -6; const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(data[i + c] * (1 - k) + Math.max(0, Math.min(255, col[c] + n)) * k);
    }
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, color: hex, rects }));
})();
