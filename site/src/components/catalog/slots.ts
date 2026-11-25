// Слоты карточки на клиенте (D18, D109; 30 §30.9.2): то же, что lotSlots() data — тексты теми же функциями (status.ts,
// format.ts), равенство на каждой строке catalog.json держит slots.test.ts. Ссылки — шаблоны SSR (`CardCfg.h` из url.*
// core): объект `url` не трясётся и вёз бы в клиент все конструкторы, а чанки status и routes выдача делила бы с квизом
// convert (`result` ≤ 6, D127). Карточки выдачи (cards.ts), избранного и сравнения (compare/rows.ts).
import { slotLotOfRow, typo, unitTitle, viewLine, viewLineKind, type LotSlots, type SlotLot } from '~/lib/catalog/status';
import { NBSP, formatNumber, ppmText, quarterText, rub } from '~/lib/format';
import type { ClientCatalog } from '~/types/catalog';

/**
 * Шаблоны ссылок от SSR (url.* core): квартира и таунхаус — `{z}` (слаг ЖК), `{k}` (корпус или блок), `{n}` (номер);
 * акция — `{s}`; планировка — `{z}` и `{s}`; планировки ЖК — `{z}`
 */
export interface Hrefs {
  a: string;
  t: string;
  o: string;
  p: string;
  ps: string;
}

/** Подстановка в шаблон: «/akcii/{s}/» + {s: 'tz-terrasy-5'} */
export const fill = (t: string, v: Readonly<Record<string, string>>) => t.replace(/\{(\w)\}/g, (m, k: string) => v[k] ?? m);

/** Участок в сотках с шагом 0,1 (как lotSlots) */
const sotki = (m2: number) => formatNumber(Math.round(m2 / 10) / 10);

/** Тексты слотов `data-slot` — как lotSlots(l) */
export function slotsOf(l: SlotLot, h: Hrefs): LotSlots {
  const th = l.kind === 'townhouse';
  const floors = th
    ? `${l.levels} уровня · участок ${sotki(l.plotArea ?? 0)}${NBSP}сот.`
    : `эт.${NBSP}${l.floor}${l.floorTo ? `–${l.floorTo}` : ''}/${l.floors}`;
  const korpus = `${th ? 'блок' : 'корп.'}${NBSP}${l.korpus}`;
  return {
    href: fill(th ? h.t : h.a, { z: l.zhk.slug, k: String(l.korpus), n: String(l.number) }),
    title: typo(unitTitle(l, l.area)),
    titleShort: typo(unitTitle(l, l.area, true)),
    price: rub(l.price),
    priceOld: l.priceOld ? rub(l.priceOld) : '',
    ppm: ppmText(Math.round(l.price / l.area / 100) * 100),
    place: `${l.zhk.name} · ${korpus} · ${floors}`,
    placeShort: `${korpus} · ${floors}`,
    placeRow: `${l.zhk.name} · ${floors}`,
    view: viewLine(l.view),
    viewKind: viewLineKind(l.view),
    keys: l.saleState === 'built' ? 'Дом сдан' : l.keysByDdu ? `Ключи — ${quarterText(l.keysByDdu)}` : '',
    status: l.status === 'reserved' ? 'Бронь' : '',
    finish: l.finishOption ? 'Отделка — опция' : '',
    promo: l.promo ? l.promo.chip : '',
    promoHref: l.promo ? fill(h.o, { s: l.promo.slug }) : '',
    promoEnd: l.promo ? l.promo.end : '',
    plan: `/plans/${l.planFile}.svg`,
  };
}

/** Слоты строки catalog.json */
export const rowSlots = (c: ClientCatalog, i: number, h: Hrefs) => slotsOf(slotLotOfRow(c, i), h);
