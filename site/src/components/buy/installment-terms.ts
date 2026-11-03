// Условия рассрочки очередей (10 §10.18.6, D50): только sale, `installment` в projects.yaml, срок ≥ 3 мес. до квартала
// ввода. Только сборка: острову уходит InstQueue[] в data-json. Даты — после lib/legend.ts (сдвинутые).
import { getCatalog } from '~/lib/catalog/load';
import { quarterText } from '~/lib/format';
import { maxMonths, MIN_MONTHS } from '~/lib/installment';

/** Очередь в калькуляторе рассрочки */
export interface InstQueue {
  id: string;
  /** «Тихий затон, 1-я очередь» */
  label: string;
  /** дата взноса: max(asOf, salesStart) */
  start: string;
  /** наибольший срок, мес. */
  max: number;
  downMin: number;
  /** «II кв. 2027» — ввод */
  ready: string;
}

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
    label: `${zhk?.name ?? ph.projectId}${several ? `, ${ph.n}-я очередь` : ''}`,
    start,
    max,
    downMin: ph.installment.downMinPct,
    ready: quarterText(ph.readyQuarter),
  };
}

/** Все очереди с рассрочкой — порядок данных */
export const installmentQueues = (cat = getCatalog()) =>
  cat.phases.map((p) => installmentQueue(p.id, cat)).filter((q): q is InstQueue => q !== null);
