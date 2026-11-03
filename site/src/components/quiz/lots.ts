// Строки catalog.<hash>.json v3 (D18, 10 §10.14) → лоты подбора MatchLot (80 §80.10.3) и варианты шагов из того же
// снимка: корзины бюджета, годы сдачи. Без zod и данных — модуль читают остров (клиент) и Quiz.astro (SSR, тот же JSON).
import type { ClientCatalog } from '~/types/catalog';
import { quizBuckets, type MatchLot } from '~/lib/match';
import type { QuizData } from './quiz.config';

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

/** Варианты шагов из свободных лотов: корзины (quizBuckets) и годы ввода строящихся очередей */
export function quizData(lots: readonly MatchLot[], vipFrom: number): QuizData & { vip: number } {
  const free = lots.filter((l) => l.free);
  const { buckets, vip } = quizBuckets(
    free.map((l) => l.price),
    vipFrom,
  );
  const years = [...new Set(free.flatMap((l) => (l.ready ? [Number(l.ready.slice(0, 4))] : [])))].sort((a, b) => a - b);
  return { buckets, years, vip };
}
