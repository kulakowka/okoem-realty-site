// Строки catalog.<hash>.json v3 (D18, 10 §10.14) → лоты подбора MatchLot (80 §80.10.3) и варианты шагов: корзины
// бюджета — по границам data (quizBuckets() lib/catalog/indexes.ts, 10 §10.26 = 80 §80.10.2 — одна функция на сайт;
// ревью r2 spec P2-6), годы сдачи — из того же снимка. Без zod и данных — модуль читают остров (клиент) и Quiz.astro
// (SSR, тот же JSON).
import type { ClientCatalog } from '~/types/catalog';
import type { MatchLot } from '~/lib/match';
import type { QuizData } from './quiz.config';

/** Корзины бюджета по границам data: [0, e₁], [e₁, e₂] … [eₙ, ∞); VIP — первая с нижней границей ≥ порога (−1 — нет) */
export function bucketsOf(edges: readonly number[], vipFrom: number): { buckets: [number, number | null][]; vip: number } {
  const buckets = [0, ...edges].map((e, i): [number, number | null] => [e, edges[i] ?? null]);
  return { buckets, vip: buckets.findIndex(([min]) => min >= vipFrom) };
}

/** Лот подбора + индекс строки JSON (для слотов карточки slotLotOfRow) */
export interface QuizLot extends MatchLot {
  i: number;
}

const bits = (m: number, dict: readonly string[]) => dict.filter((_, j) => m & (1 << j));

export function quizLots(c: ClientCatalog): QuizLot[] {
  const k = Object.fromEntries(c.cols.map((n, i) => [n, i])) as Record<ClientCatalog['cols'][number], number>;
  return c.rows.map((r, i) => {
    const col = (n: keyof typeof k) => r[k[n]] ?? 0;
    const b = c.dict.b[col('b')];
    const fp = c.dict.fp[col('fp')];
    const zk = b && c.dict.zk[b[1]];
    if (!b || !fp || !zk) throw new Error(`catalog.json: строка ${i} без словаря`);
    const built = b[4] === 'built';
    return {
      i,
      id: `${b[0]}-${col('n')}`,
      zhk: zk[0],
      plan: fp[0],
      price: col('price'),
      ppm: Math.round(col('price') / (col('a10') / 10)),
      bedrooms: fp[4],
      free: col('st') === 0,
      built,
      ready: built ? null : b[3],
      floor: col('f'),
      floors: b[6],
      views: bits(col('vw'), c.dict.vw),
      features: bits(col('ft'), c.dict.ft),
      finish: c.dict.fin[col('fin')] ?? 'none',
    };
  });
}

/** Варианты шагов: корзины по границам data, годы ввода строящихся очередей со свободными квартирами */
export function quizData(lots: readonly MatchLot[], edges: readonly number[], vipFrom: number): QuizData & { vip: number } {
  const free = lots.filter((l) => l.free);
  const years = [...new Set(free.flatMap((l) => (l.ready ? [Number(l.ready.slice(0, 4))] : [])))].sort((a, b) => a - b);
  return { ...bucketsOf(edges, vipFrom), years };
}
