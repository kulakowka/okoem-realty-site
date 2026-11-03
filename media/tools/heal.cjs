// Локальная ретушь «лечащей кистью» (0 кр.): клон области (x+dx, y+dy) в (x, y, w, h) + поправка яркости/цвета,
// чтобы шов не читался: разность «цель − источник» снимается по кольцу вокруг прямоугольника и интерполируется
// внутрь (среднее строчной и столбцовой линейной интерполяции), края — растушёвка.
//   node heal.cjs <in> <out> x,y,w,h dx,dy [feather=3]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, rect, off, feArg] = process.argv;
const [x, y, w, h] = rect.split(',').map(Number); const [dx, dy] = off.split(',').map(Number); const fe = Number(feArg || 3);
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3; const o = Buffer.from(data);
  const at = (X, Y, k) => data[(Math.min(H - 1, Math.max(0, Y)) * W + Math.min(W - 1, Math.max(0, X))) * C + k];
  const diff = (X, Y, k) => { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { s += at(X + i, Y + j, k) - at(X + i + dx, Y + j + dy, k); n++; } return s / n; };
  const x0 = x - 1, x1 = x + w, y0 = y - 1, y1 = y + h;
  const sm = (t) => t * t * (3 - 2 * t);
  for (let Y = y - fe; Y < y + h + fe; Y++) for (let X = x - fe; X < x + w + fe; X++) {
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const ex = Math.min(X - (x - fe), x + w + fe - 1 - X), ey = Math.min(Y - (y - fe), y + h + fe - 1 - Y);
    const a = fe > 0 ? sm(Math.min(1, Math.min(ex, ey) / (fe * 2))) : 1;
    const cx = Math.min(x1, Math.max(x0, X)), cy = Math.min(y1, Math.max(y0, Y));
    const tx = (cx - x0) / (x1 - x0), ty = (cy - y0) / (y1 - y0);
    for (let k = 0; k < 3; k++) {
      const dRow = diff(x0, cy, k) * (1 - tx) + diff(x1, cy, k) * tx;
      const dCol = diff(cx, y0, k) * (1 - ty) + diff(cx, y1, k) * ty;
      const v = at(X + dx, Y + dy, k) + (dRow + dCol) / 2;
      const i = (Y * W + X) * C + k; o[i] = Math.max(0, Math.min(255, Math.round(data[i] * (1 - a) + v * a)));
    }
  }
  await sharp(o, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, rect: [x, y, w, h], from: [x + dx, y + dy], feather: fe }));
})();
