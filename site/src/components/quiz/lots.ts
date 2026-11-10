// Строки catalog.<hash>.json v3 (D18, 10 §10.14) → лоты подбора MatchLot (80 §80.10.3) и годы сдачи для шага «Когда
// въезжать». Корзины бюджета — quizBuckets() data целиком (buckets, vipFrom; 10 §10.26 = 80 §80.10.2 — одна функция на
// сайт, ревью r2 spec P2-6, r3 spec P2-8): своей раскладки границ у зоны нет. Без zod и данных — модуль читают остров
// (клиент) и Quiz.astro (SSR, тот же JSON).
import type { ClientCatalog } from '~/types/catalog';
import type { MatchLot } from '~/lib/match';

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

/** Годы ввода строящихся очередей со свободными квартирами — по возрастанию */
export const quizYears = (lots: readonly MatchLot[]): number[] =>
  [...new Set(lots.flatMap((l) => (l.free && l.ready ? [Number(l.ready.slice(0, 4))] : [])))].sort((a, b) => a - b);
