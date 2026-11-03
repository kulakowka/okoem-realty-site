// Сравнение квартир /sravnenie/ (20 §20.21, 30 §30.9.3): колонки и строки таблицы из строки catalog.<hash>.json v3 +
// дополнения страницы (экспликация, санузлы, потолок, открытые пространства — их нет в JSON выдачи). Чистые функции:
// их читают SSR-страница (дополнения) и движок <fav-list mode="cmp">; тексты строк — lotSlots() и format.ts.
import { lotSlots, slotLotOfRow } from '~/lib/catalog/view';
import { area, formatNumber, quarterText } from '~/lib/format';
import { FINISH_LABELS } from '../catalog/labels';
import type { ClientCatalog, LotView } from '~/types/catalog';

/** Дополнения со страницы (data-json): по строке JSON — жилая ×10, кухня ×10 (−1 — кухня-гостиная), потолок ×100;
 *  по планировке dict.fp — санузлы и строка открытых пространств */
export interface CmpData {
  /** stride 3 в порядке строк catalog.json */
  x: number[];
  fp: [baths: number, outdoor: string][];
}
export const STRIDE = 3;

export interface CmpCol {
  /** Индекс строки JSON */
  i: number;
  id: string;
  title: string;
  href: string;
  plan: string;
  price: string;
}
export interface CmpRow {
  label: string;
  cells: string[];
  /** Значения совпадают у всех колонок — прячет «Только различия» */
  same: boolean;
  /** Ячейки — цены ([data-price][data-queue]) */
  price?: boolean;
}

const OUTDOOR = { terrace: 'Терраса', garden: 'Сад', loggia: 'Лоджия', balcony: 'Балкон' } as const;

/** SSR: строка открытых пространств планировки — «Терраса 14,2 м² · лоджия 4,1 м²», пусто — «Нет» */
export function outdoorText(o: LotView['outdoor']): string {
  if (!o.length) return 'Нет';
  return o.map((x, k) => `${k ? OUTDOOR[x.type].toLowerCase() : OUTDOOR[x.type]} ${area(x.area)}`).join(' · ');
}

/** SSR: дополнения всех строк JSON (порядок строк = seq); lot — LotView по id */
export function cmpData(c: ClientCatalog, lot: (id: string) => LotView): CmpData {
  const k = c.cols.indexOf('b');
  const n = c.cols.indexOf('n');
  const f = c.cols.indexOf('fp');
  const x: number[] = [];
  const fp: CmpData['fp'] = c.dict.fp.map(() => [0, '']);
  for (const r of c.rows) {
    const b = c.dict.b[r[k] ?? -1];
    if (!b) throw new Error('[cmp] строка JSON без корпуса');
    const v = lot(`${b[0]}-${r[n]}`);
    x.push(Math.round(v.areaLiving * 10), v.areaKitchen === null ? -1 : Math.round(v.areaKitchen * 10), Math.round(v.ceiling * 100));
    fp[r[f] ?? 0] = [v.bathrooms, outdoorText(v.outdoor)];
  }
  return { x, fp };
}

const dec = (n: number) => formatNumber(Math.round(n * 100) / 100);

/** Колонки — лоты по индексам строк JSON */
export function columns(c: ClientCatalog, idx: readonly number[]): CmpCol[] {
  return idx.map((i) => {
    const s = lotSlots(slotLotOfRow(c, i));
    const b = c.dict.b[c.rows[i]?.[c.cols.indexOf('b')] ?? -1];
    return { i, id: `${b?.[0]}-${c.rows[i]?.[c.cols.indexOf('n')]}`, title: s.titleShort, href: s.href, plan: s.plan, price: s.price };
  });
}

/** Строки сравнения (20 §20.21): ЖК · корпус и этаж · комнаты по ДДУ · спальни · площади · санузлы · потолок ·
 *  терраса · отделка · вид · ввод · договор · цена · ₽/м² · статус */
export function rows(c: ClientCatalog, d: CmpData, idx: readonly number[]): CmpRow[] {
  const col = (name: (typeof c.cols)[number]) => c.cols.indexOf(name);
  const lots = idx.map((i) => {
    const r = c.rows[i] ?? [];
    const sl = slotLotOfRow(c, i);
    const fpi = r[col('fp')] ?? 0;
    const fp = c.dict.fp[fpi];
    const b = c.dict.b[r[col('b')] ?? -1];
    const zk = b ? c.dict.zk[b[1]] : undefined;
    const x = (k: number) => d.x[i * STRIDE + k] ?? 0;
    const [baths = 0, outdoor = ''] = d.fp[fpi] ?? [];
    const opts = (zk?.[2] ?? []).map((o) => FINISH_LABELS[c.dict.fin[o] ?? 'none'].toLowerCase());
    return { sl, s: lotSlots(sl), fp, b, x, baths, outdoor, opts, fin: c.dict.fin[r[col('fin')] ?? 0] ?? 'none' };
  });
  const row = (label: string, cell: (l: (typeof lots)[number]) => string, price = false): CmpRow => {
    const cells = lots.map(cell);
    return { label, cells, same: cells.every((v) => v === cells[0]), ...(price ? { price } : {}) };
  };
  return [
    row('ЖК', (l) => l.sl.zhk.name),
    row('Корпус, этаж', (l) => l.s.placeShort),
    row('Комнат по ДДУ', (l) => (l.sl.studio ? 'Студия' : `${l.sl.roomsLegal ?? l.sl.rooms}${l.sl.euro ? ` (евро-${l.sl.rooms})` : ''}`)),
    row('Спальни', (l) => String(l.fp?.[4] ?? 0)),
    row('Площадь', (l) => area(l.sl.area)),
    row('Жилая', (l) => area(l.x(0) / 10)),
    row('Кухня', (l) => (l.x(1) < 0 ? 'Кухня-гостиная' : area(l.x(1) / 10))),
    row('Санузлы', (l) => String(l.baths)),
    row('Потолки', (l) => `${dec(l.x(2) / 100)} м`),
    row('Терраса, балкон', (l) => l.outdoor || 'Нет'),
    row('Отделка', (l) => `${FINISH_LABELS[l.fin]}${l.opts.length ? `, опция — ${l.opts.join(', ')}` : ''}`),
    row('Вид из окон', (l) => l.s.view),
    row('Ввод дома', (l) => (l.sl.saleState === 'built' ? 'Дом сдан' : quarterText(l.b?.[3] ?? ''))),
    row('Договор', (l) => (l.sl.saleState === 'built' ? 'Купля-продажа' : 'ДДУ')),
    row('Цена', (l) => l.s.price, true),
    row('Цена за м²', (l) => l.s.ppm),
    row('Статус', (l) => (l.sl.status === 'reserved' ? 'Забронирована' : 'Свободна')),
  ];
}
