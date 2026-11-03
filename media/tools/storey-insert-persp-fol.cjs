// Вариант storey-insert-persp.cjs (sl-EXT r4, 03.11.2026): в сегменте с "keepFol": true пиксели полосы-копии,
// у которых источник (x, y + p) — листва (оливковая крона перед торцом: G − B ≥ 16, R − G ≤ 12, L < 205),
// (от верха кроны folTop(x) − folMargin вниз; верх кроны — первая строка ≥ folY0 с листвой) не копируются: остаётся исходный пиксель (x, y) — на период выше, т. е. тот же элемент фасада верхнего этажа.
// Иначе верх кроны перед торцом К1 дублировался бы «обрывком» над кроной. cfg.skyFlood — см. ниже. Остальное — как в storey-insert-persp.cjs.
// Локальная ретушь (0 кр.): вставка недостающего типового этажа с учётом перспективы (sl-EXT: К1 5 → 6 эт.).
// В отличие от storey-insert.cjs (аттик → парапет, y3 постоянный) — высота этажа p(x) и линия y4(x) линейны по сегменту,
// всё выше y4 (карниз, отступающий верхний этаж, кровля) поднимается на p(x), полоса [y4 − p, y4) — копия этажа [y4, y4 + p).
// y4 — линия во фризе между низом карниза и верхом наличников верхнего ряда окон (фасад периодичен с шагом p).
// Свесы карниза за краем стены (overhang): пиксели здания (|Δ| к небу соседнего столбца > THR, +1 px) поднимаются на p,
// освободившееся место — небо из столбца xRef той же строки.
// Стык копии с исходным этажом ниже y4 выравнивается по тону: к копии добавляется линейный рамп 0 → d,
// d = in(y4…y4+3) − in(y4+p…y4+p+3) по каналам, медиана по ±RX столбцов сегмента, |d| ≤ rampClamp (cfg.ramp, cfg.rampX, cfg.rampClamp).
// Свес с refY: фон — пиксель (x, refY) вместо (xRef, y) (когда рядом нет чистого столбца неба).
// Небо в столбцах стены не трогаем: где сдвинутый пиксель ≈ исходному (ΣΔRGB < THR), остаётся исходный.
// Запуск: node storey-insert-persp.cjs <in.png> <cfg.json> <out.png>
//   cfg: {thr, smooth, ramp, rampX, segs: [{name, x0, x1, y4: [a, b], p: [a, b]}], overhang: [{name, x0, x1, yA, yB, p, xRef | refY}]}
const sharp = require('./node_modules/sharp');
const fs = require('fs');
const [, , inp, cfgFile, outp] = process.argv;
(async () => {
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const THR = cfg.thr ?? 14, SM = cfg.smooth ?? 40;
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, C = 3; const out = Buffer.from(data);
  const lerp = (a, b, t) => a + (b - a) * t;
  const col = new Array(W).fill(null);
  for (const s of cfg.segs) for (let x = s.x0; x <= s.x1; x++) {
    const t = (x - s.x0) / (s.x1 - s.x0); col[x] = { y4: lerp(s.y4[0], s.y4[1], t), p: lerp(s.p[0], s.p[1], t), seg: s.name, keepFol: !!s.keepFol };
  }
  const pS = new Array(W).fill(null); // сглаженный сдвиг для карниза и выше
  for (let x = 0; x < W; x++) { if (!col[x]) continue; let a = 0, n = 0; for (let k = -SM; k <= SM; k++) { const c = col[x + k]; if (c) { a += c.p; n++; } } pS[x] = a / n; }
  const sample = (x, y) => { const y0 = Math.floor(y), t = y - y0; const a = (Math.max(0, Math.min(H - 1, y0)) * W + x) * C, b = (Math.max(0, Math.min(H - 1, y0 + 1)) * W + x) * C;
    return [0, 1, 2].map((k) => data[a + k] * (1 - t) + data[b + k] * t); };
  const put = (x, y, v) => { const i = (y * W + x) * C; for (let k = 0; k < 3; k++) out[i + k] = Math.round(v[k]); };
  const px = (x, y) => { const i = (y * W + x) * C; return [data[i], data[i + 1], data[i + 2]]; };
  const d3 = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  const first = {};
  // тоновый рамп стыка
  const dRaw = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { const c = col[x]; if (!c) continue; const d = [0, 0, 0];
    for (let k = 0; k < 4; k++) { const a = sample(x, c.y4 + k), b = sample(x, c.y4 + c.p + k); for (let q = 0; q < 3; q++) d[q] += (a[q] - b[q]) / 4; }
    dRaw[x] = d; }
  const RX = cfg.rampX ?? 6; const dS = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { if (!dRaw[x]) continue; const vs = [[], [], []];
    for (let k = -RX; k <= RX; k++) { const v = dRaw[x + k]; if (v && col[x + k].seg === col[x].seg) for (let q = 0; q < 3; q++) vs[q].push(v[q]); }
    const DC = cfg.rampClamp ?? 12; dS[x] = vs.map((a) => { a.sort((m, n) => m - n); return Math.max(-DC, Math.min(DC, a[a.length >> 1])); }); }
  if (cfg.rampDump) { const hist = {}; for (let x = 0; x < W; x++) if (dRaw[x]) { const m = Math.max(...dRaw[x].map(Math.abs)); const k = m < 4 ? '<4' : m < 8 ? '4-8' : m < 16 ? '8-16' : m < 32 ? '16-32' : '>=32'; hist[k] = (hist[k] || 0) + 1; if (m >= 32) (hist.big = hist.big || []).push(x); }
    if (hist.big) hist.big = hist.big.filter((x, i, a) => i === 0 || x - a[i - 1] > 3).slice(0, 40); console.error(JSON.stringify(hist)); }
  let dMax = 0; let nFol = 0;
  // cfg.skyFlood: маска неба — заливка от верхней строки по «небесным» пикселям (B − R ≥ −4, min ≥ 185, ΔRGB соседа ≤ 18);
  // при подъёме пиксель неба не заменяется сдвинутым небом (иначе — светлый прямоугольник: небо светлеет книзу)
  let skyM = null;
  if (cfg.skyFlood) { skyM = new Uint8Array(W * H); const okS = (p) => { const i = p * 3; return data[i + 2] - data[i] >= -4 && Math.min(data[i], data[i + 1], data[i + 2]) >= 185; };
    const st = []; for (let x = 0; x < W; x++) if (okS(x)) { skyM[x] = 1; st.push(x); }
    while (st.length) { const p = st.pop(); const x = p % W;
      for (const q of [p - 1, p + 1, p - W, p + W]) { if (q < 0 || q >= W * H || skyM[q]) continue; if ((q === p - 1 && x === 0) || (q === p + 1 && x === W - 1)) continue;
        if (!okS(q)) continue; const a = p * 3, b = q * 3; if (Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]) > 18) continue;
        skyM[q] = 1; st.push(q); } } }
  // верх кроны в столбце: первая строка ≥ folY0, где ≥ 2 пикселя листвы в окне 3 строк; ниже — всё «крона»
  const isFolP = (q) => { const Lq = 0.299 * q[0] + 0.587 * q[1] + 0.114 * q[2]; return q[1] - q[2] >= 16 && q[0] - q[1] <= 12 && Lq < 205; };
  const folTop = new Array(W).fill(null);
  for (let x = 0; x < W; x++) { if (!col[x] || !col[x].keepFol) continue;
    for (let y = cfg.folY0 ?? 0; y < H - 2; y++) { let k = 0; for (let d = 0; d < 3; d++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < W && isFolP(px(x + dx, y + d))) k++;
      if (k >= 2) { folTop[x] = y; break; } } }
  for (let x = 0; x < W; x++) {
    const c = col[x]; if (!c) continue;
    for (let y = Math.ceil(c.y4 - c.p); y < Math.ceil(c.y4); y++) { // копия этажа (+ рамп)
      const v = sample(x, y + c.p);
      if (c.keepFol && folTop[x] !== null && y + c.p >= folTop[x] - (cfg.folMargin ?? 3)) { nFol++; continue; }
      if (cfg.ramp) { const t = (y - (c.y4 - c.p)) / c.p; for (let q = 0; q < 3; q++) v[q] += dS[x][q] * t; }
      put(x, y, v.map((u) => Math.max(0, Math.min(255, u))));
    }
    dMax = Math.max(dMax, ...dS[x].map(Math.abs));
    const yCut = c.y4 - 0.2 * c.p; // выше — сглаженный сдвиг (карниз, верхний этаж)
    for (let y = Math.max(0, Math.floor(c.y4 - c.p - 420)); y < Math.ceil(c.y4 - c.p); y++) {
      const sh = (y + c.p < yCut) ? pS[x] : c.p; const v = sample(x, y + sh);
      if (skyM && skyM[Math.min(H - 1, Math.round(y + sh)) * W + x] && skyM[y * W + x]) continue; // небо → небо: исходное небо на месте
      if (d3(v, px(x, y)) < THR) continue; put(x, y, v);
    }
    if (!first[c.seg]) first[c.seg] = { x, y4: +c.y4.toFixed(1), p: +c.p.toFixed(1) };
  }
  let sd = 911; const rndN = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const gaussN = () => Math.sqrt(-2 * Math.log(rndN() + 1e-12)) * Math.cos(2 * Math.PI * rndN());
  const oh = [];
  for (const o of cfg.overhang || []) {
    let moved = 0;
    for (let x = o.x0; x <= o.x1; x++) {
      const isB = new Uint8Array(H);
      const bg = (y) => (o.refY !== undefined ? px(x, o.refY) : px(o.xRef, y));
      for (let y = o.yA; y < o.yB; y++) if (d3(px(x, y), bg(y)) > THR && !(skyM && skyM[y * W + x])) isB[y] = 1;
      for (let y = o.yA + 1; y < o.yB - 1; y++) if (!isB[y] && (isB[y - 1] || isB[y + 1])) isB[y] = 2; // +1 px ореол
      const wrote = new Uint8Array(H);
      for (let y = o.yA; y < o.yB; y++) if (isB[y]) { const yt = Math.round(y - o.p); if (yt >= 0) { put(x, yt, px(x, y)); wrote[yt] = 1; moved++; } }
      // освобождённое место: небо — среднее 9 столбцов вокруг xRef той же строки + шум (не полосит построчно)
      const bgS = (y) => { if (o.refY !== undefined) return bg(y); const m = [0, 0, 0]; for (let k = -4; k <= 4; k++) { const q = px(Math.max(0, Math.min(W - 1, o.xRef + k)), y); for (let c = 0; c < 3; c++) m[c] += q[c] / 9; }
        const g = gaussN() * (cfg.ohNoise ?? 1.7); return m.map((v) => v + g); };
      for (let y = o.yA; y < o.yB; y++) if (isB[y] && !wrote[y]) put(x, y, bgS(y).map((v) => Math.max(0, Math.min(255, v))));
    }
    oh.push({ name: o.name, moved });
  }
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, THR, SM, keptFoliage: nFol, ramp: !!cfg.ramp, rampMaxAbs: +dMax.toFixed(1), first, overhang: oh }));
})();
