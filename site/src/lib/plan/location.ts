// Схема локации на сборке (SPEC §7.3 Г `<LocationScheme>`, 30 §30.14.3, D64, D77) из src/data/location/{id}.json.
//   inline — `full` на T12: классы plan-loc-* (CSS — styles/plans/critical/location.css); < 600 px — только пины,
//            ≥ 600 — подписи POI, ЖК и шоссе; ЖК — пин --zhk-tint с рамкой --zhk-fg; POI — круг chalk-0 с иконкой
//            группы «Место»; role="img" + <title>, HTML-список рядом — у страницы;
//   file   — /plans/lokaciya-{zk|portfolio}.svg для <img>: только атрибуты; из текста — номера пинов ЖК портфеля
//            (порядок — locationPins) и масштаб; иконки POI — путями.
// МКАД — дуга 2 ink-800, шоссе 1,5 ink-800, ж/д — пунктир 1,5 stone-600, вода sky-100, лес moss-100.
import type { LocationFile, Poi, ProjectId } from '../../types/catalog.ts';
import { getCatalog, type Catalog } from '../catalog/load.ts';
import { clipLine, esc, iconD, lineD, mapBar, mapNorth, n1, polyD, type XY } from './carto.ts';
import { DATA_DIR, color, readLocation } from './files.ts';
import { measure } from './fonts.ts';
import { LOCATION_EXT, LOCATION_IDS, LOCATION_KM, type LocationId } from './location-src.ts';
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
    for (const poi of project?.poi ?? []) out.push({ id: poi.id, n: null, kind: poi.kind, name: poi.name, xy: poi.xy as XY, zhk: null });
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

/** Пины и подписи инлайна — px при --map-s = 1; файла — единицы 1000 × 750 */
const PIN = { zhk: 14, poi: 12, icon: 16, fs: 13 } as const;
const FILE = { zhk: 24, poi: 22, icon: 26, fs: 26, line: 3, mkad: 4, rail: 3 } as const;

/** Линейка: портфель — 10 км (5 км при ширине 120 км — 42 единицы, не читается), район — 1 км */
const scaleOf = (id: LocationId) => (id === 'portfolio' ? { km: 10, label: '10 км' } : { km: 1, label: '1 км' });
const kmUnits = (id: LocationId, km: number) => (km * 1000) / (LOCATION_KM[id] ?? 8);

const memo = new Map<string, string>();
export function locationSvg(id: LocationId, o: { mode: LocationMode }, cat: Catalog = getCatalog()): string {
  const key = `${id}|${o.mode}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = o.mode === 'inline' ? renderInline(id, cat) : renderFile(id, cat);
  memo.set(key, out);
  return out;
}

const groupD = (polys: readonly (readonly XY[])[]) => polys.map((p) => polyD(p)).join('');
/** Иконка 24 → size с центром в 0 0 */
const iconAt = (name: string, size: number) =>
  `<path transform="translate(${-size / 2} ${-size / 2}) scale(${n1(size / 24)})" d="${iconD(name)}"/>`;

function renderInline(id: LocationId, cat: Catalog): string {
  const f = need(id);
  const pins = locationPins(id, cat);
  const sid = `loc-${id}`;
  // фон — на всю ширину данных (за viewBox видно в боксе шире 4:3, location.css)
  const X = LOCATION_EXT;
  const p: string[] = [`<rect class="plan-loc-bg" x="${X.x0}" y="${X.y0}" width="${X.x1 - X.x0}" height="${X.y1 - X.y0}"/>`];
  if (f.forest?.length) p.push(`<path class="plan-loc-forest" d="${groupD(f.forest as XY[][])}"/>`);
  if (f.water?.length) p.push(`<path class="plan-loc-water" d="${groupD(f.water as XY[][])}"/>`);
  if (f.rail?.length) p.push(`<path class="plan-loc-rail" d="${f.rail.map((r) => lineD(r as XY[])).join('')}"/>`);
  if (f.highways.length) p.push(`<path class="plan-loc-road" d="${f.highways.map((h) => lineD(h.path as XY[])).join('')}"/>`);
  if (f.mkad.length) p.push(`<path class="plan-loc-mkad" d="${polyD(f.mkad as XY[])}"/>`);
  // подписи POI, затем шоссе — в обход них (≥ 600 px)
  const { spots, taken } = placeLabels(pins);
  const names = f.highways.map((h) => {
    const [x, y] = roadLabelAt(h.path as XY[], h.name, taken);
    return `<g transform="translate(${x} ${y})"><g class="plan-m"><text y="-9">${esc(h.name)}</text></g></g>`;
  });
  p.push(`<g class="plan-loc-names">${names.join('')}</g>`);
  pins.forEach((pin, i) => {
    const [x, y] = pin.xy;
    const l = spots[i] as LabelSpot;
    const lab = `<text class="plan-loc-lab${l.cls}" x="${l.x}" y="${l.y}">${esc(pin.name)}</text>`;
    if (pin.kind === 'zhk')
      p.push(
        `<g class="plan-loc-zhk" transform="translate(${x} ${y})"><g class="plan-m"><circle r="${PIN.zhk}"/><circle class="plan-loc-dot" r="4"/>${lab}</g></g>`,
      );
    else
      p.push(
        `<g class="plan-loc-poi" transform="translate(${x} ${y})"><g class="plan-m"><circle r="${PIN.poi}"/>${iconAt(pin.kind === 'office' ? 'map-pin' : POI_ICON[pin.kind], PIN.icon)}${lab}</g></g>`,
      );
  });
  const sc = scaleOf(id);
  const len = n1(kmUnits(id, sc.km));
  p.push(mapBar('plan-loc-bar', 750, len, sc.label), mapNorth('plan-loc-ns', 1000));
  return (
    `<div class="plan-map plan-map--loc${id === 'portfolio' ? '' : ` zhk--${id}`}"><svg class="plan-loc" viewBox="0 0 1000 750" role="img" aria-labelledby="${sid}-t" focusable="false">` +
    `<title id="${sid}-t">${esc(titleOf(id, cat))}</title>${p.join('')}</svg></div>`
  );
}

interface LabelSpot {
  x: number;
  y: number;
  cls: string;
}
/** Масштаб, при котором подписи впервые видны (контейнер 600 px, --map-s 1,43): самый тесный случай */
const LABEL_S = 1.43;
/**
 * Подписи POI (≥ 600 px): справа → слева → снизу → сверху от пина — первая, что не задевает пины, прежние подписи и
 * край кадра; ширина — по метрикам Onest 500 13 px. Смещения — в px группы .plan-m (масштаб --map-s).
 */
function placeLabels(pins: readonly LocationPin[]): { spots: LabelSpot[]; taken: Box4[] } {
  type B = Box4;
  const k = LABEL_S;
  const radius = (p: LocationPin) => (p.kind === 'zhk' ? PIN.zhk : PIN.poi);
  const taken: B[] = pins.map((p) => {
    const r = radius(p) * k;
    return [p.xy[0] - r, p.xy[1] - r, p.xy[0] + r, p.xy[1] + r];
  });
  const spots = pins.map((p, i) => {
    const r = radius(p);
    const w = measure(p.name, PIN.fs, p.kind === 'zhk' ? 600 : 500).w;
    const opts: (LabelSpot & { box: B })[] = [
      { x: r + 6, y: 4.6, cls: '', box: [r + 6, -8, r + 6 + w, 8] },
      { x: -r - 6, y: 4.6, cls: ' plan-loc-lab--e', box: [-r - 6 - w, -8, -r - 6, 8] },
      { x: 0, y: r + 16, cls: ' plan-loc-lab--m', box: [-w / 2, r + 4, w / 2, r + 20] },
      { x: 0, y: -r - 7, cls: ' plan-loc-lab--m', box: [-w / 2, -r - 20, w / 2, -r - 4] },
    ].map((o) => ({ ...o, box: [p.xy[0] + o.box[0] * k, p.xy[1] + o.box[1] * k, p.xy[0] + o.box[2] * k, p.xy[1] + o.box[3] * k] as B }));
    const ok = (b: B) => b[0] >= 0 && b[2] <= 1000 && b[1] >= 0 && b[3] <= 750 && taken.every((t, j) => j === i || !hit(b, t));
    const pick = opts.find((o) => ok(o.box)) ?? (opts[0] as LabelSpot & { box: B });
    taken.push(pick.box);
    return { x: pick.x, y: pick.y, cls: pick.cls };
  });
  return { spots, taken };
}
type Box4 = [number, number, number, number];
const hit = (a: Box4, b: Box4) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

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
/** Подпись шоссе над линией: первая доля пути, где строка не задевает пины и подписи POI */
function roadLabelAt(path: readonly XY[], name: string, taken: Box4[]): XY {
  const k = LABEL_S;
  const w = measure(name, PIN.fs, 500).w;
  for (const f of [0.12, 0.3, 0.5, 0.7, 0.88]) {
    const [x, y] = pointOn(path, f);
    const box: Box4 = [x - (w / 2) * k, y - 22 * k, x + (w / 2) * k, y - 4 * k];
    if (box[0] >= 0 && box[2] <= 1000 && box[1] >= 0 && !taken.some((t) => hit(box, t))) {
      taken.push(box);
      return [x, y];
    }
  }
  return pointOn(path, 0.12);
}

function renderFile(id: LocationId, cat: Catalog): string {
  const f = need(id);
  const pins = locationPins(id, cat);
  const c = color;
  const ink = c('ink-800');
  const HALO = c('chalk-50'); // подложка подписи поверх дорог и ж/д
  const p: string[] = [`<rect width="1000" height="750" fill="${c('chalk-50')}"/>`];
  if (f.forest?.length) p.push(`<path d="${groupD(f.forest as XY[][])}" fill="${c('moss-100')}"/>`);
  if (f.water?.length)
    p.push(`<path d="${groupD(f.water as XY[][])}" fill="${c('sky-100')}" stroke="${c('water-300')}" stroke-width="1.5"/>`);
  if (f.rail?.length)
    p.push(
      `<path d="${f.rail.map((r) => lineD(r as XY[])).join('')}" fill="none" stroke="${c('stone-600')}" stroke-width="${FILE.rail}" stroke-dasharray="10 7"/>`,
    );
  if (f.highways.length)
    p.push(
      `<path d="${f.highways.map((h) => lineD(h.path as XY[])).join('')}" fill="none" stroke="${ink}" stroke-width="${FILE.line}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  if (f.mkad.length) p.push(`<path d="${polyD(f.mkad as XY[])}" fill="none" stroke="${ink}" stroke-width="${FILE.mkad}"/>`);
  for (const pin of pins) {
    const [x, y] = pin.xy;
    if (pin.kind === 'zhk' && pin.zhk) {
      const [tint, fg] = zhkColors(pin.zhk);
      p.push(`<circle cx="${x}" cy="${y}" r="${FILE.zhk}" fill="${tint}" stroke="${fg}" stroke-width="4"/>`);
      p.push(
        pin.n
          ? `<text x="${x}" y="${y + 9}" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.fs}" fill="${fg}" text-anchor="middle">${pin.n}</text>`
          : `<circle cx="${x}" cy="${y}" r="7" fill="${fg}"/>`,
      );
    } else {
      const icon = pin.kind === 'office' ? 'map-pin' : POI_ICON[pin.kind as Poi['kind']];
      const office = pin.kind === 'office';
      p.push(`<circle cx="${x}" cy="${y}" r="${FILE.poi}" fill="${c(office ? 'ink-800' : 'chalk-0')}" stroke="${ink}" stroke-width="2"/>`);
      p.push(
        `<path transform="translate(${n1(x - FILE.icon / 2)} ${n1(y - FILE.icon / 2)}) scale(${n1(FILE.icon / 24)})" d="${iconD(icon)}" fill="none" stroke="${c(office ? 'chalk-0' : 'ink-800')}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    }
  }
  const sc = scaleOf(id);
  const len = n1(kmUnits(id, sc.km));
  p.push(
    `<path d="M40 698V710H${n1(40 + len)}V698" fill="none" stroke="${ink}" stroke-width="3"/>` +
      `<text x="${n1(40 + len / 2)}" y="690" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.fs}" fill="${ink}" text-anchor="middle" stroke="${HALO}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${sc.label}</text>`,
  );
  p.push(
    `<path d="M950 30L962 74L950 67L938 74Z" fill="${ink}"/>` +
      `<text x="950" y="104" font-family="Arial, sans-serif" font-weight="600" font-size="${FILE.fs}" fill="${ink}" text-anchor="middle" stroke="${HALO}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">С</text>`,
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
  const near = pins.filter((p) => p.kind !== 'zhk').map((p) => p.name.toLowerCase());
  return `${titleOf(id, cat)}: ${f.highways.map((h) => h.name).join(', ')}; рядом — ${near.join(', ')}`;
}
