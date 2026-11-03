// Убирает видимый шов «отражения» внизу плиты (после view-fall): полоса строк [y0, ys) исходника
// растягивается по вертикали в [y0, y1) (lanczos3), строки ниже y1 не меняются (под подоконником рамы).
// node seam-stretch.cjs <in.png> <out.png> <y0> <ys> <y1>   (0 кр., без сети)
const path = require('path');
const sharp = require(path.join(__dirname, 'node_modules/sharp'));
const [, , inp, out, a, b, c] = process.argv;
const y0 = +a, ys = +b, y1 = +c;
if (!inp || !out || !(y0 < ys && ys < y1)) { console.error('usage: seam-stretch.cjs in out y0 ys y1'); process.exit(1); }
(async () => {
  const meta = await sharp(inp).metadata();
  if (y1 > meta.height) throw new Error('y1 > height');
  const band = await sharp(inp).extract({ left: 0, top: y0, width: meta.width, height: ys - y0 })
    .resize(meta.width, y1 - y0, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer();
  await sharp(inp).composite([{ input: band, left: 0, top: y0 }]).png().toFile(out);
  console.log(out, meta.width + 'x' + meta.height, `rows ${y0}-${ys} -> ${y0}-${y1}`);
})();
