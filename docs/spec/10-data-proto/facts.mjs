import { withStatus } from './status.mjs';
const lots = withStatus();
const sum = (a) => Math.round(a.reduce((s,l)=>s+l.area,0));
const built = lots.filter(l=>l.saleState==='built'); const unf = lots.filter(l=>['sale','presale'].includes(l.saleState));
console.log('built m2', sum(built), '+48000 =', 48000+sum(built), 'lots', built.length, 'sold', built.filter(l=>l.status==='sold').length);
console.log('unfinished m2', sum(unf), 'lots', unf.length);
// free by phase, reserved
const ph = {}; for (const l of lots) { const k=l.phase+(l.kind==='th'?' th':''); ph[k] ??= {}; ph[k][l.status]=(ph[k][l.status]??0)+1; } console.log(ph);
// фикстуры-эталоны: найти реальные лоты, похожие на фикстуры
const pick = (f) => lots.filter(f).slice(0,3).map(l=>`${l.id} ${l.layoutId} эт.${l.floor}/${l.floors} ${l.views} ${l.area} ${l.ppm} ${l.price}`);
console.log(pick(l=>l.layoutId==='L03'&&l.zk==='oy'&&l.floor===7&&l.floors===9&&l.views.includes('ravine')));
// пример строк для JSON: средний лот
console.log(lots.find(l=>l.id==='oy-k5-145'));
