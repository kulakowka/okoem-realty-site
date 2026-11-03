// Локальная ретушь плиты вида (0 кр.), 90 §90.9/§90.14 п. 11.
// 1) «Опускание объектива» (shift вниз, как у tilt-shift): кадр сдвигается вверх на `shift` px — горизонт поднимается
//    к 1/3; нижние `shift` строк — отражение последних строк (полоса целиком под подоконником рамы композита: низ 12–16 %).
// 2) Полосы `skyV`: [x0, x1, y0, y1] — вертикальная интерполяция неба между строками y0−1 и y1 + шум σ (убрать выступ карниза).
// 3) Полосы `mirror`: [xs, x0, y0, y1] — колонки x0…xs−1 заполняются зеркалом относительно xs (убрать узкую полосу чужого дома
//    у края кадра, которая видна между шторой и стеклом рамы).
// 4) Полосы `copy`: [x0, x1, y0, y1, dx, fe] — колонки x0…x1−1 из x+dx (сдвиг без зеркала: нет симметричных «двойников»),
//    последние fe колонок у x1 — линейный переход к исходнику.
// 5) Полосы `stretch`: [x0, xa, xb, y0, y1] — колонки x0…xb−1 из xa…xb−1 растяжением по x (линейно, без шва у xb
//    и без повторов: узкий просвет между домами расширяется на место убранного угла).
// Запуск: node view-fall.cjs <in.png> <params.json> <out.png>
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, parFile, outp] = process.argv;
const P = JSON.parse(fs.readFileSync(parFile, 'utf8'));
let seed = P.seed || 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const img = Buffer.from(data);
  const at = (x, y, k) => img[(y * W + x) * 3 + k];
  for (const [x0, x1, y0, y1] of P.skyV || []) {
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) {
      const t = (y - (y0 - 1)) / (y1 - (y0 - 1)); const n = gauss() * (P.sigma || 1.5);
      for (let k = 0; k < 3; k++) img[(y * W + x) * 3 + k] = Math.max(0, Math.min(255, Math.round(at(x, y0 - 1, k) * (1 - t) + at(x, y1, k) * t + n)));
    }
  }
  for (const [xs, x0, y0, y1] of P.mirror || []) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < xs; x++) {
      const sx = 2 * xs - x; for (let k = 0; k < 3; k++) img[(y * W + x) * 3 + k] = at(sx, y, k);
    }
  }
  for (const [x0, x1, y0, y1, dx, fe] of P.copy || []) {
    const src = Buffer.from(img);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const t = fe > 0 && x >= x1 - fe ? (x - (x1 - fe) + 1) / (fe + 1) : 0; // 0 — копия, 1 — исходник
      for (let k = 0; k < 3; k++) img[(y * W + x) * 3 + k] = Math.round(src[(y * W + x + dx) * 3 + k] * (1 - t) + src[(y * W + x) * 3 + k] * t);
    }
  }
  for (const [x0, xa, xb, y0, y1] of P.stretch || []) {
    const src = Buffer.from(img); const k0 = (xb - 1 - xa) / (xb - 1 - x0);
    for (let y = y0; y < y1; y++) for (let x = x0; x < xb; x++) {
      const sx = xa + (x - x0) * k0; const i0 = Math.floor(sx), t = sx - i0, i1 = Math.min(xb - 1, i0 + 1);
      for (let k = 0; k < 3; k++) img[(y * W + x) * 3 + k] = Math.round(src[(y * W + i0) * 3 + k] * (1 - t) + src[(y * W + i1) * 3 + k] * t);
    }
  }
  const s = P.shift || 0; const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    let sy = y + s; if (sy >= H) sy = 2 * (H - 1) - sy; // отражение у нижнего края
    img.copy(out, y * W * 3, sy * W * 3, (sy + 1) * W * 3);
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, W, H, shift: s, skyV: (P.skyV || []).length, mirror: (P.mirror || []).length, copy: (P.copy || []).length, stretch: (P.stretch || []).length }));
})();
