// Схема локации на сборке (SPEC §7.3 Г `<LocationScheme>`, 30 §30.14.3, D64, D77) из src/data/location/{id}.json.
//   inline — `full` на T12: классы plan-loc-* (CSS — styles/plans/critical/location.css); < 600 px — только пины,
//            ≥ 600 — подписи POI, ЖК и шоссе; ЖК — пин --zhk-tint с рамкой --zhk-fg; POI — круг chalk-0 с иконкой
//            группы «Место»; role="img" + <title>, HTML-список рядом — у страницы;
//   file   — /plans/lokaciya-{zk|portfolio}.svg для <img>: только атрибуты; из текста — номера пинов ЖК портфеля
//            (порядок — locationPins) и масштаб; иконки POI — путями.
// МКАД — дуга 2 ink-800, шоссе 1,5 ink-800, ж/д — пунктир 1,5 stone-600, вода sky-100, лес moss-100.
import type { LocationFile, Poi, ProjectId } from '../../types/catalog.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { clipLine, esc, iconD, lineD, lowerFirst, mapBar, mapNorth, n1, NORTH_PX, smoothD, type Box, type XY } from './carto.ts';
import { DATA_DIR, color, readLocation } from './files.ts';
import { measure } from './fonts.ts';
import { LOCATION_EXT, LOCATION_IDS, LOCATION_KM, type LocationId } from './location-src.ts';
import { LABEL_STEPS, layoutMarks, PIN_STEPS, segHitsBox, type Cand, type MarkSpec, type Placed } from './markers.ts';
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
/** Ширина 21:9 (T12 ≥ 64em): видимая полоса viewBox — 500 ± 375 · 21/9; север и линейка — у её краёв (ревью P2-5) */
const WIDE_X = { x0: 500 - (375 * 21) / 9, x1: 500 + (375 * 21) / 9 } as const;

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
const crossings = (lines: readonly (readonly XY[])[], b: Box) =>
  lines.reduce((n, l) => n + l.slice(1).filter((p, i) => segHitsBox([l[i] as XY, p], b)).length, 0);
/** Точка внутри многоугольника (луч вправо) */
const inPoly = ([x, y]: XY, poly: readonly XY[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i] as XY, poly[j] as XY];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
/** Помехи блока: пересечения линий карты и центр на воде (подложка подписи на воде — пятно) */
export const frameHits = (f: LocationFile, b: Box) =>
  crossings(mapLines(f), b) + ((f.water ?? []) as XY[][]).filter((w) => inPoly([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], w)).length;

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
export function mapFrame(id: LocationId, x0: number, x1: number, s: number, file = false): MapFrame {
  const f = need(id);
  const sc = scaleOf(id);
  const len = kmUnits(id, sc.km);
  const tw = measure(sc.label, file ? FILE.fs : 13, 600).w * (file ? 1 : s);
  const best = <T extends { box: Box }>(list: readonly T[]) =>
    list.find((c) => frameHits(f, c.box) === 0) ?? ([...list].sort((a, z) => frameHits(f, a.box) - frameHits(f, z.box))[0] as T);
  // углы, затем сдвиг вдоль края внутрь (портфель: шоссе расходятся во все углы)
  const SHIFTS = [0, 40, 80, 120, 160, 200, 240];
  const [nl, nr] = file ? [50, 950] : [x0, x1];
  const norths = [0, 60, 120, 180, 240].flatMap((dy) =>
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
  const bars = [file ? 712 : 720, Math.ceil(head + 30)].flatMap((y) =>
    SHIFTS.flatMap((d) => [bl + d, br - d]).map((bx) => ({ x0: bx, y, box: barBox(bx, y) })),
  );
  const clear = (b: Box) => b.x1 < north.box.x0 || north.box.x1 < b.x0 || b.y1 < north.box.y0 || north.box.y1 < b.y0;
  return { bar: best(bars.filter((b) => clear(b.box))), north };
}
/** Наибольший --map-s кадра 4:3 (бокс 288) и бокса 21:9 (T12 ≥ 64em, контейнер ≥ 800) */
const S_43 = Math.max(...PIN_STEPS);
const S_WIDE = 1.25;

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
/**
 * Пины (ревью plans r1 P1-6): ЖК — на месте и поверх всех; POI и офис — на месте или, если сталкиваются, на выноске по
 * одному из 8 направлений (два кольца). Единицы офсета — px инлайна или единицы файла (steps [1])
 */
function pinSpecs(pins: readonly LocationPin[], k: { zhk: number; poi: number }, lead: number): MarkSpec[] {
  const order = [...pins.keys()].sort(
    (a, z) => Number((pins[z] as LocationPin).kind === 'zhk') - Number((pins[a] as LocationPin).kind === 'zhk'),
  );
  return order.map((i) => {
    const p = pins[i] as LocationPin;
    const r = radius(p, k);
    const cands: Cand[] = [{ at: p.xy, off: [0, 0], cost: 0 }];
    if (p.kind !== 'zhk')
      for (const [ring, extra] of [
        [1, 0],
        [2, 6],
      ] as const)
        for (const [j, d] of DIRS.entries()) {
          const dist = k.zhk + r + 2 + (ring - 1) * (2 * r + 4) + lead * 0.3;
          cands.push({
            at: p.xy,
            off: [d[0] * dist, d[1] * dist],
            lead: [d[0] * (dist - r), d[1] * (dist - r)],
            cost: 4 + extra + j * 0.1,
          });
        }
    return { w: 2 * r + 2, h: 2 * r + 2, cands };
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
  /** подпись пина ≥ 600 px: центр строки от at пина, px */
  labels: Placed[];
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
  const fr = mapFrame(id, 0, 1000, S_43);
  const frame: Placed[] = [
    { at: [fr.north.x, fr.north.dy], off: [fr.north.left ? 22 : -22, 26], w: 16, h: 40 },
    { at: [fr.bar.x0 + kmUnits(id, sc.km) / 2, fr.bar.y], off: [0, -10], w: 40, h: 22 },
  ];
  const small = unorder(pins, layoutMarks(pinSpecs(pins, PIN, 0), PIN_STEPS, view, frame));
  const placedPins = unorder(pins, layoutMarks(pinSpecs(pins, PIN, 0), LABEL_STEPS, view, frame));
  const labelSpecs = pins.map((p, i): MarkSpec => {
    const pin = placedPins[i] as Placed;
    const r = radius(p, PIN);
    const w = measure(p.name, PIN.fs, p.kind === 'zhk' ? 600 : 500).w + 4;
    // выноска идёт от точки к пину: подпись — не с её стороны
    const back = pin.lead ? unitV(-pin.off[0], -pin.off[1]) : null;
    const cands: Cand[] = DIRS.map((d, j) => {
      // строка касается пина: по горизонтали — на r + 6 + w/2, по вертикали — на r + 4 + h/2
      const dx = d[0] === 0 ? 0 : Math.sign(d[0]) * (r + 6 + w / 2);
      const dy = d[1] === 0 ? 0 : Math.sign(d[1]) * (r + 2 + PIN.labH / 2);
      const onLead = back && d[0] * back[0] + d[1] * back[1] > 0.3 ? 60 : 0;
      return { at: pin.at, off: [pin.off[0] + dx, pin.off[1] + dy], cost: (j < 2 ? j : j < 4 ? 2 + j : 6) + onLead };
    });
    return { w, h: PIN.labH, cands };
  });
  const labels = layoutMarks(labelSpecs, LABEL_STEPS, view, [...frame, ...placedPins]);
  // подпись шоссе — вдоль линии, у неё с одной из сторон (30 §30.14.3; ревью plans r2 P2-5: строкой под ЖК в 100 px
  // от дороги читалась как адрес): габарит повёрнутой строки — описанный прямоугольник
  const roadCands = f.highways.map((h) => roadLabelCands(h.path as XY[], measure(h.name, PIN.fs, 500).w + 6));
  const roads = roadCands.map((rc): MarkSpec => ({ w: rc.w, h: rc.h, cands: rc.cands }));
  const placedRoads = layoutMarks(roads, LABEL_STEPS, view, [...frame, ...placedPins, ...labels]);
  const roadLabels = placedRoads.map((pl, i) => {
    const rc = roadCands[i] as RoadCands;
    const j = rc.cands.findIndex((c) => c.at === pl.at && c.off[0] === pl.off[0] && c.off[1] === pl.off[1]);
    return { ...pl, ...(rc.meta[j] as { angle: number; n: number }) };
  });
  const out = { small, pins: placedPins, labels, roads: roadLabels };
  layoutMemo.set(id, out);
  return out;
}

interface RoadCands {
  w: number;
  h: number;
  cands: Cand[];
  meta: { angle: number; n: number }[];
}
/** Кандидаты подписи шоссе: 5 точек пути × 2 стороны; строка повёрнута по касательной (−90…90°), центр — в n px от оси */
function roadLabelCands(path: readonly XY[], w: number): RoadCands {
  const cands: Cand[] = [];
  const meta: RoadCands['meta'] = [];
  let [bw, bh] = [0, 0];
  [0.3, 0.5, 0.7, 0.12, 0.88].forEach((t, j) => {
    const { at, angle } = pointDirOn(path, t);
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
  const pinG = (pin: LocationPin, pl: Placed, lb: Placed | null, size: 's' | 'l') => {
    const [ox, oy] = pl.off.map(n1) as [number, number];
    // выноска — от точки на истинном месте (r 2, ревью plans r2 P2-5) к пину
    const lead = pl.lead
      ? `<path class="plan-loc-lead" d="M0 0L${n1(pl.lead[0])} ${n1(pl.lead[1])}"/><circle class="plan-loc-tip" r="2"/>`
      : '';
    const lab = lb ? `<text class="plan-loc-lab" x="${n1(lb.off[0])}" y="${n1(lb.off[1] + 4.6)}">${esc(pin.name)}</text>` : '';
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
  const wide = mapFrame(id, WIDE_X.x0, WIDE_X.x1, S_WIDE);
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
function pointDirOn(path: readonly XY[], f: number): { at: XY; angle: number } {
  const at = pointOn(path, f);
  const vis = clipLine(path, { x0: 40, y0: 40, x1: 960, y1: 710 })[0] ?? (path as XY[]);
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
function pointOn(path: readonly XY[], f: number): XY {
  const vis = clipLine(path, { x0: 40, y0: 40, x1: 960, y1: 710 })[0] ?? (path as XY[]);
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

function renderFile(id: LocationId, cat: Catalog): string {
  const f = need(id);
  const pins = locationPins(id, cat);
  const c = color;
  const ink = c('ink-800');
  const halo = ` stroke="${c('chalk-50')}" stroke-width="${FILE.halo}" stroke-linejoin="round" paint-order="stroke"`; // поверх дорог и ж/д
  const p: string[] = [`<rect width="1000" height="750" fill="${c('chalk-50')}"/>`];
  if (f.forest?.length) p.push(`<path d="${natureD(f.forest as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    p.push(`<path d="${natureD(f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="1.5"/>`);
  if (f.rail?.length)
    p.push(
      `<path d="${f.rail.map((r) => lineD(r as XY[])).join('')}" fill="none" stroke="${c('stone-600')}" stroke-width="${FILE.rail}" stroke-dasharray="10 7"/>`,
    );
  if (f.highways.length)
    p.push(
      `<path d="${f.highways.map((h) => lineD(h.path as XY[])).join('')}" fill="none" stroke="${ink}" stroke-width="${FILE.line}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  if (f.mkad.length) p.push(`<path d="${smoothD(f.mkad as XY[])}" fill="none" stroke="${ink}" stroke-width="${FILE.mkad}"/>`);
  // пины — раскладка на одной ступени в единицах файла (ЖК — на месте, POI — с выноской при столкновении)
  const sc = scaleOf(id);
  const len = n1(kmUnits(id, sc.km));
  const fr = mapFrame(id, 0, 1000, 1, true);
  const [bx, by, nx, ny] = [fr.bar.x0, fr.bar.y, fr.north.x, fr.north.dy];
  const frame: Placed[] = [
    { at: [nx, 75 + ny], off: [0, 0], w: 60, h: 130 },
    { at: [bx + len / 2, by - 22], off: [0, 0], w: len + 20, h: 70 },
  ];
  const placed = unorder(
    pins,
    layoutMarks(pinSpecs(pins, { zhk: FILE.zhk, poi: FILE.poi }, 0), [1], { x0: 0, y0: 0, x1: 1000, y1: 750 }, frame),
  );
  const pinFile = (pin: LocationPin, i: number) => {
    const pl = placed[i] as Placed;
    const [x, y] = [pl.at[0] + pl.off[0], pl.at[1] + pl.off[1]];
    const lead = pl.lead
      ? `<path d="M${n1(pl.at[0])} ${n1(pl.at[1])}l${n1(pl.lead[0])} ${n1(pl.lead[1])}" stroke="${ink}" stroke-width="2"/>` +
        `<circle cx="${n1(pl.at[0])}" cy="${n1(pl.at[1])}" r="6" fill="${ink}"/>`
      : '';
    if (pin.kind === 'zhk' && pin.zhk) {
      const [tint, fg] = zhkColors(pin.zhk);
      return (
        lead +
        `<circle cx="${n1(x)}" cy="${n1(y)}" r="${FILE.zhk}" fill="${tint}" stroke="${fg}" stroke-width="5"/>` +
        (pin.n
          ? `<text x="${n1(x)}" y="${n1(y + FILE.fs * 0.36)}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.fs}" fill="${fg}" text-anchor="middle">${pin.n}</text>`
          : `<circle cx="${n1(x)}" cy="${n1(y)}" r="11" fill="${fg}"/>`)
      );
    }
    const icon = pin.kind === 'office' ? 'map-pin' : POI_ICON[pin.kind as Poi['kind']];
    const office = pin.kind === 'office';
    return (
      lead +
      `<circle cx="${n1(x)}" cy="${n1(y)}" r="${FILE.poi}" fill="${c(office ? 'ink-800' : 'chalk-0')}" stroke="${ink}" stroke-width="2.5"/>` +
      `<path transform="translate(${n1(x - FILE.icon / 2)} ${n1(y - FILE.icon / 2)}) scale(${n1(FILE.icon / 24)})" d="${iconD(icon)}" fill="none" stroke="${c(office ? 'chalk-0' : 'ink-800')}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  };
  pins.forEach((pin, i) => pin.kind !== 'zhk' && p.push(pinFile(pin, i)));
  pins.forEach((pin, i) => pin.kind === 'zhk' && p.push(pinFile(pin, i)));
  const text = (x: number, y: number, s: string) =>
    `<text x="${n1(x)}" y="${n1(y)}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.fs}" fill="${ink}" text-anchor="middle"${halo}>${s}</text>`;
  p.push(
    `<path d="M${n1(bx)} ${by - 18}V${by}H${n1(bx + len)}V${by - 18}" fill="none" stroke="${ink}" stroke-width="4"/>` +
      text(bx + len / 2, by - 28, sc.label),
  );
  p.push(
    `<path d="M${nx} ${24 + ny}L${nx + 16} ${82 + ny}L${nx} ${72 + ny}L${nx - 16} ${82 + ny}Z" fill="${ink}"/>` + text(nx, 124 + ny, 'С'),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750" width="${LOCATION_SIZE.w}" height="${LOCATION_SIZE.h}">${p.join('')}</svg>`;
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
