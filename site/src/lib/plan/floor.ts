// Схема этажа секции и схема блока ТХ на лоте (SPEC §7.3 Г `<FloorScheme>`, 30 §30.14.2, §30.3.3, 40 §40.7.4, D65).
// Не в масштабе: позиции этажа — прямоугольники по порядку шаблона (10 §10.5: ряд T слева направо, ряд B — по
// часовой, сквозные TB — колонны по месту в списке, торцевые TLB/TRB — у торцов; в рядах буквы L / R сильнее
// порядка: угол BL — слева, BR — справа), ширина ∝ площади; ядро chalk-200 с лифтом — в коридоре между рядами;
// статусы — §30.3.3, текущая — заливка pine-700 с контуром 2 и номером chalk-0 (30 §30.3.3, §30.14.2, 20 §20.10.2);
// свободные и бронь — <a> на лот, hover и фокус — pine-50 с контуром 2 (40 §40.7.4); до старта продаж — «не в продаже».
// Блок ТХ («Участок»): дома рядом, участки к фасаду T (глубина ∝ участку), улица — у B. Подпись «Схема, не в
// масштабе» — у страницы. Координаты — px при боксе 328 × 224 (поле 16, снизу 36), подписи 12 px × --plan-k.
import type { LotStatus } from '../../types/catalog.ts';
import { byId, lotView } from '../catalog/indexes.ts';
import { getCatalog, type Catalog, type Unit } from '../catalog/load.ts';
import { esc, lowerFirst, n1, rectD } from './carto.ts';
import { readPlan } from './files.ts';
import { measure } from './fonts.ts';
import { bbox } from './geometry.ts';

/** Поле рисунка, px: бокс 328 × 224 минус поля 16 / 16 / 36 */
export const FLOOR_BOX = { w: 296, h: 164 } as const;
const PAD = 4;
const GAP = 3;
const BAND = 22;
const MIN_CELL = 30;
const CORE_MIN = 40;

export interface FloorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface FloorCell extends FloorRect {
  lotId: string;
  number: number;
  status: LotStatus;
  current: boolean;
  href: string | null;
  aria: string;
  /** вторая строка в широкой ячейке: «2к · 64,2 м²» (комнаты — roomsLegal, D21), «ст · 28 м²», у ТХ — «236 м²» */
  detail: string;
}
export interface FloorModel {
  kind: 'section' | 'block';
  /** часть id в DOM: `tz-k4-s2-5`, `sg-t2` */
  key: string;
  title: string;
  /** контур секции (у блока — нет) */
  outline: FloorRect | null;
  /** ядро и коридор (у блока — улица) */
  core: FloorRect[];
  lift: { x: number; y: number } | null;
  cells: FloorCell[];
  /** участки ТХ (по cells) и признак текущего */
  plots: (FloorRect & { current: boolean })[];
}

const STATUS_F: Readonly<Record<LotStatus, string>> = {
  free: 'свободна',
  reserved: 'забронирована',
  sold: 'продана',
  closed: 'не в продаже',
};
const STATUS_M: Readonly<Record<LotStatus, string>> = {
  free: 'свободен',
  reserved: 'забронирован',
  sold: 'продан',
  closed: 'не в продаже',
};
const fmt = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
/** Комнаты по документам (D21, §6.4): «2к» у евро-3, студия — «ст» */
export const roomsShort = (roomsLegal: number | null) => (roomsLegal === null ? 'ст' : `${roomsLegal}к`);

/**
 * aria-label ссылки начинается с видимого текста (§6.2, 30 §30.14, WCAG 2.5.3; ревью plans r2 P1-4): ≥ 480 px в широкой
 * ячейке видна вторая строка — она идёт в имя целиком: «114 · 1к · 47,9 м² — 1-комн. (евро-2), свободна»; узкая —
 * «118 — 3-комн., 72,1 м², свободна»; ТХ — «3 · 236 м² — таунхаус, участок 3,08 сот., свободен». Свободная и бронь до
 * старта продаж (presale, concept: страницы нет) — «не в продаже», как на шахматке (30 §30.3.3; ревью plans r1 P2-9)
 */
function cellOf(u: Unit, r: FloorRect, highlight: string | undefined, cat: Catalog): FloorCell {
  const v = lotView(u, cat);
  const current = u.id === highlight;
  const status: LotStatus = (u.status === 'free' || u.status === 'reserved') && !v.hasPage ? 'closed' : u.status;
  const link = !current && v.hasPage && (status === 'free' || status === 'reserved');
  const detail = u.kind === 'townhouse' ? `${fmt(u.area)} м²` : `${roomsShort(u.roomsLegal)} · ${fmt(u.area)} м²`;
  const title = lowerFirst(v.titleShort);
  const [kind] = title.split(' · ');
  const aria =
    u.kind === 'townhouse'
      ? `${u.number} · ${detail} — таунхаус, участок ${fmt(u.plotArea / 100)} сот., ${STATUS_M[status]}`
      : detailFits(r, detail)
        ? `${u.number} · ${detail} — ${kind}, ${STATUS_F[status]}`
        : `${u.number} — ${title.replace(' · ', ', ')}, ${STATUS_F[status]}`;
  return { ...r, lotId: u.id, number: u.number, status, current, href: link ? v.url : null, aria, detail };
}

interface Pos {
  u: Unit;
  t: boolean;
  b: boolean;
  l: boolean;
  r: boolean;
}

/**
 * Ячейки без ссылки (кроме текущей) — в имени схемы: ссылки озвучены своими aria-label, а проданные и закрытые — только
 * крестом и пунктиром (30 §30.3.3 «кв. N, продана»; ревью plans r2 design P2-7). «; продано: кв. 116, 120; не в
 * продаже: кв. 121» — без новых узлов (бюджет ≈ 50)
 */
function silent(cells: readonly FloorCell[], name: (n: number) => string): string {
  const of = (st: LotStatus) =>
    cells
      .filter((c) => !c.current && !c.href && c.status === st)
      .map((c) => c.number)
      .sort((a, z) => a - z);
  const parts = (
    [
      ['продано', of('sold')],
      ['не в продаже', of('closed')],
    ] as const
  ).flatMap(([t, ns]) => (ns.length ? [`${t}: ${ns.map(name).join(', ')}`] : []));
  return parts.length ? `; ${parts.join('; ')}` : '';
}

/** Схема этажа секции: позиции из лотов (sectionId, floor) по pos */
export function floorModel(sectionId: string, floor: number, highlight?: string, cat: Catalog = getCatalog()): FloorModel {
  const section = cat.sections.find((s) => s.id === sectionId);
  if (!section) throw new Error(`floor: нет секции ${sectionId}`);
  const units = byId(cat)
    .units.filter((u) => u.kind === 'apartment' && u.sectionId === sectionId && u.floor === floor)
    .sort((a, z) => (a.kind === 'apartment' && z.kind === 'apartment' ? a.pos - z.pos : 0));
  if (!units.length) throw new Error(`floor: нет квартир на ${floor}-м этаже секции ${sectionId}`);
  const pos: Pos[] = units.map((u) => ({ u, t: u.at.includes('T'), b: u.at.includes('B'), l: u.at.includes('L'), r: u.at.includes('R') }));

  // колонны во всю глубину: торцевые с L — слева, с R — справа; сквозные TB — по месту в списке
  const firstRow = pos.findIndex((p) => !(p.t && p.b));
  const full = pos.filter((p) => p.t && p.b);
  const left = [...full.filter((p) => p.l), ...full.filter((p) => !p.l && !p.r && (firstRow < 0 || pos.indexOf(p) < firstRow))];
  const right = [...full.filter((p) => !p.l && !p.r && firstRow >= 0 && pos.indexOf(p) > firstRow), ...full.filter((p) => p.r && !p.l)];
  // в ряду буквы L / R сильнее порядка шаблона: L — слева, R — справа (вариант А data для L06TR → L06BL, 10 §10.5)
  const ends = (row: Pos[]) => [...row.filter((p) => p.l), ...row.filter((p) => !p.l && !p.r), ...row.filter((p) => p.r && !p.l)];
  const top = ends(pos.filter((p) => p.t && !p.b));
  const bottom = ends(pos.filter((p) => !p.t).reverse()); // ряд B в шаблоне — по часовой, справа налево

  const inner = { x: PAD + 2, y: PAD + 2, w: FLOOR_BOX.w - 2 * (PAD + 2), h: FLOOR_BOX.h - 2 * (PAD + 2) };
  const rowH = (inner.h - BAND - 2 * GAP) / 2;
  const area = (p: Pos) => p.u.area;
  const colW = [...left, ...right].map((p) => area(p) / 2);
  const sumT = top.reduce((s, p) => s + area(p), 0);
  const sumB = bottom.reduce((s, p) => s + area(p), 0);
  const cols = left.length + right.length + 1;
  const free = inner.w - GAP * (cols - 1);
  // ширины колонн и середины ∝ площади, середина — не уже ядра; колонна — не уже MIN_CELL
  let k = free / (colW.reduce((s, v) => s + v, 0) + Math.max(sumT, sumB, 1));
  let mid = Math.max(CORE_MIN, Math.max(sumT, sumB) * k);
  const widths = colW.map((v) => Math.max(MIN_CELL, v * k));
  const rest = free - mid;
  const wsum = widths.reduce((s, v) => s + v, 0);
  if (wsum > rest || Math.abs(wsum - rest) > 0.5) {
    // перераспределить остаток между колоннами пропорционально
    k = rest / (wsum || 1);
    for (let i = 0; i < widths.length; i++) widths[i] = Math.max(MIN_CELL, (widths[i] as number) * k);
    mid = free - widths.reduce((s, v) => s + v, 0);
  }

  const cells: FloorCell[] = [];
  let x = inner.x;
  left.forEach((p, i) => {
    const w = widths[i] as number;
    cells.push(cellOf(p.u, { x, y: inner.y, w, h: inner.h }, highlight, cat));
    x += w + GAP;
  });
  const midX = x;
  const row = (list: Pos[], y: number) => {
    const sum = list.reduce((s, p) => s + area(p), 0);
    const avail = mid - GAP * (list.length - 1);
    let cx = midX;
    for (const p of list) {
      const w = (avail * area(p)) / sum;
      cells.push(cellOf(p.u, { x: cx, y, w, h: rowH }, highlight, cat));
      cx += w + GAP;
    }
  };
  if (top.length) row(top, inner.y);
  if (bottom.length) row(bottom, inner.y + rowH + BAND + 2 * GAP);
  x = midX + mid + GAP;
  right.forEach((p, i) => {
    const w = widths[left.length + i] as number;
    cells.push(cellOf(p.u, { x, y: inner.y, w, h: inner.h }, highlight, cat));
    x += w + GAP;
  });

  // ядро: коридор между рядами середины; пустой ряд — холл
  const bandY = inner.y + rowH + GAP;
  const y0 = top.length ? bandY : inner.y;
  const y1 = bottom.length ? bandY + BAND : inner.y + inner.h;
  const core: FloorRect[] = [{ x: midX, y: y0, w: mid, h: y1 - y0 }];
  const building = cat.buildings.find((b) => b.id === section.buildingId);
  // текущая — в имени схемы: aria-current у группы без роли AT не озвучивает (ревью plans r1 P2-4)
  const cur = units.find((u) => u.id === highlight);
  return {
    kind: 'section',
    key: `${sectionId}-${floor}`,
    title:
      `Схема ${floor}-го этажа, секция ${section.n}${building ? `, ${lowerFirst(building.name)}` : ''}` +
      (cur ? `, отмечена кв. ${cur.number}` : '') +
      silent(cells, (n) => `кв. ${n}`),
    outline: { x: PAD, y: PAD, w: FLOOR_BOX.w - 2 * PAD, h: FLOOR_BOX.h - 2 * PAD },
    core,
    lift: { x: midX + mid / 2, y: (y0 + y1) / 2 },
    cells,
    plots: [],
  };
}

/** Схема блока ТХ: дома по номерам, участки к фасаду T; ширина ∝ участку, глубина участка ∝ его глубине */
export function blockModel(buildingId: string, highlight?: string, cat: Catalog = getCatalog()): FloorModel {
  const b = cat.buildings.find((x) => x.id === buildingId);
  if (!b || b.kind !== 'townhouseBlock' || !b.units) throw new Error(`floor: ${buildingId} — не блок ТХ`);
  const units = byId(cat)
    .units.filter((u) => u.buildingId === b.id)
    .sort((a, z) => a.number - z.number);
  const SIDE = 7; // боковой сад торцевых, м (как genplan-src)
  const sizes = b.units.map((id) => {
    const f = readPlan(id);
    if (!f) throw new Error(`floor: нет геометрии ${id}`);
    const r = bbox(f.levels[0]!.outline);
    return (r.x1 - r.x0) / 1000;
  });
  const plotW = sizes.map((w, i) => w + (i === 0 ? SIDE : 0) + (i === sizes.length - 1 ? SIDE : 0));
  const depth = units.map((u, i) => (u.kind === 'townhouse' ? u.plotArea : 0) / (plotW[i] as number));
  const dMax = Math.max(...depth);
  const inner = { x: PAD + 2, y: PAD + 2, w: FLOOR_BOX.w - 2 * (PAD + 2), h: FLOOR_BOX.h - 2 * (PAD + 2) };
  const street = 18;
  const houseH = 46;
  const houseY = inner.y + inner.h - street - GAP - houseH;
  const plotTop = inner.y;
  const k = (inner.w - GAP * (units.length - 1)) / plotW.reduce((s, v) => s + v, 0);
  const cells: FloorCell[] = [];
  const plots: FloorModel['plots'] = [];
  let x = inner.x;
  units.forEach((u, i) => {
    const pw = (plotW[i] as number) * k;
    const hw = (sizes[i] as number) * k;
    const hx = x + (i === 0 ? SIDE * k : 0);
    const ph = ((houseY - plotTop) * (depth[i] as number)) / dMax;
    const cell = cellOf(u, { x: hx, y: houseY, w: hw, h: houseH }, highlight, cat);
    cells.push(cell);
    plots.push({ x, y: houseY - ph, w: pw, h: ph + houseH, current: cell.current });
    x += pw + GAP;
  });
  const short = b.name.replace(/^Блок\s*/, '');
  const cur = units.find((u) => u.id === highlight);
  return {
    kind: 'block',
    key: b.id,
    title:
      `Схема блока ${short}: участки таунхаусов${cur ? `, отмечен таунхаус ${short}-${cur.number}` : ''}` +
      silent(cells, (n) => `${short}-${n}`),
    outline: null,
    core: [{ x: inner.x, y: inner.y + inner.h - street, w: inner.w, h: street }],
    lift: null,
    cells,
    plots,
  };
}

/** Модель по аргументам <FloorScheme>: секция (`tz-k4-s2`) или блок ТХ (`sg-t2`, floor игнорируется) */
export function schemeModel(section: string, floor: number, highlight?: string, cat: Catalog = getCatalog()): FloorModel {
  const block = cat.buildings.find((b) => b.id === section && b.kind === 'townhouseBlock');
  return block ? blockModel(section, highlight, cat) : floorModel(section, floor, highlight, cat);
}

// ── Рендер (инлайн, классы plan-fl-*; CSS — styles/plans/critical/plan.css) ──

/** --plan-k схемы, при котором видна вторая строка (≥ 480 px; plan.css): по нему — влезает ли она в ячейку */
const DETAIL_K = 0.62;
const DETAIL_FS = 12;
/** Вторая строка влезает (метрики Onest 500 — шире 400 на экране): ширина строки при DETAIL_K + поле 3 с каждой стороны, высота ячейки — под три строки */
const detailFits = (c: FloorRect, text: string) => measure(text, DETAIL_FS, 500).w * DETAIL_K + 6 <= c.w && c.h >= 40;
/** Замок 12 px (дужка + корпус 10 × 6,5) и крест 12 px с центром в (x, y) */
const lockD = (x: number, y: number) => `M${n1(x - 5)} ${n1(y - 0.5)}h10v6.5h-10zM${n1(x - 3)} ${n1(y - 0.5)}v-2.5a3 3 0 0 1 6 0v2.5`;
const crossD = (x: number, y: number) => `M${n1(x - 6)} ${n1(y - 6)}l12 12M${n1(x + 6)} ${n1(y - 6)}l-12 12`;
/** Порядок обхода (Tab) — по месту: ряд сверху вниз, в ряду слева направо (ревью plans r1 P2-7) */
const reading = (a: FloorRect, b: FloorRect) => a.y - b.y || a.x - b.x;

export function renderFloor(m: FloorModel): string {
  const id = `fl-${m.key}`;
  const p: string[] = [];
  if (m.cells.some((c) => c.status === 'reserved' && !c.current))
    p.push(
      `<defs><pattern id="${id}-h" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">` +
        `<path class="plan-fl-hl" d="M0 0V6"/></pattern></defs>`,
    );
  if (m.outline) p.push(`<rect class="plan-fl-sec" x="${m.outline.x}" y="${m.outline.y}" width="${m.outline.w}" height="${m.outline.h}"/>`);
  const plots = m.plots.filter((r) => !r.current);
  if (plots.length) p.push(`<path class="plan-fl-plot" d="${plots.map((r) => rectD(r.x, r.y, r.w, r.h)).join('')}"/>`);
  const cur = m.plots.find((r) => r.current);
  if (cur) p.push(`<path class="plan-fl-plot plan-fl-plot--cur" d="${rectD(cur.x, cur.y, cur.w, cur.h)}"/>`);
  p.push(`<path class="plan-fl-core" d="${m.core.map((r) => rectD(r.x, r.y, r.w, r.h)).join('')}"/>`);
  if (m.lift) {
    const { x, y } = m.lift;
    // лифт 16: кабина и стрелки вверх-вниз
    p.push(
      `<path class="plan-fl-lift" d="M${n1(x - 7)} ${n1(y - 8)}h14v16h-14zM${n1(x - 3)} ${n1(y - 1.5)}l3 -3.5l3 3.5M${n1(x - 3)} ${n1(y + 1.5)}l3 3.5l3 -3.5"/>`,
    );
  }
  // ячейка: прямоугольник по статусу (30 §30.3.3), бронь — штриховка и замок, продана — крест; номер — у текущей,
  // свободных и брони; в широкой ячейке ≥ 480 px — вторая строка «2к · 64,2 м²». Текст и значки — группа в px с
  // центром в центре ячейки, масштаб --plan-k (plan.css). У ссылки под ячейкой — кольцо фокуса (plan-fl-f): та же
  // рамка, штрих 7 px снаружи виден на 3 px (§6.2; WebKit не рисует outline у <a> в SVG)
  for (const c of [...m.cells].sort(reading)) {
    const [x, y, w, h] = [n1(c.x), n1(c.y), n1(c.w), n1(c.h)];
    const lock = c.status === 'reserved' && !c.current;
    const rect = `x="${x}" y="${y}" width="${w}" height="${h}" rx="2"`;
    const parts = c.href ? [`<rect class="plan-fl-f" ${rect}/>`] : [];
    parts.push(`<rect class="plan-fl-c plan-fl-c--${c.current ? 'cur' : c.status}" ${rect}/>`);
    if (lock) parts.push(`<rect class="plan-fl-hr" ${rect} fill="url(#${id}-h)"/>`);
    const at = `translate(${n1(c.x + c.w / 2)} ${n1(c.y + c.h / 2)})`;
    if (c.current || c.status === 'free' || lock) {
      const detail = detailFits(c, c.detail) ? c.detail : '';
      // номер (прописные 8,6) и замок 12 — по центру; вторая строка — ниже, группа ≥ 480 px поднята на её половину.
      // Пробел после номера при второй строке: видимый текст ссылки — «114 1к · 47,9 м²», а не «1141к…» (axe
      // label-content-name-mismatch, WCAG 2.5.3; ревью plans r1 P1-1); на рисунок концевой пробел не влияет
      const t = [`<text class="plan-fl-n" y="${lock ? -3.5 : 4.3}">${c.number}${detail ? ' ' : ''}</text>`];
      // бронь с второй строкой (≥ 480 px, k 0,62 и 0,55): подложка 3 px × k не закрывает штриховку между знаками —
      // плашка status-warn-bg под номером, замком и строкой (ревью plans r3 P2-9); поле 4, высота — от верха прописных
      // номера до нижних выносных строки
      if (lock && detail) {
        const pw = Math.ceil(Math.max(measure(String(c.number), 12, 600).w, measure(detail, DETAIL_FS, 500).w) + 8);
        t.unshift(`<rect class="plan-fl-tb" x="${n1(-pw / 2)}" y="-16" width="${pw}" height="47" rx="3"/>`);
      }
      if (lock) t.push(`<path class="plan-fl-lock" d="${lockD(0, 7)}"/>`);
      if (detail) t.push(`<text class="plan-fl-d" y="${lock ? 26 : 19}">${esc(detail)}</text>`);
      const cls = `plan-fl-t${detail ? ' plan-fl-t--d' : ''}${lock ? ' plan-fl-t--r' : ''}`;
      parts.push(`<g transform="${at}"><g class="${cls}">${t.join('')}</g></g>`);
    }
    if (c.status === 'sold' && !c.current) parts.push(`<g transform="${at}"><path class="plan-fl-x" d="${crossD(0, 0)}"/></g>`);
    const body = parts.join('');
    p.push(
      c.current
        ? `<g class="plan-fl-cur" aria-current="true">${body}</g>`
        : c.href
          ? `<a class="plan-fl-a" href="${esc(c.href)}" aria-label="${esc(c.aria)}">${body}</a>`
          : body,
    );
  }
  const role = m.cells.some((c) => c.href) ? 'group' : 'img';
  return (
    `<div class="plan-floor"><svg class="plan-fl" viewBox="0 0 ${FLOOR_BOX.w} ${FLOOR_BOX.h}" role="${role}" aria-labelledby="${id}-t" focusable="false">` +
    `<title id="${id}-t">${esc(m.title)}</title>${p.join('')}</svg></div>`
  );
}

const memo = new Map<string, string>();
/** Инлайн-схема этажа или блока для <FloorScheme> */
export function floorSvg(section: string, floor: number, highlight?: string): string {
  const key = `${section}|${floor}|${highlight ?? ''}`;
  let s = memo.get(key);
  if (!s) memo.set(key, (s = renderFloor(schemeModel(section, floor, highlight))));
  return s;
}
