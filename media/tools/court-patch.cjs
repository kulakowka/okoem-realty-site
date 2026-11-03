// Локальная ретушь покрытия площадки (0 кр.): убрать предмет поверх ровного покрытия с разметкой.
// node court-patch.cjs <in> <out> <config.json>
// Операции config.ops выполняются по порядку, каждая читает результат предыдущей:
//  rowfill {rect:[x0,y0,x1,y1], winL:[a,b], winR:[a,b], lineTol, exactRows:[y0,y1], colsL:[a,b], colsR:[a,b], feather, leaf, noise:{rect, seed}}
//    построчная интерполяция фона между окнами слева и справа: среднее пикселей окна с L ≤ медиана + lineTol
//    (линии разметки ярче покрытия и в фон не попадают; winL = winR — одно окно, ровный фон строки); split {cx,cy,a,b} —
//    два тона покрытия по нижней полуэллипсу (заливка штрафной внутри дуги и площадка снаружи); строки exactRows — интерполяция столбцов colsL/colsR
//    как есть (горизонтальная линия разметки продолжается); зерно — σ по каналам из noise.rect (остаток после
//    сглаживания 5×5), монохромное; feather — растушёвка наружу, px.
//  curve {kind:'ellipse'|'parabola', p, x:[a,b], color:[r,g,b], w, sigma, clip:[x0,y0,x1,y1]}
//    линия разметки с гауссовым профилем: ellipse p={cx,cy,a,b} (нижняя половина), parabola p={cx,y0,k}: y = y0 − k·(x−cx)²;
//    w — «ширина покрытия» (интеграл альфы поперёк линии), sigma — полуширина профиля; рисуется только внутри clip;
//    fade {rect, feather} — альфа × растушёвка той же rowfill (в полосе растушёвки линия оригинала уже есть).
//  mirror {rect, axis, feather, leaf}: пиксель (x,y) ← (2·axis − x, y) с растушёвкой; leaf: true — жёлто-зелёные
//    пиксели листвы (G − B > 18…30) не трогаются (листва перед предметом остаётся; бежевые блики стойки G − B < 16 — заменяются).
const fs = require('fs');
const sharp = require('./node_modules/sharp');
const [, , inp, outp, cfgPath] = process.argv;
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const lum = (p) => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
(async () => {
  const { data, info } = await sharp(inp).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height; let img = Buffer.from(data);
  const get = (b, x, y) => { const i = (y * W + x) * 3; return [b[i], b[i + 1], b[i + 2]]; };
  const log = [];
  // альфа растушёвки прямоугольника: 1 внутри, линейно до 0 на расстоянии fe снаружи
  const featherA = (x, y, r, fe) => {
    const dx = Math.max(r[0] - x, x - r[2], 0), dy = Math.max(r[1] - y, y - r[3], 0);
    const d = Math.hypot(dx, dy); return fe > 0 ? clamp(1 - d / fe, 0, 1) : (d === 0 ? 1 : 0);
  };
  for (const op of cfg.ops) {
    const src = img; const out = Buffer.from(src);
    if (op.op === 'rowfill') {
      const [x0, y0, x1, y1] = op.rect; const fe = op.feather || 0;
      // зерно: σ остатка в noise.rect
      let sig = [0, 0, 0];
      if (op.noise) {
        const [nx0, ny0, nx1, ny1] = op.noise.rect; const acc = [0, 0, 0]; let n = 0;
        for (let y = ny0 + 2; y <= ny1 - 2; y++) for (let x = nx0 + 2; x <= nx1 - 2; x++) {
          const m = [0, 0, 0]; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = get(src, x + i, y + j); for (let k = 0; k < 3; k++) m[k] += p[k] / 25; }
          const p = get(src, x, y); for (let k = 0; k < 3; k++) acc[k] += (p[k] - m[k]) ** 2; n++;
        }
        sig = acc.map((a) => Math.sqrt(a / n)); seed = op.noise.seed || 7;
      }
      // split {cx, cy, a, b}: два тона — внутри нижней полуэллипса (y > cy, y < f(x)) класс 1, снаружи класс 0;
      // фон каждого класса интерполируется по своим пикселям окон (полоса ±1,2 px у кривой — линия, не берётся)
      const sp = op.split; const fS = (x) => { if (!sp) return null; const u = (x - sp.cx) / sp.a; return Math.abs(u) >= 1 ? null : sp.cy + sp.b * Math.sqrt(1 - u * u); };
      const cls = (x, y) => { if (!sp || y <= sp.cy) return 0; const f = fS(x); if (f == null) return 0; if (y < f - 1.2) return 1; if (y > f + 1.2) return 0; return -1; };
      const winMean = (y, [a, b], c) => {
        const px = []; for (let x = a; x <= b; x++) if (c === undefined || cls(x, y) === c) px.push(get(src, x, y));
        if (!px.length) return null;
        // фон без линий: медиана L окна + допуск lineTol (линии ярче на 15+), без смещения в тёмное
        const ls = px.map(lum).sort((p, q) => p - q); const thr = ls[Math.floor((ls.length - 1) / 2)] + (op.lineTol ?? 6);
        const sel = px.filter((p) => lum(p) <= thr); return [0, 1, 2].map((k) => sel.reduce((s, p) => s + p[k], 0) / sel.length);
      };
      const winClass = (y, win, c) => { for (let d = 0; d <= 8; d++) for (const yy of [y - d, y + d]) { const m = winMean(yy, win, c); if (m) return m; } return winMean(y, win); };
      const colMean = (y, [a, b]) => { const s = [0, 0, 0]; for (let x = a; x <= b; x++) { const p = get(src, x, y); for (let k = 0; k < 3; k++) s[k] += p[k] / (b - a + 1); } return s; };
      const ex = op.exactRows || [1, 0];
      const rows = {};
      for (let y = y0 - fe; y <= y1 + fe; y++) {
        const exact = y >= ex[0] && y <= ex[1];
        const cL = (op.winL[0] + op.winL[1]) / 2, cR = (op.winR[0] + op.winR[1]) / 2;
        rows[y] = exact ? { 0: [colMean(y, op.colsL), colMean(y, op.colsR)], xl: (op.colsL[0] + op.colsL[1]) / 2, xr: (op.colsR[0] + op.colsR[1]) / 2, exact }
          : sp && y > sp.cy ? { 0: [winClass(y, op.winL, 0), winClass(y, op.winR, 0)], 1: [winClass(y, op.winL, 1), winClass(y, op.winR, 1)], xl: cL, xr: cR }
          : { 0: [winMean(y, op.winL), winMean(y, op.winR)], xl: cL, xr: cR };
      }
      // зерно: белое гауссово, монохромное (одно поле на все каналы) — как фактура покрытия; размытое даёт пятна
      const gw = x1 - x0 + 1 + 2 * fe + 2, gh = y1 - y0 + 1 + 2 * fe + 2;
      const gb = [Float32Array.from({ length: gw * gh }, () => gauss())];
      for (let y = y0 - fe; y <= y1 + fe; y++) for (let x = x0 - fe; x <= x1 + fe; x++) {
        let a = featherA(x, y, op.rect, fe); if (a <= 0) continue;
        if (op.leaf) { const q = get(src, x, y); a *= 1 - clamp((q[1] - q[2] - 18) / 12, 0, 1); if (a <= 0) continue; }
        const r = rows[y]; const t = r.xr === r.xl ? 0 : clamp((x - r.xl) / (r.xr - r.xl), 0, 1);
        const f = r[1] ? fS(x) : null; const w1 = f == null ? 0 : clamp(f - y + 0.5, 0, 1);
        const gi = (y - (y0 - fe) + 1) * gw + (x - (x0 - fe) + 1);
        const p = get(src, x, y); const i = (y * W + x) * 3;
        for (let k = 0; k < 3; k++) {
          const b0 = r[0][0][k] * (1 - t) + r[0][1][k] * t, b1 = w1 > 0 ? r[1][0][k] * (1 - t) + r[1][1][k] * t : 0;
          const bg = b0 * (1 - w1) + b1 * w1 + gb[0][gi] * sig[k];
          out[i + k] = clamp(Math.round(p[k] * (1 - a) + bg * a), 0, 255);
        }
      }
      log.push({ op: 'rowfill', rect: op.rect, sigma: sig.map((s) => +s.toFixed(2)) });
    } else if (op.op === 'curve') {
      const [cx0, cy0, cx1, cy1] = op.clip; const sg = op.sigma || 0.55; const peak = (op.w || 0.8) / (sg * Math.sqrt(2 * Math.PI));
      const f = (x) => {
        if (op.kind === 'ellipse') { const { cx, cy, a, b } = op.p; const u = (x - cx) / a; return Math.abs(u) >= 1 ? null : cy + b * Math.sqrt(1 - u * u); }
        const { cx, y0, k } = op.p; return y0 - k * (x - cx) ** 2;
      };
      for (let x = Math.max(cx0, op.x[0]); x <= Math.min(cx1, op.x[1]); x++) {
        const yc = f(x); if (yc == null) continue; const sl = (f(x + 0.5) ?? yc) - (f(x - 0.5) ?? yc); const cs = 1 / Math.sqrt(1 + sl * sl);
        for (let y = Math.max(cy0, Math.floor(yc - 4)); y <= Math.min(cy1, Math.ceil(yc + 4)); y++) {
          const d = (y - yc) * cs; let a = clamp(peak * Math.exp(-(d * d) / (2 * sg * sg)), 0, 1);
          if (op.fade) a *= featherA(x, y, op.fade.rect, op.fade.feather || 0); if (a < 0.01) continue;
          const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) out[i + k] = clamp(Math.round(src[i + k] * (1 - a) + op.color[k] * a), 0, 255);
        }
      }
      log.push({ op: 'curve', kind: op.kind, p: op.p, peakAlpha: +peak.toFixed(2) });
    } else if (op.op === 'mirror') {
      const [x0, y0, x1, y1] = op.rect; const fe = op.feather || 0; let kept = 0;
      for (let y = y0 - fe; y <= y1 + fe; y++) for (let x = x0 - fe; x <= x1 + fe; x++) {
        let a = featherA(x, y, op.rect, fe); if (a <= 0) continue;
        const sx = Math.round(2 * op.axis - x); if (sx < 0 || sx >= W) continue;
        const p = get(src, x, y);
        if (op.leaf) { const lf = clamp((p[1] - p[2] - 18) / 12, 0, 1); if (lf > 0) kept++; a *= 1 - lf; }
        const q = get(src, sx, y); const i = (y * W + x) * 3;
        for (let k = 0; k < 3; k++) out[i + k] = clamp(Math.round(p[k] * (1 - a) + q[k] * a), 0, 255);
      }
      log.push({ op: 'mirror', rect: op.rect, axis: op.axis, leafKept: kept });
    }
    img = out;
  }
  await sharp(img, { raw: { width: W, height: H, channels: 3 } }).png().toFile(outp);
  console.log(JSON.stringify({ out: outp, ops: log }));
})();
