// Локальная ретушь клоном (0 кр.): node clone-patch.cjs <in> <out> x,y,w,h dx,dy [feather=8]
// Копирует область (x+dx, y+dy, w, h) в (x, y, w, h) с растушёванной маской.
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, off, feArg] = process.argv;
const [x, y, w, h] = rect.split(',').map(Number); const [dx, dy] = off.split(',').map(Number); const fe = Number(feArg || 8);
(async () => {
  const pad = fe * 2;
  const meta = await sharp(inp).metadata();
  // окно патча с полями, обрезанное по кадру (и по источнику)
  const L = Math.max(0, x - pad, -dx), T = Math.max(0, y - pad, -dy);
  const R = Math.min(meta.width, x + w + pad, meta.width - dx), B = Math.min(meta.height, y + h + pad, meta.height - dy);
  const PW = R - L, PH = B - T;
  const src = await sharp(inp).removeAlpha().extract({ left: L + dx, top: T + dy, width: PW, height: PH }).raw().toBuffer();
  // белое — до края кадра, если прямоугольник упирается в край
  const rx = x - L, ry = y - T, rw = (x + w >= meta.width ? PW + pad : w), rh = (y + h >= meta.height ? PH + pad : h);
  const maskSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}"><rect width="100%" height="100%" fill="black"/><rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="white"/></svg>`);
  const mask = await sharp(maskSvg).flatten({ background: '#000' }).blur(fe / 2).removeAlpha().toColourspace('b-w').raw().toBuffer();
  const rgba = Buffer.alloc(PW * PH * 4);
  for (let i = 0; i < PW * PH; i++) { rgba[i * 4] = src[i * 3]; rgba[i * 4 + 1] = src[i * 3 + 1]; rgba[i * 4 + 2] = src[i * 3 + 2]; rgba[i * 4 + 3] = mask[i]; }
  const patch = await sharp(rgba, { raw: { width: PW, height: PH, channels: 4 } }).png().toBuffer();
  await sharp(inp).removeAlpha().composite([{ input: patch, left: L, top: T }]).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x, y, w, h], from: [x + dx, y + dy], feather: fe }));
})();
