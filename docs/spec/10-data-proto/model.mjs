// Модель каталога для 10-data v1.1: планировки, ЖК, типы секций, корпуса.
export const SEED = 20261101;
// code: [areaNominal, bedrooms, kLayout, win, zk]
export const LAYOUTS = {
  L01:[34,0,'std','T','oy'], L02:[36,0,'std','T','tz'], L03:[43.8,1,'std','T','oy tz'], L04:[48,1,'corner','TR','oy tz'],
  L05:[62,2,'std','T','oy tz'], L06:[68,2,'corner','TR','oy tz'], L07:[78,3,'std','T','oy'], L08:[86,3,'std','T','oy tz'],
  L09:[104,4,'std','T','oy tz'], L10:[64,2,'garden','T','oy tz'], L11:[92,3,'terrace','T','oy'], L12:[118,4,'terrace','TR','oy'],
  L13:[72,2,'std','T','tz'], L14:[98,3,'through','TB','tz'], L15:[76,2,'terrace','T','tz'], L16:[110,3,'terrace','T','tz'],
  L17:[186,3,'ph','TRB','tz'], L18:[46,1,'std','T','sg'], L19:[64,2,'std','T','sg'], L20:[96,3,'std','T','sg'],
  L21:[112,3,'through','TB','sg'], L22:[80,2,'garden','T','sg'], L23:[104,3,'terrace','T','sg'], L24:[148,4,'terrace','TR','sg'],
  L25:[92,2,'std','TR','sl'], L26:[146,3,'std','TR','sl'], L27:[182,4,'std','TRB','sl'], L28:[156,3,'garden','TR','sl'],
  L29:[248,3,'ph','TRB','sl'], L30:[318,4,'ph2','TRB','sl'], L31:[64,2,'std','T','vl'], L32:[82,2,'garden','T','vl'],
  L33:[108,3,'std','TR','vl'], L34:[126,3,'garden','TR','vl'], L35:[168,4,'terrace','TR','vl'], L36:[246,4,'terrace','TRB','vl'],
  L37:[240,4,'villa','TB','vl'], L38:[204,3,'roof','TRBL','vl'], L39:[316,4,'roofCorner','TRBL','vl'],
  T01:[172,3,'th','TB','sg'], T02:[236,4,'thEnd','TRB','sg'], T03:[196,3,'th','TB','vl'], T04:[284,4,'thEnd','TRB','vl'],
};
export const KV = {water:1.08,valley:1.08,forest:1.05,ravine:1.05,park:1.04,meadow:1.04,yard:1,street:0.96};
export const KL = {std:1,corner:1.02,through:1.03,garden:1.06,terrace:1.08,villa:1.10,ph:1.20,ph2:1.22,th:1,thEnd:1.12,roof:1,roofCorner:1.04};
export const P = {
  sg:{az:110, sides:{T:'forest',R:'yard',B:'yard',L:'yard'}, pr:{base:349000,lambda:0.55}, th:{base:338000,lambda:0.50},
      corr:[330000,390000], budget:[16.0e6,57.7e6], thCorr:[330000,375000], thBudget:[59e6,88e6],
      target:{1:14,2:30,3:22,garden:12,terrace:22}},
  sl:{az:135, sides:{T:'park',R:'yard',B:'yard',L:'yard'}, pr:{base:653000,lambda:0.58}, corr:[560000,790000], budget:[58e6,251e6],
      target:{2:14,3:35,4:28,garden:15,ph:8}},
  tz:{az:120, sides:{T:'water',R:'forest',B:'yard',L:'street'}, pr:{base:328000,lambda:0.50,A0:60,slope:0.002}, corr:[300000,390000], budget:[11.8e6,72.5e6],
      target:{studio:6,1:22,2:31,3:20,4:3,garden:5,terrace:11,ph:2}},
  oy:{az:160, sides:{T:'ravine',R:'park',B:'yard',L:'street'}, pr:{base:290000,lambda:0.64,A0:70,slope:0.001}, corr:[255000,330000], budget:[9.4e6,38.9e6],
      target:{studio:10,1:32,2:30,3:18,4:4,garden:2,terrace:4}},
  vl:{az:150, sides:{T:'valley',R:'yard',B:'yard',L:'meadow'}, pr:{base:465000,lambda:0.84}, th:{base:367000,lambda:0.60}, roof:{base:595000,lambda:1.00},
      corr:[390000,560000], budget:[28.2e6,138e6], thCorr:[360000,420000], thBudget:[74e6,119e6], roofCorr:[600000,690000], roofBudget:[125e6,221e6],
      target:{2:26,3:28,garden:20,terrace:22,ph:4}},
};
// Типы секций (= шаблоны этажей): first / typ / sb / top / roof; позиция = "Lxx at", pos = порядок
export const TYPES = {
  'sg-a':{first:'L22 T, L22 T, L19 T, L22 B, L22 B, L20 B', typ:'L21 TB, L19 T, L18 T, L19 T, L20 B, L18 B, L19 B', top:'L24 TL, L23 T, L23 T, L24 TR, L24 BR, L23 B, L23 B'},
  'sg-b':{first:'L22 T, L22 T, L18 T, L20 B, L22 B, L19 B', typ:'L21 TB, L21 TB, L19 T, L18 T, L19 T, L20 B, L19 B, L19 B', top:'L24 TL, L23 T, L23 T, L24 TR, L23 B, L23 B'},
  'sl-a':{first:'L28 TL, L28 TR', typ:'L25 TL, L26 TR, L27 RBL', top:'L30 TRB'},
  'sl-b':{first:'L28 TL, L28 TR', typ:'L26 TL, L26 TR, L27 RBL', top:'L30 TRB'},
  'sl-c':{first:'L28 TL, L28 TR, L27 RBL', typ:'L25 TL, L26 TR, L27 RBL', top:'L29 TRB'},
  'sl-d':{first:'L28 TL, L28 TR, L27 RBL', typ:'L25 TL, L26 TR, L27 RBL', top:'L29 TLB, L29 TRB'},
  'tz-a':{first:'L10 T, L10 B, L02 B', typ:'L04 TL, L03 T, L06 TR, L14 TB, L08 B, L05 B', sb:'L04 TL, L15 T, L15 T, L14 TB, L08 B, L05 B', top:'L17 TLB, L16 T, L15 B, L17 TRB'},
  'tz-b':{first:'L10 T, L10 T, L10 B, L03 B', typ:'L04 TL, L03 T, L09 T, L06 TR, L14 TB, L09 B, L05 B', sb:'L04 TL, L15 T, L15 T, L06 TR, L14 TB, L09 B, L05 B', top:'L16 T, L15 T, L16 B, L15 B'},
  'tz-c':{first:'L10 T, L10 B, L02 B', typ:'L04 TL, L02 T, L06 TR, L14 TB, L13 B, L05 B', sb:'L04 TL, L15 T, L15 T, L14 TB, L13 B, L05 B', top:'L16 T, L15 T, L16 B'},
  'tz-d':{first:'L10 T, L10 T, L10 B, L05 B', typ:'L04 TL, L02 T, L06 TR, L13 B, L08 B, L13 B', sb:'L04 TL, L15 T, L15 T, L13 B, L08 B, L13 B', top:'L16 T, L15 T, L16 T, L15 B, L16 B'},
  'oy-a':{first:'L10 T, L03 B, L08 B', typ:'L04 TL, L03 T, L05 T, L06 TR, L07 B, L01 B, L05 B', top:'L12 TL, L11 T, L09 T, L12 TR, L08 B, L09 B'},
  'oy-b':{first:'L03 T, L08 B, L05 B', typ:'L04 TL, L03 T, L01 T, L06 TR, L06 BR, L05 B, L07 B, L04 BL', top:'L12 TL, L11 T, L09 B'},
  'oy-c':{first:'L10 T, L10 T, L03 T, L05 B, L08 B, L03 B', typ:'L04 TL, L03 T, L08 T, L06 TR, L06 BR, L07 B, L01 B, L04 BL', top:'L12 TL, L11 T, L05 T, L12 TR, L09 B, L08 B, L07 B, L09 B'},
  'oy-d':{first:'L03 T, L08 B, L05 B', typ:'L04 TL, L03 T, L07 T, L06 TR, L06 BR, L08 B, L01 B, L04 BL', top:'L12 TL, L11 T, L09 T, L12 TR, L08 B, L07 B'},
  'oy-e':{first:'L10 T, L03 T, L08 B, L05 B', typ:'L04 TL, L03 T, L07 T, L06 TR, L06 BR, L05 B, L01 B, L04 BL', top:'L12 TL, L11 T, L09 T, L12 TR, L08 B, L07 B'},
  'oy-f':{first:'L10 T, L10 T, L03 T, L05 T, L08 B, L03 B, L05 B', typ:'L04 TL, L03 T, L09 T, L06 TR, L06 BR, L08 B, L01 B, L04 BL', top:'L12 TL, L11 T, L05 T, L12 TR, L09 B, L08 B, L07 B, L09 B'},
  'vl-a':{first:'L32 T, L34 TR, L32 B', typ:'L33 TL, L33 TR, L31 B, L31 B', top:'L36 TLB, L35 TR, L35 BR', roof:'L38 TRBL'},
  'vl-b':{first:'L34 TL, L32 T, L34 TR', typ:'L33 TL, L33 TR, L31 B, L31 B', top:'L36 TLB, L35 TR, L35 BR', roof:'L39 TRBL'},
  'vl-c':{first:'L34 TL, L32 T, L34 TR', typ:'L33 TL, L33 TR, L31 B, L31 B', top:'L35 TL, L35 TR, L35 BL, L35 BR'},
  'vl-d':{first:'L37 TB, L34 TR, L37 TB', typ:'L33 TL, L33 TR, L31 B, L31 B', top:'L35 TL, L35 TR, L35 BL, L35 BR'},
  'vl-e':{first:'L37 TB, L34 TR, L37 TB', typ:'L33 TL, L33 TR, L31 B, L31 B', top:'L36 TLB, L36 TRB'},
};
// Корпуса: [id, phase, name, floors, ceiling, sections: [type, kSection], viewsOverride]
const back = (zk) => ({T:['yard',7, zk==='tz'?'water':'ravine']});
export const BUILDINGS = [
  ...[1,2,3,4,5,6,7,8].map((n,i)=>[`sg-k${n}`,'sg-1',`Дом ${n}`,4,3.0,[['sg-a',[1.02,1.01,1.00,0.99,0.98,0.99,1.00,1.01][i]]]]),
  ...[9,10,11,12].map((n,i)=>[`sg-k${n}`,'sg-2',`Дом ${n}`,5,3.15,[['sg-b',[1.02,1.01,1.00,0.99][i]]]]),
  ['sg-k13','sg-2','Дом 13',5,3.15,[['sg-a',0.98]]], ['sg-k14','sg-2','Дом 14',5,3.15,[['sg-a',0.99]]],
  ['sl-k1','sl-1','Корпус 1',6,3.4,[['sl-a',1.02],['sl-b',1.01],['sl-b',1.00]]],
  ['sl-k2','sl-1','Корпус 2',5,3.4,[['sl-c',0.99],['sl-d',0.98]]],
  ['tz-k1','tz-1','Корпус 1',9,3.0,[['tz-a',1.02],['tz-a',1.01]]],
  ['tz-k2','tz-1','Корпус 2',8,3.0,[['tz-a',1.00],['tz-a',0.99]]],
  ['tz-k3','tz-1','Корпус 3',9,3.0,[['tz-b',1.02],['tz-b',1.01]]],
  ['tz-k4','tz-2','Корпус 4',9,3.15,[['tz-a',1.00],['tz-a',0.99],['tz-c',0.98]], back('tz')],
  ['tz-k5','tz-2','Корпус 5',8,3.15,[['tz-d',0.99],['tz-d',0.98]], back('tz')],
  ['tz-k6','tz-2','Корпус 6',7,3.15,[['tz-d',1.00],['tz-d',0.98]], back('tz')],
  ['oy-k1','oy-1','Корпус 1',9,2.9,[['oy-a',1.02],['oy-a',1.01]]],
  ['oy-k2','oy-1','Корпус 2',7,2.9,[['oy-b',1.01],['oy-b',1.00]]],
  ['oy-k3','oy-1','Корпус 3',6,2.9,[['oy-c',1.00],['oy-c',0.99]]],
  ['oy-k4','oy-2','Корпус 4',9,3.0,[['oy-d',1.00],['oy-d',0.99]], back('oy')],
  ['oy-k5','oy-2','Корпус 5',8,3.0,[['oy-e',0.99],['oy-e',0.98]], back('oy')],
  ['oy-k6','oy-2','Корпус 6',6,3.0,[['oy-f',0.99],['oy-f',0.98]], back('oy')],
  ['vl-k1','vl-1','Дом 1',4,3.3,[['vl-a',1.02],['vl-a',1.01]]],
  ['vl-k2','vl-1','Дом 2',4,3.3,[['vl-a',1.00],['vl-c',0.99]]],
  ['vl-k3','vl-1','Дом 3',4,3.3,[['vl-b',1.01],['vl-d',0.98]]],
  ['vl-k4','vl-2','Дом 4',4,3.3,[['vl-a',1.00],['vl-c',0.99]]],
  ['vl-k5','vl-2','Дом 5',4,3.3,[['vl-b',0.99],['vl-e',0.98]]],
];
// Блоки ТХ: [id, phase, n, units: layout[]]
export const TH = [
  ...[1,2,3,4,5,6].map(n=>[`sg-t${n}`,'sg-2',n,['T02','T01','T01','T01','T01','T02']]),
  ...[1,2,3].map(n=>[`vl-t${n}`,'vl-1',n,['T04','T03','T03','T04']]),
  ...[4,5].map(n=>[`vl-t${n}`,'vl-2',n,['T04','T03','T03','T03','T03']]),
];
export const TH_VIEWS = { sg:{az:110, sides:{T:'forest',R:'yard',B:'yard',L:'yard'}}, vl:{az:60, sides:{T:'meadow',R:'yard',B:'yard',L:'yard'}} };
export const CONCEPT = new Set(['vl-2']);
