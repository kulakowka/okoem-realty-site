import { generate } from './gen.mjs';
import { KV, LAYOUTS } from './model.mjs';
const SALES = { 'sg-1':[3,1,0], 'sg-2':[8,2,0], 'sg-2 th':[2,1,0], 'sl-1':[6,2,0], 'tz-1':[82,9,15], 'tz-2':[154,9,31], 'oy-1':[140,9,10], 'oy-2':[232,10,48],
  'vl-1':[90,0,0], 'vl-1 th':[12,0,0], 'vl-2':[0,0,58], 'vl-2 th':[0,0,10] };
const STATE = { 'sg-1':'built','sg-2':'built','sl-1':'built','tz-1':'sale','tz-2':'sale','oy-1':'sale','oy-2':'sale','vl-1':'presale','vl-2':'concept' };
const READY = { 'tz-1':'2027-Q2','tz-2':'2027-Q4','oy-1':'2027-Q4','oy-2':'2028-Q3','sg-1':'2022-Q4','sg-2':'2024-Q3','sl-1':'2025-Q4' };
const GORDER = ['studio','1','2','3','4','garden','terrace','ph','th'];
export const group = (l) => l.kind==='th' ? 'th' : ['garden','villa'].includes(l.kl) ? 'garden' : l.kl==='terrace' ? 'terrace' : ['ph','ph2','roof','roofCorner'].includes(l.kl) ? 'ph' : l.bed===0 ? 'studio' : String(l.bed);
const POP = { studio:0.9, 1:1.0, 2:0.9, 3:0.6, 4:0.4, garden:0.4, terrace:0.3, ph:0.2, th:0.5 };
function lr(q, sizes) { const N = sizes.reduce((a,b)=>a+b[1],0); const raw = sizes.map(([g,n])=>[g, q*n/N]); const out = Object.fromEntries(raw.map(([g,x])=>[g, Math.floor(x)]));
  let rest = q - Object.values(out).reduce((a,b)=>a+b,0); const order = raw.map(([g,x],i)=>[g, x-Math.floor(x), i]).sort((a,b)=> b[1]-a[1] || a[2]-b[2]);
  for (let i=0;i<rest;i++) out[order[i][0]]++; return out; }
export function withStatus() {
  const { lots } = generate();
  const byQ = {}; for (const l of lots) (byQ[l.phase + (l.kind==='th'?' th':'')] ??= []).push(l);
  for (const [q, arr] of Object.entries(byQ)) {
    const [free, res, closed] = SALES[q];
    const gs = {}; for (const l of arr) (gs[group(l)] ??= []).push(l);
    const sizes = GORDER.filter(g=>gs[g]).map(g=>[g, gs[g].length]);
    const F = lr(free, sizes), R = lr(res, sizes), C = lr(closed, sizes);
    for (const [g, n] of sizes) {
      const S = n - F[g] - R[g] - C[g]; if (S < 0) throw new Error(q+g);
      const items = gs[g].map(l => { const fl = l.kind==='th' ? 0 : Math.min(1,(l.floor-1)/(l.floors-1)); const kv = l.kind==='roof' ? KV.valley : Math.max(...l.views.map(v=>KV[v]));
        return [l, 0.35*fl + 0.25*(kv-0.96)/0.12 + 0.20*POP[g] + 0.20*l.uS]; }).sort((a,b)=> b[1]-a[1] || (a[0].id < b[0].id ? -1 : 1));
      items.forEach(([l], i) => { l.status = i < S ? 'sold' : i < S + C[g] ? 'closed' : i < S + C[g] + R[g] ? 'reserved' : 'free'; });
    }
    for (const l of arr) { l.saleState = STATE[l.phase]; l.ready = READY[l.phase]; }
  }
  return lots;
}
if (process.argv[1].endsWith('status.mjs')) {
  const lots = withStatus();
  const pub = lots.filter(l => ['sale','built'].includes(l.saleState) && ['free','reserved'].includes(l.status));
  const free = pub.filter(l => l.status==='free');
  console.log('pages', pub.length, 'free', free.length, 'th pages', pub.filter(l=>l.kind==='th').length);
  const by = (arr, f) => { const o = {}; for (const l of arr) { const k = f(l); o[k]=(o[k]??0)+1; } return o; };
  console.log('free by zk', by(free, l=>l.zk));
  console.log('free by zk/group', by(free, l=>l.zk+':'+group(l)));
  const prices = {}; for (const zk of ['sg','sl','tz','oy']) { const f = free.filter(l=>l.zk===zk && l.kind!=='th'); prices[zk] = [Math.min(...f.map(l=>l.price)), Math.max(...f.map(l=>l.price)), Math.min(...f.map(l=>l.ppm))]; }
  console.log('free price min/max/ppmmin', prices);
}
