// QA (0 кр.): веса AVIF (бюджеты §90.15.3, бандинг §90.14 п. 10). node avif-budget.cjs <img> [outdir]
// Пишет q45 768w/1920w и q50 540w/1440w; в outdir — декод 1920w q45 в PNG для просмотра неба.
const sharp = require('./node_modules/sharp'); const path = require('path');
const [, , inp, outdir] = process.argv;
(async () => {
  const r = {};
  for (const [w, q] of [[768, 45], [1920, 45], [540, 50], [1440, 50]]) {
    const b = await sharp(inp).resize({ width: w }).avif({ quality: q, effort: 4 }).toBuffer();
    r[`q${q}_${w}w_KB`] = +(b.length / 1024).toFixed(1);
    if (outdir && w === 1920) await sharp(b).png().toFile(path.join(outdir, path.basename(inp).replace(/\.png$/, '') + '.avif1920.png'));
  }
  console.log(JSON.stringify({ file: path.basename(inp), ...r }));
})();
