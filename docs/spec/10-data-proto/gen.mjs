import { SEED, LAYOUTS, KV, KL, P, TYPES, BUILDINGS, TH, TH_VIEWS, CONCEPT } from './model.mjs';

export const hash32 = (s) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0; return h; };
export const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rng = (key) => mulberry32(hash32(`${SEED}:${key}`));

const SIDES = ['T','R','B','L'];
const OFF = {T:0,R:90,B:180,L:270};
const rot = (s) => ({T:'R',R:'B',B:'L',L:'T'}[s]);
const mir = (s) => ({L:'R',R:'L'}[s] ?? s);
export function placement(win, at) {
  const A = [...at].sort().join('');
  for (const [m, r] of [[false,0],[true,0],[false,180],[true,180],[false,90],[true,90],[false,270],[true,270]]) {
    let S = [...win]; if (m) S = S.map(mir);
    for (let k = 0; k < r/90; k++) S = S.map(rot);
    if (S.sort().join('') === A) return { mirrored: m, rotationDeg: r };
  }
  return null;
}
const parse = (s) => s ? s.split(',').map(x => x.trim().split(/\s+/)).map(([l, at]) => ({ l, at })) : [];
const r100 = (x) => Math.round(x / 100) * 100;
const round1 = (x) => Math.round(x * 10) / 10;
function viewAt(sides, ov, s, floor) {
  const o = ov?.[s];
  if (o) { const [below, from, above] = o; return floor >= from ? above : below; }
  return sides[s];
}
export function kFloor(f, n) { if (f === 1) return 0.97; if (f === 2) return 0.985; let k = 1 + 0.006 * (f - 3); if (f === n) k += 0.03; return k; }
const RUMB = ['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'];
const rumb = (az) => RUMB[Math.round((((az % 360) + 360) % 360) / 45) % 8];

export function generate() {
  const lots = []; const errors = [];
  for (const [bid, phase, name, floors, ceiling, sections, ov] of BUILDINGS) {
    const zk = bid.slice(0, 2); const pj = P[zk]; let number = 0;
    sections.forEach(([typeId, kS], si) => {
      const T = TYPES[typeId]; const sid = `${bid}-s${si + 1}`;
      const kinds = [];
      kinds.push(['first', 1]);
      const typTo = zk === 'tz' ? floors - 2 : floors - 1;
      for (let f = 2; f <= typTo; f++) kinds.push(['typ', f]);
      if (zk === 'tz') kinds.push(['sb', floors - 1]);
      kinds.push(['top', floors]);
      if (T.roof) kinds.push(['roof', floors + 1]);
      for (const [kind, floor] of kinds) {
        const fill = parse(T[kind]);
        if (!fill.length) errors.push(`${sid}: нет ${kind}`);
        fill.forEach(({ l, at }, i) => {
          const pos = i + 1; const [nom, bed, kl, win] = LAYOUTS[l];
          const pl = placement(win, at); if (!pl) errors.push(`${sid} ${kind} ${l} ${at}: нет placement`);
          // правила размещения
          const okKind = { garden: ['first'], villa: ['first'], terrace: ['top', 'sb'], ph: ['top'], ph2: ['top'], roof: ['roof'], roofCorner: ['roof'] }[kl] ?? ['first', 'typ', 'top', 'sb'];
          if (!okKind.includes(kind)) errors.push(`${sid} ${kind} ${l}: размещение ${kl}`);
          number++;
          const views = [...new Set([...at].map(s => viewAt(pj.sides, ov, s, floor)))];
          const orientation = [...at].map(s => rumb(pj.az + OFF[s]));
          const r = rng(`lot:${sid}:${floor}:${pos}`); const d = r(), u2 = r(), uS = r();
          const u1 = rng(`riser:${sid}:${pos}`)();
          const area = round1(nom + (Math.floor(5 * d) - 2) * 0.1);
          const isRoof = kind === 'roof';
          const pr = isRoof ? pj.roof : pj.pr;
          const eff = (k) => 1 + pr.lambda * (k - 1);
          const kf = isRoof ? 1 : kFloor(floor, floors);
          const kv = isRoof ? KV.valley : Math.max(...views.map(v => KV[v]));
          const ka = pr.A0 ? Math.min(1.06, Math.max(0.93, 1 + pr.slope * (pr.A0 - nom))) : 1;
          const noise = (0.99 + 0.02 * u1) * (0.9995 + 0.001 * u2);
          const ppm = r100(pr.base * eff(kf) * eff(kv) * eff(KL[kl]) * eff(ka) * eff(kS) * eff(noise));
          const price = Math.round(area * ppm);
          lots.push({ id: `${bid}-${number}`, zk, phase, bid, sid, kind, floor, floors, pos, layoutId: l, kl, bed, at, ...pl, views, orientation,
            area, ppm, price, sub: isRoof ? 'roof' : 'main', uS, number });
        });
      }
    });
  }
  for (const [blk, phase, n, units] of TH) {
    const zk = blk.slice(0, 2); const pj = P[zk]; const tv = TH_VIEWS[zk];
    units.forEach((l, i) => {
      const num = i + 1; const [nom, bed, kl, win] = LAYOUTS[l];
      const at = kl === 'thEnd' ? (i === 0 ? 'TLB' : 'TRB') : 'TB';
      const pl = placement(win, at);
      const views = [...new Set([...at].map(s => tv.sides[s]))];
      const r = rng(`th:${blk}:${num}`); const d = r(), u2 = r(), uS = r(), uP = r();
      const u1 = rng(`riser:${blk}:${num}`)();
      const area = round1(nom + (Math.floor(5 * d) - 2) * 0.1);
      const pr = pj.th; const eff = (k) => 1 + pr.lambda * (k - 1);
      const kv = Math.max(...views.map(v => KV[v]));
      const noise = (0.99 + 0.02 * u1) * (0.9995 + 0.001 * u2);
      const ppm = r100(pr.base * eff(1) * eff(kv) * eff(KL[kl]) * eff(1) * eff(1) * eff(noise));
      lots.push({ id: `${blk}-${num}`, zk, phase, bid: blk, kind: 'th', floor: 1, pos: num, layoutId: l, kl, bed, at, ...pl, views,
        area, ppm, price: Math.round(area * ppm), sub: 'th', uS });
    });
  }
  return { lots, errors };
}

const group = (lot) => {
  if (['garden','villa'].includes(lot.kl)) return 'garden';
  if (lot.kl === 'terrace') return 'terrace';
  if (['ph','ph2','roof','roofCorner'].includes(lot.kl)) return 'ph';
  return lot.bed === 0 ? 'studio' : String(lot.bed);
};

if (process.argv[1].endsWith('gen.mjs')) {
  const { lots, errors } = generate();
  console.log('errors', errors.length, errors.slice(0, 20));
  const EXP = {'sg-k1':27,'sg-k9':36,'sg-k13':34,'sl-k1':45,'sl-k2':27,'tz-k1':98,'tz-k2':86,'tz-k3':114,'tz-k4':146,'tz-k5':90,'tz-k6':78,
    'oy-k1':116,'oy-k2':92,'oy-k3':92,'oy-k4':130,'oy-k5':116,'oy-k6':94,'vl-k1':30,'vl-k2':30,'vl-k3':30,'vl-k4':30,'vl-k5':28};
  const byB = {}; for (const l of lots) if (l.kind !== 'th') byB[l.bid] = (byB[l.bid] ?? 0) + 1;
  for (const [b, e] of Object.entries(EXP)) if (byB[b] !== e) console.log('TOTAL MISMATCH', b, byB[b], e);
  for (const zk of ['sg','sl','tz','oy','vl']) {
    const ap = lots.filter(l => l.zk === zk && l.kind !== 'th');
    const apS = zk === 'vl' ? ap.filter(l => !CONCEPT.has(l.phase)) : ap;
    const cnt = {}; for (const l of ap) cnt[l.layoutId] = (cnt[l.layoutId] ?? 0) + 1;
    const cntS = {}; for (const l of apS) cntS[l.layoutId] = (cntS[l.layoutId] ?? 0) + 1;
    const g = {}; for (const l of apS) g[group(l)] = (g[group(l)] ?? 0) + 1;
    const N = apS.length;
    const sh = Object.entries(P[zk].target).map(([k, t]) => { const s = 100 * (g[k] ?? 0) / N; return `${k} ${g[k] ?? 0} (${s.toFixed(1)}% vs ${t}${Math.abs(s - t) > 2 ? ' FAIL' : ''})`; });
    const extra = Object.keys(g).filter(k => !(k in P[zk].target)); if (extra.length) sh.push('EXTRA ' + extra);
    console.log(`\n${zk} N=${ap.length} site=${N}`, JSON.stringify(cnt));
    if (zk === 'vl') console.log('vl-1 only', JSON.stringify(cntS));
    console.log(sh.join(' | '));
    // цены
    for (const sub of ['main','roof','th']) {
      const set = lots.filter(l => l.zk === zk && l.sub === sub && !CONCEPT.has(l.phase)); if (!set.length) continue;
      const pj = P[zk]; const corr = sub === 'main' ? pj.corr : sub === 'roof' ? pj.roofCorr : pj.thCorr; const bud = sub === 'main' ? pj.budget : sub === 'roof' ? pj.roofBudget : pj.thBudget;
      const ppm = set.map(l => l.ppm), pr = set.map(l => l.price);
      const pmin = Math.min(...ppm), pmax = Math.max(...ppm), cmin = Math.min(...pr), cmax = Math.max(...pr);
      const bad = set.filter(l => l.ppm < corr[0] || l.ppm > corr[1]).length;
      console.log(`  ${sub}: ppm ${pmin}–${pmax} (corr ${corr} bad ${bad}); price ${(cmin/1e6).toFixed(2)}–${(cmax/1e6).toFixed(2)} vs ${bud.map(x=>x/1e6)} → ${(100*(cmin/bud[0]-1)).toFixed(1)}% / ${(100*(cmax/bud[1]-1)).toFixed(1)}%`);
    }
  }
}
