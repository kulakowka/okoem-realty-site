// Слоты карточки результата квиза (80 §80.10.4, 30 §30.13.3): тексты — те же функции catalog, что у lotSlots()
// (unitTitle, typo, rub, quarterText, строка строки JSON — slotLotOfRow), но без таблицы маршрутов lib/routes.ts
// (≈ 1,4 КБ br в чанке result, ревью r1 perf P0-1): ссылка на лот — по шаблону из SSR (url.lot с метками, Quiz.astro).
// slotsOf() catalog (catalog/slots.ts) сюда не берём (интеграция r1, замер сборки 843 стр.): он везёт viewLine, ppm и
// промо — `result` 6,08 > 6 (D127), а общий чанк slots с выдачей поднимает граф движка lot-filter до 18,09 > 18.
// Равенство с lotSlots() на всех строках catalog.json держит quiz.test.ts.
import { slotLotOfRow, typo, unitTitle, type SlotLot } from '~/lib/catalog/status';
import { NBSP, formatNumber, quarterText, rub } from '~/lib/format';
import type { ClientCatalog } from '~/types/catalog';

/** Шаблоны ссылки на лот: {zhk} — слаг ЖК, {k} — корпус или блок, {n} — номер */
export interface LotHrefs {
  apartment: string;
  townhouse: string;
}
export interface CardSlots {
  href: string;
  titleShort: string;
  price: string;
  placeRow: string;
  keys: string;
  plan: string;
}

const sotki = (m2: number) => formatNumber(Math.round(m2 / 10) / 10);

/** Слоты карточки строки i — подписи как у lotSlots() (placeRow, keys, titleShort) */
export function cardSlots(c: ClientCatalog, i: number, hrefs: LotHrefs): CardSlots & { lot: SlotLot } {
  const l = slotLotOfRow(c, i);
  const th = l.kind === 'townhouse';
  const floors = th
    ? `${l.levels} уровня · участок ${sotki(l.plotArea ?? 0)}${NBSP}сот.`
    : `эт.${NBSP}${l.floor}${l.floorTo ? `–${l.floorTo}` : ''}/${l.floors}`;
  return {
    lot: l,
    href: hrefs[l.kind].replace('{zhk}', l.zhk.slug).replace('{k}', String(l.korpus)).replace('{n}', String(l.number)),
    titleShort: typo(unitTitle(l, l.area, true)),
    price: rub(l.price),
    placeRow: `${l.zhk.name} · ${floors}`,
    keys: l.saleState === 'built' ? 'Дом сдан' : l.keysByDdu ? `Ключи — ${quarterText(l.keysByDdu)}` : '',
    plan: `/plans/${l.planFile}.svg`,
  };
}
