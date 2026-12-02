// Каталог (10 §10.5–10.8): 43 планировки, 21 шаблон этажей, 44 корпуса и блока ТХ, коммерция, цели квартирографии.
// Стираемый TS без импорта значений: его читают Astro, голый Node (scripts/catalog, scripts/media/passport.mjs) и тесты.
// Площади — номинал и цели [plan-target]; источник правды — геометрия plans (src/data/plans/derived.json, D75):
// где она есть, генератор берёт оттуда areaNominal, жилую и кухню.
import type { Building, Feature, FloorTemplate, Format, KLayout, Layout, Outdoor, ProjectId } from '../types/catalog.ts';

export const SEED = 20261101;
export const HIGH_CEILING_M = 3.15;

// ── 43 планировки (10 §10.6) ──
// [м², «спальни·комнат·по ДДУ», kLayout, наружное «вид м²», жилая, кухня, с/у («г» — гостевой), win, признаки]
type Row = [
  m2: number,
  brl: string,
  k: KLayout,
  out: string,
  living: number,
  kitchen: number | null,
  baths: string,
  win: string,
  f: string,
];
const ROWS: Record<string, Row> = {
  L01: [34, '0·0·—', 'std', 'лоджия 3', 23.4, null, '1', 'T', ''],
  L02: [36, '0·0·—', 'std', 'лоджия 3.2', 24.6, null, '1', 'T', ''],
  L03: [43.8, '1·2·1', 'std', 'лоджия 4.03', 11.55, 16.8, '1', 'T', 'wic'],
  L04: [48, '1·2·1', 'corner', 'лоджия 4.4', 13.2, 18.6, '1', 'TR', 'cg w2'],
  L05: [62, '2·3·2', 'std', 'лоджия 4', 24.8, 18.2, '2', 'T', ''],
  L06: [68, '2·3·2', 'corner', 'лоджия 4.8', 26.4, 20.4, '2', 'TR', 'cg w2'],
  L07: [78, '3·4·3', 'std', 'лоджия 4', 33.6, 22, '1', 'T', ''],
  L08: [86, '3·4·3', 'std', 'лоджия 5', 38.2, 21.6, '2', 'T', 'mb wic'],
  L09: [104, '4·5·4', 'std', 'лоджия 5.6', 50.4, 22.8, '2', 'T', 'stu mb'],
  L10: [64, '2·3·2', 'garden', 'патио 30', 25.2, 19.4, '1', 'T', 'gar'],
  L11: [92, '3·4·3', 'terrace', 'терраса 24', 36, 24.2, '2', 'T', 'ter'],
  L12: [118, '4·5·4', 'terrace', 'терраса 30', 48.6, 26, '2', 'TR', 'ter mb'],
  L13: [72, '2·3·2', 'std', 'лоджия 5.2', 27.2, 21.8, '1', 'T', ''],
  L14: [98, '3·4·3', 'through', 'лоджия 5.6', 41.6, 24.4, '2', 'TB', 'w2'],
  L15: [76, '2·3·2', 'terrace', 'терраса 22', 27.8, 21.6, '1', 'T', 'ter'],
  L16: [110, '3·4·3', 'terrace', 'терраса 40', 42.4, 26.2, '2', 'T', 'ter mb'],
  L17: [186, '3·4·3', 'ph', 'терраса 60', 76.8, 34.6, '2', 'TRB', 'ph ter mb wic'],
  L18: [46, '1·2·1', 'std', 'лоджия 4', 14.6, 17.4, '1', 'T', ''],
  L19: [64, '2·3·2', 'std', 'лоджия 4.4', 25.6, 19, '1', 'T', ''],
  L20: [96, '3·4·3', 'std', 'лоджия 5.2', 40.8, 23.4, '2', 'T', 'lau'],
  L21: [112, '3·4·4', 'through', 'лоджия 5.6', 61.6, 12.8, '2', 'TB', 'w2 ks'],
  L22: [80, '2·3·2', 'garden', 'сад 50', 27.6, 24.8, '1', 'T', 'gar'],
  L23: [104, '3·4·3', 'terrace', 'терраса 30', 40.6, 25.4, '2', 'T', 'ter'],
  L24: [148, '4·5·4', 'terrace', 'терраса 40', 60.2, 30.6, '2', 'TR', 'ter mb lau'],
  L25: [92, '2·3·2', 'std', 'лоджия 6', 34.8, 28.6, '1г', 'TR', ''],
  L26: [146, '3·4·4', 'std', 'лоджия 7.2', 76.4, 16.8, '2', 'TR', 'mb wic ks lau'],
  L27: [182, '4·5·5', 'std', 'лоджия 8', 98.6, 19.4, '2г', 'TRB', 'mb wic ks lau'],
  L28: [156, '3·4·4', 'garden', 'сад 120', 80.2, 18.2, '2', 'TR', 'gar ks mb'],
  L29: [248, '3·4·4', 'ph', 'терраса 96', 112.4, 24.6, '2г', 'TRB', 'ph ter fp mb wic ks lau'],
  L30: [318, '4·5·5', 'ph2', 'терраса 140', 132, 28.8, '3г', 'TRB', 'ph ter fp mb wic ks lau 2lv'],
  L31: [64, '2·3·2', 'std', 'терраса 12', 24.4, 18.6, '1', 'T', 'ter'],
  L32: [82, '2·3·2', 'garden', 'сад 60', 29.4, 24.6, '1', 'T', 'gar'],
  L33: [108, '3·4·3', 'std', 'терраса 18', 44.2, 26.4, '2', 'TR', 'ter'],
  L34: [126, '3·4·3', 'garden', 'сад 90', 48.8, 30.2, '2', 'TR', 'gar mb'],
  L35: [168, '4·5·4', 'terrace', 'терраса 40', 70.4, 32, '2', 'TR', 'ter mb lau'],
  L36: [246, '4·5·4', 'terrace', 'терраса 90', 98, 38.4, '2г', 'TRB', 'ter cg w2 mb wic lau'],
  L37: [240, '4·5·5', 'villa', 'сад 100', 104.6, 26.2, '2г', 'TB', 'gar 2lv pe ks mb lau'],
  L38: [204, '3·4·4', 'roof', 'терраса 80', 86.4, 30.8, '2', 'TRBL', 'ph ter fp mb lau'],
  L39: [316, '4·5·5', 'roofCorner', 'терраса 150', 124.6, 34.2, '3г', 'TRBL', 'ph ter fp mb lau 2lv cg w2'],
  T01: [172, '3·4·4', 'th', 'участок 150', 78.4, 22.6, '2', 'TB', '2lv fp pe gar lau'],
  T02: [236, '4·5·5', 'thEnd', 'участок 300', 104.2, 26.8, '2г', 'TRB', '2lv fp pe gar lau'],
  T03: [196, '3·4·4', 'th', 'участок 300', 88.6, 24.4, '2', 'TB', '2lv fp pe gar lau'],
  T04: [284, '4·5·5', 'thEnd', 'участок 500', 126.4, 30.2, '2г', 'TRB', '2lv fp pe gar lau'],
};
const LEVELS: Record<string, 2 | 3> = { L30: 2, L37: 2, L39: 2, T01: 2, T03: 2, T02: 3, T04: 3 };
const FORMAT: Record<string, Format> = {
  L17: 'penthouse',
  L29: 'penthouse',
  L30: 'penthouse',
  L37: 'cityVilla',
  L38: 'roofHouse',
  L39: 'roofHouse',
};
/**
 * Потолок лота = потолку корпуса, кроме этих (10 §10.6). L17 (только ТЗ) — 3,15, а не 3,2 из 10 §10.6: SPEC §2,
 * таблица Б (канон, главнее модуля) даёт ТЗ «3,0–3,15»; 3,2 вывела бы диапазон ЖК за таблицу (50 §50.13 — одна правда)
 */
const CEILING: Record<string, number> = { L17: 3.15, L29: 4.2, L30: 4.2, L37: 3.6, L38: 3.6, L39: 3.6 };
const FEATURE: Record<string, Feature> = {
  ter: 'terrace',
  gar: 'garden',
  '2lv': 'twoLevel',
  ph: 'penthouse',
  fp: 'fireplace',
  mb: 'masterBedroom',
  wic: 'walkInCloset',
  lau: 'laundry',
  stu: 'study',
  cg: 'cornerGlazing',
  w2: 'windowsTwoSides',
  ks: 'kitchenSeparate',
  pe: 'privateEntrance',
};
/** Наружное: лоджия × 0,5, терраса × 0,3, сад и патио — 0 (10 §10.6) */
const OUT: Record<string, Pick<Outdoor, 'type' | 'k'>> = {
  лоджия: { type: 'loggia', k: 0.5 },
  терраса: { type: 'terrace', k: 0.3 },
  сад: { type: 'garden', k: 0 },
  патио: { type: 'garden', k: 0 },
};

function layout(id: string, [m2, brl, kLayout, out, living, kitchen, baths, win, f]: Row): Layout {
  const [bedrooms, rooms, legal] = brl.split('·').map((x) => (x === '—' ? null : Number(x)));
  const [kind = '', a = '0'] = out.split(' ');
  const th = kind === 'участок';
  const o = OUT[kind];
  if (!th && !o) throw new Error(`LAYOUTS ${id}: наружное «${out}»`);
  const studio = rooms === 0;
  return {
    id,
    areaNominal: m2,
    bedrooms: bedrooms ?? 0,
    rooms: rooms ?? 0,
    roomsLegal: studio ? null : (legal ?? null),
    euro: !studio && rooms === (bedrooms ?? 0) + 1 && legal === bedrooms,
    studio,
    kLayout,
    outdoor: th || !o ? [] : [{ ...o, area: Number(a) }],
    ...(th ? { plot: Number(a) } : {}),
    target: { living, kitchen },
    bathrooms: Number.parseInt(baths, 10),
    guestWc: baths.endsWith('г'),
    win,
    features: f ? f.split(' ').map((c) => FEATURE[c] ?? fail(`LAYOUTS ${id}: признак «${c}»`)) : [],
    levels: LEVELS[id] ?? 1,
    format: FORMAT[id] ?? (th ? 'townhouse' : 'flat'),
    ...(CEILING[id] ? { ceiling: CEILING[id] } : {}),
  };
}
function fail(msg: string): never {
  throw new Error(msg);
}

export const LAYOUTS: Readonly<Record<string, Layout>> = Object.fromEntries(Object.entries(ROWS).map(([k, r]) => [k, layout(k, r)]));

// ── 21 шаблон этажей (10 §10.5): first — 1, typ — 2…n−1 (ТЗ 2…n−2), sb — ТЗ n−1, top — n, roof — ВЛ n+1 ──
// D137 п. 5 (вариант А): в tz-a, tz-b, tz-c L06 стоит углом B–L (L06BL), а не TR — у L06TR и L14TB был один торец;
// у лотов L06 меняются вид и цена; статусы — по раскладке продаж (statusAs: прежний L06TR), поэтому номера, стояки,
// URL и квоты статусов те же (без statusAs score вида переставил бы 44 статуса в группах евро-3 ТЗ, эталон T08
// tz-k4-118 стал бы закрытым)

export const FLOOR_TEMPLATES: readonly FloorTemplate[] = [
  {
    id: 'sg-a',
    first: 'L22T L22T L19T L22B L22B L20B',
    typ: 'L21TB L19T L18T L19T L20B L18B L19B',
    top: 'L24TL L23T L23T L24TR L24BR L23B L23B',
  },
  {
    id: 'sg-b',
    first: 'L22T L22T L18T L20B L22B L19B',
    typ: 'L21TB L21TB L19T L18T L19T L20B L19B L19B',
    top: 'L24TL L23T L23T L24TR L23B L23B',
  },
  { id: 'sl-a', first: 'L28TL L28TR', typ: 'L25TL L26TR L27RBL', top: 'L30TRB' },
  { id: 'sl-b', first: 'L28TL L28TR', typ: 'L26TL L26TR L27RBL', top: 'L30TRB' },
  { id: 'sl-c', first: 'L28TL L28TR L27RBL', typ: 'L25TL L26TR L27RBL', top: 'L29TRB' },
  { id: 'sl-d', first: 'L28TL L28TR L27RBL', typ: 'L25TL L26TR L27RBL', top: 'L29TLB L29TRB' },
  {
    id: 'tz-a',
    first: 'L10T L10B L02B',
    typ: 'L04TL L03T L06BL L14TB L08B L05B',
    sb: 'L04TL L15T L15T L14TB L08B L05B',
    top: 'L17TLB L16T L15B L17TRB',
    statusAs: { typ: 'L04TL L03T L06TR L14TB L08B L05B' },
  },
  {
    id: 'tz-b',
    first: 'L10T L10T L10B L03B',
    typ: 'L04TL L03T L09T L06BL L14TB L09B L05B',
    sb: 'L04TL L15T L15T L06BL L14TB L09B L05B',
    top: 'L16T L15T L16B L15B',
    statusAs: { typ: 'L04TL L03T L09T L06TR L14TB L09B L05B', sb: 'L04TL L15T L15T L06TR L14TB L09B L05B' },
  },
  {
    id: 'tz-c',
    first: 'L10T L10B L02B',
    typ: 'L04TL L02T L06BL L14TB L13B L05B',
    sb: 'L04TL L15T L15T L14TB L13B L05B',
    top: 'L16T L15T L16B',
    statusAs: { typ: 'L04TL L02T L06TR L14TB L13B L05B' },
  },
  {
    id: 'tz-d',
    first: 'L10T L10T L10B L05B',
    typ: 'L04TL L02T L06TR L13B L08B L13B',
    sb: 'L04TL L15T L15T L13B L08B L13B',
    top: 'L16T L15T L16T L15B L16B',
  },
  { id: 'oy-a', first: 'L10T L03B L08B', typ: 'L04TL L03T L05T L06TR L07B L01B L05B', top: 'L12TL L11T L09T L12TR L08B L09B' },
  { id: 'oy-b', first: 'L03T L08B L05B', typ: 'L04TL L03T L01T L06TR L06BR L05B L07B L04BL', top: 'L12TL L11T L09B' },
  {
    id: 'oy-c',
    first: 'L10T L10T L03T L05B L08B L03B',
    typ: 'L04TL L03T L08T L06TR L06BR L07B L01B L04BL',
    top: 'L12TL L11T L05T L12TR L09B L08B L07B L09B',
  },
  { id: 'oy-d', first: 'L03T L08B L05B', typ: 'L04TL L03T L07T L06TR L06BR L08B L01B L04BL', top: 'L12TL L11T L09T L12TR L08B L07B' },
  { id: 'oy-e', first: 'L10T L03T L08B L05B', typ: 'L04TL L03T L07T L06TR L06BR L05B L01B L04BL', top: 'L12TL L11T L09T L12TR L08B L07B' },
  {
    id: 'oy-f',
    first: 'L10T L10T L03T L05T L08B L03B L05B',
    typ: 'L04TL L03T L09T L06TR L06BR L08B L01B L04BL',
    top: 'L12TL L11T L05T L12TR L09B L08B L07B L09B',
  },
  { id: 'vl-a', first: 'L32T L34TR L32B', typ: 'L33TL L33TR L31B L31B', top: 'L36TLB L35TR L35BR', roof: 'L38TRBL' },
  { id: 'vl-b', first: 'L34TL L32T L34TR', typ: 'L33TL L33TR L31B L31B', top: 'L36TLB L35TR L35BR', roof: 'L39TRBL' },
  { id: 'vl-c', first: 'L34TL L32T L34TR', typ: 'L33TL L33TR L31B L31B', top: 'L35TL L35TR L35BL L35BR' },
  { id: 'vl-d', first: 'L37TB L34TR L37TB', typ: 'L33TL L33TR L31B L31B', top: 'L35TL L35TR L35BL L35BR' },
  { id: 'vl-e', first: 'L37TB L34TR L37TB', typ: 'L33TL L33TR L31B L31B', top: 'L36TLB L36TRB' },
];

// ── Корпуса и блоки ТХ (10 §10.5): порядок = обход генератора и нумерация ──

type Sec = [templateId: string, kSection: number];
const FEED = { yandexHouseId: '0' } as const; // демо; в prod — ненулевой (10 §10.25)
/** Задний ряд ТЗ и ОЯ видит воду и овраг с 7-го этажа */
const back = (v: 'water' | 'ravine'): Building['views'] => ({ T: ['yard', 7, v] });
function house(
  id: string,
  phaseId: string,
  name: string,
  floors: number,
  ceiling: number,
  sections: Sec[],
  views?: Building['views'],
): Building {
  return {
    id,
    projectId: id.slice(0, 2) as ProjectId,
    phaseId,
    n: Number(/-k(\d+)$/.exec(id)?.[1]),
    name,
    kind: 'house',
    floors,
    ceiling,
    ...(views ? { views } : {}),
    sections: sections.map(([templateId, kSection]) => ({ templateId, kSection })),
    feed: FEED,
  };
}
function block(
  id: string,
  phaseId: string,
  ceiling: number,
  units: string[],
  extra: Pick<Building, 'azimuthDeg' | 'views'> = {},
): Building {
  const n = Number(/-t(\d+)$/.exec(id)?.[1]);
  return {
    id,
    projectId: id.slice(0, 2) as ProjectId,
    phaseId,
    n,
    name: `Блок Т${n}`,
    kind: 'townhouseBlock',
    floors: Math.max(...units.map((u) => LAYOUTS[u]?.levels ?? 1)),
    ceiling,
    ...extra,
    units,
    sections: [],
    feed: FEED,
  };
}
const SG_A = [1.02, 1.01, 1.0, 0.99, 0.98, 0.99, 1.0, 1.01];
const SG_B = [1.02, 1.01, 1.0, 0.99];
/** Блоки ТХ ВЛ — поперёк домов (азимут ЖК − 90°): 25°, не 60° — повёрнуты вместе с домами (ревью сайта r1, бизнес P1-2) */
const VL_TH = { azimuthDeg: 25, views: { T: 'meadow', R: 'yard', L: 'yard' } } satisfies Pick<Building, 'azimuthDeg' | 'views'>;

export const BUILDINGS: readonly Building[] = [
  ...SG_A.map((k, i) => house(`sg-k${i + 1}`, 'sg-1', `Дом ${i + 1}`, 4, 3.0, [['sg-a', k]])),
  ...SG_B.map((k, i) => house(`sg-k${i + 9}`, 'sg-2', `Дом ${i + 9}`, 5, 3.15, [['sg-b', k]])),
  house('sg-k13', 'sg-2', 'Дом 13', 5, 3.15, [['sg-a', 0.98]]),
  house('sg-k14', 'sg-2', 'Дом 14', 5, 3.15, [['sg-a', 0.99]]),
  ...[1, 2, 3, 4, 5, 6].map((n) => block(`sg-t${n}`, 'sg-2', 3.0, ['T02', 'T01', 'T01', 'T01', 'T01', 'T02'])),
  house('sl-k1', 'sl-1', 'Корпус 1', 6, 3.4, [
    ['sl-a', 1.02],
    ['sl-b', 1.01],
    ['sl-b', 1.0],
  ]),
  house('sl-k2', 'sl-1', 'Корпус 2', 5, 3.4, [
    ['sl-c', 0.99],
    ['sl-d', 0.98],
  ]),
  house('tz-k1', 'tz-1', 'Корпус 1', 9, 3.0, [
    ['tz-a', 1.02],
    ['tz-a', 1.01],
  ]),
  house('tz-k2', 'tz-1', 'Корпус 2', 8, 3.0, [
    ['tz-a', 1.0],
    ['tz-a', 0.99],
  ]),
  house('tz-k3', 'tz-1', 'Корпус 3', 9, 3.0, [
    ['tz-b', 1.02],
    ['tz-b', 1.01],
  ]),
  house(
    'tz-k4',
    'tz-2',
    'Корпус 4',
    9,
    3.15,
    [
      ['tz-a', 1.0],
      ['tz-a', 0.99],
      ['tz-c', 0.98],
    ],
    back('water'),
  ),
  house(
    'tz-k5',
    'tz-2',
    'Корпус 5',
    8,
    3.15,
    [
      ['tz-d', 0.99],
      ['tz-d', 0.98],
    ],
    back('water'),
  ),
  house(
    'tz-k6',
    'tz-2',
    'Корпус 6',
    7,
    3.15,
    [
      ['tz-d', 1.0],
      ['tz-d', 0.98],
    ],
    back('water'),
  ),
  house('oy-k1', 'oy-1', 'Корпус 1', 9, 2.9, [
    ['oy-a', 1.02],
    ['oy-a', 1.01],
  ]),
  house('oy-k2', 'oy-1', 'Корпус 2', 7, 2.9, [
    ['oy-b', 1.01],
    ['oy-b', 1.0],
  ]),
  house('oy-k3', 'oy-1', 'Корпус 3', 6, 2.9, [
    ['oy-c', 1.0],
    ['oy-c', 0.99],
  ]),
  house(
    'oy-k4',
    'oy-2',
    'Корпус 4',
    9,
    3.0,
    [
      ['oy-d', 1.0],
      ['oy-d', 0.99],
    ],
    back('ravine'),
  ),
  house(
    'oy-k5',
    'oy-2',
    'Корпус 5',
    8,
    3.0,
    [
      ['oy-e', 0.99],
      ['oy-e', 0.98],
    ],
    back('ravine'),
  ),
  house(
    'oy-k6',
    'oy-2',
    'Корпус 6',
    6,
    3.0,
    [
      ['oy-f', 0.99],
      ['oy-f', 0.98],
    ],
    back('ravine'),
  ),
  house('vl-k1', 'vl-1', 'Дом 1', 4, 3.3, [
    ['vl-a', 1.02],
    ['vl-a', 1.01],
  ]),
  house('vl-k2', 'vl-1', 'Дом 2', 4, 3.3, [
    ['vl-a', 1.0],
    ['vl-c', 0.99],
  ]),
  house('vl-k3', 'vl-1', 'Дом 3', 4, 3.3, [
    ['vl-b', 1.01],
    ['vl-d', 0.98],
  ]),
  ...[1, 2, 3].map((n) => block(`vl-t${n}`, 'vl-1', 3.3, ['T04', 'T03', 'T03', 'T04'], VL_TH)),
  house('vl-k4', 'vl-2', 'Дом 4', 4, 3.3, [
    ['vl-a', 1.0],
    ['vl-c', 0.99],
  ]),
  house('vl-k5', 'vl-2', 'Дом 5', 4, 3.3, [
    ['vl-b', 0.99],
    ['vl-e', 0.98],
  ]),
  ...[4, 5].map((n) => block(`vl-t${n}`, 'vl-2', 3.3, ['T04', 'T03', 'T03', 'T03', 'T03'], VL_TH)),
];

/** Квартир в корпусе (10 §10.5) — проверка assertCapacity */
export const UNITS_PER_BUILDING: Readonly<Record<string, number>> = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`sg-k${n}`, 27])),
  ...Object.fromEntries([9, 10, 11, 12].map((n) => [`sg-k${n}`, 36])),
  'sg-k13': 34,
  'sg-k14': 34,
  'sl-k1': 45,
  'sl-k2': 27,
  'tz-k1': 98,
  'tz-k2': 86,
  'tz-k3': 114,
  'tz-k4': 146,
  'tz-k5': 90,
  'tz-k6': 78,
  'oy-k1': 116,
  'oy-k2': 92,
  'oy-k3': 92,
  'oy-k4': 130,
  'oy-k5': 116,
  'oy-k6': 94,
  'vl-k1': 30,
  'vl-k2': 30,
  'vl-k3': 30,
  'vl-k4': 30,
  'vl-k5': 28,
};

// ── Коммерция (10 §10.15): помещения по корпусам, коридоры, в продаже ──

export interface CommercialSpec {
  perBuilding: Readonly<Record<string, number>>;
  area: [number, number];
  ppm: [number, number];
  ceiling: number;
  powerKw: [number, number];
  free: number;
}
export const COMMERCIAL: Readonly<Partial<Record<ProjectId, CommercialSpec>>> = {
  tz: {
    perBuilding: { 'tz-k1': 3, 'tz-k2': 2, 'tz-k3': 3, 'tz-k4': 3, 'tz-k5': 2, 'tz-k6': 1 },
    area: [45, 180],
    ppm: [330_000, 420_000],
    ceiling: 4.2,
    powerKw: [15, 60],
    free: 9,
  },
  oy: {
    perBuilding: { 'oy-k1': 2, 'oy-k2': 2, 'oy-k3': 2, 'oy-k4': 2, 'oy-k5': 2, 'oy-k6': 2 },
    area: [40, 260],
    ppm: [280_000, 360_000],
    ceiling: 4.0,
    powerKw: [15, 80],
    free: 10,
  },
};
/** Назначения по кругу; без арендатора и окупаемости (08 §2.8) */
export const COMMERCIAL_PURPOSES: readonly (readonly string[])[] = [['кафе'], ['магазин'], ['услуги'], ['офис', 'медицина']];

// ── Квартирография (10 §10.8, цели 02 §3.3, гейт ± 2 п. п.; ВЛ — vl-1) ──

export type MixGroup = 'studio' | '1' | '2' | '3' | '4' | 'garden' | 'terrace' | 'ph';
export const MIX_GROUPS: readonly MixGroup[] = ['studio', '1', '2', '3', '4', 'garden', 'terrace', 'ph'];
export const MIX_TARGET: Readonly<Record<ProjectId, Partial<Record<MixGroup, number>>>> = {
  sg: { '1': 14, '2': 30, '3': 22, garden: 12, terrace: 22 },
  sl: { '2': 14, '3': 35, '4': 28, garden: 15, ph: 8 },
  tz: { studio: 6, '1': 22, '2': 31, '3': 20, '4': 3, garden: 5, terrace: 11, ph: 2 },
  oy: { studio: 10, '1': 32, '2': 30, '3': 18, '4': 4, garden: 2, terrace: 4 },
  vl: { '2': 26, '3': 28, garden: 20, terrace: 22, ph: 4 },
};
/** Группа квартирографии: сад и сити-вилла → сад; терраса; ПХ и ДнК; иначе по спальням (L31, L33 — в спальнях) */
export function mixGroup(l: Pick<Layout, 'kLayout' | 'bedrooms'>): MixGroup {
  if (l.kLayout === 'garden' || l.kLayout === 'villa') return 'garden';
  if (l.kLayout === 'terrace') return 'terrace';
  if (l.kLayout === 'ph' || l.kLayout === 'ph2' || l.kLayout === 'roof' || l.kLayout === 'roofCorner') return 'ph';
  return l.bedrooms === 0 ? 'studio' : (String(Math.min(l.bedrooms, 4)) as MixGroup);
}
