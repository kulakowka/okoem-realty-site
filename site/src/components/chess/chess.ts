// Модель шахматки T09 `/zhk/{zhk}/shahmatka/` и T09k `…/k{n}/` (20 §20.11, 30 §30.14.4, D43, D44, D91, 50 §50.13):
// таблица на секцию — этажи сверху вниз, колонки — стояки `pos`; этаж с меньшим числом квартир (первый, верхний) — ширина
// ячеек по площади (colspan), двухуровневые — rowspan. Всё — из проекций data (lotView, buildingView, zhkView).
import { buildingLine, buildingsOf, buildingView, lotsOf, lotView, zhkView } from '../../lib/catalog/indexes.ts';
import { getCatalog, type Catalog } from '../../lib/catalog/load.ts';
import { dateText, formatNumber, mln, rub } from '../../lib/format.ts';
import { viewLine } from '../ui/horizon.ts';
import type { BuildingView, LotStatus, LotView, ProjectId, ZhkView } from '../../types/catalog.ts';
import type { Para } from '../lot/plans.ts';
import { cellText, cellType, cellVh, typeLong, type CellData, type CellStatus } from './cell.ts';

const NBSP = '\u00A0';
/** Площадь как везде (lib/format area): одна цифра, «,0» не пишем — «64», «64,2» */
const dec1 = (n: number) => formatNumber(Math.round(n * 10) / 10);
/** Цена в ячейке — млн до 0,1 вверх (как mln) с «,0»: колонки ровные — «25,0» рядом с «25,4» */
export const cellMln = (n: number) => formatNumber(Math.ceil(Math.round(n) / 1e5) / 10, { decimals: 1 });

export interface ChessCell {
  status: LotStatus;
  lotId: string;
  colspan: number;
  rowspan: number;
  /** Свободна или бронь: ссылка на лот и данные превью */
  link: { href: string; data: CellData; text: string; vh: string } | null;
  /** Продана, не в продаже: `.vh` «кв. 148, продана» */
  vh: string;
}
export interface ChessRow {
  floor: number;
  cells: ChessCell[];
}
export interface ChessSection {
  id: string;
  n: number;
  /** «Корпус 4, секция 1 · 23 из 49 в продаже» */
  caption: string;
  /** Колонок-стояков: максимум квартир на этаже */
  cols: number;
  rows: ChessRow[];
}
/** Чип корпуса: «К1 · 31» со ссылкой, «К3 · продано» — без (D44) */
export interface HouseChip {
  n: number;
  label: string;
  href: string | null;
  current: boolean;
}
/** Строка #spisok: ссылка «Кв. 118» + «2-комн. · 64,2 м² · эт. 7» своей колонкой + цена «18,4 млн ₽» колонкой справа */
export interface ListRow {
  href: string;
  label: string;
  text: string;
  price: string;
}
export interface ChessModel {
  zhk: ZhkView;
  building: BuildingView;
  /** Очередь корпуса — data-queue цен, Dz */
  queue: string;
  houses: HouseChip[];
  sections: ChessSection[];
  list: ListRow[];
  about: Para[];
  /** Лот SSR-содержимого #cell-preview: первая свободная (или бронь) квартира; нет ссылок — превью нет */
  preview: LotView | null;
  /** Ячеек в таблицах (спайк c: ТЗ К4 — 146) */
  cells: number;
}

const STATUS_VH: Readonly<Record<'sold' | 'closed', string>> = { sold: 'продана', closed: 'не в продаже' };

/**
 * Ширины ячеек этажа: n колонок между k квартирами по весам (площадь), каждой ≥ 1 — наибольший остаток.
 * k = n — по одной; k > n — ошибка данных.
 */
export function spans(weights: readonly number[], n: number): number[] {
  const k = weights.length;
  if (k > n) throw new Error(`chess: ${k} квартир на этаже при ${n} стояках`);
  if (k === n) return weights.map(() => 1);
  const free = n - k; // сверх обязательной единицы
  const sum = weights.reduce((s, w) => s + w, 0) || 1;
  const raw = weights.map((w) => (free * w) / sum);
  const out = raw.map((r) => 1 + Math.floor(r));
  let left = n - out.reduce((s, x) => s + x, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] = (out[i] ?? 1) + 1;
    left--;
  }
  return out;
}

/** Данные ссылки ячейки из проекции лота */
export function cellData(v: LotView): CellData {
  const line = viewLine(v.view);
  return [
    v.number,
    v.floor,
    cellType(v.roomsLegal),
    dec1(v.area),
    cellMln(v.price),
    rub(v.price),
    `${v.zhk.id}-${v.plan.slug}${v.plan.mirrored ? '-m' : ''}`,
    line.icon,
    line.text,
  ];
}

function cellOf(v: LotView, colspan: number): ChessCell {
  const base = { status: v.status, lotId: v.id, colspan, rowspan: v.floorTo ? v.floorTo - v.floor + 1 : 1 };
  if (v.status === 'free' || v.status === 'reserved') {
    const data = cellData(v);
    const st: CellStatus = v.status;
    return { ...base, link: { href: v.url, data, text: cellText(data, 'price'), vh: cellVh(data, 'price', st) }, vh: '' };
  }
  return { ...base, link: null, vh: `кв.${NBSP}${v.number}, ${STATUS_VH[v.status]}` };
}

/**
 * Таблица секции: строки — этажи сверху вниз; двухуровневая квартира стоит в строке верхнего этажа с rowspan,
 * нижний этаж делит оставшиеся колонки между своими квартирами.
 */
export function sectionGrid(units: readonly LotView[]): { cols: number; rows: ChessRow[] } {
  const occupies = (v: LotView, f: number) => v.floor <= f && f <= (v.floorTo ?? v.floor);
  const floors = [...new Set(units.flatMap((v) => Array.from({ length: (v.floorTo ?? v.floor) - v.floor + 1 }, (_, i) => v.floor + i)))];
  floors.sort((a, b) => b - a);
  const cols = Math.max(...floors.map((f) => units.filter((v) => occupies(v, f)).length));
  const fixed = new Map<string, number>(); // span многоуровневых — с верхнего этажа
  const rows = floors.map((f): ChessRow => {
    const here = units.filter((v) => occupies(v, f)).sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || a.number - b.number);
    const held = here.filter((v) => fixed.has(v.id));
    const own = here.filter((v) => !fixed.has(v.id));
    const rest = cols - held.reduce((s, v) => s + (fixed.get(v.id) ?? 1), 0);
    const w = spans(
      own.map((v) => v.area / (v.floorTo ? v.floorTo - v.floor + 1 : 1)),
      rest,
    );
    own.forEach((v, i) => fixed.set(v.id, w[i] ?? 1));
    // в строке — только начинающиеся здесь (верхний этаж квартиры)
    const cells = own.filter((v) => (v.floorTo ?? v.floor) === f).map((v) => cellOf(v, fixed.get(v.id) ?? 1));
    return { floor: f, cells };
  });
  return { cols, rows };
}

// Ссылка строки — «Кв. 118», остальное — текстом рядом (ссылка растянута на строку CSS): дефис «2-комн.» внутри <a>
// postbuild обернул бы в span.nowrap + span строки — + 2 узла на строку, DOM T09 (≤ 1 500) 85 таких строк не вмещает
const listRow = (v: LotView): ListRow => ({
  href: v.url,
  label: `Кв.${NBSP}${v.number}`,
  text: `${typeLong(cellType(v.roomsLegal)).replace('\u2011', '-')}${NBSP}· ${dec1(v.area)}${NBSP}м²${NBSP}· эт.${NBSP}${v.floor}`,
  price: `${cellMln(v.price)}${NBSP}млн${NBSP}₽`, // с «,0», как в ячейках: колонка цен ровная (ревью lot r2 design P2-4)
});

/** «О корпусе» (50 §50.13, D94 п. 5): факты корпуса, цены свободных и как читать шахматку — ≥ 80 слов */
export function aboutText(b: BuildingView, asOf: string): Para[] {
  const out: Para[] = [[`${buildingLine(b)}.`]];
  if (b.priceFrom !== null && b.priceTo !== null)
    out.push([
      `Свободные квартиры корпуса стоят от `,
      { price: `${mln(b.priceFrom)}${NBSP}млн${NBSP}₽` },
      ` до `,
      { price: `${mln(b.priceTo)}${NBSP}млн${NBSP}₽` },
      ` — цены на ${dateText(asOf)}. Забронировано ${b.counts.reserved}, продано ${b.counts.sold}.`,
    ]);
  else out.push([`Свободных квартир в корпусе сейчас нет — проданные и забронированные видны в шахматке.`]);
  out.push([
    'Как читать шахматку: строки — этажи сверху вниз, столбцы — стояки секции. В ячейке — тип квартиры и цена ' +
      'в миллионах рублей; переключатель «В ячейке» покажет площадь. Свободные квартиры — светло-зелёные ячейки ' +
      'со ссылкой, забронированные — со штриховкой и замком, проданные — с крестом, «не в продаже» — с пунктирной ' +
      'рамкой. Фильтр по комнатам и цене обведёт подходящие квартиры рамкой, остальные станут серыми. Все свободные ' +
      'квартиры корпуса есть и списком — по ссылке «Списком» над шахматкой.',
  ]);
  return out;
}

/** Модель страницы шахматки корпуса */
export function chessPage(zhkId: ProjectId, korpus: number, cat: Catalog = getCatalog()): ChessModel {
  const zhk = zhkView(zhkId, cat);
  if (!zhk.gates.chess) throw new Error(`chess: у ЖК ${zhkId} шахматки нет (D44)`);
  const houses = buildingsOf(zhkId, cat).filter((b) => b.kind === 'house');
  const me = houses.find((b) => b.n === korpus);
  if (!me) throw new Error(`chess: нет корпуса ${korpus} в ЖК ${zhkId}`);
  const building = buildingView(me.id, cat);
  const units = lotsOf({ buildingId: me.id, scope: 'all' }, cat).map((u) => lotView(u, cat));
  const sections = building.sections.map((s): ChessSection => {
    const grid = sectionGrid(units.filter((v) => v.sectionId === s.id));
    return {
      id: s.id,
      n: s.n,
      caption: `${building.name}, секция ${s.n}${NBSP}· ${s.free} из ${s.total} в${NBSP}продаже`,
      ...grid,
    };
  });
  const free = units.filter((v) => v.inSale).sort((a, b) => a.floor - b.floor || a.number - b.number);
  return {
    zhk,
    building,
    queue: building.queue.id,
    houses: houses.map((b) => ({
      n: b.n,
      label: b.chess ? `К${b.n} · ${b.counts.free}` : `К${b.n} · продано`,
      href: b.chess,
      current: b.n === korpus,
    })),
    sections,
    list: free.map(listRow),
    about: aboutText(building, cat.asOf),
    preview: free[0] ?? units.find((v) => v.status === 'reserved') ?? null,
    cells: sections.reduce((s, x) => s + x.rows.reduce((r, row) => r + row.cells.length, 0), 0),
  };
}
