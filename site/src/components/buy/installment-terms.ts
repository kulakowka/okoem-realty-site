// Условия рассрочки очередей (10 §10.18.6, D50): только sale, `installment` в projects.yaml, срок ≥ 3 мес. до квартала
// ввода. Только сборка: острову уходит InstQueue[] в data-json. Даты — после lib/legend.ts (сдвинутые).
import type { ZhkId } from '~/types/contracts';
import { getCatalog } from '~/lib/catalog/load';
import { lotsOf } from '~/lib/catalog/indexes';
import { quarterText } from '~/lib/format';
import { maxMonths, MIN_MONTHS } from '~/lib/installment';

/** Очередь в калькуляторе рассрочки */
export interface InstQueue {
  id: string;
  /** ЖК очереди — context.zhk заявки «Обсудить рассрочку» */
  zhk: ZhkId;
  /** «Тихий затон, очередь 1» — подпись в выборе ЖК: узкий <select> (на 320 текст ≤ 194 px) — без «ввода», он подсказкой
   *  под полем, и без «-я» */
  label: string;
  /** дата взноса: max(asOf, salesStart) */
  start: string;
  /** наибольший срок, мес. */
  max: number;
  downMin: number;
  /** «II кв. 2027» — ввод */
  ready: string;
  /** «от» очереди — цена примера, пока поле цены не тронуто (смена ЖК в калькуляторе); 0 — квартир в продаже нет.
   *  У цены лота (fixed) не нужна — в data-json её нет */
  from?: number;
}

/** Самая дешёвая квартира очереди в продаже (одна цена при любой оплате, D11); нет — 0 */
const priceFrom = (id: string, cat = getCatalog()) =>
  lotsOf({ phaseId: id, kind: 'apartment' }, cat).reduce((m, u) => (m && m <= u.price ? m : u.price), 0);

/** Рассрочка очереди или null: built, presale, нет условий, срок < 3 мес. */
export function installmentQueue(id: string, cat = getCatalog()): InstQueue | null {
  const ph = cat.phases.find((p) => p.id === id);
  if (!ph || ph.saleState !== 'sale' || !ph.installment) return null;
  const start = ph.salesStart && ph.salesStart > cat.asOf ? ph.salesStart : cat.asOf;
  const max = maxMonths(start, ph.readyQuarter, ph.installment.maxMonths);
  if (max < MIN_MONTHS) return null;
  const zhk = cat.projects.find((p) => p.id === ph.projectId);
  const several = cat.phases.filter((p) => p.projectId === ph.projectId && p.saleState !== 'concept').length > 1;
  return {
    id,
    zhk: ph.projectId as ZhkId,
    label: `${zhk?.name ?? ph.projectId}${several ? `, очередь ${ph.n}` : ''}`,
    start,
    max,
    downMin: ph.installment.downMinPct,
    ready: quarterText(ph.readyQuarter),
    from: priceFrom(id, cat),
  };
}

/** Все очереди с рассрочкой — порядок данных */
export const installmentQueues = (cat = getCatalog()) =>
  cat.phases.map((p) => installmentQueue(p.id, cat)).filter((q): q is InstQueue => q !== null);

/** Очередь по умолчанию — с самым долгим сроком (самый мягкий график); при равенстве — первая в порядке данных */
export const defaultQueue = (q: readonly InstQueue[]) => q.reduce((b, x, i) => (x.max > q[b]!.max ? i : b), 0);

/** «От» очереди — цена примера T18 rassrochka */
export function queuePriceFrom(id: string, cat = getCatalog()): number {
  const p = priceFrom(id, cat);
  if (!p) throw new Error(`installment: в очереди ${id} нет квартир в продаже — цены примера нет`);
  return p;
}
