// Исходник генпланов (10 §10.24, 30 §30.14.2): кварталы в метрах в локальной системе ЖК — x вдоль фасада T
// (от L к R), y от фасада T к B; система поворачивается на азимут фасада T ЖК, север вверху (northDeg 0). Корпус —
// секции по порядку (первое ребро секции — фасад T), блок ТХ — дома по Building.units с участками лотов (площадь
// участка = plotArea, торцевым — боковой сад), блок с другим азимутом (ВЛ, 60°) повёрнут на разницу азимутов.
// Рамка — по застройке и проездам с полем, расширяется к воде или лесу до пропорции 1,25…1,6; природа отсекается
// рамкой. Координаты файла — целые единицы, ширина 1000. scripts/plans/genplan.mjs пишет src/data/genplan/{zk}.json.
import type { Building, GenplanFile, ProjectId } from '../../types/catalog.ts';
import { getCatalog, isUnit, type Catalog } from '../catalog/load.ts';
import { boxOf, clipLine, clipPoly, polyArea, rotate, roundPts, type Box, type XY } from './carto.ts';
import { readPlan } from './files.ts';
import { measure } from './fonts.ts';
import { bbox } from './geometry.ts';
import { LABELS_FROM, MAP_STEPS } from './markers.ts';

/** Корпус: секции равной ширины w (м) по порядку Building.sections, глубина d; at — угол T-L */
interface HouseSpec {
  id: string;
  at: XY;
  w: number;
  d: number;
}
/** Блок ТХ: at — угол B-L ряда домов (участки — к фасаду T), side — боковой сад торцевых, м */
interface BlockSpec {
  id: string;
  at: XY;
  side?: number;
}
type Grow = 'N' | 'E' | 'S' | 'W';
export interface SiteSpec {
  zk: ProjectId;
  houses: HouseSpec[];
  blocks?: BlockSpec[];
  roads: XY[][];
  water?: XY[][];
  green?: XY[][];
  entrances?: XY[];
  labels?: { text: string; at: XY }[];
  /** поле рамки, м */
  pad: number;
  /** сторона света, куда расширять рамку до пропорции (к воде, лесу) */
  grow: Grow;
  /** нижняя граница пропорции кадра (по умолчанию ASPECT.min) */
  aspect?: number;
}

const ASPECT = { min: 1.25, max: 1.6 } as const;
const W = 1000;

// ── Природа: волнистая кромка и лента реки ──

/** Лента вдоль ломаной шириной w (м) — ручей, река */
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
/** Эллипс из n точек — пруд */
const ellipse = (c: XY, rx: number, ry: number, n = 14): XY[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const k = 1 + 0.08 * Math.sin(3 * t); // неровный берег
    return [c[0] + rx * k * Math.cos(t), c[1] + ry * k * Math.sin(t)] as XY;
  });
const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// ── Кварталы (локальные метры) ──

export const SITES: readonly SiteSpec[] = [
  {
    // Тихий затон: шесть башен двумя рядами на мысу, как на рендерах (aerial, двор): 1-я очередь — у набережной, 2-я —
    // за двором; T — водохранилище, R — оно же за мысом с пирсом, L — улица, B — лес (ревью сайта r1 desktop P1-4:
    // пластины 80 × 16 м по диагонали не совпадали с башнями кадров). Башня 30 × 23 м (1 : 1,3), трёхсекционная К4 —
    // 33 × 25
    zk: 'tz',
    houses: [
      { id: 'tz-k1', at: [0, 0], w: 15, d: 23 },
      { id: 'tz-k2', at: [56, 0], w: 15, d: 23 },
      { id: 'tz-k3', at: [112, 0], w: 15, d: 23 },
      { id: 'tz-k4', at: [-1.5, 58], w: 11, d: 25 },
      { id: 'tz-k5', at: [56, 58], w: 15, d: 23 },
      { id: 'tz-k6', at: [112, 58], w: 15, d: 23 },
    ],
    roads: [
      // улица L и проезд за вторым рядом с разворотом у мыса
      [
        [-52, -16],
        [-52, 150],
      ],
      [
        [-52, 104],
        [160, 104],
        [160, 64],
      ],
      // пирс у мыса (рендер aerial — справа у набережной)
      [
        [158, -14],
        [158, -48],
      ],
      [
        [146, -48],
        [170, -48],
      ],
    ],
    water: [
      [
        [-300, -30],
        [-190, -35],
        [-90, -29],
        [0, -34],
        [90, -29],
        [150, -27],
        [178, -18],
        [190, 6],
        [188, 44],
        [196, 84],
        [206, 124],
        [212, 170],
        [520, 170],
        [520, -480],
        [-300, -480],
      ],
    ],
    green: [
      // набережная — полоса вдоль берега вокруг мыса
      [
        [-300, -30],
        [-190, -35],
        [-90, -29],
        [0, -34],
        [90, -29],
        [150, -27],
        [178, -18],
        [190, 6],
        [188, 44],
        [196, 84],
        [206, 124],
        [212, 170],
        [198, 170],
        [192, 124],
        [182, 84],
        [175, 44],
        [176, 10],
        [166, -6],
        [146, -12],
        [-300, -12],
      ],
      // двор между рядами
      rect(-2, 30, 144, 51),
      // лес за улицей и за кварталом
      [
        [-300, -12],
        [-62, -12],
        [-62, 114],
        [212, 114],
        [212, 170],
        [-300, 170],
      ],
    ],
    entrances: [
      [-52, 104],
      [-52, 30],
    ],
    labels: [
      { text: 'Пестовское водохранилище', at: [40, -150] },
      { text: 'Набережная', at: [40, -21] },
      { text: 'Лес', at: [-140, 60] },
    ],
    pad: 26,
    grow: 'E',
  },
  {
    // Ольховый яр: 1-я очередь — над оврагом, 2-я — второй ряд; T — овраг с ручьём, R — парк, L — улица
    zk: 'oy',
    houses: [
      { id: 'oy-k1', at: [0, 0], w: 45, d: 16 },
      { id: 'oy-k2', at: [120, 0], w: 45, d: 16 },
      { id: 'oy-k3', at: [240, 0], w: 45, d: 16 },
      { id: 'oy-k4', at: [-40, 62], w: 45, d: 16 },
      { id: 'oy-k5', at: [80, 62], w: 45, d: 16 },
      { id: 'oy-k6', at: [200, 62], w: 45, d: 16 },
    ],
    roads: [
      [
        [-90, -30],
        [-90, 160],
      ],
      [
        [-90, 104],
        [352, 104],
        [352, 40],
      ],
    ],
    water: [
      ribbon(
        [
          [-320, -84],
          [-220, -104],
          [-110, -86],
          [0, -112],
          [110, -92],
          [220, -116],
          [330, -94],
          [460, -112],
          [560, -96],
        ],
        8,
      ),
    ],
    green: [
      [
        [-320, -22],
        [-200, -30],
        [-80, -20],
        [40, -32],
        [160, -22],
        [280, -34],
        [400, -24],
        [560, -30],
        [560, -360],
        [-320, -360],
      ],
      rect(-50, 24, 330, 54),
      [
        [374, -22],
        [560, -22],
        [560, 260],
        [366, 260],
        [380, 150],
      ],
    ],
    entrances: [[-90, 104]],
    labels: [
      { text: 'Лесной овраг', at: [120, -190] },
      { text: 'Парк', at: [470, 120] },
    ],
    pad: 28,
    grow: 'S',
  },
  {
    // Сосновая гряда: дома 1–8 (1-я очередь) и 9–14 (2-я) рядами к бору, блоки ТХ Т1–Т6 — колонной у торцов рядов,
    // участками к бору; кадр почти квадратный — пины 28 px на 360 не наезжают друг на друга
    zk: 'sg',
    houses: [
      ...[0, 48, 96, 144].map((x, i) => ({ id: `sg-k${i + 1}`, at: [x, 0] as XY, w: 32, d: 17 })),
      ...[0, 48, 96, 144].map((x, i) => ({ id: `sg-k${i + 5}`, at: [x, 54] as XY, w: 32, d: 17 })),
      ...[0, 52, 104, 156].map((x, i) => ({ id: `sg-k${i + 9}`, at: [x, 108] as XY, w: 36, d: 17 })),
      { id: 'sg-k13', at: [0, 162], w: 32, d: 17 },
      { id: 'sg-k14', at: [48, 162], w: 32, d: 17 },
    ],
    blocks: [1, 2, 3, 4, 5, 6].map((n, i) => ({ id: `sg-t${n}`, at: [212, 20 + 44 * i] as XY })),
    roads: [
      [
        [-24, 252],
        [294, 252],
      ],
      [
        [-24, 194],
        [-24, 252],
      ],
      [
        [202, -8],
        [202, 252],
      ],
      ...[0, 1, 2, 3, 4].map(
        (i) =>
          [
            [202, 27 + 44 * i],
            [290, 27 + 44 * i],
          ] as XY[],
      ),
    ],
    green: [
      [
        [-260, -22],
        [-150, -30],
        [-40, -18],
        [70, -28],
        [180, -16],
        [290, -26],
        [420, -18],
        [560, -24],
        [560, -520],
        [-260, -520],
      ],
      rect(-8, 23, 184, 48),
      rect(-8, 77, 184, 102),
      rect(-8, 131, 198, 156),
      rect(-8, 185, 190, 240),
    ],
    entrances: [[-24, 252]],
    labels: [{ text: 'Сосновый бор', at: [160, -150] }],
    pad: 28,
    grow: 'E',
    aspect: 1,
  },
  {
    // Старые липы: корпуса 1 и 2 фасадами к липовому парку с прудом
    zk: 'sl',
    houses: [
      { id: 'sl-k1', at: [0, 0], w: 32, d: 22 },
      { id: 'sl-k2', at: [124, 18], w: 32, d: 22 },
    ],
    roads: [
      [
        [-52, -30],
        [-52, 130],
      ],
      [
        [-52, 76],
        [214, 76],
        [214, 10],
      ],
    ],
    water: [ellipse([70, -112], 44, 24)],
    green: [
      [
        [-260, -20],
        [-150, -26],
        [-40, -18],
        [70, -26],
        [180, -18],
        [320, -24],
        [320, -340],
        [-260, -340],
      ],
      rect(-10, 30, 116, 66),
    ],
    entrances: [[-52, 76]],
    labels: [
      { text: 'Липовый парк', at: [90, -190] },
      { text: 'Флигель с бассейном', at: [-10, -50] },
    ],
    pad: 28,
    grow: 'E',
  },
  {
    // Высокий луг: дома 1–3 (1-я очередь) над долиной Москвы-реки, дома 4–5 (2-я, условно) вторым рядом;
    // блоки ТХ фасадом к лугу (азимут 60°), Т4–Т5 — 2-я очередь, условно
    zk: 'vl',
    houses: [
      { id: 'vl-k1', at: [0, 0], w: 28, d: 18 },
      { id: 'vl-k2', at: [80, 0], w: 28, d: 18 },
      { id: 'vl-k3', at: [160, 0], w: 28, d: 18 },
      { id: 'vl-k4', at: [40, 64], w: 28, d: 18 },
      { id: 'vl-k5', at: [120, 64], w: 28, d: 18 },
    ],
    blocks: [
      // ряды домов — вдоль проездов x = −32 и x = −116, поперечный проезд y = 104 — в разрыве рядов (ревью plans r1 P2-7)
      { id: 'vl-t1', at: [-40, 50] },
      { id: 'vl-t2', at: [-40, 100] },
      { id: 'vl-t3', at: [-40, 174] },
      { id: 'vl-t4', at: [-124, 64] },
      { id: 'vl-t5', at: [-124, 164] },
    ],
    roads: [
      [
        [-200, 104],
        [262, 104],
      ],
      [
        [-32, -18],
        [-32, 180],
      ],
      [
        [-116, -6],
        [-116, 148],
      ],
    ],
    water: [
      ribbon(
        [
          [-420, -104],
          [-300, -124],
          [-180, -100],
          [-60, -128],
          [60, -104],
          [180, -132],
          [300, -106],
          [420, -128],
          [560, -110],
        ],
        40,
      ),
    ],
    green: [
      [
        [-420, -28],
        [-300, -36],
        [-180, -26],
        [-60, -38],
        [60, -26],
        [180, -36],
        [300, -26],
        [560, -34],
        [560, -84],
        [-420, -84],
      ],
      [
        [-160, -28],
        [-420, -28],
        [-420, 420],
        [-176, 420],
        [-168, 220],
      ],
      rect(-12, 26, 222, 56),
    ],
    entrances: [[262, 104]],
    labels: [
      { text: 'Москва-река', at: [90, -116] },
      { text: 'Луг', at: [-290, 110] },
    ],
    pad: 28,
    grow: 'E',
  },
];

// ── Сборка ──

/** Ширина и глубина дома ТХ по геометрии планировки, м */
function unitSize(layoutId: string): { w: number; d: number } {
  const f = readPlan(layoutId);
  if (!f) throw new Error(`genplan: нет геометрии ${layoutId} (src/data/plans)`);
  const b = bbox(f.levels[0]!.outline);
  return { w: (b.x1 - b.x0) / 1000, d: (b.y1 - b.y0) / 1000 };
}

interface Placed {
  buildingId: string;
  poly: XY[];
  label: XY;
  sections: { sectionId: string; poly: XY[] }[];
}

/** Генплан ЖК по исходнику: GenplanFile в единицах файла */
export function buildGenplan(spec: SiteSpec, cat: Catalog = getCatalog()): GenplanFile {
  const project = cat.projects.find((p) => p.id === spec.zk);
  if (!project) throw new Error(`genplan: нет ЖК ${spec.zk}`);
  const theta = project.views.azimuthDeg;
  const building = (id: string): Building => {
    const b = cat.buildings.find((x) => x.id === id);
    if (!b || b.projectId !== spec.zk) throw new Error(`genplan ${spec.zk}: нет корпуса ${id}`);
    return b;
  };
  // локальные метры → метры карты (север вверху): поворот на азимут фасада T
  const toMap = (p: XY): XY => rotate(p, theta);
  // элемент корпуса: локальная система корпуса → квартал (поворот на разницу азимутов вокруг at) → карта
  const place =
    (at: XY, turn: number) =>
    (p: XY): XY => {
      const r = rotate(p, turn);
      return toMap([at[0] + r[0], at[1] + r[1]]);
    };

  const placed: Placed[] = [];
  const plots: { lotId: string; poly: XY[] }[] = [];
  for (const h of spec.houses) {
    const b = building(h.id);
    if (b.kind !== 'house') throw new Error(`genplan: ${h.id} — не корпус`);
    const tr = place(h.at, (b.azimuthDeg ?? theta) - theta);
    const n = b.sections.length;
    placed.push({
      buildingId: b.id,
      poly: rect(0, 0, n * h.w, h.d).map(tr),
      label: tr([(n * h.w) / 2, h.d / 2]),
      sections: b.sections.map((_, i) => ({ sectionId: `${b.id}-s${i + 1}`, poly: rect(i * h.w, 0, (i + 1) * h.w, h.d).map(tr) })),
    });
  }
  for (const s of spec.blocks ?? []) {
    const b = building(s.id);
    if (b.kind !== 'townhouseBlock' || !b.units) throw new Error(`genplan: ${s.id} — не блок ТХ`);
    const tr = place(s.at, (b.azimuthDeg ?? theta) - theta);
    const lots = cat.lots.filter((l) => isUnit(l) && l.kind === 'townhouse' && l.buildingId === b.id).sort((a, z) => a.number - z.number);
    if (lots.length !== b.units.length) throw new Error(`genplan ${b.id}: лотов ${lots.length}, домов ${b.units.length}`);
    const concept = cat.phases.find((p) => p.id === b.phaseId)?.saleState === 'concept'; // без участков и площадей (D10)
    const sizes = b.units.map(unitSize);
    const hd = Math.max(...sizes.map((u) => u.d));
    const side = s.side ?? 7;
    let x = side;
    lots.forEach((l, i) => {
      const u = sizes[i] as { w: number };
      const first = i === 0;
      const last = i === lots.length - 1;
      const x0 = first ? x - side : x;
      const x1 = x + u.w + (last ? side : 0);
      const area = l.kind === 'townhouse' ? l.plotArea : 0;
      const depth = area / (x1 - x0);
      if (depth < hd + 3) throw new Error(`genplan ${l.id}: участок ${area} м² мельче дома`);
      if (!concept) plots.push({ lotId: l.id, poly: rect(x0, -depth, x1, 0).map(tr) });
      x += u.w;
    });
    placed.push({ buildingId: b.id, poly: rect(side, -hd, x, 0).map(tr), label: tr([(side + x) / 2, -hd / 2]), sections: [] });
  }

  // рамка: застройка, участки и проезды + поле, затем пропорция расширением в сторону grow
  const core = [...placed.flatMap((p) => p.poly), ...plots.flatMap((p) => p.poly), ...spec.roads.flat().map(toMap)];
  const b0 = boxOf(core);
  const frame: Box = { x0: b0.x0 - spec.pad, y0: b0.y0 - spec.pad, x1: b0.x1 + spec.pad, y1: b0.y1 + spec.pad };
  const fw = frame.x1 - frame.x0;
  const fh = frame.y1 - frame.y0;
  const min = spec.aspect ?? ASPECT.min;
  if (fw / fh < min) {
    const add = fh * min - fw;
    if (spec.grow === 'W') frame.x0 -= add;
    else if (spec.grow === 'E') frame.x1 += add;
    else ((frame.x0 -= add / 2), (frame.x1 += add / 2));
  } else if (fw / fh > ASPECT.max) {
    const add = fw / ASPECT.max - fh;
    if (spec.grow === 'N') frame.y0 -= add;
    else if (spec.grow === 'S') frame.y1 += add;
    else ((frame.y0 -= add / 2), (frame.y1 += add / 2));
  }
  const k = W / (frame.x1 - frame.x0); // единиц на метр
  const H = Math.round((frame.y1 - frame.y0) * k);
  const view: Box = { x0: 0, y0: 0, x1: W, y1: H };
  const toU = (p: XY): XY => [(p[0] - frame.x0) * k, (p[1] - frame.y0) * k];
  const poly = (pts: readonly XY[]) => roundPts(pts.map(toU), true);
  const nature = (list: readonly XY[][] | undefined) =>
    (list ?? []).map((pg) => roundPts(clipPoly(pg.map(toMap).map(toU), view), true)).filter((pg) => pg.length >= 3);

  const file: GenplanFile = {
    zk: spec.zk,
    viewBox: [0, 0, W, H],
    northDeg: 0,
    scaleM: Math.round((100 / k) * 100) / 100,
    buildings: placed.map((p) => ({
      buildingId: p.buildingId,
      poly: poly(p.poly),
      label: roundPts([toU(p.label)], false)[0] as XY,
      sections: p.sections.map((s) => ({ sectionId: s.sectionId, poly: poly(s.poly) })),
    })),
    // участки — до 0,1 единицы: площадь = plotArea (у мелких участков СГ округление до целых даёт ± 5 %)
    ...(plots.length ? { plots: plots.map((p) => ({ lotId: p.lotId, poly: roundPts(p.poly.map(toU), true, 1) })) } : {}),
    roads: spec.roads.flatMap((r) => clipLine(r.map(toMap).map(toU), view)).map((r) => roundPts(r, false)),
    ...(spec.water ? { water: nature(spec.water) } : {}),
    ...(spec.green ? { green: nature(spec.green) } : {}),
    ...(spec.entrances ? { entrances: spec.entrances.map((p) => roundPts([toU(toMap(p))], false)[0] as XY) } : {}),
    ...(spec.labels
      ? {
          labels: spec.labels.map((l) => ({
            text: l.text,
            xy: labelInView(
              l.text,
              toU(toMap(l.at)),
              H,
              50 * k,
              placed.map((p) => p.poly.map(toU)),
            ),
          })),
        }
      : {}),
  };
  return file;
}

/**
 * Подпись природы — в кадре (ревью plans r1 P2-6): строка 13 px Onest 500 на самой крупной ступени подписей
 * (контейнер 600 px) с полем 8 px не выходит за viewBox и не заходит на север (справа сверху) и линейку 50 м (слева
 * снизу, длина bar единиц); точка исходника, ушедшая за рамку, сдвигается внутрь. На корпус не встаёт (ревью plans
 * r2 P1-2: «Набережная» закрывала К1 ТЗ на 13 %): ближайшее свободное место по кольцам вокруг точки
 */
export function labelInView(text: string, at: XY, h: number, bar: number, buildings: readonly (readonly XY[])[] = []): XY {
  const s = MAP_STEPS.find((x) => x.min === LABELS_FROM)?.s ?? 1;
  const hw = (measure(text, 13, 500).w / 2 + 8) * s;
  const hh = 18 * s;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const fit = ([px, py]: XY): XY => {
    let [x, y] = [clamp(px, hw, W - hw), clamp(py, hh, h - hh / 2)];
    // угол линейки: x0 30 … 30 + bar, подпись над ней — до 30 + 22 px снизу; угол севера — 60 px × 70 px
    if (x - hw < 30 + bar + 8 * s && y > h - 30 - 30 * s) y = h - 30 - 30 * s;
    if (x + hw > W - 40 * s && y - hh < 60 * s) y = 60 * s + hh;
    return [x, y];
  };
  // блок строки: от верха прописных (y − 13·s) до низа выносных, как у <text> с базой y (genplan.ts, .plan-gp-names)
  const hits = ([x, y]: XY) => {
    const b: Box = { x0: x - hw, x1: x + hw, y0: y - 14 * s, y1: y + 6 * s };
    return buildings.some((p) => polyArea(clipPoly(p, b)) > 0);
  };
  let best = fit(at);
  if (hits(best))
    search: for (let r = 6 * s; r <= 160 * s; r += 6 * s)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 2 * Math.PI;
        const p = fit([at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)]);
        if (!hits(p)) {
          best = p;
          break search;
        }
      }
  return [Math.round(best[0]), Math.round(best[1])];
}

export const GENPLAN_IDS = SITES.map((s) => s.zk);
export const buildAll = (cat: Catalog = getCatalog()) => SITES.map((s) => buildGenplan(s, cat));
