// Локальная ретушь этажности (0 кр.), группа oy: удалить (или вставить) один этаж в столбцах фасада.
// node storey-remove.cjs <in.png> <segs.json> <out.png> [THR=14]
// segs: [{name, x0, x1, yA:[y@x0, y@x1], p:[p@x0, p@x1], mode:"remove"|"insert", top}]
//   remove — полоса [yA, yA+p) вырезается, всё выше yA (до top − p) опускается на p;
//   insert — этаж [yA, yA+p) дублируется над собой, всё выше yA поднимается на p.
// yA — середина межэтажного пояса, p — шаг этажа. Открывшееся над кровлей заполняется сдвинутым же столбцом (небо).
// Выше top (верх силуэта): где сдвинутый пиксель ≈ исходному (ΣΔRGB < THR — ровное небо), остаётся исходный.
// (Файл storey-shift.cjs рядом — инструмент другой группы, другой формат segs.)
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, segsFile, outp, thrArg] = process.argv;
const THR = Number(thrArg || 14);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3;
  const out = Buffer.from(data);
  const segs = JSON.parse(fs.readFileSync(segsFile, 'utf8'));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sample = (x, y) => {
    const y0 = Math.floor(y), t = y - y0;
    const a = (Math.max(0, Math.min(H - 1, y0)) * W + x) * C, b = (Math.max(0, Math.min(H - 1, y0 + 1)) * W + x) * C;
    return [data[a] * (1 - t) + data[b] * t, data[a + 1] * (1 - t) + data[b + 1] * t, data[a + 2] * (1 - t) + data[b + 2] * t];
  };
  const log = [];
  for (const s of segs) {
    for (let x = s.x0; x <= s.x1; x++) {
      const t = s.x1 === s.x0 ? 0 : (x - s.x0) / (s.x1 - s.x0);
      const yA = lerp(s.yA[0], s.yA[1], t), p = lerp(s.p[0], s.p[1], t);
      const top = Math.max(0, Math.floor(s.top - p - 4));
      if (s.mode === 'remove') {
        for (let y = Math.ceil(yA + p) - 1; y >= top; y--) { // out[y] = src[y − p]
          const v = sample(x, y - p); const i = (y * W + x) * C;
          const dv = Math.abs(v[0] - data[i]) + Math.abs(v[1] - data[i + 1]) + Math.abs(v[2] - data[i + 2]);
          if (y < s.top && dv < THR) continue;
          for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]);
        }
      } else {
        for (let y = top; y < Math.ceil(yA); y++) { // out[y] = src[y + p]
          const v = sample(x, y + p); const i = (y * W + x) * C;
          const dv = Math.abs(v[0] - data[i]) + Math.abs(v[1] - data[i + 1]) + Math.abs(v[2] - data[i + 2]);
          if (y < s.top - p && dv < THR) continue;
          for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]);
        }
      }
    }
    log.push({ name: s.name, mode: s.mode, x: [s.x0, s.x1], yA: s.yA, p: s.p });
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, THR, segs: log }));
})();
