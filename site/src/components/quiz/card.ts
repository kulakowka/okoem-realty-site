// Слоты карточки результата квиза (80 §80.10.4, 30 §30.13.3) — slotsOf() catalog (те же тексты, что lotSlots() data,
// равенство держит catalog/slots.test.ts): ссылки — шаблоны SSR (`Hrefs`, Quiz.astro), таблица маршрутов lib/routes.ts
// в чанк result не едет (ревью r1 perf P0-1). Карточка читает href, titleShort, price, placeRow, keys, plan.
import { slotsOf, type Hrefs } from '~/components/catalog/slots';
import { slotLotOfRow, type LotSlots, type SlotLot } from '~/lib/catalog/status';
import type { ClientCatalog } from '~/types/catalog';

export type { Hrefs };
export type CardSlots = Pick<LotSlots, 'href' | 'titleShort' | 'price' | 'placeRow' | 'keys' | 'plan'>;

/** Слоты карточки строки i и её лот (для чипа и избранного) */
export function cardSlots(c: ClientCatalog, i: number, h: Hrefs): LotSlots & { lot: SlotLot } {
  const lot = slotLotOfRow(c, i);
  return { ...slotsOf(lot, h), lot };
}
