// Схема локации на сборке (SPEC §7.3 Г `<LocationScheme>`, 30 §30.14.3, D64, D77) из src/data/location/{id}.json.
//   inline — `full` на T12: классы plan-loc-* (CSS — styles/plans/critical/location.css); < 600 px — только пины,
//            ≥ 600 — подписи POI, ЖК и шоссе; ЖК — пин --zhk-tint с рамкой --zhk-fg; POI — круг chalk-0 с иконкой
//            группы «Место»; role="img" + <title>, HTML-список рядом — у страницы;
//   file   — /plans/lokaciya-{zk|portfolio}.svg для <img>: только атрибуты; из текста — номера пинов ЖК портфеля
//            (порядок — locationPins) и масштаб; иконки POI — путями. Корень без размеров: карта — вложенный <svg>
//            1000 × 750 (preserveAspectRatio="none"), пины и подписи — в px при любой ширине бокса (renderFile).
// МКАД — дуга 2 ink-800, шоссе 1,5 ink-800, ж/д — пунктир 1,5 stone-600, вода sky-100, лес moss-100.
import type { LocationFile, Poi, ProjectId } from '../../types/catalog.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { clipLine, esc, iconD, lineD, lowerFirst, mapBar, mapNorth, n1, NORTH_PX, smoothD, type Box, type XY } from './carto.ts';
import { DATA_DIR, color, readLocation } from './files.ts';
import { measure } from './fonts.ts';
import { LOCATION_EXT, LOCATION_IDS, LOCATION_KM, type LocationId } from './location-src.ts';
import { LABEL_STEPS, layoutMarks, LINE_W, lineHits, markBox, PIN_STEPS, type Cand, type MarkSpec, type Placed } from './markers.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export { LOCATION_IDS, type LocationId };
export type LocationMode = 'inline' | 'file';

/** Иконка POI по виду (30 §30.15, группа «Место»; у поликлиники — `plus`) */
export const POI_ICON: Readonly<Record<Poi['kind'], string>> = {
  school: 'school',
  kindergarten: 'baby',
  clinic: 'plus',
  shop: 'shopping-bag',
  park: 'trees',
  water: 'waves',
  sport: 'dumbbell',
  transport: 'train-front',
};

export interface LocationPin {
  id: string;
  /** номер пина в файле портфеля (1…) и в HTML-списке рядом; у POI и офиса — null */
  n: number | null;
  kind: 'zhk' | 'office' | Poi['kind'];
  name: string;
  xy: XY;
  zhk: ProjectId | null;
}

const titleOf = (id: LocationId, cat: Catalog) =>
  id === 'portfolio'
    ? 'Схема: жилые комплексы «Окоёма» в Подмосковье'
    : `Схема района ЖК «${cat.projects.find((p) => p.id === id)?.name ?? id}»`;

/** Пины схемы по порядку отрисовки: ЖК (номера — в портфеле), офис, POI района */
export function locationPins(id: LocationId, cat: Catalog = getCatalog()): LocationPin[] {
  const f = need(id);
  const out: LocationPin[] = [];
  let n = 0;
  for (const p of f.pins) {
    const project = cat.projects.find((x) => x.id === p.id);
    if (project) {
      n++;
      out.push({ id: p.id, n: id === 'portfolio' ? n : null, kind: 'zhk', name: `ЖК «${project.name}»`, xy: p.xy as XY, zhk: project.id });
    } else {
      const office = cat.company.salesOffices.find((o) => o.id === p.id);
      if (!office) throw new Error(`location ${id}: пин ${p.id} — не ЖК и не офис`);
      out.push({ id: p.id, n: null, kind: 'office', name: office.name, xy: p.xy as XY, zhk: null });
    }
  }
  if (id !== 'portfolio') {
    const project = cat.projects.find((x) => x.id === id);
    // POI на месте офиса не рисуем дважды: «Демонстрационный зал» ВЛ — офис продаж (data убирает POI, ревью r3)
    const taken = out.filter((x) => x.kind === 'office').map((x) => x.xy);
    for (const poi of project?.poi ?? [])
      if (!taken.some(([x, y]) => Math.hypot(x - (poi.xy[0] as number), y - (poi.xy[1] as number)) < 2))
        out.push({ id: poi.id, n: null, kind: poi.kind, name: poi.name, xy: poi.xy as XY, zhk: null });
  }
  return out;
}

function need(id: LocationId): LocationFile {
  const f = readLocation(id);
  if (!f) throw new Error(`location: нет src/data/location/${id}.json`);
  return f;
}

interface Tokens {
  zhk: Record<string, [string, string, string]>;
}
let zhkTokens: Tokens['zhk'] | undefined;
/** Цвета ЖК для файлов: [тинт, текст/рамка, линия] из tokens.json */
const zhkColors = (zk: ProjectId): [string, string] => {
  zhkTokens ??= (JSON.parse(readFileSync(join(DATA_DIR, 'tokens.json'), 'utf8')) as Tokens).zhk;
  const t = zhkTokens[zk];
  if (!t) throw new Error(`location: нет цветов ЖК ${zk} в tokens.json`);
  return [color(t[0]), color(t[1])];
};

// ── Рендер ──

/** Пины и подписи инлайна — px при --map-s = 1: ЖК 28, POI 24 + иконка 16, подписи 13 (30 §30.14.3) */
const PIN = { zhk: 14, poi: 12, icon: 16, fs: 13, labH: 18 } as const;
/**
 * Бокс файла, px: B06 T03 и портфель T01/T02 — 4:3 328 с полем 20 на 320 px (288 × 206, как превью генплана). Кегль
 * номеров, «С» и «1 км» — FILE_PX в этом боксе (ревью plans r1 P2-6: кегль 40 давал 11,0–11,5 px), круги — от кегля:
 * ЖК Ø ≈ 28 px, POI и офис ≈ 24
 */
export const FILE_BOX = [288, 206] as const;
const FILE_PX = 12.5;
const FILE_FS = Math.ceil(FILE_PX / Math.min(FILE_BOX[0] / 1000, FILE_BOX[1] / 750));
const FILE = {
  zhk: Math.round(FILE_FS * 1.1),
  poi: Math.round(FILE_FS * 0.92),
  icon: Math.round(FILE_FS * 1.2),
  fs: FILE_FS,
  line: 3,
  mkad: 4,
  rail: 3,
  halo: 8,
} as const;
/**
 * Бокс шириной от 2 высот (T12 ≥ 64em — 21:9; location.css): видна полоса WIDE_H единиц по высоте с центром WIDE_CY
 * (кластер ЖК и мест — у всех районов в y 190–620), схема — 2 высоты бокса по ширине (при 21:9 — 86 %, по краям —
 * природа за viewBox). Север и линейка — у краёв полосы (ревью plans r3 P2-11: схема по высоте занимала ≈ 57 %
 * ширины, кластер — ≈ 35 %)
 */
export const WIDE_CY = 405;
export const WIDE_H = 500;
export const WIDE_BAND: Box = { x0: 0, x1: 1000, y0: WIDE_CY - WIDE_H / 2, y1: WIDE_CY + WIDE_H / 2 };

/** Линейка: портфель — 10 км (5 км при ширине 120 км — 42 единицы, не читается), район — 1 км */
const scaleOf = (id: LocationId) => (id === 'portfolio' ? { km: 10, label: '10 км' } : { km: 1, label: '1 км' });
const kmUnits = (id: LocationId, km: number) => (km * 1000) / (LOCATION_KM[id] ?? 8);

/** Линии карты — то, на чём не лежат север и линейка (ревью plans r2 design P2-6): шоссе, ж/д, МКАД, контуры воды */
export function mapLines(f: LocationFile): XY[][] {
  const closed = (l: readonly XY[]) => (l.length > 2 ? [...l, l[0] as XY] : [...l]);
  return [
    ...f.highways.map((h) => h.path as XY[]),
    ...((f.rail ?? []) as XY[][]),
    closed(f.mkad as XY[]),
    ...((f.water ?? []) as XY[][]).map(closed),
  ].filter((l) => l.length > 1);
}
/** Точка внутри многоугольника (луч вправо) */
const inPoly = ([x, y]: XY, poly: readonly XY[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i] as XY, poly[j] as XY];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
/** Шоссе, ж/д и МКАД */
export const roadLines = (f: LocationFile): XY[][] =>
  [...f.highways.map((h) => h.path as XY[]), ...((f.rail ?? []) as XY[][]), f.mkad as XY[]].filter((l) => l.length > 1);
/** Помехи блока: пересечения линий карты и центр на воде (подложка подписи на воде — пятно) */
export const frameHits = (f: LocationFile, b: Box) =>
  lineHits(mapLines(f), b) + ((f.water ?? []) as XY[][]).filter((w) => inPoly([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], w)).length;

export interface MapFrame {
  /** линейка: левый край и линия (y), единицы */
  bar: { x0: number; y: number; box: Box };
  /** север: опорный x (край кадра или сдвиг от него; у файла — ось стрелки), сторона и сдвиг вниз, единицы */
  north: { x: number; left: boolean; dy: number; box: Box };
}
/**
 * Места севера и линейки (ревью plans r2 design P2-6: «1 км» СГ и «С» ТЗ лежали на ж/д): первое, чей блок не
 * пересекают линии карты и не лежит на воде (иначе — с наименьшим числом помех, frameHits). Север — правый верхний угол, левый, затем со
 * сдвигом вдоль верхнего края внутрь, затем ниже (река ОЯ вдоль всего верха); линейка — левый нижний, правый, сдвиги
 * вдоль нижнего края, затем у верхнего (река СЛ вдоль всего низа) — не на блоке севера. Блок — при наибольшем --map-s
 * варианта (s; у файла — 1 и свои размеры, file)
 */
export function mapFrame(id: LocationId, x0: number, x1: number, s: number, file = false, band = { y0: 0, y1: 750 }): MapFrame {
  const f = need(id);
  const sc = scaleOf(id);
  const len = kmUnits(id, sc.km);
  const tw = measure(sc.label, file ? FILE.fs : 13, 600).w * (file ? 1 : s);
  const best = <T extends { box: Box }>(list: readonly T[]) =>
    list.find((c) => frameHits(f, c.box) === 0) ?? ([...list].sort((a, z) => frameHits(f, a.box) - frameHits(f, z.box))[0] as T);
  // углы, затем сдвиг вдоль края внутрь (портфель: шоссе расходятся во все углы)
  const SHIFTS = [0, 40, 80, 120, 160, 200, 240];
  const [nl, nr] = file ? [50, 950] : [x0, x1];
  const norths = [0, 60, 120, 180, 240]
    .map((d) => band.y0 + d)
    .flatMap((dy) =>
      SHIFTS.flatMap((d) =>
        (
          [
            [nr - d, false],
            [nl + d, true],
          ] as const
        ).map(([edge, left]) => {
          const box: Box = file
            ? { x0: edge - 25, x1: edge + 25, y0: 20 + dy, y1: 128 + dy }
            : left
              ? { x0: edge + NORTH_PX.x0 * s, x1: edge + NORTH_PX.x1 * s, y0: NORTH_PX.y0 * s + dy, y1: NORTH_PX.y1 * s + dy }
              : { x0: edge - NORTH_PX.x1 * s, x1: edge - NORTH_PX.x0 * s, y0: NORTH_PX.y0 * s + dy, y1: NORTH_PX.y1 * s + dy };
          return { x: edge, left, dy, box };
        }),
      ),
    );
  const north = best(norths);
  // линейка: штрихи вверх на 5 (у файла — 18) единиц, подпись над ней — 20 px (у файла — 28 единиц + кегль)
  const head = file ? 28 + FILE.fs : 20 * s;
  const barBox = (bx: number, y: number): Box => {
    const cx = bx + len / 2;
    return { x0: Math.min(bx, cx - tw / 2) - 6, x1: Math.max(bx + len, cx + tw / 2) + 6, y0: y - head, y1: y + 6 };
  };
  const [bl, br] = file ? [40, 960 - len] : [x0 + 30, x1 - 30 - len];
  const ys = file
    ? [712, Math.ceil(head + 30)]
    : [band.y1 - 30, Math.ceil(band.y0 + head + 30), band.y1 - 70, Math.ceil(band.y0 + head + 70)];
  const bars = ys.flatMap((y) => SHIFTS.flatMap((d) => [bl + d, br - d]).map((bx) => ({ x0: bx, y, box: barBox(bx, y) })));
  const clear = (b: Box) => b.x1 < north.box.x0 || north.box.x1 < b.x0 || b.y1 < north.box.y0 || north.box.y1 < b.y0;
  return { bar: best(bars.filter((b) => clear(b.box))), north };
}
/** Наибольший --map-s кадра 4:3 (бокс 288) и бокса от 2 высот (location.css: полоса от 358 px — 1,43) */
const S_43 = Math.max(...PIN_STEPS);
const S_WIDE = 1.43;

const memo = new Map<string, string>();
export function locationSvg(id: LocationId, o: { mode: LocationMode }, cat: Catalog = getCatalog()): string {
  const key = `${id}|${o.mode}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = o.mode === 'inline' ? renderInline(id, cat) : renderFile(id, cat);
  memo.set(key, out);
  return out;
}

/** Природа — сглаженными кривыми (ревью plans r1 P2-6), край данных — прямой */
const natureD = (polys: readonly (readonly XY[])[]) => polys.map((p) => smoothD(p, LOCATION_EXT)).join('');
/** Иконка 24 → size с центром в (x, y) */
const iconAt = (name: string, size: number, [x, y]: XY = [0, 0]) =>
  `<path transform="translate(${n1(x - size / 2)} ${n1(y - size / 2)}) scale(${n1(size / 24)})" d="${iconD(name)}"/>`;
const unitV = (x: number, y: number): XY => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};
/** 8 направлений: восток, запад, юг, север, диагонали */
const DIRS: readonly XY[] = [[1, 0], [-1, 0], [0, 1], [0, -1], unitV(1, -1), unitV(-1, -1), unitV(1, 1), unitV(-1, 1)];

const radius = (p: LocationPin, k: { zhk: number; poi: number }) => (p.kind === 'zhk' ? k.zhk : k.poi);
/** Кольца выносок: номер кольца и надбавка цены; у файла — ещё третье (раскладка на 8 ступенях бокса 288 … 800) */
const RINGS = [
  [1, 0],
  [2, 6],
] as const;
const FILE_RINGS = [...RINGS, [3, 12]] as const;
/**
 * Пины (ревью plans r1 P1-6): ЖК — на месте и поверх всех; POI и офис — на месте или, если сталкиваются, на выноске по
 * одному из 8 направлений (два кольца). Единицы офсета — px инлайна или единицы файла (steps [1])
 */
function pinSpecs(
  pins: readonly LocationPin[],
  k: { zhk: number; poi: number },
  lead: number,
  lines: readonly XY[][],
  room?: (p: LocationPin, c: Cand) => number,
  rings: readonly (readonly [number, number])[] = RINGS,
): MarkSpec[] {
  const order = [...pins.keys()].sort(
    (a, z) => Number((pins[z] as LocationPin).kind === 'zhk') - Number((pins[a] as LocationPin).kind === 'zhk'),
  );
  return order.map((i) => {
    const p = pins[i] as LocationPin;
    const r = radius(p, k);
    const cands: Cand[] = [{ at: p.xy, off: [0, 0], cost: 0 }];
    if (p.kind !== 'zhk')
      for (const [ring, extra] of rings)
        for (const [j, d] of DIRS.entries()) {
          const dist = k.zhk + r + 2 + (ring - 1) * (2 * r + 4) + lead * 0.3;
          cands.push({
            at: p.xy,
            off: [d[0] * dist, d[1] * dist],
            lead: [d[0] * (dist - r), d[1] * (dist - r)],
            cost: 4 + extra + j * 0.1,
          });
        }
    // иконка POI не лежит на шоссе и ж/д (ревью plans r3 P1-1): линия через круг — дороже выноски
    const priced = room && p.kind !== 'zhk' ? cands.map((c) => ({ ...c, cost: c.cost + room(p, c) })) : cands;
    return { w: 2 * r + 2, h: 2 * r + 2, cands: priced, ...(p.kind === 'zhk' ? {} : { lines }) };
  });
}
/** Ширина строки подписи пина, px */
const labelW = (p: LocationPin) => measure(p.name, PIN.fs, p.kind === 'zhk' ? 600 : 500).w + 4;
/** Шаг строк подписи в две строки, px */
const LINE2 = 15;
/** Название в две строки по пробелу, ближайшему к середине */
function splitHalf(name: string): [string, string] | null {
  const sp = [...name.matchAll(/ /g)].map((m) => m.index as number);
  if (!sp.length) return null;
  const at = sp.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}
const overlapArea = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/**
 * Кандидаты подписи пина ≥ 600 px: справа, слева, снизу, сверху, по диагоналям — касается пина; сбоку — ещё на
 * полстроки выше и ниже и с зазором 14 и 28 px (линия, что идёт рядом с пином, проходит в зазоре, а не по буквам),
 * сверху и снизу — на треть строки влево и вправо (ревью plans r3 P1-1); не со стороны выноски
 */
function labelCands(p: LocationPin, pin: Placed, w = labelW(p), h: number = PIN.labH): Cand[] {
  const r = radius(p, PIN);
  // выноска идёт от точки к пину: подпись — не с её стороны
  const back = pin.lead ? unitV(-pin.off[0], -pin.off[1]) : null;
  return DIRS.flatMap((d, j) => {
    // строка касается пина: по горизонтали — на r + 6 + w/2, по вертикали — на r + 4 + h/2
    const dx = d[0] === 0 ? 0 : Math.sign(d[0]) * (r + 6 + w / 2);
    const dy = d[1] === 0 ? 0 : Math.sign(d[1]) * (r + 2 + h / 2);
    const onLead = back && d[0] * back[0] + d[1] * back[1] > 0.3 ? 60 : 0;
    const cost = (j < 2 ? j : j < 4 ? 2 + j : 6) + onLead;
    const shifts: [XY, number][] =
      d[1] === 0
        ? [
            [[0, -h / 2], 3],
            [[0, h / 2], 3],
            [[d[0] * 14, 0], 5],
            [[d[0] * 28, 0], 8],
          ]
        : d[0] === 0
          ? [
              [[-w / 3, 0], 3],
              [[w / 3, 0], 3],
              [[-w / 2, 0], 5],
              [[w / 2, 0], 5],
            ]
          : [
              [[d[0] * (w / 4), 0], 3],
              [[d[0] * (w / 4), d[1] * (h / 2)], 4],
            ];
    return [
      { at: pin.at, off: [pin.off[0] + dx, pin.off[1] + dy], cost },
      ...shifts.map(([sh, c]): Cand => ({ at: pin.at, off: [pin.off[0] + dx + sh[0], pin.off[1] + dy + sh[1]], cost: cost + c })),
    ];
  });
}

/** Порядок раскладки → порядок пинов */
const unorder = <T>(pins: readonly LocationPin[], placed: readonly T[]): T[] => {
  const order = [...pins.keys()].sort(
    (a, z) => Number((pins[z] as LocationPin).kind === 'zhk') - Number((pins[a] as LocationPin).kind === 'zhk'),
  );
  const out: T[] = new Array(pins.length);
  order.forEach((i, j) => (out[i] = placed[j] as T));
  return out;
};

interface LocLayout {
  /** пины < 600 px (без подписей) */
  small: Placed[];
  /** пины ≥ 600 px — с подписями */
  pins: Placed[];
  /** подпись пина ≥ 600 px: центр строки от at пина, px; two — в две строки */
  labels: (Placed & { two?: [string, string] })[];
  /** подписи шоссе: angle — поворот строки, n — её центр от оси дороги, px */
  roads: (Placed & { angle: number; n: number })[];
}
const layoutMemo = new Map<string, LocLayout>();
/**
 * Раскладка схемы района на ступенях --map-s: пины < 600 px — отдельно (на телефоне тесно, выноски), пины ≥ 600 — с
 * подписями POI и ЖК (справа, слева, снизу, сверху, по диагоналям; не со стороны выноски), подписи шоссе — на доле
 * пути в обход них; север и линейка — препятствия
 */
export function locationLayout(id: LocationId, cat: Catalog = getCatalog()): LocLayout {
  const hit = layoutMemo.get(id);
  if (hit) return hit;
  const f = need(id);
  const pins = locationPins(id, cat);
  const view = { x0: 0, y0: 0, x1: 1000, y1: 750 };
  const sc = scaleOf(id);
  // подписи и иконки — мимо шоссе, ж/д и МКАД (берег под подложкой строки читается — не помеха)
  const ways = roadLines(f);
  const frameOf = (fr: MapFrame): Placed[] => [
    { at: [fr.north.x, fr.north.dy], off: [fr.north.left ? 22 : -22, 26], w: 16, h: 40 },
    { at: [fr.bar.x0 + kmUnits(id, sc.km) / 2, fr.bar.y], off: [0, -10], w: 40, h: 22 },
  ];
  const frame = frameOf(mapFrame(id, 0, 1000, S_43));
  // ≥ 600 px у района: ещё север и линейка полосы бокса шире 4:3 (T12); пины и подписи — в этой полосе (видны и в 4:3,
  // и в 21:9). Портфель на T12 не бывает — кадр 4:3
  // полоса — на ступенях бокса от 2 высот (--map-s ≤ S_WIDE); 1,67 — только кадр 4:3 (600–699 px)
  const band = (st: number) => (id === 'portfolio' || st > S_WIDE + 1e-9 ? view : WIDE_BAND);
  const wideFrame = id === 'portfolio' ? frame : [...frame, ...frameOf(mapFrame(id, 0, 1000, S_WIDE, false, WIDE_BAND))];
  const small = unorder(pins, layoutMarks(pinSpecs(pins, PIN, 0, ways), PIN_STEPS, view, frame));
  // ≥ 600 px пин POI с подписью: у кандидата — цена лучшего места строки мимо линий карты и в полосе (станция между
  // шоссе и ж/д уходит на выноске туда, где строке есть место; ревью plans r3 P1-1)
  const room = (p: LocationPin, c: Cand) => {
    const w = labelW(p);
    return Math.min(
      ...labelCands(p, { at: c.at, off: c.off, ...(c.lead ? { lead: c.lead } : {}), w: 0, h: 0 }).map(
        (lc) =>
          lc.cost +
          LABEL_STEPS.reduce((sum, st) => {
            const b = markBox({ at: lc.at, off: lc.off, w, h: PIN.labH }, st);
            const v = band(st);
            const out = b.x0 < v.x0 || b.y0 < v.y0 || b.x1 > v.x1 || b.y1 > v.y1;
            return sum + LINE_W * lineHits(ways, b) + (out ? LINE_W : 0);
          }, 0),
      ),
    );
  };
  const placedPins = unorder(pins, layoutMarks(pinSpecs(pins, PIN, 0, ways, room), LABEL_STEPS, band, wideFrame));
  const labelSpecs = pins.map((p, i): MarkSpec => ({
    w: labelW(p),
    h: PIN.labH,
    cands: labelCands(p, placedPins[i] as Placed),
    // шоссе и ж/д не режут подпись (ревью plans r3 P1-1: подложка 3 px линию 1,5 под углом не закрывала)
    lines: ways,
  }));
  const labels: LocLayout['labels'] = layoutMarks(labelSpecs, LABEL_STEPS, band, [...wideFrame, ...placedPins]);
  // строка, что всё же легла на линию (станция на ж/д рядом с шоссе: в одну строку ей между ними тесно), — в две строки
  // по пробелу у середины, если так она мимо линий и прочих меток (ревью plans r3 P1-1)
  const crosses = (q: Placed) => LABEL_STEPS.reduce((n, st) => n + lineHits(ways, markBox(q, st)), 0);
  labels.forEach((lb, i) => {
    const p = pins[i] as LocationPin;
    const two = splitHalf(p.name);
    if (!two || !crosses(lb)) return;
    const w = Math.max(...two.map((t) => measure(t, PIN.fs, p.kind === 'zhk' ? 600 : 500).w)) + 4;
    const others = labels.filter((_, j) => j !== i);
    const spec: MarkSpec = { w, h: PIN.labH + LINE2, cands: labelCands(p, placedPins[i] as Placed, w, PIN.labH + LINE2), lines: ways };
    const [alt] = layoutMarks([spec], LABEL_STEPS, band, [...wideFrame, ...placedPins, ...others]);
    const free = (q: Placed) =>
      LABEL_STEPS.every((st) => {
        const [b, v] = [markBox(q, st), band(st)];
        const inside = b.x0 >= v.x0 && b.y0 >= v.y0 && b.x1 <= v.x1 && b.y1 <= v.y1;
        return inside && [...wideFrame, ...placedPins, ...others].every((o) => overlapArea(b, markBox(o, st)) <= 0.5);
      });
    if (alt && crosses(alt) < crosses(lb) && free(alt)) labels[i] = { ...alt, two };
  });
  // подпись шоссе — вдоль линии, у неё с одной из сторон (30 §30.14.3; ревью plans r2 P2-5: строкой под ЖК в 100 px
  // от дороги читалась как адрес): габарит повёрнутой строки — описанный прямоугольник; поле 8 px вдоль и 3 поперёк —
  // не встаёт вплотную к подписи места (ревью plans r3 P1-1: «Новорижское шоссе Железнодорожная станция» одной
  // строкой); чужие линии — мимо, в кадре полосы
  const vis = (path: readonly XY[]) => (id !== 'portfolio' && clipLine(path, ROAD_VIS).length ? ROAD_VIS : FRAME_VIS);
  const roadCands = f.highways.map((h) => roadLabelCands(h.path as XY[], measure(h.name, PIN.fs, 500).w + 6, vis(h.path as XY[])));
  const roads = roadCands.map((rc, i): MarkSpec => ({
    w: rc.w + 2 * ROAD_GAP[0],
    h: rc.h + 2 * ROAD_GAP[1],
    cands: rc.cands,
    lines: ways.filter((l) => l !== (f.highways[i]?.path as XY[] | undefined)),
  }));
  const placedRoads = layoutMarks(roads, LABEL_STEPS, band, [...wideFrame, ...placedPins, ...labels]).map((pl, i) => ({
    ...pl,
    w: (roadCands[i] as RoadCands).w,
    h: (roadCands[i] as RoadCands).h,
  }));
  const roadLabels = placedRoads.map((pl, i) => {
    const rc = roadCands[i] as RoadCands;
    const j = rc.cands.findIndex((c) => c.at === pl.at && c.off[0] === pl.off[0] && c.off[1] === pl.off[1]);
    return { ...pl, ...(rc.meta[j] as { angle: number; n: number }) };
  });
  const out = { small, pins: placedPins, labels, roads: roadLabels };
  layoutMemo.set(id, out);
  return out;
}

/** Поле подписи шоссе в раскладке, px: вдоль и поперёк */
const ROAD_GAP = [8, 3] as const;
interface RoadCands {
  w: number;
  h: number;
  cands: Cand[];
  meta: { angle: number; n: number }[];
}
/**
 * Кандидаты подписи шоссе: 9 точек видимой части пути (vis) × 2 стороны; строка повёрнута по касательной (−90…90°),
 * центр — в n px от оси
 */
function roadLabelCands(path: readonly XY[], w: number, vis: Box): RoadCands {
  const cands: Cand[] = [];
  const meta: RoadCands['meta'] = [];
  let [bw, bh] = [0, 0];
  [0.3, 0.5, 0.7, 0.4, 0.6, 0.2, 0.8, 0.12, 0.88].forEach((t, j) => {
    const { at, angle } = pointDirOn(path, t, vis);
    const a = (angle * Math.PI) / 180;
    bw = Math.max(bw, Math.abs(w * Math.cos(a)) + Math.abs(PIN.labH * Math.sin(a)));
    bh = Math.max(bh, Math.abs(w * Math.sin(a)) + Math.abs(PIN.labH * Math.cos(a)));
    for (const [side, extra] of [
      [-1, 0],
      [1, 0.5],
    ] as const) {
      const n = side * (PIN.labH / 2 + 3);
      cands.push({ at, off: [n1(-n * Math.sin(a)), n1(n * Math.cos(a))], cost: j + extra });
      meta.push({ angle: Math.round(angle), n });
    }
  });
  return { w: Math.ceil(bw), h: Math.ceil(bh), cands, meta };
}

function renderInline(id: LocationId, cat: Catalog): string {
  const f = need(id);
  const pins = locationPins(id, cat);
  const sid = `loc-${id}`;
  const lay = locationLayout(id, cat);
  // фон — на всю ширину данных (за viewBox видно в боксе шире 4:3, location.css)
  const X = LOCATION_EXT;
  const p: string[] = [`<rect class="plan-loc-bg" x="${X.x0}" y="${X.y0}" width="${X.x1 - X.x0}" height="${X.y1 - X.y0}"/>`];
  // лес — moss-100 с фактурой точек moss-400 (<pattern>), вода, ж/д, шоссе, МКАД
  if (f.forest?.length)
    p.push(
      `<defs><pattern id="${sid}-f" patternUnits="userSpaceOnUse" width="16" height="16"><rect class="plan-loc-forest" width="16" height="16"/>` +
        `<path class="plan-loc-tree" d="M4 4h0M12 12h0"/></pattern></defs><path d="${natureD(f.forest as XY[][])}" fill="url(#${sid}-f)"/>`,
    );
  if (f.water?.length) p.push(`<path class="plan-loc-water" d="${natureD(f.water as XY[][])}"/>`);
  if (f.rail?.length) p.push(`<path class="plan-loc-rail" d="${f.rail.map((r) => lineD(r as XY[])).join('')}"/>`);
  if (f.highways.length) p.push(`<path class="plan-loc-road" d="${f.highways.map((h) => lineD(h.path as XY[])).join('')}"/>`);
  if (f.mkad.length) p.push(`<path class="plan-loc-mkad" d="${smoothD(f.mkad as XY[])}"/>`);
  // подписи шоссе (≥ 600 px)
  const names = f.highways.map((h, i) => {
    const r = lay.roads[i] as LocLayout['roads'][number];
    const rot = r.angle ? ` rotate(${r.angle})` : '';
    return `<g transform="translate(${n1(r.at[0])} ${n1(r.at[1])})${rot}"><g class="plan-m"><text y="${n1(r.n + 4.6)}">${esc(h.name)}</text></g></g>`;
  });
  p.push(`<g class="plan-loc-names">${names.join('')}</g>`);
  // пины: POI и офис, затем ЖК — поверх всех; выноска — от точки на карте к пину; < 600 и ≥ 600 — своя раскладка
  const pinG = (pin: LocationPin, pl: Placed, lb: LocLayout['labels'][number] | null, size: 's' | 'l') => {
    const [ox, oy] = pl.off.map(n1) as [number, number];
    // выноска — от точки на истинном месте (r 2, ревью plans r2 P2-5) к пину
    const lead = pl.lead
      ? `<path class="plan-loc-lead" d="M0 0L${n1(pl.lead[0])} ${n1(pl.lead[1])}"/><circle class="plan-loc-tip" r="2"/>`
      : '';
    const [lx, ly] = lb ? [n1(lb.off[0]), lb.off[1] + 4.6] : [0, 0];
    const lab = !lb
      ? ''
      : lb.two
        ? `<text class="plan-loc-lab">${lb.two.map((t, k) => `<tspan x="${lx}" y="${n1(ly + (k - 0.5) * LINE2)}">${esc(t)}</tspan>`).join('')}</text>`
        : `<text class="plan-loc-lab" x="${lx}" y="${n1(ly)}">${esc(pin.name)}</text>`;
    const at = `transform="translate(${n1(pl.at[0])} ${n1(pl.at[1])})"`;
    return pin.kind === 'zhk'
      ? `<g class="plan-loc-zhk plan-loc-${size}" ${at}><g class="plan-m">${lead}<circle cx="${ox}" cy="${oy}" r="${PIN.zhk}"/><circle class="plan-loc-dot" cx="${ox}" cy="${oy}" r="4"/>${lab}</g></g>`
      : // офис продаж — ink-800 с иконкой chalk-0, как в файле (ревью plans r1 P2-7)
        `<g class="plan-loc-poi${pin.kind === 'office' ? ' plan-loc-office' : ''} plan-loc-${size}" ${at}><g class="plan-m">${lead}<circle cx="${ox}" cy="${oy}" r="${PIN.poi}"/>${iconAt(pin.kind === 'office' ? 'map-pin' : POI_ICON[pin.kind], PIN.icon, [ox, oy])}${lab}</g></g>`;
  };
  for (const zhk of [false, true])
    pins.forEach((pin, i) => {
      if ((pin.kind === 'zhk') !== zhk) return;
      p.push(pinG(pin, lay.small[i] as Placed, null, 's'), pinG(pin, lay.pins[i] as Placed, lay.labels[i] as Placed, 'l'));
    });
  // север и линейка: у кадра 4:3 и у краёв бокса 21:9 (location.css показывает свою пару)
  const sc = scaleOf(id);
  const len = n1(kmUnits(id, sc.km));
  const fr = mapFrame(id, 0, 1000, S_43);
  const wide = mapFrame(id, 0, 1000, S_WIDE, false, WIDE_BAND);
  p.push(
    mapBar('plan-loc-bar', fr.bar.y + 30, len, sc.label, n1(fr.bar.x0)),
    mapNorth('plan-loc-ns', n1(fr.north.x), fr.north.left, fr.north.dy),
    mapBar('plan-loc-bar plan-loc-w', wide.bar.y + 30, len, sc.label, n1(wide.bar.x0)),
    mapNorth('plan-loc-ns plan-loc-w', n1(wide.north.x), wide.north.left, wide.north.dy),
  );
  return (
    `<div class="plan-map plan-map--loc${id === 'portfolio' ? '' : ` zhk--${id}`}"><svg class="plan-loc" viewBox="0 0 1000 750" role="img" aria-labelledby="${sid}-t" focusable="false">` +
    `<title id="${sid}-t">${esc(titleOf(id, cat))}</title>${p.join('')}</svg></div>`
  );
}

/** Точка видимой части пути и направление там, градусы −90…90 (строка не вверх ногами) */
/**
 * Видимая часть пути для подписи: поле 40 от краёв полосы бокса шире 4:3 (она внутри кадра 4:3); шоссе вне полосы и
 * портфель — от краёв кадра
 */
const ROAD_VIS: Box = { x0: 40, y0: WIDE_BAND.y0 + 40, x1: 960, y1: WIDE_BAND.y1 - 40 };
const FRAME_VIS: Box = { x0: 40, y0: 40, x1: 960, y1: 710 };
function pointDirOn(path: readonly XY[], f: number, box: Box): { at: XY; angle: number } {
  const at = pointOn(path, f, box);
  const vis = clipLine(path, box)[0] ?? (path as XY[]);
  // отрезок, на котором точка
  let best = 1;
  let gap = Infinity;
  for (let i = 1; i < vis.length; i++) {
    const [a, b] = [vis[i - 1] as XY, vis[i] as XY];
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / len2));
    const d = Math.hypot(at[0] - a[0] - t * (b[0] - a[0]), at[1] - a[1] - t * (b[1] - a[1]));
    if (d < gap) [gap, best] = [d, i];
  }
  const [a, b] = [vis[best - 1] as XY, vis[best] as XY];
  let angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;
  return { at, angle };
}

/** Точка на видимой части пути (поле 40) на доле f длины от входа в кадр */
function pointOn(path: readonly XY[], f: number, box: Box): XY {
  const vis = clipLine(path, box)[0] ?? (path as XY[]);
  const len = vis.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - (vis[i] as XY)[0], p[1] - (vis[i] as XY)[1]), 0);
  let left = len * f;
  for (let i = 1; i < vis.length; i++) {
    const [a, b] = [vis[i - 1] as XY, vis[i] as XY];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= l) return [Math.round(a[0] + ((b[0] - a[0]) * left) / l), Math.round(a[1] + ((b[1] - a[1]) * left) / l)];
    left -= l;
  }
  return (vis[0] as XY) ?? [0, 0];
}

/**
 * Файл: корень без размеров и viewBox — окно картинки равно боксу <img>; карта — вложенный <svg viewBox="0 0 1000 750"
 * preserveAspectRatio="none"> (бокс ≈ 4:3, у T01 с полем — до 1,4: растяжение ≤ 5 %, пины на местах), линии —
 * non-scaling-stroke; пины, номера, север и подпись линейки — вложенные <svg x y> в % бокса с содержимым в px. При
 * любой ширине пин ЖК 30, POI и офис 26, номер 14, линии 1–2 px (ревью сайта r1 desktop P1-3: файл 1000 × 750 в боксе
 * 288 рос в 2,5 раза — пин 72 px, линейка «10 км» 31 px на 1440)
 */
function renderFile(id: LocationId, cat: Catalog): string {
  const f = need(id);
  const pins = locationPins(id, cat);
  const c = color;
  const ink = c('ink-800');
  const ns = ' vector-effect="non-scaling-stroke"';
  const map: string[] = [];
  if (f.forest?.length) map.push(`<path d="${natureD(f.forest as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    map.push(`<path d="${natureD(f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="1"${ns}/>`);
  if (f.rail?.length)
    map.push(
      `<path d="${f.rail.map((r) => lineD(r as XY[])).join('')}" fill="none" stroke="${c('stone-600')}" stroke-width="1.5" stroke-dasharray="6 4"${ns}/>`,
    );
  if (f.highways.length)
    map.push(
      `<path d="${f.highways.map((h) => lineD(h.path as XY[])).join('')}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${ns}/>`,
    );
  if (f.mkad.length) map.push(`<path d="${smoothD(f.mkad as XY[])}" fill="none" stroke="${ink}" stroke-width="2"${ns}/>`);
  // линейка: отрезок — в единицах карты (длина в масштабе), штрихи и подпись 12 stone-700 — в px
  const sc = scaleOf(id);
  const len = n1(kmUnits(id, sc.km));
  const fr = mapFrame(id, 0, 1000, 1, true);
  const [bx, by] = [n1(fr.bar.x0), fr.bar.y];
  const stone = c('stone-700');
  map.push(`<path d="M${bx} ${by}h${len}" stroke="${stone}" stroke-width="1"${ns}/>`);
  const marks: string[] = [];
  const placed = locationFilePins(id, cat);
  const pinFile = (pin: LocationPin, i: number) => {
    const pl = placed[i] as Placed;
    const [x, y] = pl.off.map(n1) as [number, number];
    const lead = pl.lead
      ? `<path d="M0 0L${n1(pl.lead[0])} ${n1(pl.lead[1])}" stroke="${ink}" stroke-width="1"/><circle r="2.5" fill="${ink}"/>`
      : '';
    if (pin.kind === 'zhk' && pin.zhk) {
      const [tint, fg] = zhkColors(pin.zhk);
      const inner = pin.n
        ? `<text x="${x}" y="${n1(y + FILE_PIN.fs * 0.36)}" font-size="${FILE_PIN.fs}" fill="${fg}">${pin.n}</text>`
        : `<circle cx="${x}" cy="${y}" r="5" fill="${fg}"/>`;
      return pinAt(
        pl.at,
        `${lead}<circle cx="${x}" cy="${y}" r="${FILE_PIN.zhk}" fill="${tint}" stroke="${fg}" stroke-width="2"/>${inner}`,
      );
    }
    const office = pin.kind === 'office';
    const icon = office ? 'map-pin' : POI_ICON[pin.kind as Poi['kind']];
    const k = FILE_PIN.icon / 24;
    return pinAt(
      pl.at,
      lead +
        `<circle cx="${x}" cy="${y}" r="${FILE_PIN.poi}" fill="${c(office ? 'ink-800' : 'chalk-0')}" stroke="${ink}" stroke-width="1"/>` +
        `<path transform="translate(${n1(x - FILE_PIN.icon / 2)} ${n1(y - FILE_PIN.icon / 2)}) scale(${n1(k * 1000) / 1000})" d="${iconD(icon)}" fill="none" stroke="${c(office ? 'chalk-0' : 'ink-800')}" stroke-width="${n1(1.5 / k)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  };
  pins.forEach((pin, i) => pin.kind !== 'zhk' && marks.push(pinFile(pin, i)));
  pins.forEach((pin, i) => pin.kind === 'zhk' && marks.push(pinFile(pin, i)));
  const halo = ` stroke="${c('chalk-50')}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`;
  marks.push(
    pinAt([bx, by], `<path d="M0.5 0V-5" stroke="${stone}"/>`),
    pinAt([bx + len, by], `<path d="M-0.5 0V-5" stroke="${stone}"/>`),
    pinAt([bx + len / 2, by], `<text y="-7" font-size="${FILE_PIN.small}" font-weight="400" fill="${stone}"${halo}>${sc.label}</text>`),
  );
  // север: стрелка 12 × 16 и «С» 12 под ней
  marks.push(
    pinAt(
      [fr.north.x, NORTH_Y + fr.north.dy],
      `<path d="M0 0L6 16L0 12L-6 16Z" fill="${ink}"/><text y="31" font-size="${FILE_PIN.small}" fill="${ink}"${halo}>С</text>`,
    ),
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" font-family="Arial, sans-serif" font-weight="600" text-anchor="middle">` +
    `<rect width="100%" height="100%" fill="${c('chalk-50')}"/><svg viewBox="0 0 1000 750" preserveAspectRatio="none">${map.join('')}</svg>` +
    `${marks.join('')}</svg>`
  );
}

/** Верх стрелки севера в файле, единицы: блок mapFrame — 20 … 128 при кегле файла */
const NORTH_Y = 24;
/** Метка файла: вложенный <svg> в точке карты (% бокса), содержимое — в px от неё */
const pinAt = ([x, y]: XY, inner: string) => `<svg x="${n2(x / 10)}%" y="${n2(y / 7.5)}%" overflow="visible">${inner}</svg>`;
const n2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Пины и метки файла, px (ревью сайта r1 desktop P1-3): ЖК — круг 30 с номером 14 (портфель) или точкой, POI и офис —
 * 26 с иконкой 16, подписи линейки и «С» — 12
 */
export const FILE_PIN = { zhk: 15, poi: 13, icon: 16, fs: 14, small: 12 } as const;
/**
 * Ступени раскладки файла, единиц карты на px: боксы шириной 288 … 800 (T01 на 320 — 288 × 206, T03 B06 на 1440 — 755 ×
 * 566), высота — как у T01 с полем 20 (3/4 · (ширина + 40) − 40, по худшей из сторон)
 */
export const FILE_STEPS: readonly number[] = [288, 328, 360, 420, 480, 600, 700, 800].map((w) =>
  n2(Math.max(1000 / w, 750 / ((w + 40) * 0.75 - 40))),
);

/**
 * Пины файла — раскладка в px на ступенях FILE_STEPS: ЖК — на месте, POI и офис — на месте или с выноской при
 * столкновении и мимо шоссе и ж/д (ревью plans r3 P1-1); север, линейка и края кадра — препятствия
 */
export function locationFilePins(id: LocationId, cat: Catalog = getCatalog()): Placed[] {
  const f = need(id);
  const pins = locationPins(id, cat);
  const len = n1(kmUnits(id, scaleOf(id).km));
  const fr = mapFrame(id, 0, 1000, 1, true);
  const frame: Placed[] = [
    { at: [fr.north.x, NORTH_Y + fr.north.dy], off: [0, 16], w: 20, h: 36 },
    { at: [fr.bar.x0 + len / 2, fr.bar.y], off: [0, -11], w: 40, h: 18 },
    { at: [fr.bar.x0, fr.bar.y], off: [0, -2], w: 6, h: 8 },
    { at: [fr.bar.x0 + len, fr.bar.y], off: [0, -2], w: 6, h: 8 },
  ];
  const specs = pinSpecs(pins, { zhk: FILE_PIN.zhk, poi: FILE_PIN.poi }, 0, roadLines(f), undefined, FILE_RINGS);
  return unorder(pins, layoutMarks(specs, FILE_STEPS, { x0: 0, y0: 0, x1: 1000, y1: 750 }, frame));
}

/** Натуральный размер файла локации для <img width height>: бокс 4:3 */
export const LOCATION_SIZE = { w: 800, h: 600 } as const;

export type LocationFileRef = { file: string; id: LocationId };
export const locationFileRefs = (): LocationFileRef[] =>
  LOCATION_IDS.filter((id) => readLocation(id)).map((id) => ({ file: `lokaciya-${id}`, id }));

/** alt файла схемы: портфель — ЖК по номерам пинов, район — шоссе и места рядом (список — у страницы) */
export function locationAlt(id: LocationId, cat: Catalog = getCatalog()): string {
  const pins = locationPins(id, cat);
  if (id === 'portfolio')
    return `Схема: жилые комплексы «Окоёма» вокруг Москвы — ${pins
      .filter((p) => p.n)
      .map((p) => `${p.n} — ${p.name}`)
      .join(', ')}; тёмная точка — офис продаж`;
  const f = need(id);
  const near = pins.filter((p) => p.kind !== 'zhk').map((p) => lowerFirst(p.name));
  return `${titleOf(id, cat)}: ${f.highways.map((h) => h.name).join(', ')}; рядом — ${near.join(', ')}`;
}
