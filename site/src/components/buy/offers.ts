// Акции T19, T20 (20 §20.16, 70 §70.6, D54, D83): состояние на дату сборки, порядок «идут → скоро → завершены ≤ 30 дней»,
// строки <dl> T20 из данных, участники и даты предохранителя. Тексты — из offers.yaml (conditions) и проекций data;
// чисел в title, seoTitle и мете нет — размер скидки только в первой строке <dl> и в чипе.
import type { ProjectId, Promo } from '~/types/catalog';
import { getCatalog, type Catalog } from '~/lib/catalog/load';
import { lotsOf, lotView, planView, plansOf, publishedOffers } from '~/lib/catalog/indexes';
import { formatNumber } from '~/lib/format';
import { FORMS, pluralForm } from '~/lib/plural';
import { dateLong } from './disclosure';

export type OfferState = 'active' | 'soon' | 'ended';
/** Даты акции: ISO-строки (у Promo — бренд LegendDate) */
export interface Dated {
  id: string;
  start: string;
  end: string;
}

/** Состояние акции на дату: идёт (start ≤ d ≤ end), скоро (d < start), завершена (end < d) */
export const offerState = (o: Omit<Dated, 'id'>, asOf: string): OfferState => (o.end < asOf ? 'ended' : o.start > asOf ? 'soon' : 'active');

const RANK: Record<OfferState, number> = { active: 0, soon: 1, ended: 2 };

/** Порядок T19: идут — раньше кончаются; скоро — раньше начнутся; завершены — свежие первыми */
export function sortOffers<T extends Dated>(list: readonly T[], asOf: string): T[] {
  const key = (o: T) => {
    const s = offerState(o, asOf);
    return s === 'active' ? o.end : s === 'soon' ? o.start : `~${9e9 - Number(o.end.replace(/-/g, ''))}`;
  };
  return [...list].sort(
    (a, b) => RANK[offerState(a, asOf)] - RANK[offerState(b, asOf)] || key(a).localeCompare(key(b)) || a.id.localeCompare(b.id),
  );
}

/** Опубликованные акции (T20 живёт при end ≥ asOf − 30) в порядке T19 */
export function listedOffers(cat: Catalog = getCatalog()): { live: Promo[]; ended: Promo[] } {
  const all = sortOffers(publishedOffers(cat), cat.asOf);
  return {
    live: all.filter((o) => offerState(o, cat.asOf) !== 'ended'),
    ended: all.filter((o) => offerState(o, cat.asOf) === 'ended'),
  };
}

/** B15 «Особые условия»: идут и скоро, без истёкших; с zhk — акции ЖК (T03), без — все (T01, T17); ≤ limit */
export function offersOf(zhk?: ProjectId, limit = 3, cat: Catalog = getCatalog()): Promo[] {
  const list = cat.offers.filter((o) => offerState(o, cat.asOf) !== 'ended' && (!zhk || o.appliesTo.projectIds.includes(zhk)));
  return sortOffers(list, cat.asOf).slice(0, limit);
}

/**
 * Конец последней акции B15 (20 §20.3 «пусто — блока нет», 70 §70.6.4 п. 1): секция «Особые условия» страницы — с
 * `data-end` и `data-before` = этой дате (дата уже в Base dates.end через offerDates) — после неё прячется целиком, с H2
 * и «Все акции». undefined — акций нет, секции нет. T17 (buy), T01 и T03 (complex)
 */
export const offersLastEnd = (zhk?: ProjectId, limit = 3, cat: Catalog = getCatalog()): string | undefined =>
  offersOf(zhk, limit, cat)
    .map((o) => o.end)
    .sort()
    .at(-1);

/**
 * Даты предохранителя D83 для Base dates: start — старт «скоро» (чип «с …» → «до …»), end — конец идущих и будущих
 * (карточка и лоты прячутся, «Действует до» → «Акция завершилась»). Завершённые на сборке дат не дают: их текст уже финальный.
 */
export function offerDates(list: readonly Dated[], asOf: string): { start: string[]; end: string[] } {
  const live = list.filter((o) => offerState(o, asOf) !== 'ended');
  return {
    start: live.filter((o) => o.start > asOf).map((o) => o.start),
    end: live.map((o) => o.end),
  };
}

/**
 * Обложка `OfferCard` (90 «Обложки акций», ревью сайта r1 desktop P1-6): кадр по теме акции, не повтор `{zhk}-EXT` hero и
 * карточки ЖК; акции вне таблицы — `{zhk}-EXT`
 */
const OFFER_COVER: Readonly<Record<string, string>> = { 'vl-pervye-20': 'vl-EXT', 'tz-terrasy-5': 'tz-INT1', 'oy-parking-30': 'G-PARK' };
export const offerCover = (o: { id: string; appliesTo: { projectIds: readonly string[] } }): string =>
  OFFER_COVER[o.id] ?? `${o.appliesTo.projectIds[0]}-EXT`;

/** Чип: «−5 % · до 01.03.2027»; до старта — «−3 % · с 14.11.2026» (70 §70.6.4) */
export function chipText(o: Omit<Dated, 'id'> & { chip: string }, when: 'before' | 'after'): string {
  const d = (iso: string) => iso.split('-').reverse().join('.');
  return when === 'after' ? o.chip.replace('{end:date}', d(o.end)) : o.chip.replace(/до \{end:date\}/, `с ${d(o.start)}`);
}

const zhkName = (id: ProjectId, cat: Catalog) => cat.projects.find((p) => p.id === id)?.name ?? id;
/** Организатор — юрлицо застройщика (developerName, 70 §70.6.1) */
export const offerOrganizer = (o: Promo, cat: Catalog = getCatalog()) => {
  const dev = cat.developers.find((d) => d.id === o.organizer);
  if (!dev) throw new Error(`offers: нет организатора ${o.organizer} акции ${o.id}`);
  return dev.legalName;
};

/** Предмет скидки родительным падежом: «квартиры», «машино-места» */
const objectOf = (o: Promo) =>
  o.appliesTo.kinds.includes('parking') ? 'машино-места' : o.appliesTo.kinds.includes('townhouse') ? 'дома' : 'квартиры';

/** На что действует: из appliesTo и проекта (без чисел, кроме limit — «20 квартир» статично, D54) */
export function offerTarget(o: Promo, cat: Catalog = getCatalog()): string {
  const z = `ЖК «${zhkName(o.appliesTo.projectIds[0]!, cat)}»`;
  const a = o.appliesTo;
  if (a.kinds.includes('parking')) return `Машино-место в подземном паркинге ${z} при покупке квартиры в этом ЖК`;
  if (a.features?.includes('terrace')) return `Квартиры с террасой в ${z}`;
  if (o.limit) return `${o.limit} квартир 1-й очереди ${z} из списка акции`;
  return `Квартиры в ${z}`;
}

/** Как получить — из правила акции (бронь и ДДУ в срок) */
export function offerHow(o: Promo): string {
  if (o.appliesTo.kinds.includes('parking')) return 'Купите квартиру и машино-место и подпишите оба ДДУ в срок акции';
  if (o.limit) return 'Запросите бронь в срок акции и подпишите ДДУ в срок брони';
  return 'Подпишите ДДУ в срок акции — цена со скидкой указана в карточке квартиры';
}

export interface OfferRow {
  dt: string;
  dd: string;
}
/** Строки <dl> T20 (70 §70.6.3): размер первой строкой · срок · на что · как получить · ограничения · организатор */
export function offerRows(o: Promo, cat: Catalog = getCatalog()): OfferRow[] {
  const limit = o.limit ? ` Количество — ${o.limit} квартир.` : '';
  return [
    { dt: 'Размер', dd: `${formatNumber(o.discount.value)} % от цены ${objectOf(o)}` },
    { dt: 'Срок', dd: `С ${dateLong(o.start)} по ${dateLong(o.end)} включительно` },
    { dt: 'На что', dd: offerTarget(o, cat) },
    { dt: 'Как получить', dd: offerHow(o) },
    { dt: 'Ограничения', dd: `Не суммируется с другими акциями. Действует при любом способе оплаты.${limit}` },
    { dt: 'Организатор', dd: offerOrganizer(o, cat) },
  ];
}

/** Кто участвует: квартиры со скидкой (по promoIds генератора), планировки presale или паркинг */
export type OfferScope = { kind: 'lots'; zhk: ProjectId } | { kind: 'plans'; zhk: ProjectId } | { kind: 'parking'; zhk: ProjectId };
export function offerScope(o: Promo, cat: Catalog = getCatalog()): OfferScope {
  const zhk = o.appliesTo.projectIds[0]!;
  if (o.appliesTo.kinds.includes('parking')) return { kind: 'parking', zhk };
  const p = cat.projects.find((x) => x.id === zhk);
  const presale = cat.phases.some((ph) => ph.projectId === zhk && ph.saleState === 'presale') && !lotsOf({ projectId: zhk }, cat).length;
  return p && presale ? { kind: 'plans', zhk } : { kind: 'lots', zhk };
}

/** До n свободных квартир акции: дешевле — раньше (выдача T20, 20 §20.16) */
export function offerLots(o: Promo, n = 8, cat: Catalog = getCatalog()) {
  return lotsOf({ projectId: o.appliesTo.projectIds[0]! }, cat)
    .filter((u) => u.promoIds.includes(o.id))
    .sort((a, b) => a.price - b.price || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((u) => lotView(u, cat));
}

/** Планировки presale ЖК акции — до n (ВЛ: «на T20 — планировки», 70 §70.6.2) */
export const offerPlans = (o: Promo, n = 6, cat: Catalog = getCatalog()) => plansOf(o.appliesTo.projectIds[0]!, cat).slice(0, n);

/**
 * Квартиры акции с лимитом (10 §10.19, D54: `vl-pervye-20` — `limit` первых по price ↑, id ↑ среди appliesTo в очередях
 * не concept). До продаж лотов на сайте нет (presale) — список публикуем номерами (ревью сайта r1 business № 9: «список
 * назовёт менеджер» — условия не раскрыты). Без limit — пусто: участники — LotCard по promoIds.
 */
export function offerUnits(o: Promo, cat: Catalog = getCatalog()) {
  const a = o.appliesTo;
  if (!o.limit) return [];
  return lotsOf({ scope: 'all' }, cat)
    .filter(
      (u) =>
        a.projectIds.includes(u.projectId) &&
        (a.kinds as string[]).includes(u.kind) &&
        u.saleState !== 'concept' &&
        (!a.formats || a.formats.includes(u.format as 'flat')) &&
        (!a.features || a.features.every((f) => u.features.includes(f))),
    )
    .sort((x, y) => x.price - y.price || x.id.localeCompare(y.id))
    .slice(0, o.limit);
}

export interface OfferList {
  /** «В акции 20 квартир по планировке «…» на 2–3 этажах домов 1, 2 и 3.» */
  lede: string;
  floors: number[];
  /** строка таблицы — дом, ячейки — номера квартир по этажам */
  rows: { house: string; cells: number[][] }[];
  /** планировки участников — PlanCard */
  plans: string[];
}
/** Список квартир акции таблицей «дом × этаж» и строкой-сводкой; null — списка нет */
export function offerList(o: Promo, cat: Catalog = getCatalog()): OfferList | null {
  const units = offerUnits(o, cat);
  if (!units.length) return null;
  const floors = [...new Set(units.map((u) => u.floor))].sort((x, y) => x - y);
  const houses = cat.buildings.filter((b) => units.some((u) => u.buildingId === b.id)).sort((x, y) => x.n - y.n);
  const plans = [...new Set(units.map((u) => u.floorPlanId))];
  const and = (xs: (string | number)[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} и ${xs.at(-1)}` : `${xs[0]}`);
  const n = units.length;
  const what = and(plans.map((id) => `«${planView(id, cat).title}»`));
  const fl = floors.length > 1 ? `${floors[0]}–${floors.at(-1)} этажах` : `${floors[0]}-м этаже`;
  const hs = houses.length > 1 ? `домов ${and(houses.map((b) => b.n))}` : `дома ${houses[0]!.n}`;
  return {
    lede: `В акции ${n} ${pluralForm(n, FORMS.apartment)} по ${plans.length > 1 ? 'планировкам' : 'планировке'} ${what} на ${fl} ${hs}.`,
    floors,
    rows: houses.map((b) => ({
      house: b.name,
      cells: floors.map((f) =>
        units
          .filter((u) => u.buildingId === b.id && u.floor === f)
          .map((u) => u.number)
          .sort((x, y) => x - y),
      ),
    })),
    plans,
  };
}
