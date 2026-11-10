// Исходник схем локации (10 §10.24, 30 §30.14.3, D64): viewBox 1000 × 750 (4:3), север вверху.
//   portfolio — Москва и область: МКАД, вылетные шоссе ЖК и соседние, ж/д направления, Москва-река, водохранилища,
//               леса; пины ЖК — по азимуту шоссе и километражу от МКАД (Project.highway, kmFromMkad), офис продаж;
//   {zk}      — район ЖК в масштабе ≈ 8 км на ширину: шоссе ЖК, ж/д, вода, лес; пин ЖК, POI — из projects.yaml
//               (Poi.xy задан в координатах этого файла, data). МКАД за кадром — пустой массив.
// Схема, а не карта: формы условные, точного адреса нет (демо). scripts/plans/genplan.mjs пишет location/{id}.json.
import type { LocationFile, ProjectId } from '../../types/catalog.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { clipLine, clipPoly, rotate, roundPts, type Box, type XY } from './carto.ts';

const VIEW: Box = { x0: 0, y0: 0, x1: 1000, y1: 750 };
/** Район ЖК шире кадра: природа и дороги — до EXT (T12 ≥ 64em — бокс 21:9, за viewBox видно); файл режет viewBox */
export const LOCATION_EXT: Box = { x0: -700, y0: -60, x1: 1700, y1: 810 };
const onEdge = ([x, y]: XY) => x <= 0 || x >= 1000 || y <= 0 || y >= 750;
/** Концы ломаной на краю кадра — продлить наружу по крайнему отрезку */
function ends(line: readonly XY[]): XY[] {
  const out = [...line];
  if (out.length < 2) return out;
  const push = (p: XY, q: XY): XY => {
    const [dx, dy] = [p[0] - q[0], p[1] - q[1]];
    const l = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / l) * 1400, p[1] + (dy / l) * 1400];
  };
  if (onEdge(out[0] as XY)) out.unshift(push(out[0] as XY, out[1] as XY));
  if (onEdge(out[out.length - 1] as XY)) out.push(push(out[out.length - 1] as XY, out[out.length - 2] as XY));
  return out;
}
/** Вершины многоугольника на рамке исходника (x = −20 | 1020, y = −20 | 770) — к краю EXT; ленты рек не трогаем */
const edge = (poly: readonly XY[]): XY[] =>
  poly.map(([x, y]) => [
    x === -20 ? LOCATION_EXT.x0 - 10 : x === 1020 ? LOCATION_EXT.x1 + 10 : x,
    y === -20 ? LOCATION_EXT.y0 - 10 : y === 770 ? LOCATION_EXT.y1 + 10 : y,
  ]);
/** Ширина кадра, км: портфель — 120, район ЖК — 8 (линейка «10 км» / «1 км», 30 §30.14.3) */
export const LOCATION_KM: Readonly<Record<string, number>> = { portfolio: 120, sg: 8, sl: 8, tz: 8, oy: 8, vl: 8 };
export const LOCATION_IDS = ['portfolio', 'sg', 'sl', 'tz', 'oy', 'vl'] as const;
export type LocationId = (typeof LOCATION_IDS)[number];

// ── Портфель: км от центра Москвы (x — восток, y — юг) ──

const PF = { x0: -72, y0: -52, km: 120 } as const;
const pf = ([x, y]: XY): XY => [((x - PF.x0) * 1000) / PF.km, ((y - PF.y0) * 1000) / PF.km];
/** Точка по азимуту (по часовой от севера) и расстоянию, км */
const polar = (deg: number, r: number): XY => rotate([0, -r], deg);
/** Радиус МКАД по азимуту: эллипс 15,5 × 18 км с неровностью */
const mkadR = (deg: number) => {
  const t = (deg * Math.PI) / 180;
  const base = 1 / Math.hypot(Math.sin(t) / 15.5, Math.cos(t) / 18);
  return base * (1 + 0.018 * Math.sin(3 * t + 0.6) + 0.012 * Math.cos(5 * t));
};
const onMkad = (deg: number, out = 0) => polar(deg, mkadR(deg) + out);

/** Азимуты вылетных шоссе ЖК от центра Москвы (схема) */
const HIGHWAY_DEG: Readonly<Record<ProjectId, number>> = { tz: 350, sg: 295, vl: 279, sl: 267, oy: 231 };
/** Увод шоссе, ° на 10 км (Звенигородское уходит к югу от Новорижского) */
const HIGHWAY_BEND: Readonly<Partial<Record<ProjectId, number>>> = { vl: -1.2 };
const along = (deg: number, r: number, bend = 0) => onMkad(deg + (bend * r) / 10, r);
/** Шоссе: от МКАД наружу по азимуту с плавным уводом */
const radial = (deg: number, to: number, bend = 0): XY[] => Array.from({ length: 9 }, (_, i) => along(deg, (to * i) / 8, bend));
const CONTEXT_HIGHWAYS: readonly [string, number][] = [
  ['Ленинградское шоссе', 322],
  ['Ярославское шоссе', 32],
  ['Горьковское шоссе', 82],
  ['Каширское шоссе', 163],
  ['Симферопольское шоссе', 190],
  ['Минское шоссе', 252],
];
const RAIL_DEG: readonly number[] = [355, 300, 272, 225, 40, 120];

const blob = (c: XY, rx: number, ry: number, seed: number, n = 12): XY[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const k = 1 + 0.18 * Math.sin(3 * t + seed) + 0.1 * Math.cos(5 * t + 2 * seed);
    return [c[0] + rx * k * Math.cos(t), c[1] + ry * k * Math.sin(t)] as XY;
  });
function ribbon(line: readonly XY[], w: number): XY[] {
  const side = (s: 1 | -1) =>
    line.map((p, i) => {
      const a = line[Math.max(0, i - 1)] as XY;
      const b = line[Math.min(line.length - 1, i + 1)] as XY;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const l = Math.hypot(dx, dy) || 1;
      return [p[0] + (s * -dy * w) / 2 / l, p[1] + (s * dx * w) / 2 / l] as XY;
    });
  return [...side(1), ...side(-1).reverse()];
}

const poly = (pts: readonly XY[], box: Box = VIEW) => roundPts(clipPoly(pts, box), true);
const lines = (pts: readonly XY[], box: Box = VIEW) => clipLine(pts, box).map((l) => roundPts(l, false));

function portfolio(cat: Catalog): LocationFile {
  const mkad = roundPts(
    Array.from({ length: 48 }, (_, i) => pf(onMkad((360 * i) / 48))),
    true,
  );
  const highways = [
    ...cat.projects.map((p) => ({ name: p.highway, path: radial(HIGHWAY_DEG[p.id], p.kmFromMkad + 40, HIGHWAY_BEND[p.id]) })),
    ...CONTEXT_HIGHWAYS.map(([name, deg]) => ({ name, path: radial(deg, 70) })),
  ].map((h) => ({ name: h.name, path: lines(h.path.map(pf))[0] ?? [] }));
  const rail = RAIL_DEG.flatMap((deg) => lines(radial(deg, 70, 0.6).map(pf)));
  const river = ribbon(
    (
      [
        [-80, -12],
        [-62, -8],
        [-50, -3],
        [-40, 2],
        [-30, 4.5],
        [-20, 2],
        [-12, 6],
        [-4, 2],
        [2, 0],
        [7, 6],
        [13, 12],
        [22, 17],
        [34, 25],
        [52, 31],
      ] as XY[]
    ).map(pf),
    7,
  );
  const water = [
    river,
    blob(pf([-4, -47]), 26, 14, 1.1), // Пестовское водохранилище
    blob(pf([-55, -31]), 30, 16, 2.3), // Истринское водохранилище
    blob(pf([4, -40]), 18, 9, 0.4), // Клязьминское
  ];
  // леса: запад и северо-запад (Истра, Звенигород, Рублёвка) — крупные массивы, у Москвы — Лосиный остров, Битца
  const forest = [
    blob(pf([12, -13]), 42, 26, 0.7),
    blob(pf([-6, 15]), 22, 14, 1.3),
    blob(pf([-46, -24]), 120, 70, 1.9, 16),
    blob(pf([-62, 6]), 90, 70, 3.1, 16),
    blob(pf([-36, 24]), 80, 46, 4.2, 14),
    blob(pf([-16, -38]), 70, 40, 5.3, 14),
    blob(pf([34, 22]), 80, 44, 0.2, 14),
    blob(pf([30, -36]), 74, 44, 2.8, 14),
    blob(pf([-26, -8]), 50, 30, 3.9),
  ];
  const pins = [
    ...cat.projects.map((p) => ({
      id: p.id,
      xy: roundPts([pf(along(HIGHWAY_DEG[p.id], p.kmFromMkad, HIGHWAY_BEND[p.id]))], false)[0] as XY,
    })),
    { id: 'office-main', xy: roundPts([pf([-6, -2])], false)[0] as XY },
  ];
  return {
    id: 'portfolio',
    viewBox: [0, 0, 1000, 750],
    mkad,
    highways,
    rail,
    water: water.map((p) => poly(p)).filter((p) => p.length >= 3),
    forest: forest.map((p) => poly(p)).filter((p) => p.length >= 3),
    pins,
  };
}

// ── Районы ЖК: единицы файла (как Poi.xy), шоссе ЖК и окрестности ──

interface LocalSpec {
  pin: XY;
  /** офисы продаж на схеме района (id из company.salesOffices): ВЛ — демонстрационный зал (просьба data, ревью r3) */
  offices?: { id: string; xy: XY }[];
  highway: XY[];
  rail?: XY[][];
  water?: XY[][];
  forest?: XY[][];
}
const LOCAL: Readonly<Record<ProjectId, LocalSpec>> = {
  sg: {
    pin: [510, 345],
    highway: [
      [-20, 612],
      [260, 590],
      [520, 562],
      [760, 546],
      [1020, 520],
    ],
    rail: [
      [
        [-20, 702],
        [300, 664],
        [600, 620],
        [820, 574],
        [1020, 536],
      ],
    ],
    forest: [
      [
        [-20, -20],
        [640, -20],
        [610, 110],
        [560, 190],
        [480, 268],
        [400, 296],
        [250, 318],
        [-20, 362],
      ],
      blob([140, 520], 110, 60, 1.4),
      blob([900, 300], 100, 80, 2.2),
    ],
    water: [
      ribbon(
        ends([
          [-20, 440],
          [80, 470],
          [160, 452],
          [240, 488],
          [300, 470],
        ]),
        12,
      ),
    ],
  },
  sl: {
    pin: [500, 312],
    highway: [
      [-20, 560],
      [250, 574],
      [500, 590],
      [760, 598],
      [1020, 582],
    ],
    water: [
      ribbon(
        ends([
          [-20, 650],
          [200, 700],
          [420, 668],
          [640, 716],
          [860, 688],
          [1020, 708],
        ]),
        26,
      ),
    ],
    forest: [
      blob([470, 228], 92, 62, 0.8),
      blob([110, 260], 130, 140, 1.7),
      blob([900, 260], 110, 120, 2.6),
      blob([300, 480], 70, 40, 3.3),
    ],
  },
  tz: {
    pin: [510, 322],
    highway: [
      [700, 770],
      [730, 560],
      [762, 380],
      [800, 200],
      [842, -20],
    ],
    rail: [
      [
        [842, 770],
        [862, 600],
        [892, 400],
        [930, 200],
        [962, -20],
      ],
    ],
    water: [
      [
        [-20, -20],
        [570, -20],
        [548, 90],
        [496, 172],
        [478, 236],
        [424, 242],
        [362, 214],
        [300, 250],
        [200, 282],
        [100, 270],
        [-20, 304],
      ],
    ],
    forest: [blob([680, 160], 90, 100, 1.2), blob([220, 520], 140, 80, 2.4), blob([520, 620], 90, 50, 3.6)],
  },
  oy: {
    pin: [510, 332],
    highway: [
      [1020, 412],
      [760, 520],
      [500, 640],
      [220, 770],
    ],
    rail: [
      [
        [1020, 494],
        [820, 582],
        [560, 700],
        [430, 770],
      ],
    ],
    forest: [
      [
        [-20, -20],
        [1020, -20],
        [1020, 140],
        [700, 170],
        [560, 204],
        [470, 262],
        [400, 196],
        [240, 120],
        [-20, 100],
      ],
      blob([150, 420], 120, 90, 1.5),
    ],
    water: [
      ribbon(
        ends([
          [-20, 54],
          [200, 76],
          [360, 128],
          [470, 214],
          [560, 164],
          [760, 128],
          [1020, 108],
        ]),
        10,
      ),
    ],
  },
  vl: {
    offices: [{ id: 'office-vl', xy: [560, 390] }],
    pin: [490, 346],
    highway: [
      [-20, 642],
      [260, 620],
      [520, 610],
      [780, 630],
      [1020, 600],
    ],
    water: [
      ribbon(
        ends([
          [-20, 160],
          [180, 200],
          [360, 178],
          [520, 214],
          [700, 168],
          [860, 198],
          [1020, 150],
        ]),
        30,
      ),
    ],
    forest: [
      [
        [-20, -20],
        [1020, -20],
        [1020, 110],
        [860, 150],
        [700, 120],
        [520, 166],
        [360, 130],
        [180, 152],
        [-20, 112],
      ],
      blob([110, 380], 110, 90, 2.1),
      blob([720, 330], 90, 60, 3.4),
    ],
  },
};

function local(zk: ProjectId, cat: Catalog): LocationFile {
  const p = cat.projects.find((x) => x.id === zk);
  if (!p) throw new Error(`location: нет ЖК ${zk}`);
  const s = LOCAL[zk];
  const X = LOCATION_EXT;
  // за кадром 4:3 — ещё лес по сторонам: широкий бокс T12 не пустеет
  const sides = [
    blob([-380, 260], 190, 130, 0.9),
    blob([-240, 620], 150, 90, 2.7),
    blob([1380, 360], 210, 140, 1.8),
    blob([1260, 700], 140, 80, 3.9),
  ];
  const nature = (list: readonly XY[][]) => list.map((pg) => poly(edge(pg), X)).filter((x) => x.length >= 3);
  return {
    id: zk,
    viewBox: [0, 0, 1000, 750],
    mkad: [],
    highways: [{ name: p.highway, path: lines(ends(s.highway), X)[0] ?? [] }],
    ...(s.rail ? { rail: s.rail.flatMap((r) => lines(ends(r), X)) } : {}),
    ...(s.water ? { water: nature(s.water) } : {}),
    forest: nature([...(s.forest ?? []), ...sides]),
    pins: [{ id: zk, xy: s.pin }, ...(s.offices ?? [])],
  };
}

export function buildLocation(id: LocationId, cat: Catalog = getCatalog()): LocationFile {
  return id === 'portfolio' ? portfolio(cat) : local(id, cat);
}
export const buildLocations = (cat: Catalog = getCatalog()) => LOCATION_IDS.map((id) => buildLocation(id, cat));
