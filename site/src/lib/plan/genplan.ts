// Генплан ЖК на сборке (SPEC §7.3 Г `<GenplanSvg>`, 30 §30.14.2, 40 §40.7.4, D29, D65, D77) из src/data/genplan/{zk}.json.
//   inline — `full`, инлайн T10: классы plan-gp-* (CSS — styles/plans/critical/genplan.css), корпус в продаже —
//            <a> на шахматку или #k{n}, ТХ в продаже — <a> на лот; < 600 px — пины, ≥ 600 — плашки «К2 · 12 свободно»;
//            продан — sold-100 со штриховкой, без ссылки и пина (40 §40.7.4; есть в HTML-списке, плашка ≥ 600 —
//            «Д6 · продан»); бронь ТХ — status-warn-bg со
//            штриховкой (30 §30.3.3); очередь concept — пунктир без ссылок и чисел с фразой D10;
//   file   — /plans/genplan-{zk}.svg (превью T03: окно 4:3, номера, север и линейка в px при любой ширине бокса —
//            renderPreview) и /plans/genplan-{zk}-k{n}.svg (вкладка «Генплан» лота: корпус залит pine-700, номер
//            chalk-0; кегль — по пропорции файла, ≥ 12 px в своём боксе, fileMarks): только атрибуты, из текста —
//            номера корпусов, «С» и «50 м».
// Пины и плашки — markers.ts: у торца корпуса или сбоку, без наложений на всех ступенях --map-s и не на чужих фигурах
// (корпуса, блоки и дома ТХ — любые, в том числе проданные и concept); тень корпуса — по высоте. Север вверху,
// линейка 50 м.
import type { GenplanFile, LotStatus, ProjectId } from '../../types/catalog.ts';
import { byId, buildingView, lotView } from '../catalog/indexes.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { FORMS, plural, pluralForm } from '../plural.ts';
import {
  boxOf,
  clipConvex,
  clipLine,
  esc,
  lineD,
  lowerFirst,
  mapBar,
  mapNorth,
  n1,
  polyArea,
  polyD,
  smoothD,
  type Box,
  type XY,
} from './carto.ts';

export { lowerFirst };
import { color, readGenplan } from './files.ts';
import { measure } from './fonts.ts';
import { GENPLAN_IDS } from './genplan-src.ts';
import {
  axisOf,
  collisions,
  LABEL_STEPS,
  layoutMarks,
  MAP_STEPS,
  markBox,
  overlap,
  PIN_STEPS,
  polyInBox,
  type Cand,
  type MarkSpec,
  type Placed,
} from './markers.ts';

export type GenplanMode = 'inline' | 'file';
/**
 * sale — есть свободные; reserved — свободных нет, есть бронь (не «продан», ревью plans r1 P2-5); presale — до старта
 * продаж (счётчиков нет); sold — всё продано; concept — условно (D10)
 */
export type GpState = 'sale' | 'reserved' | 'presale' | 'sold' | 'concept';

export interface GpUnit {
  lotId: string;
  number: number;
  status: LotStatus;
  /** очередь до старта продаж: дом не «продан» (cedar-100, 30 §30.14.2) */
  presale: boolean;
  /** дом ТХ: участок ∩ блок */
  poly: XY[];
  href: string | null;
  aria: string;
}
export interface GpBuilding {
  id: string;
  n: number;
  /** «К4», «Д3», «Т2» */
  short: string;
  /** «Корпус 4», «Дом 3», «Блок Т2» — каталог */
  name: string;
  kind: 'house' | 'townhouseBlock';
  state: GpState;
  floors: number;
  poly: XY[];
  label: XY;
  sections: XY[][];
  /** подпись ≥ 600 px: «К4 · 12 свободно», «Т3 · 1 забронирован», «Д3 · продан» */
  text: string;
  href: string | null;
  aria: string;
  units: GpUnit[];
}
export interface GenplanModel {
  file: GenplanFile;
  name: string;
  buildings: GpBuilding[];
  plots: XY[][];
}

const FREE_F = ['свободна', 'свободны', 'свободно'] as const;
const FREE_M = ['свободен', 'свободны', 'свободно'] as const;
const RES_F = ['забронирована', 'забронированы', 'забронировано'] as const;
const RES_M = ['забронирован', 'забронированы', 'забронировано'] as const;
const STATUS_TH: Readonly<Record<LotStatus, string>> = {
  free: 'свободен',
  reserved: 'забронирован',
  sold: 'продан',
  closed: 'не в продаже',
};

/** «Корпус 4» → «К4», «Дом 3» → «Д3», «Блок Т2» → «Т2» */
export const shortName = (name: string, n: number) => (/^Блок/.test(name) ? `Т${n}` : /^Дом/.test(name) ? `Д${n}` : `К${n}`);
const fmt = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

const models = new Map<string, GenplanModel>();
/** Модель генплана: файл + состояние корпусов и ТХ из каталога (мемо на сборку) */
export function genplanModel(zk: ProjectId, cat: Catalog = getCatalog()): GenplanModel {
  const hit = models.get(zk);
  if (hit) return hit;
  const file = readGenplan(zk);
  if (!file) throw new Error(`genplan: нет src/data/genplan/${zk}.json`);
  const project = cat.projects.find((p) => p.id === zk);
  if (!project) throw new Error(`genplan: нет ЖК ${zk}`);
  const idx = byId(cat);
  const plotOf = new Map((file.plots ?? []).map((p) => [p.lotId, p.poly as XY[]]));
  const buildings = file.buildings.map((g): GpBuilding => {
    const b = cat.buildings.find((x) => x.id === g.buildingId);
    if (!b) throw new Error(`genplan ${zk}: нет корпуса ${g.buildingId}`);
    const ph = cat.phases.find((p) => p.id === b.phaseId);
    const short = shortName(b.name, b.n);
    const base = {
      id: b.id,
      n: b.n,
      short,
      name: b.name,
      kind: b.kind,
      floors: b.floors,
      poly: g.poly as XY[],
      label: g.label as XY,
      sections: g.sections.map((s) => s.poly as XY[]),
    };
    if (!ph || ph.saleState === 'concept') return { ...base, state: 'concept', text: '', href: null, aria: '', units: [] };
    const v = buildingView(b.id, cat);
    const { free, reserved } = v.counts;
    const th = b.kind === 'townhouseBlock';
    const presale = ph.saleState === 'presale';
    const units: GpUnit[] = th
      ? idx.units
          .filter((u) => u.buildingId === b.id)
          .sort((a, z) => a.number - z.number)
          .map((u) => {
            const plot = plotOf.get(u.id);
            if (!plot) throw new Error(`genplan ${zk}: нет участка ${u.id}`);
            const lv = lotView(u, cat);
            const link = lv.hasPage && (u.status === 'free' || u.status === 'reserved');
            const sot = fmt(u.kind === 'townhouse' ? u.plotArea / 100 : 0);
            // 20 §20.12: «Т2-1 · 236 м² · 6,5 сот.» (номер — как в адресе лота t2-1)
            return {
              lotId: u.id,
              number: u.number,
              status: u.status,
              presale,
              poly: clipConvex(plot, g.poly as XY[]), // дом ТХ = участок ∩ блок
              href: link ? lv.url : null,
              aria: `${short}-${u.number} · ${fmt(u.area)} м² · ${sot} сот., ${STATUS_TH[u.status]}`,
            };
          })
      : [];
    // presale: лоты не в продаже до старта (inSale = false) — без счётчиков, корпус ведёт к его планировкам (#k{n})
    const state: GpState = presale ? 'presale' : free > 0 ? 'sale' : reserved > 0 ? 'reserved' : 'sold';
    const floors = plural(b.floors, FORMS.floor);
    const text =
      state === 'presale'
        ? `${short} · ${floors}`
        : state === 'sale'
          ? `${short} · ${free} ${pluralForm(free, th ? FREE_M : FREE_F)}`
          : state === 'reserved'
            ? `${short} · ${reserved} ${pluralForm(reserved, th ? RES_M : RES_F)}`
            : `${short} · продан`;
    // бронь без свободных: ведёт только шахматка (у #k{n} T10 раскрытия нет — там лишь свободные)
    const href = th || state === 'sold' ? null : state === 'reserved' ? v.chess : (v.chess ?? `#k${b.n}`);
    // presale — без даты старта: у атрибута нет предохранителя D83 (data-before/after), после старта диктор читал бы
    // устаревшее; дата — в hero и HTML-списке T10 (ревью plans r3 P2-2)
    const aria = th ? '' : `${text}, ${lowerFirst(b.name)}${state === 'presale' ? '' : `, ${floors}`}`;
    return { ...base, state, text, href, aria, units };
  });
  const m: GenplanModel = { file, name: project.name, buildings, plots: (file.plots ?? []).map((p) => p.poly as XY[]) };
  models.set(zk, m);
  return m;
}

/** Ссылка блока ТХ: единственный дом со страницей — пин и плашка блока внутри его <a> (цель ≥ 28 px, ревью P1-5) */
export const blockLink = (b: GpBuilding): GpUnit | null => {
  const links = b.units.filter((u) => u.href);
  return links.length === 1 ? (links[0] as GpUnit) : null;
};

// ── Раскладка пинов и плашек ──

/** Пин и плашка инлайна, px при --map-s = 1: пин 28 (30 §30.14), плашка — строка 13/600 + поле 8, высота 22 */
const PIN = { r: 14, fs: 13, base: 4.6, pillH: 22 } as const;
/** Половина наименьшего зазора между пинами < 600 px, px */
export const PIN_GAP = 2;
/** Линии файла, единицы (ширина 1000) */
const FILE = { stroke: 3, thin: 1.6 } as const;
/**
 * Боксы файлов, px: превью B05/B06 — 4:3 328 с полем 20 (288 × 206), файл корпуса — панель «Генплан» T08 328 × 224
 * с полем 16 / 16 / 48 (296 × 160). Номер, «С» и «50 м» — FILE_PX в своём боксе (ревью plans r2 P1-3: при ширине
 * 1000 и боксе 288 номер 38 единиц был 7,8 px у СГ 1:1 — файл упирается в высоту)
 */
export const FILE_BOX = { preview: [288, 206], building: [296, 160] } as const;
export const FILE_PX = 12.5;
/** Номеров в превью больше — без кругов (ревью plans r1 P1-4) */
export const FILE_DENSE = 8;
/** Кегль номеров файла и радиус пина, единицы: по пропорции viewBox и боксу */
export function fileMarks(f: GenplanFile, building: boolean): { fs: number; r: number; k: number } {
  const [, , w, h] = f.viewBox;
  const [bw, bh] = building ? FILE_BOX.building : FILE_BOX.preview;
  const fs = Math.round(FILE_PX / Math.min(bw / w, bh / h));
  return { fs, r: Math.round(fs * (building ? 1.12 : 1.05)), k: fs / 38 };
}
const ROAD_M = 7;
/**
 * Стрелка въезда 18 px вдоль +x от точки въезда (поворот — у группы): древко 1,5 по оси проезда и наконечник 8 × 10 —
 * одним залитым контуром (ревью plans r2 design P2-4: наконечник без древка читался курсором мыши)
 */
const GATE_PTS: readonly XY[] = [
  [0, -0.75],
  [10, -0.75],
  [10, -5],
  [18, 0],
  [10, 5],
  [10, 0.75],
  [0, 0.75],
];
export const GATE_LEN = 18;
const GATE_D = `M${GATE_PTS.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
/** Единиц файла на px стрелки: кегль файла 12,5 px = fs единиц, k = fs / 38 */
const GATE_Q = 38 / 12.5;
/** Та же стрелка в единицах файла: масштаб q, направление dir */
function arrowD(at: XY, dir: XY, q: number): string {
  const pts = GATE_PTS;
  const [c, s] = dir;
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n1(at[0] + q * (x * c - y * s))} ${n1(at[1] + q * (x * s + y * c))}`).join('') + 'Z';
}
const SCALE_M = 50;
const pillW = (text: string) => Math.ceil(measure(text, PIN.fs, 600).w) + 16;
/**
 * Ширина пина, px: круг 28 (30 §30.14); номер из трёх знаков («Д10» — 82 % круга, касался рамки) — капсула высотой 28,
 * текст + 2 × 6 (ревью plans r2 design P2-3; буква «пин 28» — вопрос у core)
 */
export const pinW = (short: string) =>
  short.length < 3 ? 2 * PIN.r : Math.max(2 * PIN.r, Math.ceil(measure(short, PIN.fs, 600).w) + 2 * PIN_PAD);
const PIN_PAD = 6;
/**
 * Текст плашки ≥ 600 px: у проданного — только номер («Д6» на sold-100 у штрихованного корпуса; «продан» — в штриховке и
 * HTML-списке): короткая плашка оставляет место соседям, когда чужие фигуры — жёсткие препятствия (ревью plans r1 P1-3)
 */
const pillText = (b: GpBuilding) => (b.state === 'sold' ? b.short : b.text);

export interface Marks {
  /** пин < 600 px: у проданного нет (ревью plans r1 P1-3) — место соседям, штриховка видна, строка — в HTML-списке */
  pin: Placed | null;
  /** плашка ≥ 600 px (при pillWide — 600–919) */
  pill: Placed;
  /** плашка ≥ 920 px, если общая лежит на своём корпусе, а в широком кадре рядом место есть (ревью plans r3 P2-7) */
  pillWide?: Placed;
}
/** Ступени ≥ 920 px: здесь плашка может стоять иначе, чем на 600–919 (WIDE_FROM — genplan.css) */
export const WIDE_FROM = 920;
export const WIDE_STEPS = MAP_STEPS.filter((x) => x.min >= WIDE_FROM).map((x) => x.s);
/** Доля своей фигуры под плашкой, с которой ищется место в широком кадре */
const OWN_MAX = 0.02;

/** Опорная точка многоугольника в направлении d: центр + d·max⟨p − c, d⟩ */
function support(poly: readonly XY[], c: XY, d: XY): XY {
  const k = Math.max(...poly.map((p) => (p[0] - c[0]) * d[0] + (p[1] - c[1]) * d[1]));
  return [c[0] + d[0] * k, c[1] + d[1] * k];
}
const unit = (v: XY): XY => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

/**
 * Кандидаты пина радиуса r px (капсулы — полуширины hw ≥ r): снаружи корпуса по 8 направлениям оси (у торцов — дешевле
 * всего, ревью plans r1 P2-8), касаясь его, затем с выноской 12 и 24 px (q — единиц на px: в файле выноски растут с
 * кеглем); в центре — последним
 */
function pinCands(poly: readonly XY[], r: number, q = 1, hw = r, screen = false): Cand[] {
  const ax = axisOf(poly);
  // опорное расстояние капсулы по направлению d (у круга — r)
  const ext = (d: XY) => (hw - r) * Math.abs(d[0]) + r;
  const [u, n] = [ax.u, ax.n];
  const dirs: [XY, number][] = [
    [u, 0],
    [[-u[0], -u[1]], 1],
    [unit([u[0] + n[0], u[1] + n[1]]), 2],
    [unit([u[0] - n[0], u[1] - n[1]]), 2],
    [unit([-u[0] + n[0], -u[1] + n[1]]), 2.5],
    [unit([-u[0] - n[0], -u[1] - n[1]]), 2.5],
    [n, 3],
    [[-n[0], -n[1]], 3.5],
  ];
  const out: Cand[] = [];
  for (const [d, cost] of dirs) {
    const at = support(poly, ax.c, d);
    const e = ext(d);
    out.push({ at, off: [d[0] * (e + q), d[1] * (e + q)], cost });
    out.push({ at, off: [d[0] * (e + 13 * q), d[1] * (e + 13 * q)], lead: [d[0] * 12 * q, d[1] * 12 * q], cost: cost + 6 });
    // длинная выноска — когда рядом чужие ссылки и пины (СГ на 288)
    out.push({ at, off: [d[0] * (e + 25 * q), d[1] * (e + 25 * q)], lead: [d[0] * 24 * q, d[1] * 24 * q], cost: cost + 9 });
    out.push({ at, off: [d[0] * (e + 41 * q), d[1] * (e + 41 * q)], lead: [d[0] * 40 * q, d[1] * 40 * q], cost: cost + 13 });
  }
  // превью: ещё по осям кадра — у повёрнутого корпуса пин у кромки рамки не задевает угол своей фигуры (рамка метки —
  // прямоугольник; ВЛ после поворота data 02.12: «Д3» на 288 лежал на своём доме на 24 %)
  if (screen)
    for (const [d, cost] of [
      [[1, 0], 2.2],
      [[-1, 0], 2.7],
      [[0, 1], 3.2],
      [[0, -1], 3.7],
    ] as [XY, number][]) {
      const at = support(poly, ax.c, d);
      const e = Math.abs(d[0]) ? hw : r;
      out.push({ at, off: [d[0] * (e + q), d[1] * (e + q)], cost });
      out.push({ at, off: [d[0] * (e + 13 * q), d[1] * (e + 13 * q)], lead: [d[0] * 12 * q, d[1] * 12 * q], cost: cost + 6 });
    }
  out.push({ at: ax.c, off: [0, 0], cost: 24 });
  return out;
}
/** Кандидаты плашки w × h px: над корпусом, под, по бокам и по диагоналям (касается), с выноской; в центре — последним */
function pillCands(poly: readonly XY[], w: number, h: number): Cand[] {
  const b = boxOf(poly);
  const c: XY = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const [hw, hh] = [w / 2 + 2, h / 2 + 2];
  const dirs: [XY, XY, number][] = [
    [[0, -1], [0, -hh], 0],
    [[0, 1], [0, hh], 1],
    [[-1, 0], [-hw, 0], 2],
    [[1, 0], [hw, 0], 2],
    [unit([1, -1]), [hw * 0.7, -hh], 3],
    [unit([-1, -1]), [-hw * 0.7, -hh], 3],
    [unit([1, 1]), [hw * 0.7, hh], 3.5],
    [unit([-1, 1]), [-hw * 0.7, hh], 3.5],
    // сдвиг вдоль верхней и нижней кромки — между соседними корпусами
    ...[0.15, 0.3, 0.45].flatMap((t): [XY, XY, number][] => [
      [[0, -1], [hw * t, -hh], 1 + t],
      [[0, -1], [-hw * t, -hh], 1 + t],
      [[0, 1], [hw * t, hh], 2 + t],
      [[0, 1], [-hw * t, hh], 2 + t],
    ]),
  ];
  const out: Cand[] = [];
  for (const [d, off, cost] of dirs) {
    const at = support(poly, c, d);
    out.push({ at, off, cost });
    out.push({ at, off: [off[0] + d[0] * 14, off[1] + d[1] * 14], lead: [d[0] * 12, d[1] * 12], cost: cost + 6 });
    out.push({ at, off: [off[0] + d[0] * 26, off[1] + d[1] * 26], lead: [d[0] * 24, d[1] * 24], cost: cost + 9 });
    out.push({ at, off: [off[0] + d[0] * 42, off[1] + d[1] * 42], lead: [d[0] * 40, d[1] * 40], cost: cost + 12 });
    // дальние выноски — в тесноте, когда все чужие фигуры — жёсткие препятствия (СГ на 600–700 px)
    out.push({ at, off: [off[0] + d[0] * 60, off[1] + d[1] * 60], lead: [d[0] * 58, d[1] * 58], cost: cost + 16 });
  }
  // центр — последним: дороже любой выноски, и своя фигура под ним (markers.ts own) — ещё дороже (ревью plans r2 P2-6)
  out.push({ at: c, off: [0, 0], cost: 24 });
  return out;
}

/** <a>, внутри которой пин и плашка корпуса: своя у корпуса со ссылкой, у блока ТХ — единственного дома со страницей */
export const markLink = (b: GpBuilding): string | null => (b.href ? b.id : (blockLink(b)?.lotId ?? null));
/** Фигуры ссылок инлайна (то, что ловит тап): корпус со ссылкой, дом ТХ со ссылкой; a — ключ их <a> */
export function linkFigures(m: GenplanModel): { poly: XY[]; a: string }[] {
  const live = m.buildings.filter((b) => b.state !== 'concept');
  return [
    ...live.filter((b) => b.href).map((b) => ({ poly: b.poly, a: b.id })),
    ...live.flatMap((b) => b.units.filter((u) => u.href).map((u) => ({ poly: u.poly, a: u.lotId }))),
  ];
}

/** Подпись въезда ≥ 600 px — как подписи природы (13/500 с подложкой) */
const GATE_TEXT = 'Въезд';
export interface Gate {
  at: XY;
  /** единичный вектор внутрь участка */
  dir: XY;
  /** подпись ≥ 600 px: центр — at + s·off */
  label: Placed;
}
const gateMemo = new Map<string, Gate[]>();
/**
 * Въезды (ревью plans r1 P2-4: чёрная точка ничего не говорила): стрелка 18 px внутрь — по проезду, что начинается в
 * точке въезда, иначе к центру застройки; ≥ 600 px — подпись «Въезд» рядом (раскладка markers.ts: в кадре, не на
 * подписях природы, севере и линейке)
 */
export function genplanGates(m: GenplanModel): Gate[] {
  const hit = gateMemo.get(m.file.zk);
  if (hit) return hit;
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const live = m.buildings.filter((b) => b.state !== 'concept').map((b) => boxOf(b.poly));
  const mid: XY = [
    live.reduce((t, b) => t + (b.x0 + b.x1) / 2, 0) / live.length,
    live.reduce((t, b) => t + (b.y0 + b.y1) / 2, 0) / live.length,
  ];
  const near = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
  const arrows = (f.entrances ?? []).map((p): { at: XY; dir: XY } => {
    const at = p as XY;
    for (const r of f.roads as XY[][]) {
      if (r.length > 1 && near(r[0] as XY, at)) return { at, dir: unit([(r[1] as XY)[0] - at[0], (r[1] as XY)[1] - at[1]]) };
      const [a, b] = [r.at(-1) as XY, r.at(-2) as XY];
      if (r.length > 1 && near(a, at)) return { at, dir: unit([b[0] - at[0], b[1] - at[1]]) };
    }
    return { at, dir: unit([mid[0] - at[0], mid[1] - at[1]]) };
  });
  const tw = measure(GATE_TEXT, PIN.fs, 500).w + 8;
  const fixed = [...gpFrame(m), ...gpNames(m), ...arrows.map(arrowMark)];
  const labels = layoutMarks(
    arrows.map((g): MarkSpec => {
      // снаружи участка (против стрелки) и по бокам от неё; текст горизонтален
      const back: XY = [-g.dir[0], -g.dir[1]];
      const side: XY = [-g.dir[1], g.dir[0]];
      const dirs: [XY, number][] = [
        [back, 0],
        [side, 1],
        [[-side[0], -side[1]], 1],
        [unit([back[0] + side[0], back[1] + side[1]]), 2],
        [unit([back[0] - side[0], back[1] - side[1]]), 2],
        [g.dir, 4],
      ];
      const cands = dirs.map(([d, cost]): Cand => ({ at: g.at, off: [d[0] * (tw / 2 + 8), d[1] * 18 - 4], cost }));
      return { w: tw, h: 20, cands, block: m.buildings.map((b) => b.poly) };
    }),
    LABEL_STEPS,
    { x0: 0, y0: 0, x1: w, y1: h },
    fixed,
  );
  const out = arrows.map((g, i) => ({ ...g, label: labels[i] as Placed }));
  gateMemo.set(m.file.zk, out);
  return out;
}
/** Стрелка въезда — занятое место 18 × 18 px у точки въезда */
const arrowMark = (g: { at: XY; dir: XY }): Placed => ({
  at: g.at,
  off: [(g.dir[0] * GATE_LEN) / 2, (g.dir[1] * GATE_LEN) / 2],
  w: GATE_LEN,
  h: GATE_LEN,
});
const corner = (at: XY, off: XY, bw: number, bh: number): Placed => ({ at, off, w: bw, h: bh });
/** Север и линейка инлайна — занятые места (px при --map-s) */
const gpFrame = (m: GenplanModel): Placed[] => {
  const [, , w, h] = m.file.viewBox;
  return [corner([w, 0], [-22, 26], 16, 40), corner([30 + scaleLen(m.file) / 2, h - 30], [0, -10], 40, 22)];
};
/** Подписи природы ≥ 600 px */
const gpNames = (m: GenplanModel): Placed[] =>
  (m.file.labels ?? []).map((l) => corner(l.xy as XY, [0, -4], measure(l.text, PIN.fs, 500).w + 8, 20));

const layouts = new Map<string, Map<string, Marks>>();
/**
 * Чужие фигуры метки корпуса — жёсткие препятствия (ревью plans r2 P1-2, r1 P1-3): все прочие корпуса и блоки (проданные,
 * presale и concept тоже: «Д10 · 2 свободны» на штрихованном Д6 читалась как «Д10 — это он») и дома своего блока ТХ,
 * что ведут на другие лоты
 */
export function foreignFigures(m: GenplanModel, b: GpBuilding): XY[][] {
  const own = markLink(b);
  const units = new Set(b.units.map((u) => u.lotId));
  return [
    ...m.buildings.filter((x) => x.id !== b.id).map((x) => x.poly),
    ...linkFigures(m)
      .filter((f) => f.a !== own && units.has(f.a))
      .map((f) => f.poly),
  ];
}
/** Пин < 600 px — у корпусов со ссылкой и непроданных; проданные без ссылки — штриховка и строка HTML-списка */
export const hasPin = (b: GpBuilding) => b.state !== 'concept' && (b.state !== 'sold' || markLink(b) !== null);

/**
 * Пины и плашки корпусов инлайна: порядок — ссылки по месту, затем прочие; препятствия — подписи природы, север,
 * линейка и чужие фигуры (жёстко, foreignFigures), своя фигура (средне, P2-6), габариты чужих корпусов (мягко)
 */
export function genplanMarks(m: GenplanModel): Map<string, Marks> {
  const hit = layouts.get(m.file.zk);
  if (hit) return hit;
  const [, , w, h] = m.file.viewBox;
  const view: Box = { x0: 0, y0: 0, x1: w, y1: h };
  const live = ordered(m.buildings.filter((b) => b.state !== 'concept'));
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const avoid = (id: string) => [...boxes].filter(([k]) => k !== id).map(([, v]) => v);
  const hard = (b: GpBuilding) => ({ block: foreignFigures(m, b), own: b.poly });
  const gates = genplanGates(m);
  const frame = [...gpFrame(m), ...gates.map(arrowMark)];
  const names = [...gpNames(m), ...gates.map((g) => g.label)];
  const pinned = live.filter(hasPin);
  // габарит пина в раскладке — на 2 px шире с каждой стороны: соседние пины не ближе 4 px (тач, ревью plans r3 P2-8)
  const pinList = layoutMarks(
    pinned.map((b): MarkSpec => ({
      w: pinW(b.short) + 2 * PIN_GAP,
      h: 2 * PIN.r + 2 * PIN_GAP,
      cands: pinCands(b.poly, PIN.r, 1, pinW(b.short) / 2),
      avoid: avoid(b.id),
      ...hard(b),
      ownW: 60,
    })),
    PIN_STEPS,
    view,
    frame,
  );
  const pins = new Map(pinned.map((b, i) => [b.id, pinList[i] as Placed]));
  const concept = conceptNote(m);
  const specs = live.map((b): MarkSpec => {
    const pw = pillW(pillText(b));
    return { w: pw + 2, h: PIN.pillH + 2, cands: pillCands(b.poly, pw, PIN.pillH), avoid: avoid(b.id), ...hard(b) };
  });
  const fixed = [...frame, ...names, ...(concept ? [corner(concept.at, [0, 4], concept.w, 40)] : [])];
  const pills = layoutMarks(specs, LABEL_STEPS, view, fixed);
  // плашка на своём корпусе (одно место на 600–1200+: в тесноте 600 px рядом места нет) — в кадре ≥ 920 ищется второе
  // место у корпуса: жёстко мимо своей фигуры, прочие метки — на местах (ревью plans r3 P2-7: «Д10 · 2 свободны» на 45 %
  // дома при свободном месте слева). +4 узла на такую плашку
  const wide = new Map<number, Placed>();
  live.forEach((b, i) => {
    if (ownShare(b.poly, pills[i] as Placed, WIDE_STEPS) <= OWN_MAX) return;
    const others = [...pills.filter((_, j) => j !== i && !wide.has(j)), ...wide.values()];
    const [alt] = layoutMarks([{ ...(specs[i] as MarkSpec), ownW: 5000 }], WIDE_STEPS, view, [...fixed, ...others]);
    if (!alt || ownShare(b.poly, alt, WIDE_STEPS) > OWN_MAX) return;
    const clear = WIDE_STEPS.every((st) => {
      const box = markBox(alt, st);
      return (
        [...fixed, ...others].every((q) => overlap(box, markBox(q, st)) <= 0.5) &&
        foreignFigures(m, b).every((f) => polyInBox(f, boxOf(f), box) <= 0.01) &&
        box.x0 >= 0 &&
        box.y0 >= 0 &&
        box.x1 <= w &&
        box.y1 <= h
      );
    });
    if (clear) wide.set(i, alt);
  });
  const out = new Map(
    live.map((b, i): [string, Marks] => {
      const pillWide = wide.get(i);
      return [b.id, { pin: pins.get(b.id) ?? null, pill: pills[i] as Placed, ...(pillWide ? { pillWide } : {}) }];
    }),
  );
  layouts.set(m.file.zk, out);
  return out;
}

/** Наибольшая на ступенях доля фигуры под меткой */
export const ownShare = (poly: readonly XY[], p: Placed, steps: readonly number[]) =>
  Math.max(...steps.map((st) => polyInBox(poly, boxOf(poly), markBox(p, st)) / polyArea(poly)));

/** Порядок обхода (Tab) и раскладки: по месту — полосы сверху вниз, в полосе слева направо (ревью plans r1 P2-7) */
function ordered<T extends { poly: XY[] }>(list: readonly T[]): T[] {
  const key = (x: T) => {
    const b = boxOf(x.poly);
    return [Math.round((b.y0 + b.y1) / 2 / 90), (b.x0 + b.x1) / 2] as const;
  };
  return [...list].sort((a, z) => {
    const [ka, kz] = [key(a), key(z)];
    return ka[0] - kz[0] || ka[1] - kz[1];
  });
}

/** Фраза D10 у пунктира 2-й очереди (≥ 600 px; 20 §20.12, 70 §70.3.5): центр — над группой корпусов concept */
const CONCEPT_LINES = ['Проект на стадии проектирования.', 'Продажи не ведутся.'] as const;
function conceptNote(m: GenplanModel): { at: XY; w: number } | null {
  const polys = m.buildings.filter((b) => b.state === 'concept').map((b) => b.poly);
  if (!polys.length) return null;
  // самая большая группа — дома (не блоки): фраза у их пунктира
  const houses = m.buildings.filter((b) => b.state === 'concept' && b.kind === 'house').map((b) => b.poly);
  const b = boxOf((houses.length ? houses : polys).flat());
  const w = Math.max(...CONCEPT_LINES.map((l) => measure(l, PIN.fs, 500).w)) + 8;
  return { at: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], w };
}

// ── Рендер ──

export interface GenplanRenderOptions {
  mode: GenplanMode;
  /** файл корпуса: id корпуса, залитого pine-700 */
  highlight?: string;
}

const svgMemo = new Map<string, string>();
export function genplanSvg(zk: ProjectId, o: GenplanRenderOptions): string {
  const key = `${zk}|${o.mode}|${o.highlight ?? ''}`;
  const hit = svgMemo.get(key);
  if (hit) return hit;
  const m = genplanModel(zk);
  const out = o.mode === 'inline' ? renderInline(m) : o.highlight ? renderFile(m, o.highlight) : renderPreview(m);
  svgMemo.set(key, out);
  return out;
}

const roadW = (f: GenplanFile) => n1((ROAD_M * 100) / f.scaleM);

/**
 * Постройки без продажи у своей подписи (УТП ЖК: SPEC §2.2, 10 §10.24 — «флигель с бассейном» СЛ) — пятно chalk-200 с контуром
 * stone-600, без ссылки; подпись labels[].xy — под ним (ревью plans r2 design P2-5: подпись висела в лесу без объекта).
 * Габарит, м, по тексту подписи; ось — как у ближайшего корпуса. Решение зоны: в GenplanFile (§7.3, .strict()) поля
 * для построек нет — вопрос core № 15; появится поле — контур переедет в src/data/genplan/sl.json
 */
export const STRUCTURES: Readonly<Partial<Record<ProjectId, Readonly<Record<string, readonly [number, number]>>>>> = {
  sl: { 'Флигель с бассейном': [26, 12] },
};
/** Контуры построек STRUCTURES: центр — над подписью на высоту строки при --map-s ступени 600 px и полгабарита */
export function structures(m: GenplanModel): XY[][] {
  const f = m.file;
  const sizes = STRUCTURES[f.zk];
  if (!sizes) return [];
  const u = 100 / f.scaleM; // единиц на метр
  const s600 = Math.max(...LABEL_STEPS);
  return (f.labels ?? []).flatMap((l) => {
    const size = sizes[l.text];
    if (!size) return [];
    const at = l.xy as XY;
    const near = [...m.buildings].sort((a, z) => dist(axisOf(a.poly).c, at) - dist(axisOf(z.poly).c, at))[0];
    const ax: XY = near ? axisOf(near.poly).u : [1, 0];
    const n: XY = [-ax[1], ax[0]];
    const [hw, hd] = [(size[0] * u) / 2, (size[1] * u) / 2];
    // полувысота повёрнутого прямоугольника — подпись (кегль 13, поле 4) не задевает его ни на одной ступени ≥ 600
    const hh = hw * Math.abs(ax[1]) + hd * Math.abs(n[1]);
    const c: XY = [at[0], at[1] - 18 * s600 - hh];
    return [
      [
        [c[0] - ax[0] * hw - n[0] * hd, c[1] - ax[1] * hw - n[1] * hd],
        [c[0] + ax[0] * hw - n[0] * hd, c[1] + ax[1] * hw - n[1] * hd],
        [c[0] + ax[0] * hw + n[0] * hd, c[1] + ax[1] * hw + n[1] * hd],
        [c[0] - ax[0] * hw + n[0] * hd, c[1] - ax[1] * hw + n[1] * hd],
      ],
    ];
  });
}
const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const scaleLen = (f: GenplanFile) => (SCALE_M * 100) / f.scaleM;
const groupD = (polys: readonly XY[][]) => polys.map(polyD).join('');
/** Природа — сглаженными кривыми, край кадра — прямой */
const natureD = (f: GenplanFile, polys: readonly (readonly XY[])[]) => {
  const [, , w, h] = f.viewBox;
  return polys.map((p) => smoothD(p, { x0: 0, y0: 0, x1: w, y1: h })).join('');
};

/** Штриховка «/» многоугольника линиями x + y = c с шагом step (по x): отрезки внутри — по чётности пересечений */
export function hatchPolyD(poly: readonly XY[], step: number): string {
  const b = boxOf(poly);
  let d = '';
  for (let c = b.x0 + b.y0 + step / 2; c < b.x1 + b.y1; c += step) {
    // пересечения прямой x + y = c с рёбрами: параметр — x
    const xs: number[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i] as XY;
      const q = poly[(i + 1) % poly.length] as XY;
      const [fp, fq] = [p[0] + p[1] - c, q[0] + q[1] - c];
      if (fp === fq || fp > 0 === fq > 0) continue;
      const t = fp / (fp - fq);
      xs.push(p[0] + (q[0] - p[0]) * t);
    }
    xs.sort((a, z) => a - z);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const [xa, xb] = [xs[i] as number, xs[i + 1] as number];
      if (xb - xa > 0.5) d += `M${n1(xa)} ${n1(c - xa)}L${n1(xb)} ${n1(c - xb)}`;
    }
  }
  return d;
}

/** Выпуклая оболочка (монотонная цепь) */
function hull(points: readonly XY[]): XY[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: XY[]) => {
    const out: XY[] = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as XY, out[out.length - 1] as XY, q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half([...p].reverse())];
}
/**
 * Тень корпуса (ревью plans r1 P2-6): оболочка контура и его сдвига на северо-восток (солнце с юго-запада) на
 * половину высоты — 3 м этажа × этажность / 2 в единицах файла
 */
function shadowOf(b: GpBuilding, f: GenplanFile): XY[] {
  const len = ((b.floors * 3) / 2) * (100 / f.scaleM);
  const v: XY = [len * 0.6, -len * 0.8];
  return hull([...b.poly, ...b.poly.map(([x, y]) => [x + v[0], y + v[1]] as XY)]);
}

/** Группа пина или плашки: translate(at) → масштаб --map-s (.plan-m) → выноска и метка в px */
function markG(cls: string, p: Placed, inner: string): string {
  const lead = p.lead ? `<path class="plan-gp-lead" d="M0 0L${n1(p.lead[0])} ${n1(p.lead[1])}"/>` : '';
  return `<g class="${cls}" transform="translate(${n1(p.at[0])} ${n1(p.at[1])})"><g class="plan-m">${lead}${inner}</g></g>`;
}
function pinG(b: GpBuilding, p: Placed): string {
  const [x, y] = p.off.map(n1) as [number, number];
  const w = pinW(b.short);
  const shape =
    w > 2 * PIN.r
      ? `<rect class="plan-gp-pc" x="${n1(x - w / 2)}" y="${n1(y - PIN.r)}" width="${w}" height="${2 * PIN.r}" rx="${PIN.r}"/>`
      : `<circle cx="${x}" cy="${y}" r="${PIN.r}"/>`;
  return markG('plan-gp-k plan-gp-pin', p, `${shape}<text x="${x}" y="${n1(y + PIN.base)}">${esc(b.short)}</text>`);
}
/** Плашка; range — диапазон видимости при двух местах: n — 600–919, w — ≥ 920 (genplan.css) */
function pillG(b: GpBuilding, p: Placed, range?: 'n' | 'w'): string {
  const [x, y] = p.off.map(n1) as [number, number];
  const w = pillW(pillText(b));
  return markG(
    `plan-gp-k plan-gp-pl${range ? ` plan-gp-pl--${range}` : ''}${b.state === 'sold' ? ' plan-gp-k--sold' : ''}`,
    p,
    `<rect class="plan-gp-pill" x="${n1(x - w / 2)}" y="${n1(y - PIN.pillH / 2)}" width="${w}" height="${PIN.pillH}" rx="11"/>` +
      `<text x="${x}" y="${n1(y + PIN.base)}">${esc(pillText(b))}</text>`,
  );
}

function renderInline(m: GenplanModel): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const id = `gp-${f.zk}`;
  const marks = genplanMarks(m);
  const hatch = `${id}-x`;
  const markers = (b: GpBuilding) => {
    const mk = marks.get(b.id);
    if (!mk) return '';
    const pill = mk.pillWide ? pillG(b, mk.pill, 'n') + pillG(b, mk.pillWide, 'w') : pillG(b, mk.pill);
    return (mk.pin ? pinG(b, mk.pin) : '') + pill;
  };
  const live = m.buildings.filter((b) => b.state !== 'concept');
  const thUnits = live.flatMap((b) => b.units);
  const thSold = thUnits.filter((u) => !u.href && u.status === 'sold' && !u.presale);
  const soldHouses = live.filter((b) => b.state === 'sold' && b.kind === 'house');
  const parts: string[] = [];
  parts.push(`<rect class="plan-gp-bg" width="${w}" height="${h}"/>`);
  // узоры: лес и парк — moss-100 с фактурой точек moss-400 (ревью plans r1 P2-6); штриховка «/» stone-500 —
  // проданное (40 §40.7.4) и бронь ТХ (30 §30.3.3, --hatch): шаг 12 единиц
  const defs: string[] = [];
  if (f.green?.length)
    defs.push(
      `<pattern id="${id}-g" patternUnits="userSpaceOnUse" width="18" height="18"><rect class="plan-gp-green" width="18" height="18"/>` +
        `<path class="plan-gp-tree" d="M4.5 4.5h0M13.5 13.5h0"/></pattern>`,
    );
  const hatched = soldHouses.length + thSold.length + thUnits.filter((u) => u.status === 'reserved').length;
  if (hatched)
    defs.push(
      `<pattern id="${hatch}" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)">` +
        `<path class="plan-gp-hl" d="M0 0V12" stroke-width="1.6"/></pattern>`,
    );
  if (defs.length) parts.push(`<defs>${defs.join('')}</defs>`);
  if (f.green?.length) parts.push(`<path d="${natureD(f, f.green as XY[][])}" fill="url(#${id}-g)"/>`);
  if (f.water?.length) parts.push(`<path class="plan-gp-water" d="${natureD(f, f.water as XY[][])}"/>`);
  if (f.roads.length)
    parts.push(`<path class="plan-gp-road" d="${f.roads.map((r) => lineD(r as XY[])).join('')}" stroke-width="${roadW(f)}"/>`);
  if (m.plots.length) parts.push(`<path class="plan-gp-plot" d="${groupD(m.plots)}"/>`);
  parts.push(`<path class="plan-gp-sh" d="${groupD(live.map((b) => shadowOf(b, f)))}"/>`);
  const st = structures(m);
  if (st.length) parts.push(`<path class="plan-gp-st" d="${groupD(st)}"/>`);

  // 2-я очередь (D10, 70 §70.3.5): пунктир и фраза ≥ 600 px — в [data-queue-status=concept], без чисел и ссылок
  const concept = m.buildings.filter((b) => b.state === 'concept');
  const note = conceptNote(m);
  if (concept.length && note)
    parts.push(
      `<g data-queue-status="concept"><path class="plan-gp-b plan-gp-b--concept" d="${groupD(concept.map((b) => b.poly))}"/>` +
        `<g class="plan-gp-cn" transform="translate(${n1(note.at[0])} ${n1(note.at[1])})"><g class="plan-m">` +
        CONCEPT_LINES.map((l, i) => `<text y="${i * 17 - 4}">${esc(l)}</text>`).join('') +
        `</g></g></g>`,
    );
  // продано — sold-100 и штриховка поверх (без hover, 40 §40.7.4); ТХ без ссылки: проданные — так же, до старта
  // продаж и прочие — cedar-100 (30 §30.14.2), бронь без страницы — status-warn-bg со штриховкой
  const soldD = groupD([...soldHouses.map((b) => b.poly), ...thSold.map((u) => u.poly)]);
  if (soldHouses.length) parts.push(`<path class="plan-gp-b plan-gp-b--sold" d="${groupD(soldHouses.map((b) => b.poly))}"/>`);
  const thRes = thUnits.filter((u) => !u.href && u.status === 'reserved' && !u.presale);
  const thRest = thUnits.filter((u) => !u.href && !thSold.includes(u) && !thRes.includes(u));
  if (thSold.length) parts.push(`<path class="plan-gp-u plan-gp-u--sold" d="${groupD(thSold.map((u) => u.poly))}"/>`);
  if (thRes.length) parts.push(`<path class="plan-gp-u plan-gp-u--res" d="${groupD(thRes.map((u) => u.poly))}"/>`);
  if (thRest.length) parts.push(`<path class="plan-gp-u" d="${groupD(thRest.map((u) => u.poly))}"/>`);
  const hatchD = soldD + groupD(thRes.map((u) => u.poly));
  if (hatchD) parts.push(`<path class="plan-gp-hx" d="${hatchD}" fill="url(#${hatch})"/>`);
  // секции корпусов без ссылок — до пинов
  const secs = live.flatMap((b) => (b.href || b.sections.length < 2 ? [] : b.sections));
  if (secs.length) parts.push(`<path class="plan-gp-sec" d="${groupD(secs)}"/>`);

  // ссылки по месту (Tab): корпус — кольцо фокуса (копия контура, plan-gp-f), заливка, секции, пин и плашка; дом ТХ —
  // то же, у единственного дома со страницей — и пин с плашкой блока
  type Link = { poly: XY[]; html: string };
  const links: Link[] = [];
  const inLink = new Set<string>();
  for (const b of live.filter((x) => x.href)) {
    const sec = b.sections.length > 1 ? `<path class="plan-gp-sec" d="${groupD(b.sections)}"/>` : '';
    const d = polyD(b.poly);
    links.push({
      poly: b.poly,
      html:
        `<a class="plan-gp-a" href="${esc(b.href as string)}" aria-label="${esc(b.aria)}"><path class="plan-gp-f" d="${d}"/>` +
        `<path class="plan-gp-b" d="${d}"/>${sec}${markers(b)}</a>`,
    });
  }
  for (const b of live.filter((x) => x.kind === 'townhouseBlock')) {
    const single = blockLink(b);
    if (single) inLink.add(b.id);
    for (const u of b.units.filter((x) => x.href)) {
      const d = polyD(u.poly);
      const own = u === single;
      const res = u.status === 'reserved';
      links.push({
        poly: own ? b.poly : u.poly,
        html:
          `<a class="plan-gp-a" href="${esc(u.href as string)}" aria-label="${esc(own ? `${b.text}: ${u.aria}` : u.aria)}">` +
          `<path class="plan-gp-f" d="${d}"/><path class="plan-gp-u${res ? ' plan-gp-u--res' : ''}" d="${d}"/>` +
          (res ? `<path class="plan-gp-hx" d="${d}" fill="url(#${hatch})"/>` : '') +
          `${own ? markers(b) : ''}</a>`,
      });
    }
  }
  for (const l of ordered(links)) parts.push(l.html);
  for (const b of live.filter((x) => !x.href && !inLink.has(x.id))) parts.push(markers(b));
  // въезд: стрелка 18 px внутрь по проезду (в px группы .plan-m), ≥ 600 — подпись «Въезд» среди подписей природы
  const gates = genplanGates(m);
  for (const g of gates)
    parts.push(
      `<g class="plan-gp-gate" transform="translate(${n1(g.at[0])} ${n1(g.at[1])}) rotate(${n1((Math.atan2(g.dir[1], g.dir[0]) * 180) / Math.PI)})">` +
        `<g class="plan-m"><path d="${GATE_D}"/></g></g>`,
    );
  const names = [
    ...(f.labels ?? []).map((l) => `<g transform="translate(${l.xy[0]} ${l.xy[1]})"><text class="plan-m">${esc(l.text)}</text></g>`),
    ...gates.map(
      (g) =>
        `<g transform="translate(${n1(g.at[0])} ${n1(g.at[1])})"><text class="plan-m" x="${n1(g.label.off[0])}" y="${n1(g.label.off[1] + 4)}">${GATE_TEXT}</text></g>`,
    ),
  ];
  if (names.length) parts.push(`<g class="plan-gp-names">${names.join('')}</g>`);
  parts.push(northScale(m, 'inline'));
  return (
    `<div class="plan-map plan-map--gp"><svg class="plan-gp" viewBox="0 0 ${w} ${h}" role="group" aria-labelledby="${id}-t" focusable="false">` +
    `<title id="${id}-t">${esc(`Генплан ЖК «${m.name}»`)}</title>${parts.join('')}</svg></div>`
  );
}

/**
 * Линейка файла: левый нижний угол (bx — левый край, by — линия), если её блок с подписью не задевает корпуса; иначе
 * правый нижний, затем левый верхний (ревью plans r1 P2-5: «50 м» лежала на К6 в файлах ТЗ)
 */
export function fileBar(m: GenplanModel, building: boolean): { bx: number; by: number; box: Box } {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const { fs, k } = fileMarks(f, building);
  const len = scaleLen(f);
  const tw = measure(`${SCALE_M} м`, fs, 600).w;
  const boxAt = (bx: number, by: number): Box => {
    const cx = bx + len / 2;
    return { x0: Math.min(bx, cx - tw / 2) - 6 * k, x1: Math.max(bx + len, cx + tw / 2) + 6 * k, y0: by - 22 * k - fs, y1: by + 6 * k };
  };
  const spots: [number, number][] = [
    [40 * k, h - 44 * k],
    [w - 40 * k - len, h - 44 * k],
    [40 * k, 44 * k + 22 * k + fs],
  ];
  const free = (b: Box) => m.buildings.every((x) => polyInBox(x.poly, boxOf(x.poly), b) <= 0.01);
  const [bx, by] = spots.find(([x, y]) => free(boxAt(x, y))) ?? (spots[0] as [number, number]);
  return { bx, by, box: boxAt(bx, by) };
}

/** Север вверху (стрелка «С») и линейка 50 м: инлайн — в px, файл — в единицах файла, кегль — fileMarks (k — к 38) */
function northScale(m: GenplanModel, mode: GenplanMode, building = false): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const len = scaleLen(f);
  if (mode === 'inline') {
    return mapNorth('plan-gp-ns', w) + mapBar('plan-gp-bar', h, len, `${SCALE_M} м`);
  }
  const { fs, k } = fileMarks(f, building);
  const ink = color('ink-800');
  const halo = ` stroke="${color('chalk-50')}" stroke-width="${n1(8 * k)}" stroke-linejoin="round" paint-order="stroke"`; // поверх дорог
  const t = (x: number, y: number, s: string) =>
    `<text x="${n1(x)}" y="${n1(y)}" font-family="Arial, sans-serif" font-weight="600" font-size="${fs}" fill="${ink}" text-anchor="middle"${halo}>${s}</text>`;
  const q = (v: number) => n1(v * k);
  const x = n1(w - 60 * k);
  const y = n1(70 * k);
  const ns =
    `<path d="M${x} ${n1(y - 44 * k)}l${q(16)} ${q(58)}l${q(-16)} ${q(-10)}l${q(-16)} ${q(10)}Z" fill="${ink}"/>` + t(x, y + 56 * k, 'С');
  const spot = fileBar(m, building);
  const bx = n1(spot.bx);
  const by = n1(spot.by);
  const bar =
    `<path d="M${bx} ${n1(by - 16 * k)}V${by}H${n1(bx + len)}V${n1(by - 16 * k)}" fill="none" stroke="${ink}" stroke-width="${FILE.stroke}"/>` +
    t(bx + len / 2, by - 22 * k, `${SCALE_M} м`);
  return ns + bar;
}

function renderFile(m: GenplanModel, highlight?: string): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const c = color;
  const hl = highlight ? m.buildings.find((b) => b.id === highlight) : undefined;
  if (highlight && !hl) throw new Error(`genplan ${f.zk}: нет корпуса ${highlight}`);
  const mk = fileMarks(f, !!hl);
  const parts: string[] = [`<rect width="${w}" height="${h}" fill="${c('chalk-50')}"/>`];
  if (f.green?.length) parts.push(`<path d="${natureD(f, f.green as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    parts.push(
      `<path d="${natureD(f, f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="${FILE.thin}"/>`,
    );
  if (f.roads.length)
    parts.push(
      `<path d="${f.roads.map((r) => lineD(r as XY[])).join('')}" fill="none" stroke="${c('chalk-200')}" stroke-width="${roadW(f)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  if (m.plots.length)
    parts.push(`<path d="${groupD(m.plots)}" fill="${c('chalk-100')}" stroke="${c('chalk-300')}" stroke-width="${FILE.thin}"/>`);
  const live = m.buildings.filter((b) => b.state !== 'concept');
  parts.push(`<path d="${groupD(live.map((b) => shadowOf(b, f)))}" fill="${c('chalk-300')}"/>`);
  const stroke = (col: string, sw: number = FILE.stroke) => ` stroke="${c(col)}" stroke-width="${sw}" stroke-linejoin="round"`;
  const st = structures(m);
  if (st.length) parts.push(`<path d="${groupD(st)}" fill="${c('chalk-200')}"${stroke('stone-600', FILE.thin)}/>`);
  const concept = m.buildings.filter((b) => b.state === 'concept');
  if (concept.length)
    parts.push(`<path d="${groupD(concept.map((b) => b.poly))}" fill="none"${stroke('stone-600')} stroke-dasharray="10 7"/>`);
  const rest = live.filter((b) => b.id !== hl?.id);
  const fill = (b: GpBuilding) => (b.kind === 'townhouseBlock' ? 'cedar-100' : b.state === 'sold' ? 'sold-100' : 'chalk-200');
  for (const tone of ['chalk-200', 'sold-100', 'cedar-100'] as const) {
    const set = rest.filter((b) => fill(b) === tone);
    if (set.length) parts.push(`<path d="${groupD(set.map((b) => b.poly))}" fill="${c(tone)}"${stroke('ink-800')}/>`);
  }
  // проданные корпуса и дома ТХ — штриховка поверх sold-100, как в инлайне (40 §40.7.4; ревью plans r2 P2-2); в файле —
  // линиями, без <pattern> и url() (только атрибуты, как миниатюры планов)
  const thSold = rest.flatMap((b) => b.units.filter((u) => u.status === 'sold' && !u.presale)).map((u) => u.poly);
  if (thSold.length) parts.push(`<path d="${groupD(thSold)}" fill="${c('sold-100')}"/>`);
  const sold = [...rest.filter((b) => b.kind === 'house' && b.state === 'sold').map((b) => b.poly), ...thSold];
  if (sold.length)
    parts.push(
      `<path d="${sold.map((poly) => hatchPolyD(poly, 12 * Math.SQRT2)).join('')}" fill="none"${stroke('stone-500', FILE.thin)}/>`,
    );
  if (hl) parts.push(`<path d="${polyD(hl.poly)}" fill="${c('pine-700')}"${stroke('pine-800')}/>`);
  // разделители секций и домов ТХ (односекционные — без линий)
  const secs = m.buildings.flatMap((b) =>
    b.state === 'concept' || b.id === hl?.id ? [] : [...(b.sections.length > 1 ? b.sections : []), ...b.units.map((u) => u.poly)],
  );
  if (secs.length) parts.push(`<path d="${groupD(secs)}" fill="none"${stroke('ink-800', FILE.thin)}/>`);
  if (hl) parts.push(`<path d="${groupD([...hl.sections, ...hl.units.map((u) => u.poly)])}" fill="none"${stroke('chalk-0', FILE.thin)}/>`);
  // въезд — та же стрелка, в единицах файла (k — к кеглю 38)
  const gates = genplanGates(m);
  if (gates.length) parts.push(`<path d="${gates.map((g) => arrowD(g.at, g.dir, mk.k * GATE_Q)).join('')}" fill="${c('ink-800')}"/>`);
  // номера: в превью — у непроданных (пин chalk-0 с рамкой; проданные — штриховкой без номера: 25 пинов СГ в боксе 288
  // закрывали план, ревью plans r1 P1-4), в тесноте — без круга (fileLayout); в файле корпуса — только у него (pine-700,
  // номер chalk-0)
  const { targets, placed, plain } = fileLayout(m, hl);
  const font = `font-family="Arial, sans-serif" font-weight="600" font-size="${mk.fs}"`;
  const pin = (b: GpBuilding, p: Placed, on: boolean) => {
    const [x, y] = [p.at[0] + p.off[0], p.at[1] + p.off[1]];
    const lead = p.lead
      ? `<path d="M${n1(p.at[0])} ${n1(p.at[1])}l${n1(p.lead[0])} ${n1(p.lead[1])}"${stroke('ink-800', FILE.thin)}/>`
      : '';
    const ty = n1(y + mk.fs * 0.36);
    if (plain)
      return (
        lead +
        `<text x="${n1(x)}" y="${ty}" ${font} fill="${c('ink-800')}" text-anchor="middle" stroke="${c('chalk-0')}" stroke-width="${n1(mk.fs * 0.28)}" stroke-linejoin="round" paint-order="stroke">${esc(b.short)}</text>`
      );
    const pw = filePinW(b.short, mk);
    const shape =
      pw > 2 * mk.r
        ? `<rect x="${n1(x - pw / 2)}" y="${n1(y - mk.r)}" width="${n1(pw)}" height="${2 * mk.r}" rx="${mk.r}"`
        : `<circle cx="${n1(x)}" cy="${n1(y)}" r="${mk.r}"`;
    return (
      lead +
      `${shape} fill="${c(on ? 'pine-700' : 'chalk-0')}"${stroke(on ? 'chalk-0' : 'ink-800')}/>` +
      `<text x="${n1(x)}" y="${ty}" ${font} fill="${c(on ? 'chalk-0' : 'ink-800')}" text-anchor="middle">${esc(b.short)}</text>`
    );
  };
  targets.forEach((b, i) => parts.push(pin(b, placed[i] as Placed, b === hl)));
  parts.push(northScale(m, 'file', !!hl));
  const nat = fileSize(f);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${nat.w}" height="${nat.h}">${parts.join('')}</svg>`;
}

// ── Превью /plans/genplan-{zk}.svg (T03 B05): метки в px поверх карты ──

/**
 * Окно превью — 4:3, как бокс `.zhk-map` T03 (img 100 % × 100 %): viewBox данных, расширенный по меньшей стороне с
 * центром; природа и проезды на краю кадра продлеваются до края окна (ревью сайта r1 desktop P1-4: файл 1,25 в боксе
 * 4:3 — поля по бокам)
 */
export function previewView(f: GenplanFile): Box {
  const [, , w, h] = f.viewBox;
  if (w / h < 4 / 3) {
    const vw = (h * 4) / 3;
    return { x0: n1((w - vw) / 2), y0: 0, x1: n1((w + vw) / 2), y1: h };
  }
  const vh = (w * 3) / 4;
  return { x0: 0, y0: n1((h - vh) / 2), x1: w, y1: n1((h + vh) / 2) };
}
/** Ширины бокса превью, px: T03 B05 от 320 (288) до 1440 (755) и запас */
const PREVIEW_W = [288, 328, 360, 420, 480, 600, 700, 800] as const;
/** Ступени раскладки превью: единиц окна на px */
export const previewSteps = (v: Box) => PREVIEW_W.map((bw) => (v.x1 - v.x0) / bw);
/** Натуральный размер превью для <img width height>: бокс 4:3 */
export const PREVIEW_SIZE = { w: 800, h: 600 } as const;

/** Вершины на краю кадра данных — к краю окна v (многоугольники природы отсечены кадром) */
const toView = (poly: readonly XY[], f: GenplanFile, v: Box): XY[] => {
  const [, , w, h] = f.viewBox;
  return poly.map(([x, y]) => [x <= 0.5 ? v.x0 : x >= w - 0.5 ? v.x1 : x, y <= 0.5 ? v.y0 : y >= h - 0.5 ? v.y1 : y]);
};
/** Концы проезда на краю кадра данных — продлить по крайнему отрезку до края окна v */
function lineToView(line: readonly XY[], f: GenplanFile, v: Box): XY[] {
  const [, , w, h] = f.viewBox;
  const edge = ([x, y]: XY) => x <= 0.5 || x >= w - 0.5 || y <= 0.5 || y >= h - 0.5;
  const out = [...line];
  const push = (p: XY, q: XY): XY => {
    const d = unit([p[0] - q[0], p[1] - q[1]]);
    return [p[0] + d[0] * 4000, p[1] + d[1] * 4000];
  };
  if (out.length > 1 && edge(out[0] as XY)) out[0] = push(out[0] as XY, out[1] as XY);
  if (out.length > 1 && edge(out.at(-1) as XY)) out[out.length - 1] = push(out.at(-1) as XY, out.at(-2) as XY);
  return (clipLine(out, v)[0] ?? [...line]).map(([x, y]) => [n1(x), n1(y)] as XY);
}

/** Пин превью, px: круг 28 и номер 13/600 (как пины T10 < 600); номер из трёх знаков — капсула (Arial шире Onest до 7 %) */
const prevPinW = (short: string) => Math.max(2 * PIN.r, Math.ceil(measure(short, PIN.fs, 600).w * 1.07) + 2 * PIN_PAD);
/** Номер без круга (превью с числом номеров > FILE_DENSE): строка 13/600 с подложкой 1,5 px — габарит прописных */
const prevTextW = (short: string) => Math.ceil(measure(short, PIN.fs, 600).w * 1.07) + 4;

export interface PreviewLayout {
  v: Box;
  steps: number[];
  targets: GpBuilding[];
  placed: Placed[];
  plain: boolean;
  /** линейка: левый край и линия, единицы; длина — scaleLen */
  bar: { x0: number; y: number };
  /** север: угол окна (left — левый верхний) */
  north: { left: boolean };
  frame: Placed[];
}
const previewMemo = new Map<string, PreviewLayout>();
/**
 * Раскладка превью на ступенях previewSteps (бокс 288 … 800): номера непроданных корпусов в px — у торца или сбоку,
 * с выноской в тесноте, не на чужих корпусах и ближе к своему (markers.ts); север и линейка — в углах окна, мимо
 * корпусов; въезды — стрелки 18 px
 */
export function previewLayout(m: GenplanModel): PreviewLayout {
  const hit = previewMemo.get(m.file.zk);
  if (hit) return hit;
  const f = m.file;
  const v = previewView(f);
  const steps = previewSteps(v);
  const s0 = Math.max(...steps);
  const [vw, vh] = [v.x1 - v.x0, v.y1 - v.y0];
  const len = scaleLen(f);
  const polys = m.buildings.map((b) => b.poly);
  const free = (b: Box) => polys.every((p) => polyInBox(p, boxOf(p), b) <= 0.01);
  // линейка: левый нижний угол, правый нижний, левый верхний — блок с подписью при самой мелкой ступени (бокс 288)
  const barBox = (x0: number, y: number): Box => ({
    x0: x0 - 4 * s0,
    x1: x0 + Math.max(len, 40 * s0) + 4 * s0,
    y0: y - 20 * s0,
    y1: y + 4 * s0,
  });
  const [mx, my] = [0.045 * vw, 0.045 * vh];
  const spots: [number, number][] = [
    [v.x0 + mx, v.y1 - my],
    [v.x1 - mx - len, v.y1 - my],
    [v.x0 + mx, v.y0 + my + 20 * s0],
  ];
  // и не на стрелке въезда: дорога, уходящая в угол рамки, сажала стрелку на «50 м» (ВЛ после поворота data, 02.12)
  const gates = genplanGates(m).map(arrowMark);
  const freeBar = (b: Box) => free(b) && gates.every((g) => overlap(b, markBox(g, s0)) === 0);
  const [bx, by] = spots.find(([x, y]) => freeBar(barBox(x, y))) ?? (spots[0] as [number, number]);
  const northAt = (left: boolean): Placed => ({ at: [left ? v.x0 : v.x1, v.y0], off: [left ? 22 : -22, 26], w: 20, h: 38 });
  const left = !free(markBox(northAt(false), s0)) && free(markBox(northAt(true), s0));
  const frame: Placed[] = [
    northAt(left),
    { at: [bx + len / 2, by], off: [0, -11], w: 40, h: 18 },
    { at: [bx, by], off: [0, -2], w: 6, h: 8 },
    { at: [bx + len, by], off: [0, -2], w: 6, h: 8 },
    ...gates,
  ];
  const targets = filePins(m);
  const plain = targets.length > FILE_DENSE;
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const run = (screen: boolean) =>
    layoutMarks(
      targets.map((b): MarkSpec => {
        // номер без круга — не цель касания: без поля PIN_GAP (СГ: 11 номеров в боксе 288)
        const [w, h] = plain ? [prevTextW(b.short), 14] : [prevPinW(b.short), 2 * PIN.r];
        const gap = plain ? 0 : PIN_GAP;
        return {
          w: w + 2 * gap,
          h: h + 2 * gap,
          cands: pinCands(b.poly, h / 2, 1, w / 2, screen),
          avoid: [...boxes].filter(([k]) => k !== b.id).map(([, x]) => x),
          block: m.buildings.filter((x) => x.id !== b.id).map((x) => x.poly),
          own: b.poly,
          // номер без круга на своём доме прячет его (ревью plans r1 P1-4) — дороже, чем пину
          ownW: plain ? 400 : 60,
          nearest: true,
        };
      }),
      steps,
      v,
      frame,
    );
  // пин сбоку от повёрнутого корпуса задевает рамкой его угол: если хоть один лежит на своём доме больше 10 %, —
  // вторая раскладка с кандидатами по осям кадра, когда она чистая (в кадре, без наложений) и своё не закрывает
  const onOwn = (pl: Placed[]) =>
    pl.some((p, i) => (p.lead || p.off[0] || p.off[1]) && ownShare((targets[i] as GpBuilding).poly, p, steps) > 0.1);
  const clean = (pl: Placed[]) =>
    !collisions(pl, steps).length &&
    steps.every((st) =>
      pl.every((p) => {
        const b = markBox(p, st);
        const inView = b.x0 >= v.x0 - 0.5 && b.y0 >= v.y0 - 0.5 && b.x1 <= v.x1 + 0.5 && b.y1 <= v.y1 + 0.5;
        return inView && frame.every((q) => overlap(b, markBox(q, st)) <= 0.5);
      }),
    );
  let placed = run(false);
  if (onOwn(placed)) {
    const alt = run(true);
    if (clean(alt) && !onOwn(alt)) placed = alt;
  }
  const out: PreviewLayout = { v, steps, targets, placed, plain, bar: { x0: bx, y: by }, north: { left }, frame };
  previewMemo.set(f.zk, out);
  return out;
}

/**
 * Превью-файл (ревью сайта r1 desktop P1-4: номера-круги 75 px и срезанный «К6» в боксе 751 px): корень без размеров и
 * viewBox — окно картинки равно боксу 4:3; карта — вложенный <svg viewBox> окна previewView с
 * preserveAspectRatio="none", контуры — non-scaling-stroke; номера, север, подпись линейки и въезды — вложенные
 * <svg x y> в % окна с содержимым в px: пин 28 и номер 13 при любой ширине бокса (как пины T10 < 600)
 */
function renderPreview(m: GenplanModel): string {
  const f = m.file;
  const c = color;
  const ink = c('ink-800');
  const ns = ' vector-effect="non-scaling-stroke"';
  const lay = previewLayout(m);
  const { v } = lay;
  const [vw, vh] = [v.x1 - v.x0, v.y1 - v.y0];
  const nat = (polys: readonly (readonly XY[])[]) => polys.map((p) => smoothD(toView(p, f, v), v)).join('');
  const map: string[] = [`<rect x="${v.x0}" y="${v.y0}" width="${n1(vw)}" height="${n1(vh)}" fill="${c('chalk-50')}"/>`];
  if (f.green?.length) map.push(`<path d="${nat(f.green as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    map.push(`<path d="${nat(f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="1"${ns}/>`);
  if (f.roads.length)
    map.push(
      `<path d="${f.roads.map((r) => lineD(lineToView(r as XY[], f, v))).join('')}" fill="none" stroke="${c('chalk-200')}" stroke-width="${roadW(f)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  if (m.plots.length) map.push(`<path d="${groupD(m.plots)}" fill="${c('chalk-100')}" stroke="${c('chalk-300')}" stroke-width="1"${ns}/>`);
  const live = m.buildings.filter((b) => b.state !== 'concept');
  map.push(`<path d="${groupD(live.map((b) => shadowOf(b, f)))}" fill="${c('chalk-300')}"/>`);
  const stroke = (col: string, sw = 1.5) => ` stroke="${c(col)}" stroke-width="${sw}" stroke-linejoin="round"${ns}`;
  const st = structures(m);
  if (st.length) map.push(`<path d="${groupD(st)}" fill="${c('chalk-200')}"${stroke('stone-600', 1)}/>`);
  const concept = m.buildings.filter((b) => b.state === 'concept');
  if (concept.length)
    map.push(`<path d="${groupD(concept.map((b) => b.poly))}" fill="none"${stroke('stone-600')} stroke-dasharray="6 4"/>`);
  const fill = (b: GpBuilding) => (b.kind === 'townhouseBlock' ? 'cedar-100' : b.state === 'sold' ? 'sold-100' : 'chalk-200');
  for (const tone of ['chalk-200', 'sold-100', 'cedar-100'] as const) {
    const set = live.filter((b) => fill(b) === tone);
    if (set.length) map.push(`<path d="${groupD(set.map((b) => b.poly))}" fill="${c(tone)}"${stroke('ink-800')}/>`);
  }
  // проданные корпуса и дома ТХ — штриховка поверх sold-100 (40 §40.7.4), линиями без <pattern>
  const thSold = live.flatMap((b) => b.units.filter((u) => u.status === 'sold' && !u.presale)).map((u) => u.poly);
  if (thSold.length) map.push(`<path d="${groupD(thSold)}" fill="${c('sold-100')}"/>`);
  const sold = [...live.filter((b) => b.kind === 'house' && b.state === 'sold').map((b) => b.poly), ...thSold];
  if (sold.length)
    map.push(`<path d="${sold.map((poly) => hatchPolyD(poly, 12 * Math.SQRT2)).join('')}" fill="none"${stroke('stone-500', 1)}/>`);
  const secs = live.flatMap((b) => [...(b.sections.length > 1 ? b.sections : []), ...b.units.map((u) => u.poly)]);
  if (secs.length) map.push(`<path d="${groupD(secs)}" fill="none"${stroke('ink-800', 0.75)}/>`);
  // линейка 50 м: отрезок — в единицах (масштаб), штрихи и подпись 12 stone-700 — в px
  const len = n1(scaleLen(f));
  const { x0: bx, y: by } = lay.bar;
  const stone = c('stone-700');
  map.push(`<path d="M${n1(bx)} ${n1(by)}h${len}" stroke="${stone}" stroke-width="1"${ns}/>`);
  const at = ([x, y]: XY, inner: string) =>
    `<svg x="${n2(((x - v.x0) / vw) * 100)}%" y="${n2(((y - v.y0) / vh) * 100)}%" overflow="visible">${inner}</svg>`;
  const marks: string[] = [];
  for (const g of genplanGates(m)) marks.push(at(g.at, `<path d="${arrowD([0, 0], g.dir, 1)}" fill="${ink}"/>`));
  lay.targets.forEach((b, i) => {
    const p = lay.placed[i] as Placed;
    const [x, y] = p.off.map(n1) as [number, number];
    const lead = p.lead ? `<path d="M0 0L${n1(p.lead[0])} ${n1(p.lead[1])}" stroke="${ink}" stroke-width="1"/>` : '';
    const text = (extra = '') =>
      `<text x="${x}" y="${n1(y + PIN.base)}" font-size="${PIN.fs}" fill="${ink}"${extra}>${esc(b.short)}</text>`;
    if (lay.plain) {
      marks.push(at(p.at, lead + text(` stroke="${c('chalk-0')}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`)));
      return;
    }
    const pw = prevPinW(b.short);
    const shape =
      pw > 2 * PIN.r
        ? `<rect x="${n1(x - pw / 2)}" y="${n1(y - PIN.r)}" width="${pw}" height="${2 * PIN.r}" rx="${PIN.r}"`
        : `<circle cx="${x}" cy="${y}" r="${PIN.r}"`;
    marks.push(at(p.at, `${lead}${shape} fill="${c('chalk-0')}" stroke="${ink}" stroke-width="1.5"/>${text()}`));
  });
  const halo = ` stroke="${c('chalk-50')}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"`;
  marks.push(
    at([bx, by], `<path d="M0.5 0V-5" stroke="${stone}"/>`),
    at([bx + len, by], `<path d="M-0.5 0V-5" stroke="${stone}"/>`),
    at([bx + len / 2, by], `<text y="-7" font-size="12" font-weight="400" fill="${stone}"${halo}>${SCALE_M} м</text>`),
  );
  const nx = lay.north.left ? 22 : -22;
  marks.push(
    at(
      [lay.north.left ? v.x0 : v.x1, v.y0],
      `<path d="M${nx} 10l6 16l-6 -4l-6 4Z" fill="${ink}"/><text x="${nx}" y="41" font-size="12" fill="${ink}"${halo}>С</text>`,
    ),
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" font-family="Arial, sans-serif" font-weight="600" text-anchor="middle">` +
    `<svg viewBox="${n1(v.x0)} ${n1(v.y0)} ${n1(vw)} ${n1(vh)}" preserveAspectRatio="none">${map.join('')}</svg>${marks.join('')}</svg>`
  );
}
const n2 = (v: number) => Math.round(v * 100) / 100;

/** Корпуса с номером в превью-файле: не concept и не проданные (проданные — штриховкой) */
export const filePins = (m: GenplanModel) => m.buildings.filter((b) => b.state !== 'concept' && b.state !== 'sold');

/**
 * Номера файла: превью — непроданные, файл корпуса — он один; кегль и радиус — fileMarks; место — раскладка markers.ts
 * на одной ступени: чужие фигуры — жёстко, своя — дорого (номер на доме прячет его), север и линейка — заняты. Больше
 * FILE_DENSE номеров — без кругов: строка с подложкой chalk-0 (СГ: 11 домов меньше пина в боксе 288)
 */
export function fileLayout(m: GenplanModel, hl?: GpBuilding): { targets: GpBuilding[]; placed: Placed[]; plain: boolean } {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const mk = fileMarks(f, !!hl);
  const targets = hl ? [hl] : filePins(m);
  const plain = !hl && targets.length > FILE_DENSE;
  const bar = fileBar(m, !!hl).box;
  const q = mk.k * GATE_Q;
  const frame: Placed[] = [
    { at: [w - 60 * mk.k, 70 * mk.k], off: [0, 0], w: 60 * mk.k, h: 150 * mk.k },
    { at: [(bar.x0 + bar.x1) / 2, (bar.y0 + bar.y1) / 2], off: [0, 0], w: bar.x1 - bar.x0, h: bar.y1 - bar.y0 },
    ...genplanGates(m).map((g): Placed => ({
      at: [g.at[0] + (g.dir[0] * GATE_LEN * q) / 2, g.at[1] + (g.dir[1] * GATE_LEN * q) / 2],
      off: [0, 0],
      w: GATE_LEN * q,
      h: GATE_LEN * q,
    })),
  ];
  const size = (b: GpBuilding): [number, number] =>
    plain ? [measure(b.short, mk.fs, 600).w + mk.fs * 0.4, mk.fs * 1.05] : [filePinW(b.short, mk) + 4, 2 * mk.r + 4];
  const placed = layoutMarks(
    targets.map((b) => ({
      w: size(b)[0],
      h: size(b)[1],
      cands: plain ? pinCands(b.poly, Math.max(...size(b)) / 2, q) : pinCands(b.poly, mk.r + 2, q, size(b)[0] / 2),
      block: m.buildings.filter((x) => x.id !== b.id).map((x) => x.poly),
      own: b.poly,
      ownW: 1000,
      nearest: !hl, // в превью номер — ближе к своему дому, чем к соседним
    })),
    [1],
    { x0: 0, y0: 0, x1: w, y1: h },
    frame,
  );
  return { targets, placed, plain };
}

/**
 * Ширина номера в файле, единицы: круг 2r; три знака — капсула, текст + 2 × 0,46 кегля (как 6 px у 13 в инлайне) с
 * запасом 7 % — файл рисуется Arial, раскладка — по метрикам Onest (расхождение до +7 %, ревью plans r2 spec P2-3)
 */
export const filePinW = (short: string, mk: { fs: number; r: number }) =>
  short.length < 3 ? 2 * mk.r : Math.max(2 * mk.r, measure(short, mk.fs, 600).w * 1.07 + 2 * 0.46 * mk.fs);

/** Натуральный размер файла генплана для <img width height> (бокс 4:3 755 × 566 на 1440) */
export function fileSize(f: GenplanFile): { w: number; h: number } {
  const [, , w, h] = f.viewBox;
  const k = Math.min(755 / w, 566 / h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

// ── Файлы /plans/genplan-* ──

export type GenplanFileRef = { file: string; zk: ProjectId; highlight: string | null };

/**
 * Файлы генпланов: превью ЖК и корпус с подсветкой — у корпусов очередей не concept (D65, D82): дом —
 * `genplan-{zhk}-k{n}`, блок ТХ — `genplan-{zhk}-t{n}` (вкладка «Генплан» T08t, D141 п. 4, §7.3 З)
 */
export function genplanFileRefs(cat: Catalog = getCatalog()): GenplanFileRef[] {
  const out: GenplanFileRef[] = [];
  for (const zk of GENPLAN_IDS) {
    const f = readGenplan(zk);
    if (!f) continue;
    out.push({ file: `genplan-${zk}`, zk, highlight: null });
    for (const g of f.buildings) {
      const b = cat.buildings.find((x) => x.id === g.buildingId);
      const ph = b && cat.phases.find((p) => p.id === b.phaseId);
      if (!b || !ph || ph.saleState === 'concept') continue;
      out.push({ file: `genplan-${zk}-${b.kind === 'house' ? 'k' : 't'}${b.n}`, zk, highlight: b.id });
    }
  }
  return out;
}

let fileSet: Set<string> | undefined;
/** Есть ли файл /plans/genplan-*.svg (BuildingView.genplanFile, вкладка «Генплан» лота) */
export function hasGenplanFile(path: string): boolean {
  fileSet ??= new Set(genplanFileRefs().map((r) => `/plans/${r.file}.svg`));
  return fileSet.has(path);
}
/** Размер файла генплана ЖК для <img width height> */
export function genplanSize(zk: ProjectId): { w: number; h: number } {
  const f = readGenplan(zk);
  if (!f) throw new Error(`genplan: нет src/data/genplan/${zk}.json`);
  return fileSize(f);
}

/**
 * alt превью генплана: «Генплан ЖК «Сосновая гряда»: 14 домов и 6 блоков таунхаусов — номера как в списке рядом»; файла
 * корпуса — «Генплан ЖК «Тихий затон»: корпус 4 выделен», блока ТХ — «…: блок таунхаусов 2 выделен»
 */
export function genplanAlt(zk: ProjectId, highlight?: string): string {
  const m = genplanModel(zk);
  const live = m.buildings.filter((b) => b.state !== 'concept');
  if (highlight) {
    const b = live.find((x) => x.id === highlight);
    if (!b) throw new Error(`genplan ${zk}: нет корпуса ${highlight}`);
    // полным названием: диктор читает «К4» как «К четыре» (ревью plans r2 spec P2-2); блок ТХ «Блок Т2» — тоже
    const name = b.kind === 'townhouseBlock' ? `блок таунхаусов ${b.n}` : lowerFirst(b.name);
    return `Генплан ЖК «${m.name}»: ${name} выделен`;
  }
  const houses = live.filter((b) => b.kind === 'house');
  const blocks = live.length - houses.length;
  const dom = houses.every((b) => b.short.startsWith('Д'));
  const parts = [plural(houses.length, dom ? (['дом', 'дома', 'домов'] as const) : FORMS.building)];
  if (blocks) parts.push(plural(blocks, ['блок таунхаусов', 'блока таунхаусов', 'блоков таунхаусов'] as const));
  const concept = m.buildings.some((b) => b.state === 'concept') ? '; 2-я очередь — условно, пунктиром' : '';
  return `Генплан ЖК «${m.name}»: ${parts.join(' и ')}${concept} — номера как в списке рядом`;
}
