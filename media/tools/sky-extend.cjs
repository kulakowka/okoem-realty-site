// Локальная ретушь (0 кр.): опустить горизонт плиты вида (90 §90.9: horizonY 0,30–0,36) — кадр сдвигается вниз на dy px,
// нижние dy строк уходят за край, сверху достраивается небо: по каждому каналу МНК-поверхность c0 + c1·x + c2·y + c3·y² + c4·x·y
// по строкам неба [0, fitRows) и экстраполяция вверх + монохромный шум σ, измеренный в той же полосе (высокие частоты).
// Запуск: node sky-extend.cjs <in.png> <out.png> <dy> [fitRows=260]
const sharp = require('./node_modules/sharp');
const [, , inp, outp, dyArg, frArg] = process.argv; const DY = Number(dyArg), FR = Number(frArg || 260);
function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } } const x = new Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; } return x; }
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; const out = Buffer.alloc(data.length);
  const f = (x, y) => { const u = x / W, v = y / H; return [1, u, v, v * v, u * v]; };
  const coef = [0, 1, 2].map((c) => { const A = Array.from({ length: 5 }, () => new Array(5).fill(0)), b = new Array(5).fill(0);
    for (let y = 0; y < FR; y += 2) for (let x = 0; x < W; x += 4) { const p = f(x, y), v = data[(y * W + x) * 3 + c]; for (let i = 0; i < 5; i++) { b[i] += p[i] * v; for (let j = 0; j < 5; j++) A[i][j] += p[i] * p[j]; } }
    return solve(A, b); });
  // шум: σ разности пикселя и среднего 5×5 в полосе неба
  let s2 = 0, n = 0; for (let y = 3; y < FR - 3; y += 3) for (let x = 3; x < W - 3; x += 5) { let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += data[((y + dy) * W + x + dx) * 3 + 1]; m /= 25; s2 += (data[(y * W + x) * 3 + 1] - m) ** 2; n++; }
  const sigma = Math.sqrt(s2 / n);
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3; const ys = y - DY;
    if (ys >= 0) { const j = (ys * W + x) * 3; out[i] = data[j]; out[i + 1] = data[j + 1]; out[i + 2] = data[j + 2]; continue; }
    const p = f(x, ys); const nz = gauss() * sigma; const t = Math.min(1, -ys / 12); // мягкий переход у шва
    for (let c = 0; c < 3; c++) { let v = 0; for (let k = 0; k < 5; k++) v += coef[c][k] * p[k]; const edge = data[x * 3 + c]; out[i + c] = Math.max(0, Math.min(255, Math.round((v + nz) * t + edge * (1 - t) + (t < 1 ? nz * (1 - t) : 0)))); }
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, dy: DY, sigma: +sigma.toFixed(2) }));
})();
