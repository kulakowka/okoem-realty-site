// Контактный лист для QA арт-директора (0 кр., без сети).
// node contact.cjs <out.jpg> <cellW> <cols> <id>[=путь] ...
// Ячейка: превью шириной cellW (высота по 16:9, кадр вписан contain на сером), подпись id внизу.
// По умолчанию путь — media/raw/{id}.png от корня проекта.
const path = require('path');
const sharp = require(path.join(__dirname, 'node_modules/sharp'));
const ROOT = path.resolve(__dirname, '../../../..'); // .wt/media/media/tools -> realty-site
const RAW = path.join(ROOT, 'media/raw');

const [, , out, cellWArg, colsArg, ...items] = process.argv;
if (!out || !items.length) {
  console.error('usage: node contact.cjs <out.jpg> <cellW> <cols> <id>[=path] ...');
  process.exit(1);
}
const cellW = +cellWArg || 480;
const cols = +colsArg || 3;
const imgH = Math.round((cellW * 9) / 16);
const labelH = 28;
const gap = 8;

(async () => {
  const cells = [];
  for (const it of items) {
    const [id, p] = it.split('=');
    const file = p ? path.resolve(p) : path.join(RAW, `${id}.png`);
    const img = await sharp(file)
      .resize(cellW, imgH, { fit: 'contain', background: '#2b2b2b' })
      .jpeg({ quality: 88 })
      .toBuffer();
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${cellW}" height="${labelH}">` +
        `<rect width="100%" height="100%" fill="#111"/>` +
        `<text x="8" y="19" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#eee">${id}</text></svg>`
    );
    cells.push({ img, svg });
  }
  const rows = Math.ceil(cells.length / cols);
  const W = cols * cellW + (cols + 1) * gap;
  const H = rows * (imgH + labelH) + (rows + 1) * gap;
  const comp = [];
  cells.forEach((c, i) => {
    const x = gap + (i % cols) * (cellW + gap);
    const y = gap + Math.floor(i / cols) * (imgH + labelH + gap);
    comp.push({ input: c.img, left: x, top: y });
    comp.push({ input: c.svg, left: x, top: y + imgH });
  });
  await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } })
    .composite(comp)
    .jpeg({ quality: 85 })
    .toFile(out);
  console.log(out, W + 'x' + H);
})();
