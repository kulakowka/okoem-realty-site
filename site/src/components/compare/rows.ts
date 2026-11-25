// Сравнение квартир /sravnenie/ (20 §20.21, 30 §30.9.3): колонки и строки таблицы из строки catalog.<hash>.json v3 +
// дополнения страницы (экспликация, санузлы, потолок, открытые пространства — их нет в JSON выдачи). Чистые функции:
// их читают SSR-страница (дополнения) и движок <fav-list mode="cmp">; тексты строк — функции data и format.ts.
import { slotLotOfRow, typo, unitTitle, viewLine, type LotSlots, type SlotLot } from '~/lib/catalog/status';
import type { Hrefs } from '../catalog/slots';
import { NBSP, area, formatNumber, ppmText, quarterText, rub } from '~/lib/format';
import { FINISH_LABELS } from '../catalog/labels';
import type { ClientCatalog, LotView } from '~/types/catalog';

/**
 * Дополнения со страницы (data-json): по планировке dict.fp — санузлы, строка открытых пространств, жилая ×10, кухня
 * ×10 (−1 — кухня-гостиная); по корпусу dict.b — потолок ×100; по строке JSON — только отклонения лота: жилая и кухня от
 * планировки (×10), потолок от корпуса (×100) — почти всегда 0. Свойства планировки и корпуса не повторяются на каждом лоте: дополнения весят
 * сотни байт br, а не 1,4 КБ на каждый заход (ревью r1 perf P2-2); расхождение у лотов одной планировки — ошибка сборки.
 */
export interface CmpData {
  fp: [baths: number, outdoor: string, living10: number, kitchen10: number][];
  /** Потолок ×100 по dict.b (первого лота корпуса) */
  b: number[];
  /** По строкам JSON тройками: жилая и кухня − планировки (×10), потолок − корпуса (×100) */
  dl: number[];
}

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

/** SSR: дополнения планировок и корпусов по строкам JSON; lot — LotView по id */
export function cmpData(c: ClientCatalog, lot: (id: string) => LotView): CmpData {
  const k = c.cols.indexOf('b');
  const n = c.cols.indexOf('n');
  const f = c.cols.indexOf('fp');
  const fp: (CmpData['fp'][number] | undefined)[] = c.dict.fp.map(() => undefined);
  const b: (number | undefined)[] = c.dict.b.map(() => undefined);
  const living: number[] = [];
  const put = <T>(xs: (T | undefined)[], i: number, v: T, what: string) => {
    if (xs[i] !== undefined && JSON.stringify(xs[i]) !== JSON.stringify(v)) throw new Error(`[cmp] ${what} ${i}: у лотов разные значения`);
    xs[i] = v;
  };
  for (const r of c.rows) {
    const bi = r[k] ?? -1;
    const bb = c.dict.b[bi];
    if (!bb) throw new Error('[cmp] строка JSON без корпуса');
    const v = lot(`${bb[0]}-${r[n]}`);
    const lv = Math.round(v.areaLiving * 10);
    const kv = v.areaKitchen === null ? -1 : Math.round(v.areaKitchen * 10);
    const fi = r[f] ?? 0;
    const base = (fp[fi] ??= [v.bathrooms, outdoorText(v.outdoor), lv, kv]);
    put(fp, fi, [v.bathrooms, outdoorText(v.outdoor), base[2], kv < 0 ? kv : base[3]], 'планировка');
    const cv = Math.round(v.ceiling * 100);
    const cb = (b[bi] ??= cv);
    living.push(lv - base[2], kv < 0 ? 0 : kv - base[3], cv - cb);
  }
  return { fp: fp.map((x) => x ?? [0, '', 0, 0]), b: b.map((x) => x ?? 0), dl: living };
}

const dec = (n: number) => formatNumber(Math.round(n * 100) / 100);

/**
 * Слоты сравнения — те 7 полей lotSlots(), что нужны таблице (тест rows.test: равны lotSlots() на всех строках JSON).
 * Своей функцией, а не slotsOf() выдачи: тот модуль делит чанк с карточкой выдачи и избранного, и старт T29
 * «Сравнение» вёз бы лишний чанк (D127 ≤ 14)
 */
export type CmpSlots = Pick<LotSlots, 'titleShort' | 'href' | 'plan' | 'price' | 'placeShort' | 'view' | 'ppm'>;
export function cmpSlots(l: SlotLot, h: Hrefs): CmpSlots {
  const th = l.kind === 'townhouse';
  const floors = th
    ? `${l.levels} уровня · участок ${formatNumber(Math.round((l.plotArea ?? 0) / 10) / 10)}${NBSP}сот.`
    : `эт.${NBSP}${l.floor}${l.floorTo ? `–${l.floorTo}` : ''}/${l.floors}`;
  const v: Record<string, string> = { z: l.zhk.slug, k: String(l.korpus), n: String(l.number) };
  return {
    titleShort: typo(unitTitle(l, l.area, true)),
    href: (th ? h.t : h.a).replace(/\{(\w)\}/g, (m, k: string) => v[k] ?? m),
    plan: `/plans/${l.planFile}.svg`,
    price: rub(l.price),
    placeShort: `${th ? 'блок' : 'корп.'}${NBSP}${l.korpus} · ${floors}`,
    view: viewLine(l.view),
    ppm: ppmText(Math.round(l.price / l.area / 100) * 100),
  };
}

/** Колонки — лоты по индексам строк JSON */
export function columns(c: ClientCatalog, idx: readonly number[], h: Hrefs): CmpCol[] {
  return idx.map((i) => {
    const s = cmpSlots(slotLotOfRow(c, i), h);
    const b = c.dict.b[c.rows[i]?.[c.cols.indexOf('b')] ?? -1];
    return { i, id: `${b?.[0]}-${c.rows[i]?.[c.cols.indexOf('n')]}`, title: s.titleShort, href: s.href, plan: s.plan, price: s.price };
  });
}

/** Строки сравнения (20 §20.21): ЖК · корпус и этаж · комнаты по ДДУ · спальни · площади · санузлы · потолок ·
 *  терраса · отделка · вид · ввод · договор · цена · ₽/м² · статус */
export function rows(c: ClientCatalog, d: CmpData, idx: readonly number[], h: Hrefs): CmpRow[] {
  const col = (name: (typeof c.cols)[number]) => c.cols.indexOf(name);
  const lots = idx.map((i) => {
    const r = c.rows[i] ?? [];
    const sl = slotLotOfRow(c, i);
    const fpi = r[col('fp')] ?? 0;
    const fp = c.dict.fp[fpi];
    const b = c.dict.b[r[col('b')] ?? -1];
    const zk = b ? c.dict.zk[b[1]] : undefined;
    const [baths = 0, outdoor = '', base = 0, k10 = 0] = d.fp[fpi] ?? [];
    const living = base + (d.dl[i * 3] ?? 0);
    const kitchen = k10 < 0 ? k10 : k10 + (d.dl[i * 3 + 1] ?? 0);
    const ceiling = (d.b[r[col('b')] ?? -1] ?? 0) + (d.dl[i * 3 + 2] ?? 0);
    const opts = (zk?.[2] ?? []).map((o) => FINISH_LABELS[c.dict.fin[o] ?? 'none'].toLowerCase());
    return { sl, s: cmpSlots(sl, h), fp, b, living, kitchen, ceiling, baths, outdoor, opts, fin: c.dict.fin[r[col('fin')] ?? 0] ?? 'none' };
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
    row('Жилая', (l) => area(l.living / 10)),
    row('Кухня', (l) => (l.kitchen < 0 ? 'Кухня-гостиная' : area(l.kitchen / 10))),
    row('Санузлы', (l) => String(l.baths)),
    row('Потолки', (l) => `${dec(l.ceiling / 100)} м`),
    row('Терраса, балкон', (l) => l.outdoor || 'Нет'),
    row('Отделка', (l) => `${FINISH_LABELS[l.fin]}${l.opts.length ? `, опция\u00a0— ${l.opts.join(', ')}` : ''}`),
    row('Вид из окон', (l) => l.s.view),
    row('Ввод дома', (l) => (l.sl.saleState === 'built' ? 'Дом сдан' : quarterText(l.b?.[3] ?? ''))),
    row('Договор', (l) => (l.sl.saleState === 'built' ? 'Купля-продажа' : 'ДДУ')),
    row('Цена', (l) => l.s.price, true),
    row('Цена за м²', (l) => l.s.ppm),
    row('Статус', (l) => (l.sl.status === 'reserved' ? 'Забронирована' : 'Свободна')),
  ];
}
