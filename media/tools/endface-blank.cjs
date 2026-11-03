// Локальная ретушь (0 кр.): «заглушить» простенки торца в перспективе — убрать окна выбранных простенков
// (окно, наличник, подоконник, балкон) и заполнить гладкой штукатуркой (sl-YARD: торец К1 читался как ≈ 7 рядов окон;
// оставляем одно окно на этаж — колонку у угла).
// Перспектива торца: точка схода VP = (xv, yh), угол фасада x = xc. Для столбца x доля s = (x − xv)/(xc − xv);
// линия «уровня Yc на углу» в этом столбце: y = yh + (Yc − yh)·s. Маска простенка: x0…x1 и Yc ∈ [top, bot].
// Заполнение — гармоническое (Лаплас, SOR) по границе из штукатурки; пиксели листвы (G заметно больше R и B)
// не трогаются и не служат границей (Нейман). Затем зерно: σ — по высокочастотному остатку штукатурки рядом.
// Запуск: node endface-blank.cjs <in.png> <cfg.json> <out.png> [--mask mask.png]
//   cfg: {vp: [xv, yh], xc, bays: [{name, x0, x1, top, bot}], foliage: {gbMin, rgMax, Lmax, dilate, minComp}, boundMinL,
//         noiseRef: [x, y, w, h], noiseGain, seed, iters}
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, cfgFile, outp, ...rest] = process.argv;
const maskOut = rest[0] === '--mask' ? rest[1] : null;
(async () => {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const [xv, yh] = cfg.vp, xc = cfg.xc;
  const lineY = (x, Yc) => yh + (Yc - yh) * ((x - xv) / (xc - xv));
  // листва (оливковая после грейда): G − B ≥ gbMin, R − G ≤ rgMax, L < Lmax; затем дилатация и отсев мелких
  // изолированных пятен (< minComp px), не связанных с кроной (их «черенки» уходят вместе с окном)
  const fol = Object.assign({ gbMin: 16, rgMax: 12, Lmax: 205, dilate: 1, minComp: 40 }, cfg.foliage || {});
  const Lum = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const fx = fol.x || [0, W]; // листва ищется только в этой полосе x (крона рядом с торцом)
  const isFol = (i) => { const x = (i / 3) % W; return x >= fx[0] && x <= fx[1] && data[i + 1] - data[i + 2] >= fol.gbMin && data[i] - data[i + 1] <= fol.rgMax && Lum(i) < fol.Lmax; };
  const bMinL = cfg.boundMinL ?? 0; // граница Дирихле — только светлая штукатурка
  // 0 — вне, 1 — заполнить, 2 — листва (не трогать, не граница)
  const M = new Uint8Array(W * H);
  for (const b of cfg.bays) for (let x = b.x0; x <= b.x1; x++) {
    const y0 = Math.ceil(lineY(x, b.top)), y1 = Math.floor(lineY(x, b.bot));
    for (let y = y0; y <= y1; y++) { const p = y * W + x; M[p] = isFol(p * 3) ? 2 : 1; }
  }
  // связные компоненты листвы внутри маски: мелкие и не касающиеся внешней листвы — в заполнение
  { const seen = new Uint8Array(W * H);
    for (let p0 = 0; p0 < W * H; p0++) { if (M[p0] !== 2 || seen[p0]) continue;
      const comp = [p0]; seen[p0] = 1; let touchOut = false;
      for (let k = 0; k < comp.length; k++) { const p = comp[k];
        for (const d of [-1, 1, -W, W]) { const q = p + d; if (M[q] === 2 && !seen[q]) { seen[q] = 1; comp.push(q); }
          else if (M[q] === 0 && isFol(q * 3)) touchOut = true; } }
      if (!touchOut && comp.length < fol.minComp) for (const p of comp) M[p] = 1; } }
  // дилатация листвы (полутоновые края листьев не заливаем)
  for (let r = 0; r < fol.dilate; r++) { const add = [];
    for (let p = W; p < W * H - W; p++) if (M[p] === 1 && (M[p - 1] === 2 || M[p + 1] === 2 || M[p - W] === 2 || M[p + W] === 2)) add.push(p);
    for (const p of add) M[p] = 2; }
  let n = 0; for (let p = 0; p < W * H; p++) if (M[p] === 1) n++;
  // σ зерна по эталонной штукатурке: остаток после бокса 5×5
  const L = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  let sig = 0;
  if (cfg.noiseRef) { const [rx, ry, rw, rh] = cfg.noiseRef; let s2 = 0, c = 0;
    for (let y = ry + 2; y < ry + rh - 2; y++) for (let x = rx + 2; x < rx + rw - 2; x++) {
      let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += L(((y + dy) * W + x + dx) * 3);
      const d = L((y * W + x) * 3) - m / 25; s2 += d * d; c++; }
    sig = Math.sqrt(s2 / c); }
  // гармоническое заполнение по каналам
  const F = new Float32Array(W * H * 3);
  for (let p = 0; p < W * H; p++) for (let k = 0; k < 3; k++) F[p * 3 + k] = data[p * 3 + k];
  const pix = []; for (let p = 0; p < W * H; p++) if (M[p] === 1) pix.push(p);
  const okB = new Uint8Array(W * H); // допустимая граница: вне маски, светлая и не листва
  for (const p of pix) for (const d of [-1, 1, -W, W]) { const q = p + d; if (M[q] === 0 && Lum(q * 3) >= bMinL && !isFol(q * 3)) okB[q] = 1; }
  // старт: построчная интерполяция между ближайшими граничными пикселями слева/справа
  for (const p of pix) { const y = (p / W) | 0, x = p % W; let l = x, r = x;
    while (l > 0 && M[y * W + l] !== 0) l--; while (r < W - 1 && M[y * W + r] !== 0) r++;
    const okl = okB[y * W + l], okr = okB[y * W + r]; const t = okl && okr ? (x - l) / (r - l) : okr ? 1 : 0;
    for (let k = 0; k < 3; k++) F[p * 3 + k] = data[(y * W + l) * 3 + k] * (1 - t) + data[(y * W + r) * 3 + k] * t; }
  const nb = [-1, 1, -W, W]; const om = 1.9; const IT = cfg.iters ?? 4000;
  for (let it = 0; it < IT; it++) for (const p of pix) for (let k = 0; k < 3; k++) {
    let s = 0, c = 0; for (const d of nb) { const q = p + d; if (M[q] === 2 || (M[q] === 0 && !okB[q])) continue; s += F[q * 3 + k]; c++; }
    if (c) F[p * 3 + k] += om * (s / c - F[p * 3 + k]); }
  // зерно: монохромное, слегка сглаженное (как у исходника)
  let seed = cfg.seed ?? 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const N = new Float32Array(W * H); for (const p of pix) N[p] = gauss();
  const out = Buffer.from(data);
  for (const p of pix) { let g = N[p] * 0.6; let c = 0; for (const d of nb) { if (M[p + d] === 1) { g += N[p + d] * 0.1; c++; } }
    const amp = (cfg.noiseGain ?? 1.15) * sig; for (let k = 0; k < 3; k++) out[p * 3 + k] = Math.max(0, Math.min(255, Math.round(F[p * 3 + k] + g * amp))); }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  if (maskOut) { const mb = Buffer.alloc(W * H); for (let p = 0; p < W * H; p++) mb[p] = M[p] === 1 ? 255 : 0;
    await sharp(mb, { raw: { width: W, height: H, channels: 1 } }).png().toFile(maskOut); }
  console.log(JSON.stringify({ filled: n, share: +(100 * n / (W * H)).toFixed(3), sigma: +sig.toFixed(2), bays: cfg.bays.map((b) => b.name) }));
})();
