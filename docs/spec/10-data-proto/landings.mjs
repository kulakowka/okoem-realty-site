import { withStatus, group } from './status.mjs';
const NONEURO = new Set(['L21','L26','L27','L28','L29','L30','L37','L38','L39','T01','T02','T03','T04']);
const TERR = new Set(['L11','L12','L15','L16','L17','L23','L24','L29','L30','L31','L33','L35','L36','L38','L39']);
const GARD = new Set(['L10','L22','L28','L32','L34','L37']);
const PH = new Set(['L17','L29','L30']); const LV2 = new Set(['L30','L37','L39']);
const FIN = { sg:'final', oy:'final', sl:'none', tz:'prefinish', vl:'prefinish' };
const CEIL = { sg:[3.0,3.15], sl:3.4, tz:3.0, oy:2.9, vl:3.3 };
const lots = withStatus();
for (const l of lots) { l.studio = l.bed===0 && l.kind!=='th'; l.roomsLegal = l.studio ? null : NONEURO.has(l.layoutId) ? l.bed+1 : l.bed; }
const free = lots.filter(l => ['sale','built'].includes(l.saleState) && l.status==='free');
const ceilOf = (l) => ({L17:3.2,L29:4.2,L30:4.2,L37:3.6,L38:3.6,L39:3.6}[l.layoutId] ?? (l.zk==='sg' ? (l.phase==='sg-1'?3.0:3.15) : l.zk==='tz' ? (l.phase==='tz-1'?3.0:3.15) : l.zk==='oy' ? (l.phase==='oy-1'?2.9:3.0) : CEIL[l.zk]));
const F = {
  studii: l => l.studio, '1-komnatnye': l => l.roomsLegal===1, '2-komnatnye': l => l.roomsLegal===2, '3-komnatnye': l => l.roomsLegal===3, '4-komnatnye': l => l.roomsLegal>=4,
  penthausy: l => PH.has(l.layoutId), 's-terrasoy': l => TERR.has(l.layoutId), 's-otdelkoy': l => ['final','design'].includes(FIN[l.zk]), 's-patio': l => GARD.has(l.layoutId), dvuhurovnevye: l => LV2.has(l.layoutId),
};
const out = { T05: [], T05near: [], T16: [], T16fail: [] };
for (const zk of ['sg','sl','tz','oy']) {
  const all = free.filter(l => l.zk===zk); const ap = all.filter(l=>l.kind!=='th');
  for (const [tip, f] of Object.entries(F)) { const n = ap.filter(f).length; const sh = n/all.length;
    const ok = n>=3 && sh<=0.8; (ok ? out.T05 : (n>=2 ? out.T05near : [])).push(`${zk}/${tip} ${n} (${sh.toFixed(2)})`); }
}
const allF = free; const ap = free.filter(l=>l.kind!=='th');
const G = { ...F, gotovye: l => l.saleState==='built', 'sdacha-2027': l => l.saleState==='sale' && l.ready.startsWith('2027'), 'sdacha-2028': l => l.saleState==='sale' && l.ready.startsWith('2028'),
  'pod-semeynuyu-ipoteku': l => l.price <= 18750000, 's-vysokimi-potolkami': l => ceilOf(l) >= 3.3 };
for (const [tip, f] of Object.entries(G)) {
  const set = ap.filter(f); const n = set.length; const byZ = {}; for (const l of set) byZ[l.zk]=(byZ[l.zk]??0)+1;
  const zks = Object.keys(byZ).length; const maxZ = Math.max(0,...Object.values(byZ))/Math.max(1,n); const sh = n/allF.length;
  const bld = new Set(set.map(l=>l.bid)).size;
  let ok = n>=5 && zks>=2 && sh<=0.8 && maxZ<=0.8; if (tip==='gotovye'||tip.startsWith('sdacha')) ok = ok && bld>=2 && n>=10;
  (ok?out.T16:out.T16fail).push(`${tip} ${n} zk=${JSON.stringify(byZ)} share=${sh.toFixed(2)} maxZ=${maxZ.toFixed(2)}`);
}
console.log(JSON.stringify(out, null, 1));
// ТХ
console.log('th free', free.filter(l=>l.kind==='th').map(l=>l.id));
// минимальные цены «от» по ЖК
for (const zk of ['sg','sl','tz','oy']) { const f = ap.filter(l=>l.zk===zk); const m = Math.min(...f.map(l=>l.price)); console.log(zk, 'от', Math.ceil(m/1e5)/10, 'млн', f.length); }
