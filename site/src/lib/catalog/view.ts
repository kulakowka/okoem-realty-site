// Выдача каталога для SSR и клиента (D18, 10 §10.14): строка catalog.<hash>.json v3 → Item (поля фильтра и сортировки).
// Модуль без данных, Node и слотов: его читают страницы catalog, все движки (выдача, шахматка, T29) и тесты; слоты и
// бейджи карточки — components/catalog/cards.ts (lotSlots() data), чтобы граф фильтра не тянул status.ts и routes.ts.
// SSR фильтрует тот же JSON, что клиент, — выдача совпадает.
import type { ClientCatalog, Feature, FinishId, ProjectId, ViewId } from '../../types/catalog.ts';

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
  /** Спальни планировки (квиз — по bedrooms, D21) */
  bedrooms: number;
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
      bedrooms: fp[4],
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

/** id корпуса лота: `tz-k4-118` → `tz-k4` (корпус → очередь в data-json — data-queue цены, строки Dz) */
export const buildingOf = (id: string) => id.slice(0, id.lastIndexOf('-'));

/** Номера битов словарей — для масок фильтра */
export const VIEW_BIT: Readonly<Record<ViewId, number>> = Object.fromEntries(VIEW_IDS.map((v, i) => [v, i])) as Record<ViewId, number>;
export const FEATURE_BIT: Readonly<Record<Feature, number>> = Object.fromEntries(FEATURES.map((f, i) => [f, i])) as Record<Feature, number>;
export const FINISH_BIT: Readonly<Record<FinishId, number>> = Object.fromEntries(FINISH_IDS.map((f, i) => [f, i])) as Record<
  FinishId,
  number
>;

/** Маска значений фильтра отделки (биты FINISH_IDS) */
export const finishMask = (f: readonly FinishId[]) => f.reduce((m, x) => m | (1 << FINISH_BIT[x]), 0);
/**
 * Лот в выдаче с фильтром отделки — только опцией (20 §20.8.2: `finish=final` пускает лоты, где чистовая — опция): его
 * своя отделка вне фильтра. Тогда на карточке — бейдж «Отделка — опция» (20 §20.4)
 */
export const byOption = (fin: number, mask: number) => mask !== 0 && ((1 << fin) & mask) === 0;

/**
 * Строка карточки и сравнения (30 §30.9.2): «·» не начинает строку (320–390) — неразрывный пробел перед разделителем;
 * неразрывный дефис «2‑комнатная» — обычный дефис + U+2060 (word joiner, как типограф core): в заголовке-ссылке
 * postbuild не оборачивает его в span.nowrap — −6 узлов на карточку SSR (бюджет DOM 1 400, ревью r2 perf P2-3), а у
 * клиента та же строка и тот же глиф дефиса
 */
export const glue = (s: string) => s.replaceAll(' · ', '\u00a0· ').replaceAll('\u2011', '-\u2060');
