// Генплан ЖК на сборке (SPEC §7.3 Г `<GenplanSvg>`, 30 §30.14.2, 40 §40.7.4, D29, D65, D77) из src/data/genplan/{zk}.json.
//   inline — `full`, инлайн T10: классы plan-gp-* (CSS — styles/plans/critical/genplan.css), корпус в продаже —
//            <a> на шахматку или #k{n}, ТХ в продаже — <a> на лот; < 600 px — пины, ≥ 600 — подписи «К2 · 12 свободно»;
//            продан — серым со штриховкой, без ссылки; очередь concept — пунктир без ссылок и чисел (D10, D82);
//   file   — /plans/genplan-{zk}.svg (превью) и /plans/genplan-{zk}-k{n}.svg (вкладка «Генплан» лота: корпус залит
//            pine-700, номер chalk-0): только атрибуты, из текста — номера корпусов и «50 м».
// Север вверху, линейка 50 м. Подписи и пины инлайна — в px при ширине 1000 / --gp-s (контейнер .plan-map).
import type { GenplanFile, LotStatus, ProjectId } from '../../types/catalog.ts';
import { byId, buildingView, lotView } from '../catalog/indexes.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { dateText } from '../format.ts';
import { FORMS, plural, pluralForm } from '../plural.ts';
import { circleD, clipConvex, esc, lineD, mapBar, mapNorth, n1, polyD, type XY } from './carto.ts';
import { color, readGenplan } from './files.ts';
import { measure } from './fonts.ts';
import { GENPLAN_IDS } from './genplan-src.ts';

export type GenplanMode = 'inline' | 'file';
/** sale — есть свободные, presale — до старта продаж (счётчиков нет), sold — свободных нет, concept — условно (D10) */
export type GpState = 'sale' | 'presale' | 'sold' | 'concept';

export interface GpUnit {
  lotId: string;
  number: number;
  status: LotStatus;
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
  poly: XY[];
  label: XY;
  sections: XY[][];
  /** подпись ≥ 600 px: «К4 · 12 свободно», «Д3 · продан» */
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
const STATUS_TH: Readonly<Record<LotStatus, string>> = {
  free: 'свободен',
  reserved: 'забронирован',
  sold: 'продан',
  closed: 'не в продаже',
};

/** «Корпус 4» → «К4», «Дом 3» → «Д3», «Блок Т2» → «Т2» */
export const shortName = (name: string, n: number) => (/^Блок/.test(name) ? `Т${n}` : /^Дом/.test(name) ? `Д${n}` : `К${n}`);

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
      poly: g.poly as XY[],
      label: g.label as XY,
      sections: g.sections.map((s) => s.poly as XY[]),
    };
    if (!ph || ph.saleState === 'concept') return { ...base, state: 'concept', text: '', href: null, aria: '', units: [] };
    const v = buildingView(b.id, cat);
    const free = v.counts.free;
    const th = b.kind === 'townhouseBlock';
    const units: GpUnit[] = th
      ? idx.units
          .filter((u) => u.buildingId === b.id)
          .sort((a, z) => a.number - z.number)
          .map((u) => {
            const plot = plotOf.get(u.id);
            if (!plot) throw new Error(`genplan ${zk}: нет участка ${u.id}`);
            const lv = lotView(u, cat);
            const link = lv.hasPage && (u.status === 'free' || u.status === 'reserved');
            return {
              lotId: u.id,
              number: u.number,
              status: u.status,
              poly: clipConvex(plot, g.poly as XY[]), // дом ТХ = участок ∩ блок
              href: link ? lv.url : null,
              aria: `Таунхаус № ${u.number}, ${b.name.toLowerCase()} · ${fmt(u.area)} м² · участок ${fmt(u.kind === 'townhouse' ? u.plotArea / 100 : 0)} сот., ${STATUS_TH[u.status]}`,
            };
          })
      : [];
    // presale: лоты не в продаже до старта (inSale = false) — без счётчиков, корпус ведёт к его планировкам (#k{n})
    const state: GpState = ph.saleState === 'presale' ? 'presale' : free > 0 ? 'sale' : 'sold';
    const floors = plural(b.floors, FORMS.floor);
    const text =
      state === 'presale'
        ? `${short} · ${floors}`
        : state === 'sale'
          ? `${short} · ${free} ${pluralForm(free, th ? FREE_M : FREE_F)}`
          : `${short} · продан`;
    const href = th || state === 'sold' ? null : (v.chess ?? `#k${b.n}`);
    const start = ph.salesStart ? `, старт продаж ${dateText(ph.salesStart)}` : '';
    const aria = th ? '' : `${text}, ${b.name.toLowerCase()}${state === 'presale' ? start : `, ${floors}`}`;
    return { ...base, state, text, href, aria, units };
  });
  const m: GenplanModel = { file, name: project.name, buildings, plots: (file.plots ?? []).map((p) => p.poly as XY[]) };
  models.set(zk, m);
  return m;
}

const fmt = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

// ── Рендер ──

/** Север, линейка, пин и подпись — в px при --gp-s = 1 */
const PIN = { r: 14, fs: 13, base: 4.6 } as const;
/** Файл: пин 22 / кегль 24 (бокс 755 → ≈ 15 / 17 px), пин корпуса файла — 30 / 32; север и линейка — 26 */
const FILE = { pin: 22, fs: 24, hlPin: 30, hlFs: 32, stroke: 2.4, thin: 1.2, cap: 26 } as const;
const ROAD_M = 7;
const SCALE_M = 50;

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

function renderInline(m: GenplanModel): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const id = `gp-${f.zk}`;
  const parts: string[] = [];
  parts.push(`<rect class="plan-gp-bg" width="${w}" height="${h}"/>`);
  if (f.green?.length) parts.push(`<path class="plan-gp-green" d="${groupD(f.green as XY[][])}"/>`);
  if (f.water?.length) parts.push(`<path class="plan-gp-water" d="${groupD(f.water as XY[][])}"/>`);
  if (f.roads.length)
    parts.push(`<path class="plan-gp-road" d="${f.roads.map((r) => lineD(r as XY[])).join('')}" stroke-width="${roadW(f)}"/>`);
  if (m.plots.length) parts.push(`<path class="plan-gp-plot" d="${groupD(m.plots)}"/>`);

  const concept = m.buildings.filter((b) => b.state === 'concept');
  if (concept.length) parts.push(`<path class="plan-gp-b plan-gp-b--concept" d="${groupD(concept.map((b) => b.poly))}"/>`);
  const soldHouses = m.buildings.filter((b) => b.state === 'sold' && b.kind === 'house');
  if (soldHouses.length) parts.push(`<path class="plan-gp-b plan-gp-b--sold" d="${groupD(soldHouses.map((b) => b.poly))}"/>`);
  // ТХ: проданные дома одним путём, в продаже — ссылками на лот
  const thUnits = m.buildings.flatMap((b) => b.units);
  const thSold = thUnits.filter((u) => !u.href);
  if (thSold.length) parts.push(`<path class="plan-gp-u plan-gp-u--sold" d="${groupD(thSold.map((u) => u.poly))}"/>`);
  for (const u of thUnits.filter((x) => x.href))
    parts.push(
      `<a class="plan-gp-a" href="${esc(u.href as string)}" aria-label="${esc(u.aria)}"><path class="plan-gp-u" d="${polyD(u.poly)}"/></a>`,
    );
  // секции корпусов без ссылок — до пинов; у корпуса-ссылки — внутри <a>, над заливкой и под пином
  const secs = m.buildings.flatMap((b) => (b.state === 'concept' || b.href || b.sections.length < 2 ? [] : b.sections));
  if (secs.length) parts.push(`<path class="plan-gp-sec" d="${groupD(secs)}"/>`);
  for (const b of m.buildings.filter((x) => x.href)) {
    const sec = b.sections.length > 1 ? `<path class="plan-gp-sec" d="${groupD(b.sections)}"/>` : '';
    parts.push(
      `<a class="plan-gp-a" href="${esc(b.href as string)}" aria-label="${esc(b.aria)}"><path class="plan-gp-b" d="${polyD(b.poly)}"/>${sec}${marker(b)}</a>`,
    );
  }
  for (const b of m.buildings.filter((x) => x.state !== 'concept' && !x.href)) parts.push(marker(b));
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

/** Пин (< 600 px) и подпись-плашка (≥ 600 px) корпуса в одной масштабируемой группе; ширина плашки — по метрикам
 *  Onest 600 13 px (fonts.ts) с полем 8 */
function marker(b: GpBuilding): string {
  const [x, y] = b.label;
  const st = b.state === 'sold' ? ' plan-gp-k--sold' : '';
  const w = Math.ceil(measure(b.text, PIN.fs, 600).w) + 16;
  return (
    `<g class="plan-gp-k${st}" transform="translate(${x} ${y})"><g class="plan-m">` +
    `<circle r="${PIN.r}"/><text class="plan-gp-pn" y="${PIN.base}">${esc(b.short)}</text>` +
    `<rect class="plan-gp-pill" x="${-w / 2}" y="-11" width="${w}" height="22" rx="11"/>` +
    `<text class="plan-gp-lab" y="${PIN.base}">${esc(b.text)}</text></g></g>`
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
  const HALO = color('chalk-50'); // подложка подписи поверх дорог и линий
  const x = w - 56;
  const y = 64;
  const ns =
    `<path d="M${x} ${y - 34}L${x + 12} ${y + 10}L${x} ${y + 3}L${x - 12} ${y + 10}Z" fill="${ink}"/>` +
    `<text x="${x}" y="${y + 40}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.cap}" fill="${ink}" text-anchor="middle" stroke="${HALO}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">С</text>`;
  const bx = 40;
  const by = h - 40;
  const bar =
    `<path d="M${bx} ${by - 12}V${by}H${n1(bx + len)}V${by - 12}" fill="none" stroke="${ink}" stroke-width="${FILE.stroke}"/>` +
    `<text x="${n1(bx + len / 2)}" y="${by - 18}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.cap}" fill="${ink}" text-anchor="middle" stroke="${HALO}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${SCALE_M} м</text>`;
  return ns + bar;
}

function renderFile(m: GenplanModel, highlight?: string): string {
  const f = m.file;
  const [, , w, h] = f.viewBox;
  const c = color;
  const hl = highlight ? m.buildings.find((b) => b.id === highlight) : undefined;
  if (highlight && !hl) throw new Error(`genplan ${f.zk}: нет корпуса ${highlight}`);
  const parts: string[] = [`<rect width="${w}" height="${h}" fill="${c('chalk-50')}"/>`];
  if (f.green?.length) parts.push(`<path d="${groupD(f.green as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    parts.push(`<path d="${groupD(f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="${FILE.thin}"/>`);
  if (f.roads.length)
    parts.push(
      `<path d="${f.roads.map((r) => lineD(r as XY[])).join('')}" fill="none" stroke="${c('chalk-200')}" stroke-width="${roadW(f)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  if (m.plots.length)
    parts.push(`<path d="${groupD(m.plots)}" fill="${c('chalk-100')}" stroke="${c('chalk-300')}" stroke-width="${FILE.thin}"/>`);
  const stroke = (col: string, sw: number = FILE.stroke) => ` stroke="${c(col)}" stroke-width="${sw}" stroke-linejoin="round"`;
  const concept = m.buildings.filter((b) => b.state === 'concept');
  if (concept.length)
    parts.push(`<path d="${groupD(concept.map((b) => b.poly))}" fill="none"${stroke('stone-600')} stroke-dasharray="8 6"/>`);
  const live = m.buildings.filter((b) => b.state !== 'concept' && b.id !== hl?.id);
  const fill = (b: GpBuilding) => (b.kind === 'townhouseBlock' ? 'cedar-100' : b.state === 'sold' ? 'sold-100' : 'chalk-200');
  for (const tone of ['chalk-200', 'sold-100', 'cedar-100'] as const) {
    const set = live.filter((b) => fill(b) === tone);
    if (set.length) parts.push(`<path d="${groupD(set.map((b) => b.poly))}" fill="${c(tone)}"${stroke('ink-800')}/>`);
  }
  if (hl) parts.push(`<path d="${polyD(hl.poly)}" fill="${c('pine-700')}"${stroke('pine-800')}/>`);
  // разделители секций и домов ТХ (односекционные — без линий)
  const secs = m.buildings.flatMap((b) =>
    b.state === 'concept' || b.id === hl?.id ? [] : [...(b.sections.length > 1 ? b.sections : []), ...b.units.map((u) => u.poly)],
  );
  if (secs.length) parts.push(`<path d="${groupD(secs)}" fill="none"${stroke('ink-800', FILE.thin)}/>`);
  if (hl) parts.push(`<path d="${groupD([...hl.sections, ...hl.units.map((u) => u.poly)])}" fill="none"${stroke('chalk-0', FILE.thin)}/>`);
  if (f.entrances?.length) parts.push(`<path d="${f.entrances.map(([x, y]) => circleD(x, y, 7)).join('')}" fill="${c('ink-800')}"/>`);
  // номера: в превью — у всех корпусов (пин chalk-0 с рамкой, проданный — sold-100), в файле корпуса — только у него
  // (pine-700, номер chalk-0, крупнее)
  const pin = (b: GpBuilding, on: boolean) => {
    const [x, y] = b.label;
    const [r, fs] = on ? [FILE.hlPin, FILE.hlFs] : [FILE.pin, FILE.fs];
    const sold = b.state === 'sold';
    return (
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${c(on ? 'pine-700' : sold ? 'sold-100' : 'chalk-0')}"${stroke(on ? 'chalk-0' : 'ink-800')}/>` +
      `<text x="${x}" y="${n1(y + fs * 0.36)}" font-family="Arial, sans-serif" font-weight="600" font-size="${fs}" fill="${c(on ? 'chalk-0' : sold ? 'stone-700' : 'ink-800')}" text-anchor="middle">${esc(b.short)}</text>`
    );
  };
  if (hl) parts.push(pin(hl, true));
  else for (const b of m.buildings.filter((x) => x.state !== 'concept')) parts.push(pin(b, false));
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
