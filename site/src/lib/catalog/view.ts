// Выдача каталога для SSR и клиента (D18, 10 §10.14): строка catalog.<hash>.json v3 → Item (поля фильтра и сортировки),
// слоты карточки — одна функция lotSlots() (status.ts, data), бейджи строки = badgesFor() SSR. Модуль без данных и Node:
// его читают страницы catalog, движок <lot-filter> и тесты. SSR фильтрует тот же JSON, что клиент, — выдача совпадает.
import { lotSlots, promoChip, slotLotOf, slotLotOfRow, type LotSlots, type SlotLot } from './status.ts';
import type { ClientCatalog, Feature, FinishId, ProjectId, ViewId } from '../../types/catalog.ts';

export { lotSlots, promoChip, slotLotOf, slotLotOfRow, type LotSlots, type SlotLot };

// ── Словари битов клиентского JSON (10 §10.2, §10.14) без zod: types/catalog.ts тянет схемы в клиентский бандл
//    ([client-deps]); равенство словарям data и dict JSON — view.test.ts ──

export const PROJECT_IDS: readonly ProjectId[] = ['sg', 'sl', 'tz', 'oy', 'vl'];
export const VIEW_IDS: readonly ViewId[] = ['water', 'valley', 'forest', 'ravine', 'park', 'meadow', 'yard', 'street'];
export const FINISH_IDS: readonly FinishId[] = ['none', 'prefinish', 'final', 'design'];
export const FEATURES: readonly Feature[] = [
  'terrace',
  'garden',
  'twoLevel',
  'penthouse',
  'fireplace',
  'masterBedroom',
  'walkInCloset',
  'laundry',
  'twoBaths',
  'guestWc',
  'study',
  'cornerGlazing',
  'windowsTwoSides',
  'highCeiling',
  'kitchenSeparate',
  'privateEntrance',
  'storageIncluded',
];

/** Лот выдачи: только то, что читают фильтр, фасеты и сортировка */
export interface Item {
  /** Индекс строки JSON = seq: порядок ЖК sg, sl, tz, oy → корпус → номер; второй ключ любой сортировки */
  i: number;
  /** `tz-k4-118` = `{buildingId}-{number}` */
  id: string;
  zhk: ProjectId;
  /** Индекс корпуса в dict.b */
  b: number;
  korpus: number;
  kind: 'flat' | 'townhouse';
  /** roomsLegal; 0 — студия (D21) */
  rooms: number;
  euro: boolean;
  levels: number;
  price: number;
  area: number;
  /** ₽/м² — как ppm слотов карточки */
  ppm: number;
  floor: number;
  /** Верхний этаж лота: у двухуровневых — floorTo */
  top: number;
  floors: number;
  built: boolean;
  /** readyQuarter `2027-Q4` — сортировка «Сначала готовые» */
  ready: string;
  /** Индекс FINISH_IDS */
  fin: number;
  /** Биты FINISH_IDS опций отделки ЖК */
  fo: number;
  /** Биты VIEW_IDS */
  vw: number;
  /** horizonKm × 10 */
  hz: number;
  /** Биты FEATURES */
  ft: number;
  /** Биты dict.pm (активные акции) */
  pm: number;
  reserved: boolean;
}

type Col = ClientCatalog['cols'][number];
const colIndex = (c: ClientCatalog) => Object.fromEntries(c.cols.map((n, k) => [n, k])) as Record<Col, number>;
const bitsOf = (xs: readonly number[]) => xs.reduce((m, x) => m | (1 << x), 0);

/** Строки JSON → лоты выдачи (порядок строк сохраняется) */
export function decode(c: ClientCatalog): Item[] {
  const k = colIndex(c);
  return c.rows.map((r, i) => {
    const b = c.dict.b[r[k.b] ?? -1];
    const fp = c.dict.fp[r[k.fp] ?? -1];
    const zk = b && c.dict.zk[b[1]];
    if (!b || !fp || !zk) throw new Error(`catalog.json: строка ${i} без словаря`);
    const floor = r[k.f] ?? 0;
    const area = (r[k.a10] ?? 0) / 10;
    const price = r[k.price] ?? 0;
    return {
      i,
      id: `${b[0]}-${r[k.n]}`,
      zhk: zk[0],
      b: r[k.b] ?? 0,
      korpus: b[2],
      kind: b[5] === 't' ? 'townhouse' : 'flat',
      rooms: fp[6],
      euro: fp[3] === 1,
      levels: fp[5],
      price,
      area,
      ppm: Math.round(price / area / 100) * 100,
      floor,
      top: floor + fp[5] - 1,
      floors: b[6],
      built: b[4] === 'built',
      ready: b[3],
      fin: r[k.fin] ?? 0,
      fo: bitsOf(zk[2]),
      vw: r[k.vw] ?? 0,
      hz: r[k.hz] ?? 0,
      ft: r[k.ft] ?? 0,
      pm: r[k.pm] ?? 0,
      reserved: r[k.st] === 1,
    };
  });
}

/** Номера битов словарей — для масок фильтра */
export const VIEW_BIT: Readonly<Record<ViewId, number>> = Object.fromEntries(VIEW_IDS.map((v, i) => [v, i])) as Record<ViewId, number>;
export const FEATURE_BIT: Readonly<Record<Feature, number>> = Object.fromEntries(FEATURES.map((f, i) => [f, i])) as Record<Feature, number>;
export const FINISH_BIT: Readonly<Record<FinishId, number>> = Object.fromEntries(FINISH_IDS.map((f, i) => [f, i])) as Record<
  FinishId,
  number
>;

// ── Бейджи строки (30 §30.10) = badgesFor() SSR: «Бронь» → акция → «С отделкой» → «Терраса»/«Сад», не больше двух ──

export type CardBadgeKind = 'warn' | 'promo' | 'neutral';
export interface CardBadge {
  kind: CardBadgeKind;
  text: string;
}
/** Опции страницы для бейджей: базовая отделка ЖК (индекс FINISH_IDS) — «С отделкой», если у лота другая чистовая */
export interface BadgeCtx {
  baseFinish: Partial<Record<ProjectId, number>>;
}

const TERRACE = 1 << FEATURE_BIT.terrace;
const GARDEN = 1 << FEATURE_BIT.garden;
const FINAL = [FINISH_BIT.final, FINISH_BIT.design];

/** Бейджи строки клиента; promo — чип активной акции (dict.pm) */
export function rowBadges(c: ClientCatalog, it: Item, ctx: BadgeCtx): CardBadge[] {
  const out: CardBadge[] = [];
  if (it.reserved) out.push({ kind: 'warn', text: 'Бронь' });
  const pm = it.pm ? c.dict.pm[Math.log2(it.pm & -it.pm)] : undefined;
  if (pm) out.push({ kind: 'promo', text: pm[1] });
  const base = ctx.baseFinish[it.zhk];
  if (FINAL.includes(it.fin) && base !== undefined && it.fin !== base) out.push({ kind: 'neutral', text: 'С отделкой' });
  // терраса и сад квартиры — outdoor планировки; у ТХ сад — это участок, бейджа нет (как badgesFor)
  if (it.kind === 'flat' && it.ft & TERRACE) out.push({ kind: 'neutral', text: 'Терраса' });
  else if (it.kind === 'flat' && it.ft & GARDEN) out.push({ kind: 'neutral', text: 'Сад' });
  return out.slice(0, 2);
}

/** Карточка строки: слоты + бейджи (клиент) */
export const rowCard = (c: ClientCatalog, it: Item, ctx: BadgeCtx) => ({
  slots: lotSlots(slotLotOfRow(c, it.i)),
  badges: rowBadges(c, it, ctx),
});
