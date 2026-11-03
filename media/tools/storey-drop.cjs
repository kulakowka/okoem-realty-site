// Локальная ретушь (0 кр.), группа oy: убрать один этаж у каркаса заднего ряда (BUILD) — полоса [yA, yA+p) вырезается,
// всё выше опускается на p до yTop; выше yTop — исходник, шов в листве/небе растушёван на fe строк.
// node storey-drop.cjs <in> <out> <cfg.json>   cfg: {"regions":[{"name","x0","x1","yA","p","yTop","fe"}]}
const sharp = require('./node_modules/sharp');
const fs = require('node:fs');
const [, , inp, outp, cfgP] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgP, 'utf8'));
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, C = 3; const out = Buffer.from(data); const log = [];
  for (const r of cfg.regions) {
    const fe = r.fe ?? 10;
    for (let x = r.x0; x <= r.x1; x++) for (let y = r.yA + r.p - 1; y >= r.yTop; y--) {
      const s = ((y - r.p) * W + x) * C, o = (y * W + x) * C;
      const a = Math.min(1, (y - r.yTop + 1) / fe);
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(data[o + k] * (1 - a) + data[s + k] * a);
    }
    log.push({ name: r.name, x: [r.x0, r.x1], removed: [r.yA, r.yA + r.p], yTop: r.yTop });
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, regions: log }));
})();
