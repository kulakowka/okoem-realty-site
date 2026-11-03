#!/usr/bin/env node
// Разовая локальная ретушь рам G-FRAME-* (0 кр.): приведение полей к §90.9 без перегенерации.
//   node frame-rebuild.mjs <premium|business> <in.png> <out.png>
// Модель держит материалы, но не проценты: правая вертикаль — импост со второй створкой, верха нет / фрамуга.
// Делаем только то, что не меняет вид материалов:
//   1) кроп по краям (лишняя часть шторы слева, вторая створка справа — до её штапика);
//   2) кусочно-линейная раскладка по осям (каждая зона — свой масштаб 0,47–1,16, разделимо: горизонтали и вертикали
//      остаются прямыми; сжатие — треугольный фильтр, растяжение — Catmull-Rom);
//   3) верхняя полоса: оголовок рамы — премиум: зеркало нижнего бруса той же рамы; бизнес: своя фрамуга; над ним —
//      гладкая стена с тенью примыкания и шумом исходника; штора проходит поверх (смешивание по ключу);
//   4) ключ выровнен: k ≥ 0,98 → ровно #00FF00 (края с частичным k не трогаем — их держит despill импорта).
import sharp from 'sharp';

const [which, inp, outp] = process.argv.slice(2);
const W = 2752, H = 1536;

// x/y-карты: [[srcA, srcB, outA, outB], …] — непрерывные отрезки по out
const CFG = {
  premium: {
    crop: [16, 2488],                  // src x
    xmap: [[16, 250, 0, 234], [250, 2281, 234, 2515], [2281, 2488, 2515, 2752]],
    curtainSrcX: 250,                  // src x < — зона шторы (своя вертикальная карта)
    yCurtain: [[0, 1202, 0, 1321]],
    yMain: [[0, 1202, 207, 1321]],
    yBottom: [[1202, 1254, 1321, 1373], [1254, 1310, 1373, 1419], [1310, 1360, 1419, 1461], [1360, 1450, 1461, 1503], [1450, 1536, 1503, 1536]],
    head: { mode: 'mirror', srcTop: 1251, srcBot: 1202, outTop: 158, outBot: 207, beadOut: 191, flatSrcX: [2252, 2268] },
    wall: { bottom: [152, 141, 126], top: [139, 129, 115] },
    rightOutX: 2515,
  },
  business: {
    crop: [105, 2611],
    xmap: [[105, 340, 0, 235], [340, 2385, 235, 2515], [2385, 2611, 2515, 2752]],
    curtainSrcX: 340,
    yCurtain: [[82, 1259, 0, 1321]],
    yMain: [[58, 1259, 0, 1321], null], // заменяется ниже кусками
    yBottom: [[1259, 1340, 1321, 1391], [1340, 1384, 1391, 1431], [1384, 1436, 1431, 1476], [1436, 1500, 1476, 1511], [1500, 1536, 1511, 1536]],
    head: { mode: 'own', srcTop: 154, srcBot: 281, outTop: 96, outBot: 223, beadOut: 207, flatSrcX: [2350, 2372], flatSrcRows: [156, 262] },
    darkIsFrame: true,               // в зоне шторы над стеклом есть графитовая фрамуга — тёмное ≠ штора
    wall: { bottom: [168, 164, 157], top: [155, 151, 145] },
    rightOutX: 2515,
  },
};
const cfg = CFG[which];
if (!cfg) { console.error('premium|business'); process.exit(1); }
if (which === 'business') cfg.yMain = [[154, 281, 96, 223], [281, 1259, 223, 1321]];

const { data: src, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const SW = info.width, SH = info.height, C = info.channels;
const S = (x, y, k) => src[(Math.max(0, Math.min(SH - 1, y)) * SW + Math.max(0, Math.min(SW - 1, x))) * C + k];

// 1D: out → src координата по карте
const mapf = (segs, o) => { for (const s of segs) { if (!s) continue; const [a, b, oa, ob] = s; if (o >= oa && o < ob) return { c: a + (o + 0.5 - oa) * (b - a) / (ob - oa) - 0.5, sc: (ob - oa) / (b - a) }; } return null; };
const cr = (t) => { t = Math.abs(t); return t < 1 ? 1.5 * t ** 3 - 2.5 * t ** 2 + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t ** 2 - 4 * t + 2 : 0; };
// веса выборки: растяжение — Catmull-Rom, сжатие — треугольник радиуса 1/sc
function taps(c, sc) {
  const out = [];
  if (sc >= 1) { const i0 = Math.floor(c); for (let i = i0 - 1; i <= i0 + 2; i++) out.push([i, cr(c - i)]); }
  else { const r = 1 / sc; for (let i = Math.ceil(c - r); i <= Math.floor(c + r); i++) out.push([i, Math.max(0, 1 - Math.abs(c - i) / r)]); }
  const s = out.reduce((a, [, w]) => a + w, 0); return out.map(([i, w]) => [i, w / s]);
}

// проход 1: вертикаль по столбцам исходника (зона шторы — своя карта), высота H
const x0 = cfg.crop[0], x1 = cfg.crop[1];
const IW = x1 - x0; const I = new Float32Array(IW * H * 3);
const yC = [...cfg.yCurtain, ...cfg.yBottom], yM = [...cfg.yMain, ...cfg.yBottom];
const yTapsC = [], yTapsM = [];
for (let y = 0; y < H; y++) {
  const mc = mapf(yC, y); yTapsC.push(mc ? taps(mc.c, mc.sc) : null);
  const mm = mapf(yM, y); yTapsM.push(mm ? taps(mm.c, mm.sc) : [[0, 1]]); // выше карты — верхняя строка (импост справа)
}
for (let xs = x0; xs < x1; xs++) {
  const tp = xs < cfg.curtainSrcX ? yTapsC : yTapsM;
  for (let y = 0; y < H; y++) { const t = tp[y] || yTapsM[y]; for (let k = 0; k < 3; k++) { let v = 0; for (const [i, w] of t) v += w * S(xs, i, k); I[(y * IW + (xs - x0)) * 3 + k] = v; } }
}
// проход 2: горизонталь
const B = new Float32Array(W * H * 3);
const xT = []; for (let x = 0; x < W; x++) { const m = mapf(cfg.xmap, x); xT.push(taps(m.c - x0, m.sc)); }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) {
  let v = 0; for (const [i, w] of xT[x]) v += w * I[(y * IW + Math.max(0, Math.min(IW - 1, i))) * 3 + k]; B[(y * W + x) * 3 + k] = v; }
const xSrcOf = (x) => mapf(cfg.xmap, x).c;

// ключ base
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const keyAt = (buf, i) => ss(40, 100, buf[i * 3 + 1] - Math.max(buf[i * 3], buf[i * 3 + 2]));

// верхняя полоса T (0 … head.outBot)
let seed = 20261103; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const hd = cfg.head; const T = new Float32Array(W * hd.outBot * 3);
for (let y = 0; y < hd.outBot; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 3; let px;
  if (y < hd.outTop) { // стена: вертикальный градиент, тень примыкания над оголовком, шум σ≈2
    const t = y / hd.outTop; const base = cfg.wall.top.map((c, k) => c + (cfg.wall.bottom[k] - c) * t ** 0.8);
    const d = hd.outTop - y; const sh = d <= 3 ? 0.62 : 1 - 0.12 * Math.exp(-(d - 3) / 9);
    const n = gauss() * 2.0; px = base.map((c, k) => c * sh + n + gauss() * 0.6);
  } else { // оголовок
    const right = x >= cfg.rightOutX;
    let sy, sx;
    if (hd.mode === 'mirror') sy = Math.round(hd.srcTop - (y - hd.outTop) * (hd.srcTop - hd.srcBot) / (hd.outBot - hd.outTop));
    else sy = Math.round(hd.srcTop + (y - hd.outTop));
    if (right) {
      if (y >= hd.beadOut) { px = [0, 1, 2].map((k) => B[(y * W + x) * 3 + k]); }
      else { // плоская часть оголовка поверх импоста: строка профиля в точке flatSrcX
        if (hd.mode === 'own') sy = Math.min(hd.flatSrcRows[1], Math.max(hd.flatSrcRows[0], sy));
        const [fa, fb] = hd.flatSrcX; px = [0, 1, 2].map((k) => { let v = 0; for (let xx = fa; xx <= fb; xx++) v += S(xx, sy, k); return v / (fb - fa + 1); }); }
    } else {
      sx = Math.round(Math.max(cfg.curtainSrcX + 10, Math.min(cfg.xmap[1][1] - 12, xSrcOf(x))));
      px = [0, 1, 2].map((k) => S(sx, sy, k));
    }
  }
  T[o] = px[0]; T[o + 1] = px[1]; T[o + 2] = px[2];
}
// сборка: в зоне шторы — по ключу base (штора поверх), иначе — T; ниже — base
const curtainOutX = cfg.xmap[0][3];
// кромка шторы в верхней полосе: прямая по кромке ниже полосы (первый столбец ключа, строки outBot+10 … +600)
const ex = [], ey = [];
for (let y = hd.outBot + 10; y < hd.outBot + 600; y += 4) { for (let x = 120; x < curtainOutX; x++) if (keyAt(B, y * W + x) >= 0.5) { ex.push(x); ey.push(y); break; } }
const my = ey.reduce((a, v) => a + v, 0) / ey.length, mx = ex.reduce((a, v) => a + v, 0) / ex.length;
const slope = ey.reduce((a, v, i) => a + (v - my) * (ex[i] - mx), 0) / ey.reduce((a, v) => a + (v - my) ** 2, 0);
const edgeAt = (y) => mx + slope * (y - my);
const OUT = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x; let r = B[i * 3], g = B[i * 3 + 1], b = B[i * 3 + 2];
  if (y < hd.outBot) {
    let k = 1;
    if (x < curtainOutX) {
      const xe = edgeAt(y);
      k = x < xe - 1.5 ? keyAt(B, i) : x > xe + 1.5 ? 1 : Math.max(keyAt(B, i), (x - (xe - 1.5)) / 3);
      if (cfg.darkIsFrame && x >= xe - 1.5) { const Y = 0.299 * r + 0.587 * g + 0.114 * b; k = Math.max(k, ss(118, 92, Y)); }
      // штора у стены: зелёную кайму на кромке гасим (despill G' = min(G, max(R, B)))
      if (k < 1) { const mx = Math.max(r, b); if (g > mx) g = mx + (g - mx) * k; }
    }
    const o = (y * W + x) * 3; r = r * (1 - k) + T[o] * k; g = g * (1 - k) + T[o + 1] * k; b = b * (1 - k) + T[o + 2] * k;
  }
  OUT[i * 3] = Math.max(0, Math.min(255, Math.round(r))); OUT[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(g))); OUT[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(b)));
}
// выравнивание ключа
let flat = 0;
for (let i = 0; i < W * H; i++) { const k = ss(40, 100, OUT[i * 3 + 1] - Math.max(OUT[i * 3], OUT[i * 3 + 2])); if (k >= 0.98) { OUT[i * 3] = 0; OUT[i * 3 + 1] = 255; OUT[i * 3 + 2] = 0; flat++; } }
await sharp(OUT, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
console.log(JSON.stringify({ which, out: outp, size: [W, H], curtainEdge: { x0: Math.round(edgeAt(0) * 10) / 10, slope: Math.round(slope * 1e4) / 1e4, n: ex.length }, flattenedKeyPct: Math.round(flat / (W * H) * 1000) / 10 }));
