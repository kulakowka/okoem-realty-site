// Клиентский каталог v3 (D18, 10 §10.14): все лоты со страницей (670) в порядке ЖК sg, sl, tz, oy → корпус → номер;
// строка — индексы в словари, индекс строки = seq. Сверх 10 §10.14 (нужно слотам карточки, lotSlots клиента = SSR):
// `zk[3]` — имя ЖК, `b[7]` — ключи по ДДУ, `pm[i] = [id, chip, end]` — чип и срок акции.
import { familyLimitPrice, lotView } from '../../src/lib/catalog/indexes.ts';
import { isUnit, type Catalog, type Unit } from '../../src/lib/catalog/load.ts';
import { promoChip } from '../../src/lib/catalog/status.ts';
import {
  CLIENT_COLS,
  FEATURES,
  FINISH_IDS,
  VIEW_IDS,
  type ClientBuilding,
  type ClientCatalog,
  type ClientFloorPlan,
  type ClientZk,
  type ProjectId,
} from '../../src/types/catalog.ts';

const ORDER: readonly ProjectId[] = ['sg', 'sl', 'tz', 'oy'];
const bits = <T extends string>(dict: readonly T[], xs: readonly T[]) => xs.reduce((m, x) => m | (1 << dict.indexOf(x)), 0);

export function clientCatalog(cat: Catalog): ClientCatalog {
  const bOrder = new Map(cat.buildings.map((b, i) => [b.id, i]));
  const rowsLots = cat.lots
    .filter((l): l is Unit => isUnit(l) && l.hasPage)
    .sort(
      (a, b) =>
        ORDER.indexOf(a.projectId) - ORDER.indexOf(b.projectId) ||
        (bOrder.get(a.buildingId) ?? 0) - (bOrder.get(b.buildingId) ?? 0) ||
        a.number - b.number,
    );
  const zk: ClientZk[] = [];
  const b: ClientBuilding[] = [];
  const fp: ClientFloorPlan[] = [];
  const zkIx = new Map<string, number>();
  const bIx = new Map<string, number>();
  const fpIx = new Map<string, number>();
  const active = cat.offers.filter((o) => o.start <= cat.asOf && cat.asOf <= o.end);
  const pm = active.map((o) => [o.id, promoChip(o.chip, o), o.end] as [string, string, string]);
  const add = <T>(ix: Map<string, number>, list: T[], key: string, make: () => T) => {
    let i = ix.get(key);
    if (i === undefined) {
      i = list.push(make()) - 1;
      ix.set(key, i);
    }
    return i;
  };
  const rows = rowsLots.map((l) => {
    const v = lotView(l, cat);
    const p = cat.projects.find((x) => x.id === l.projectId);
    const ph = cat.phases.find((x) => x.id === l.phaseId);
    const bd = cat.buildings.find((x) => x.id === l.buildingId);
    if (!p || !ph || !bd) throw new Error(`client: нет ЖК, очереди или корпуса у ${l.id}`);
    if (ph.saleState !== 'sale' && ph.saleState !== 'built') throw new Error(`client: ${l.id} не в sale/built`);
    const zi = add(zkIx, zk, p.id, (): ClientZk => [p.id, p.slug, p.finish.upgrades.map((u) => FINISH_IDS.indexOf(u.id)), p.name]);
    const saleState = ph.saleState;
    const bi = add(bIx, b, bd.id, (): ClientBuilding => [
      bd.id,
      zi,
      bd.n,
      ph.readyQuarter,
      saleState,
      bd.kind === 'townhouseBlock' ? 't' : 'k',
      bd.floors,
      v.keysByDdu,
    ]);
    const fi = add(fpIx, fp, l.floorPlanId, (): ClientFloorPlan => [
      l.floorPlanId,
      l.layoutId,
      l.rooms,
      l.euro ? 1 : 0,
      l.bedrooms,
      l.levels,
      l.roomsLegal ?? 0,
    ]);
    const row: Record<(typeof CLIENT_COLS)[number], number> = {
      b: bi,
      n: l.number,
      f: l.floor,
      fp: fi,
      m: l.mirrored ? 1 : 0,
      a10: Math.round(l.area * 10),
      price: l.price,
      po: l.priceOld ?? 0,
      st: l.status === 'reserved' ? 1 : 0,
      fin: FINISH_IDS.indexOf(l.finish),
      vw: bits(VIEW_IDS, l.views),
      vs: VIEW_IDS.indexOf(l.view.side),
      hz: Math.round(l.view.horizonKm * 10),
      sec: Math.round(l.view.openSectorDeg / 5),
      sun: Math.round(l.view.sunHoursMarch * 10),
      ft: bits(FEATURES, l.features),
      pm: bits(
        active.map((o) => o.id),
        v.promo ? [v.promo.slug] : [],
      ),
      pl: l.kind === 'townhouse' ? l.plotArea : 0,
    };
    return CLIENT_COLS.map((c) => row[c]);
  });
  return {
    v: 3,
    asOf: cat.asOf,
    fam: familyLimitPrice(cat),
    dict: { zk, b, fp, fin: FINISH_IDS, vw: VIEW_IDS, ft: FEATURES, pm },
    cols: CLIENT_COLS,
    rows,
  };
}
