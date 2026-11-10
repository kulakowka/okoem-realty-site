// Генплан ЖК на сборке (SPEC §7.3 Г `<GenplanSvg>`, 30 §30.14.2, 40 §40.7.4, D29, D65, D77) из src/data/genplan/{zk}.json.
//   inline — `full`, инлайн T10: классы plan-gp-* (CSS — styles/plans/critical/genplan.css), корпус в продаже —
//            <a> на шахматку или #k{n}, ТХ в продаже — <a> на лот; < 600 px — пины, ≥ 600 — плашки «К2 · 12 свободно»;
//            продан — sold-100 со штриховкой (и пин), без ссылки (40 §40.7.4); бронь ТХ — status-warn-bg со
//            штриховкой (30 §30.3.3); очередь concept — пунктир без ссылок и чисел с фразой D10;
//   file   — /plans/genplan-{zk}.svg (превью) и /plans/genplan-{zk}-k{n}.svg (вкладка «Генплан» лота: корпус залит
//            pine-700, номер chalk-0): только атрибуты, из текста — номера корпусов, «С» и «50 м»; кегль — по
//            пропорции файла, ≥ 12 px в своём боксе (fileMarks).
// Пины и плашки — markers.ts: у торца корпуса или сбоку, без наложений на всех ступенях --map-s и не на фигурах чужих
// ссылок; тень корпуса — по высоте. Север вверху, линейка 50 м.
import type { GenplanFile, LotStatus, ProjectId } from '../../types/catalog.ts';
import { byId, buildingView, lotView } from '../catalog/indexes.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { dateText } from '../format.ts';
import { FORMS, plural, pluralForm } from '../plural.ts';
import { boxOf, circleD, clipConvex, esc, lineD, lowerFirst, mapBar, mapNorth, n1, polyD, smoothD, type Box, type XY } from './carto.ts';

export { lowerFirst };
import { color, readGenplan } from './files.ts';
import { measure } from './fonts.ts';
import { GENPLAN_IDS } from './genplan-src.ts';
import { axisOf, LABEL_STEPS, layoutMarks, PIN_STEPS, type Cand, type MarkSpec, type Placed } from './markers.ts';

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
    const start = ph.salesStart ? `, старт продаж ${dateText(ph.salesStart)}` : '';
    const aria = th ? '' : `${text}, ${lowerFirst(b.name)}${state === 'presale' ? start : `, ${floors}`}`;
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
/** Линии файла, единицы (ширина 1000) */
const FILE = { stroke: 3, thin: 1.6 } as const;
/**
 * Боксы файлов, px: превью B05/B06 — 4:3 328 с полем 20 (288 × 206), файл корпуса — панель «Генплан» T08 328 × 224
 * с полем 16 / 16 / 48 (296 × 160). Номер, «С» и «50 м» — FILE_PX в своём боксе (ревью plans r2 P1-3: при ширине
 * 1000 и боксе 288 номер 38 единиц был 7,8 px у СГ 1:1 — файл упирается в высоту)
 */
export const FILE_BOX = { preview: [288, 206], building: [296, 160] } as const;
export const FILE_PX = 12.5;
/** Кегль номеров файла и радиус пина, единицы: по пропорции viewBox и боксу */
export function fileMarks(f: GenplanFile, building: boolean): { fs: number; r: number; k: number } {
  const [, , w, h] = f.viewBox;
  const [bw, bh] = building ? FILE_BOX.building : FILE_BOX.preview;
  const fs = Math.round(FILE_PX / Math.min(bw / w, bh / h));
  return { fs, r: Math.round(fs * (building ? 1.12 : 1.05)), k: fs / 38 };
}
const ROAD_M = 7;
const SCALE_M = 50;
const pillW = (text: string) => Math.ceil(measure(text, PIN.fs, 600).w) + 16;

export interface Marks {
  pin: Placed;
  pill: Placed;
}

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
 * Кандидаты пина радиуса r px: снаружи корпуса по 8 направлениям оси (у торцов — дешевле всего, ревью plans r1 P2-8),
 * касаясь его, затем с выноской 12 px; в центре корпуса — последним
 */
function pinCands(poly: readonly XY[], r: number): Cand[] {
  const ax = axisOf(poly);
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
    out.push({ at, off: [d[0] * (r + 1), d[1] * (r + 1)], cost });
    out.push({ at, off: [d[0] * (r + 13), d[1] * (r + 13)], lead: [d[0] * 12, d[1] * 12], cost: cost + 6 });
    // длинная выноска — когда рядом чужие ссылки и пины (СГ на 288)
    out.push({ at, off: [d[0] * (r + 25), d[1] * (r + 25)], lead: [d[0] * 24, d[1] * 24], cost: cost + 9 });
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

const layouts = new Map<string, Map<string, Marks>>();
/**
 * Пины и плашки корпусов инлайна: порядок — ссылки по месту, затем прочие; препятствия — подписи природы, север,
 * линейка и фигуры чужих ссылок (жёстко, ревью plans r2 P1-2), своя фигура (средне, P2-6), чужие корпуса (мягко)
 */
export function genplanMarks(m: GenplanModel): Map<string, Marks> {
  const hit = layouts.get(m.file.zk);
  if (hit) return hit;
  const [, , w, h] = m.file.viewBox;
  const view: Box = { x0: 0, y0: 0, x1: w, y1: h };
  const live = ordered(m.buildings.filter((b) => b.state !== 'concept'));
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const avoid = (id: string) => [...boxes].filter(([k]) => k !== id).map(([, v]) => v);
  const figs = linkFigures(m);
  const hard = (b: GpBuilding) => ({ block: figs.filter((f) => f.a !== markLink(b)).map((f) => f.poly), own: b.poly });
  const corner = (at: XY, off: XY, bw: number, bh: number): Placed => ({ at, off, w: bw, h: bh });
  const frame = [corner([w, 0], [-22, 26], 16, 40), corner([30 + scaleLen(m.file) / 2, h - 30], [0, -10], 40, 22)];
  const names = (m.file.labels ?? []).map((l) => corner(l.xy as XY, [0, -4], measure(l.text, PIN.fs, 500).w + 8, 20));
  const pins = layoutMarks(
    live.map((b): MarkSpec => ({
      w: 2 * PIN.r + 2,
      h: 2 * PIN.r + 2,
      cands: pinCands(b.poly, PIN.r),
      avoid: avoid(b.id),
      ...hard(b),
      ownW: 60,
    })),
    PIN_STEPS,
    view,
    frame,
  );
  const concept = conceptNote(m);
  const pills = layoutMarks(
    live.map((b): MarkSpec => {
      const pw = pillW(b.text);
      return { w: pw + 2, h: PIN.pillH + 2, cands: pillCands(b.poly, pw, PIN.pillH), avoid: avoid(b.id), ...hard(b) };
    }),
    LABEL_STEPS,
    view,
    [...frame, ...names, ...(concept ? [corner(concept.at, [0, 4], concept.w, 40)] : [])],
  );
  const out = new Map(live.map((b, i) => [b.id, { pin: pins[i] as Placed, pill: pills[i] as Placed }]));
  layouts.set(m.file.zk, out);
  return out;
}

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
  const out = o.mode === 'inline' ? renderInline(m) : renderFile(m, o.highlight);
  svgMemo.set(key, out);
  return out;
}

const roadW = (f: GenplanFile) => n1((ROAD_M * 100) / f.scaleM);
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
function pinG(b: GpBuilding, p: Placed, hatch: string): string {
  const [x, y] = p.off.map(n1) as [number, number];
  const sold = b.state === 'sold';
  // проданный — ещё штриховка (не только цвет, WCAG 1.4.1; ревью plans r2 P2-2): узор в px группы .plan-m
  return markG(
    `plan-gp-k plan-gp-pin${sold ? ' plan-gp-k--sold' : ''}`,
    p,
    `<circle cx="${x}" cy="${y}" r="${PIN.r}"/>` +
      (sold ? `<circle class="plan-gp-hx" cx="${x}" cy="${y}" r="${PIN.r}" fill="url(#${hatch}p)"/>` : '') +
      `<text x="${x}" y="${n1(y + PIN.base)}">${esc(b.short)}</text>`,
  );
}
function pillG(b: GpBuilding, p: Placed): string {
  const [x, y] = p.off.map(n1) as [number, number];
  const w = pillW(b.text);
  return markG(
    `plan-gp-k plan-gp-pl${b.state === 'sold' ? ' plan-gp-k--sold' : ''}`,
    p,
    `<rect class="plan-gp-pill" x="${n1(x - w / 2)}" y="${n1(y - PIN.pillH / 2)}" width="${w}" height="${PIN.pillH}" rx="11"/>` +
      `<text x="${x}" y="${n1(y + PIN.base)}">${esc(b.text)}</text>`,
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
    return mk ? pinG(b, mk.pin, hatch) + pillG(b, mk.pill) : '';
  };
  const live = m.buildings.filter((b) => b.state !== 'concept');
  const thUnits = live.flatMap((b) => b.units);
  const thSold = thUnits.filter((u) => !u.href && u.status === 'sold' && !u.presale);
  const soldHouses = live.filter((b) => b.state === 'sold' && b.kind === 'house');
  const parts: string[] = [];
  parts.push(`<rect class="plan-gp-bg" width="${w}" height="${h}"/>`);
  // узоры: лес и парк — moss-100 с фактурой точек moss-400 (ревью plans r1 P2-6); штриховка «/» stone-500 —
  // проданное (40 §40.7.4) и бронь ТХ (30 §30.3.3, --hatch): шаг 12 единиц у фигур и 5 px у пинов (…-xp)
  const defs: string[] = [];
  if (f.green?.length)
    defs.push(
      `<pattern id="${id}-g" patternUnits="userSpaceOnUse" width="18" height="18"><rect class="plan-gp-green" width="18" height="18"/>` +
        `<path class="plan-gp-tree" d="M4.5 4.5h0M13.5 13.5h0"/></pattern>`,
    );
  const hatched = soldHouses.length + thSold.length + thUnits.filter((u) => u.status === 'reserved').length;
  if (hatched)
    for (const [suffix, step, sw] of [
      ['', 12, 1.6],
      ['p', 5, 1],
    ] as const)
      defs.push(
        `<pattern id="${hatch}${suffix}" patternUnits="userSpaceOnUse" width="${step}" height="${step}" patternTransform="rotate(45)">` +
          `<path class="plan-gp-hl" d="M0 0V${step}" stroke-width="${sw}"/></pattern>`,
      );
  if (defs.length) parts.push(`<defs>${defs.join('')}</defs>`);
  if (f.green?.length) parts.push(`<path d="${natureD(f, f.green as XY[][])}" fill="url(#${id}-g)"/>`);
  if (f.water?.length) parts.push(`<path class="plan-gp-water" d="${natureD(f, f.water as XY[][])}"/>`);
  if (f.roads.length)
    parts.push(`<path class="plan-gp-road" d="${f.roads.map((r) => lineD(r as XY[])).join('')}" stroke-width="${roadW(f)}"/>`);
  if (m.plots.length) parts.push(`<path class="plan-gp-plot" d="${groupD(m.plots)}"/>`);
  parts.push(`<path class="plan-gp-sh" d="${groupD(live.map((b) => shadowOf(b, f)))}"/>`);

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
  if (f.entrances?.length) parts.push(`<path class="plan-gp-gate" d="${f.entrances.map(([x, y]) => `M${x} ${y}h0`).join('')}"/>`); // точка — круглый конец штриха
  if (f.labels?.length)
    parts.push(
      `<g class="plan-gp-names">${f.labels.map((l) => `<g transform="translate(${l.xy[0]} ${l.xy[1]})"><text class="plan-m">${esc(l.text)}</text></g>`).join('')}</g>`,
    );
  parts.push(northScale(f, 'inline'));
  return (
    `<div class="plan-map plan-map--gp"><svg class="plan-gp" viewBox="0 0 ${w} ${h}" role="group" aria-labelledby="${id}-t" focusable="false">` +
    `<title id="${id}-t">${esc(`Генплан ЖК «${m.name}»`)}</title>${parts.join('')}</svg></div>`
  );
}

/** Север вверху (стрелка «С») и линейка 50 м: инлайн — в px, файл — в единицах файла, кегль — fileMarks (k — к 38) */
function northScale(f: GenplanFile, mode: GenplanMode, building = false): string {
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
  const bx = n1(40 * k);
  const by = n1(h - 44 * k);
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
  const concept = m.buildings.filter((b) => b.state === 'concept');
  if (concept.length)
    parts.push(`<path d="${groupD(concept.map((b) => b.poly))}" fill="none"${stroke('stone-600')} stroke-dasharray="10 7"/>`);
  const rest = live.filter((b) => b.id !== hl?.id);
  const fill = (b: GpBuilding) => (b.kind === 'townhouseBlock' ? 'cedar-100' : b.state === 'sold' ? 'sold-100' : 'chalk-200');
  for (const tone of ['chalk-200', 'sold-100', 'cedar-100'] as const) {
    const set = rest.filter((b) => fill(b) === tone);
    if (set.length) parts.push(`<path d="${groupD(set.map((b) => b.poly))}" fill="${c(tone)}"${stroke('ink-800')}/>`);
  }
  // проданные корпуса — штриховка поверх sold-100, как в инлайне (40 §40.7.4; ревью plans r2 P2-2); в файле — линиями,
  // без <pattern> и url() (только атрибуты, как миниатюры планов)
  const sold = rest.filter((b) => b.kind === 'house' && b.state === 'sold');
  if (sold.length)
    parts.push(`<path d="${sold.map((b) => hatchPolyD(b.poly, 12 * Math.SQRT2)).join('')}" fill="none"${stroke('stone-500', FILE.thin)}/>`);
  if (hl) parts.push(`<path d="${polyD(hl.poly)}" fill="${c('pine-700')}"${stroke('pine-800')}/>`);
  // разделители секций и домов ТХ (односекционные — без линий)
  const secs = m.buildings.flatMap((b) =>
    b.state === 'concept' || b.id === hl?.id ? [] : [...(b.sections.length > 1 ? b.sections : []), ...b.units.map((u) => u.poly)],
  );
  if (secs.length) parts.push(`<path d="${groupD(secs)}" fill="none"${stroke('ink-800', FILE.thin)}/>`);
  if (hl) parts.push(`<path d="${groupD([...hl.sections, ...hl.units.map((u) => u.poly)])}" fill="none"${stroke('chalk-0', FILE.thin)}/>`);
  if (f.entrances?.length) parts.push(`<path d="${f.entrances.map(([x, y]) => circleD(x, y, 9)).join('')}" fill="${c('ink-800')}"/>`);
  // номера: в превью — у всех корпусов (пин chalk-0 с рамкой, проданный — sold-100), в файле корпуса — только у него
  // (pine-700, номер chalk-0); кегль и радиус — fileMarks; место — та же раскладка markers.ts на одной ступени
  const pin = (b: GpBuilding, p: Placed, on: boolean) => {
    const [x, y] = [p.at[0] + p.off[0], p.at[1] + p.off[1]];
    const isSold = b.state === 'sold';
    const lead = p.lead
      ? `<path d="M${n1(p.at[0])} ${n1(p.at[1])}l${n1(p.lead[0])} ${n1(p.lead[1])}"${stroke('ink-800', FILE.thin)}/>`
      : '';
    return (
      lead +
      `<circle cx="${n1(x)}" cy="${n1(y)}" r="${mk.r}" fill="${c(on ? 'pine-700' : isSold ? 'sold-100' : 'chalk-0')}"${stroke(on ? 'chalk-0' : 'ink-800')}/>` +
      `<text x="${n1(x)}" y="${n1(y + mk.fs * 0.36)}" font-family="Arial, sans-serif" font-weight="600" font-size="${mk.fs}" fill="${c(on ? 'chalk-0' : isSold ? 'stone-700' : 'ink-800')}" text-anchor="middle">${esc(b.short)}</text>`
    );
  };
  const frame: Placed[] = [
    { at: [w - 60 * mk.k, 70 * mk.k], off: [0, 0], w: 60 * mk.k, h: 150 * mk.k },
    { at: [40 * mk.k + scaleLen(f) / 2, h - 50 * mk.k], off: [0, 0], w: scaleLen(f) + 20 * mk.k, h: 60 * mk.k },
  ];
  const targets = hl ? [hl] : live;
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const placed = layoutMarks(
    targets.map((b) => ({
      w: 2 * mk.r + 4,
      h: 2 * mk.r + 4,
      cands: pinCands(b.poly, mk.r),
      avoid: [...boxes].filter(([k]) => k !== b.id).map(([, v]) => v),
      own: b.poly,
    })),
    [1],
    { x0: 0, y0: 0, x1: w, y1: h },
    frame,
  );
  targets.forEach((b, i) => parts.push(pin(b, placed[i] as Placed, b === hl)));
  parts.push(northScale(f, 'file', !!hl));
  const nat = fileSize(f);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${nat.w}" height="${nat.h}">${parts.join('')}</svg>`;
}

/** Натуральный размер файла генплана для <img width height> (бокс 4:3 755 × 566 на 1440) */
export function fileSize(f: GenplanFile): { w: number; h: number } {
  const [, , w, h] = f.viewBox;
  const k = Math.min(755 / w, 566 / h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

// ── Файлы /plans/genplan-* ──

export type GenplanFileRef = { file: string; zk: ProjectId; highlight: string | null };

/** Файлы генпланов: превью ЖК и корпус с подсветкой — у корпусов очередей не concept (D65, D82) */
export function genplanFileRefs(cat: Catalog = getCatalog()): GenplanFileRef[] {
  const out: GenplanFileRef[] = [];
  for (const zk of GENPLAN_IDS) {
    const f = readGenplan(zk);
    if (!f) continue;
    out.push({ file: `genplan-${zk}`, zk, highlight: null });
    for (const g of f.buildings) {
      const b = cat.buildings.find((x) => x.id === g.buildingId);
      const ph = b && cat.phases.find((p) => p.id === b.phaseId);
      if (b?.kind === 'house' && ph && ph.saleState !== 'concept') out.push({ file: `genplan-${zk}-k${b.n}`, zk, highlight: b.id });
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

/** alt превью генплана: «Генплан ЖК «Сосновая гряда»: 14 домов и 6 блоков таунхаусов — номера как в списке рядом» */
export function genplanAlt(zk: ProjectId, highlight?: string): string {
  const m = genplanModel(zk);
  const live = m.buildings.filter((b) => b.state !== 'concept');
  if (highlight) {
    const b = live.find((x) => x.id === highlight);
    if (!b) throw new Error(`genplan ${zk}: нет корпуса ${highlight}`);
    return `Генплан ЖК «${m.name}»: ${b.short} выделен`;
  }
  const houses = live.filter((b) => b.kind === 'house');
  const blocks = live.length - houses.length;
  const dom = houses.every((b) => b.short.startsWith('Д'));
  const parts = [plural(houses.length, dom ? (['дом', 'дома', 'домов'] as const) : FORMS.building)];
  if (blocks) parts.push(plural(blocks, ['блок таунхаусов', 'блока таунхаусов', 'блоков таунхаусов'] as const));
  const concept = m.buildings.some((b) => b.state === 'concept') ? '; 2-я очередь — условно, пунктиром' : '';
  return `Генплан ЖК «${m.name}»: ${parts.join(' и ')}${concept} — номера как в списке рядом`;
}
