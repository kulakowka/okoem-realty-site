// QA (0 кр.): средние R,G,B и L* по прямоугольникам. node region-mean.cjs <img> x,y,w,h [x,y,w,h …]
const sharp = require('./node_modules/sharp');
const [, , inp, ...rects] = process.argv;
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  for (const r of rects) {
    const [x0, y0, w, h] = r.split(',').map(Number); const s = [0, 0, 0]; let n = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * W + x) * 3; s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2]; n++; }
    console.log(r, s.map((v) => (v / n).toFixed(1)).join(','));
  }
})();
