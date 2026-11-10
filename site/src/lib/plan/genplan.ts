// Генплан ЖК на сборке (SPEC §7.3 Г `<GenplanSvg>`, 30 §30.14.2, 40 §40.7.4, D29, D65, D77) из src/data/genplan/{zk}.json.
//   inline — `full`, инлайн T10: классы plan-gp-* (CSS — styles/plans/critical/genplan.css), корпус в продаже —
//            <a> на шахматку или #k{n}, ТХ в продаже — <a> на лот; < 600 px — пины, ≥ 600 — плашки «К2 · 12 свободно»;
//            продан — серым со штриховкой, без ссылки; очередь concept — пунктир без ссылок и чисел с фразой D10;
//   file   — /plans/genplan-{zk}.svg (превью) и /plans/genplan-{zk}-k{n}.svg (вкладка «Генплан» лота: корпус залит
//            pine-700, номер chalk-0): только атрибуты, из текста — номера корпусов, «С» и «50 м».
// Пины и плашки — markers.ts: у торца корпуса или сбоку, без наложений на всех ступенях --map-s; тень корпуса — по
// высоте. Север вверху, линейка 50 м.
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
/** Файл (ширина 1000; бокс 328 → 0,33 px на единицу): номер ≥ 12 px, пин Ø ≈ 26 px (ревью plans r1 P1-7) */
const FILE = { pin: 40, fs: 38, hlPin: 48, hlFs: 44, stroke: 3, thin: 1.6, cap: 38, halo: 8 } as const;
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
  }
  out.push({ at: ax.c, off: [0, 0], cost: 12 });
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
  ];
  const out: Cand[] = [];
  for (const [d, off, cost] of dirs) {
    const at = support(poly, c, d);
    out.push({ at, off, cost });
    out.push({ at, off: [off[0] + d[0] * 14, off[1] + d[1] * 14], lead: [d[0] * 12, d[1] * 12], cost: cost + 6 });
  }
  out.push({ at: c, off: [0, 0], cost: 10 });
  return out;
}

const layouts = new Map<string, Map<string, Marks>>();
/**
 * Пины и плашки корпусов инлайна: порядок — ссылки по месту, затем прочие; препятствия — подписи природы, север и
 * линейка (жёстко), чужие корпуса (мягко)
 */
export function genplanMarks(m: GenplanModel): Map<string, Marks> {
  const hit = layouts.get(m.file.zk);
  if (hit) return hit;
  const [, , w, h] = m.file.viewBox;
  const view: Box = { x0: 0, y0: 0, x1: w, y1: h };
  const live = ordered(m.buildings.filter((b) => b.state !== 'concept'));
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const avoid = (id: string) => [...boxes].filter(([k]) => k !== id).map(([, v]) => v);
  const corner = (at: XY, off: XY, bw: number, bh: number): Placed => ({ at, off, w: bw, h: bh });
  const frame = [corner([w, 0], [-22, 26], 16, 40), corner([30 + scaleLen(m.file) / 2, h - 30], [0, -10], 40, 22)];
  const names = (m.file.labels ?? []).map((l) => corner(l.xy as XY, [0, -4], measure(l.text, PIN.fs, 500).w + 8, 20));
  const pins = layoutMarks(
    live.map((b): MarkSpec => ({ w: 2 * PIN.r + 2, h: 2 * PIN.r + 2, cands: pinCands(b.poly, PIN.r), avoid: avoid(b.id) })),
    PIN_STEPS,
    view,
    frame,
  );
  const concept = conceptNote(m);
  const pills = layoutMarks(
    live.map((b): MarkSpec => {
      const pw = pillW(b.text);
      return { w: pw + 2, h: PIN.pillH + 2, cands: pillCands(b.poly, pw, PIN.pillH), avoid: avoid(b.id) };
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
  return markG(
    `plan-gp-k plan-gp-pin${b.state === 'sold' ? ' plan-gp-k--sold' : ''}`,
    p,
    `<circle cx="${x}" cy="${y}" r="${PIN.r}"/><text x="${x}" y="${n1(y + PIN.base)}">${esc(b.short)}</text>`,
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
  const markers = (b: GpBuilding) => {
    const mk = marks.get(b.id);
    return mk ? pinG(b, mk.pin) + pillG(b, mk.pill) : '';
  };
  const parts: string[] = [];
  parts.push(`<rect class="plan-gp-bg" width="${w}" height="${h}"/>`);
  // лес и парк — moss-100 с фактурой: точки moss-400 в шахматном порядке (<pattern>, ревью plans r1 P2-6)
  if (f.green?.length)
    parts.push(
      `<defs><pattern id="${id}-g" patternUnits="userSpaceOnUse" width="18" height="18"><rect class="plan-gp-green" width="18" height="18"/>` +
        `<path class="plan-gp-tree" d="M4.5 4.5h0M13.5 13.5h0"/></pattern></defs><path d="${natureD(f, f.green as XY[][])}" fill="url(#${id}-g)"/>`,
    );
  if (f.water?.length) parts.push(`<path class="plan-gp-water" d="${natureD(f, f.water as XY[][])}"/>`);
  if (f.roads.length)
    parts.push(`<path class="plan-gp-road" d="${f.roads.map((r) => lineD(r as XY[])).join('')}" stroke-width="${roadW(f)}"/>`);
  if (m.plots.length) parts.push(`<path class="plan-gp-plot" d="${groupD(m.plots)}"/>`);
  const live = m.buildings.filter((b) => b.state !== 'concept');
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
  const soldHouses = live.filter((b) => b.state === 'sold' && b.kind === 'house');
  if (soldHouses.length) parts.push(`<path class="plan-gp-b plan-gp-b--sold" d="${groupD(soldHouses.map((b) => b.poly))}"/>`);
  // ТХ без ссылки: проданные — sold-100, до старта продаж и прочие — cedar-100 (30 §30.14.2)
  const thUnits = live.flatMap((b) => b.units);
  const thSold = thUnits.filter((u) => !u.href && u.status === 'sold' && !u.presale);
  const thRest = thUnits.filter((u) => !u.href && !thSold.includes(u));
  if (thSold.length) parts.push(`<path class="plan-gp-u plan-gp-u--sold" d="${groupD(thSold.map((u) => u.poly))}"/>`);
  if (thRest.length) parts.push(`<path class="plan-gp-u" d="${groupD(thRest.map((u) => u.poly))}"/>`);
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
      links.push({
        poly: own ? b.poly : u.poly,
        html:
          `<a class="plan-gp-a" href="${esc(u.href as string)}" aria-label="${esc(own ? `${b.text}: ${u.aria}` : u.aria)}">` +
          `<path class="plan-gp-f" d="${d}"/><path class="plan-gp-u" d="${d}"/>${own ? markers(b) : ''}</a>`,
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

/** Север вверху (стрелка «С») и линейка 50 м: инлайн — в px, файл — в единицах файла */
function northScale(f: GenplanFile, mode: GenplanMode): string {
  const [, , w, h] = f.viewBox;
  const len = scaleLen(f);
  if (mode === 'inline') {
    return mapNorth('plan-gp-ns', w) + mapBar('plan-gp-bar', h, len, `${SCALE_M} м`);
  }
  const ink = color('ink-800');
  const halo = ` stroke="${color('chalk-50')}" stroke-width="${FILE.halo}" stroke-linejoin="round" paint-order="stroke"`; // поверх дорог
  const t = (x: number, y: number, s: string) =>
    `<text x="${n1(x)}" y="${n1(y)}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.cap}" fill="${ink}" text-anchor="middle"${halo}>${s}</text>`;
  const x = w - 60;
  const y = 70;
  const ns = `<path d="M${x} ${y - 44}L${x + 16} ${y + 14}L${x} ${y + 4}L${x - 16} ${y + 14}Z" fill="${ink}"/>` + t(x, y + 56, 'С');
  const bx = 40;
  const by = h - 44;
  const bar =
    `<path d="M${bx} ${by - 16}V${by}H${n1(bx + len)}V${by - 16}" fill="none" stroke="${ink}" stroke-width="${FILE.stroke}"/>` +
    t(bx + len / 2, by - 22, `${SCALE_M} м`);
  return ns + bar;
}

function renderFile(m: GenplanModel, highlight?: string): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const c = color;
  const hl = highlight ? m.buildings.find((b) => b.id === highlight) : undefined;
  if (highlight && !hl) throw new Error(`genplan ${f.zk}: нет корпуса ${highlight}`);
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
  if (hl) parts.push(`<path d="${polyD(hl.poly)}" fill="${c('pine-700')}"${stroke('pine-800')}/>`);
  // разделители секций и домов ТХ (односекционные — без линий)
  const secs = m.buildings.flatMap((b) =>
    b.state === 'concept' || b.id === hl?.id ? [] : [...(b.sections.length > 1 ? b.sections : []), ...b.units.map((u) => u.poly)],
  );
  if (secs.length) parts.push(`<path d="${groupD(secs)}" fill="none"${stroke('ink-800', FILE.thin)}/>`);
  if (hl) parts.push(`<path d="${groupD([...hl.sections, ...hl.units.map((u) => u.poly)])}" fill="none"${stroke('chalk-0', FILE.thin)}/>`);
  if (f.entrances?.length) parts.push(`<path d="${f.entrances.map(([x, y]) => circleD(x, y, 9)).join('')}" fill="${c('ink-800')}"/>`);
  // номера: в превью — у всех корпусов (пин chalk-0 с рамкой, проданный — sold-100), в файле корпуса — только у него
  // (pine-700, номер chalk-0, крупнее); место — та же раскладка markers.ts на одной ступени (единицы файла)
  const pin = (b: GpBuilding, p: Placed, on: boolean) => {
    const [x, y] = [p.at[0] + p.off[0], p.at[1] + p.off[1]];
    const [r, fs] = on ? [FILE.hlPin, FILE.hlFs] : [FILE.pin, FILE.fs];
    const sold = b.state === 'sold';
    const lead = p.lead
      ? `<path d="M${n1(p.at[0])} ${n1(p.at[1])}l${n1(p.lead[0])} ${n1(p.lead[1])}"${stroke('ink-800', FILE.thin)}/>`
      : '';
    return (
      lead +
      `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c(on ? 'pine-700' : sold ? 'sold-100' : 'chalk-0')}"${stroke(on ? 'chalk-0' : 'ink-800')}/>` +
      `<text x="${n1(x)}" y="${n1(y + fs * 0.36)}" font-family="Arial, sans-serif" font-weight="600" font-size="${fs}" fill="${c(on ? 'chalk-0' : sold ? 'stone-700' : 'ink-800')}" text-anchor="middle">${esc(b.short)}</text>`
    );
  };
  const frame: Placed[] = [
    { at: [w - 60, 70], off: [0, 0], w: 60, h: 150 },
    { at: [40 + scaleLen(f) / 2, h - 50], off: [0, 0], w: scaleLen(f) + 20, h: 60 },
  ];
  const targets = hl ? [hl] : live;
  const r = hl ? FILE.hlPin : FILE.pin;
  const boxes = new Map(m.buildings.map((b) => [b.id, boxOf(b.poly)]));
  const placed = layoutMarks(
    targets.map((b) => ({
      w: 2 * r + 4,
      h: 2 * r + 4,
      cands: pinCands(b.poly, r),
      avoid: [...boxes].filter(([k]) => k !== b.id).map(([, v]) => v),
    })),
    [1],
    { x0: 0, y0: 0, x1: w, y1: h },
    frame,
  );
  targets.forEach((b, i) => parts.push(pin(b, placed[i] as Placed, b === hl)));
  parts.push(northScale(f, 'file'));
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
