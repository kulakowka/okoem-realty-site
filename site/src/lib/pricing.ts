// Цена лота (10 §10.9): ppm = round100(base · Π eff(K)), eff(K) = 1 + λ·(K − 1), порядок множителей фиксирован.
// Одна цена при любом способе оплаты (D11): скидки — только акциями, нейтральными к оплате; отделка — другой товар.
// Чистые функции без данных: их импортируют генератор (Node), load.ts и тесты.
import type { FinishId, KLayout, ViewId } from '../types/catalog.ts';

/** Скидки за способ оплаты запрещены (D11) — флаг для гейтов и текстов */
export const allowPaymentMethodDiscount = false;

export const K_VIEW: Readonly<Record<ViewId, number>> = {
  water: 1.08,
  valley: 1.08,
  forest: 1.05,
  ravine: 1.05,
  park: 1.04,
  meadow: 1.04,
  yard: 1,
  street: 0.96,
};
export const K_LAYOUT: Readonly<Record<KLayout, number>> = {
  std: 1,
  corner: 1.02,
  through: 1.03,
  garden: 1.06,
  terrace: 1.08,
  villa: 1.1,
  ph: 1.2,
  ph2: 1.22,
  th: 1,
  thEnd: 1.12,
  roof: 1,
  roofCorner: 1.04,
};

export const round100 = (x: number) => Math.round(x / 100) * 100;
export const round1 = (x: number) => Math.round(x * 10) / 10;
export const round2 = (x: number) => Math.round(x * 100) / 100;
/**
 * Наружное помещение в общей площади (D90, SPEC §6.6): area·k до сотых, половина — вверх (2,01 × 0,5 = 1,005 → 1,01;
 * без поправки двоичная дробь даёт 1,00). Эту строку видит покупатель в экспликации T08 — от неё считается остаток.
 */
export const outdoorPart = (o: { area: number; k: number }) => Math.round(o.area * o.k * 100 + 1e-7) / 100;
export const eff = (k: number, lambda: number) => 1 + lambda * (k - 1);

/** Этаж: 1 — 0,97; 2 — 0,985; ≥ 3 — 1 + 0,006·(эт − 3), верхний — ещё +0,03. ТХ и ДнК — 1 (их не передают) */
export function kFloor(floor: number, floors: number): number {
  if (floor === 1) return 0.97;
  if (floor === 2) return 0.985;
  return 1 + 0.006 * (floor - 3) + (floor === floors ? 0.03 : 0);
}

/** Вид: максимум по сторонам лота; ДнК — долина */
export const kView = (views: readonly ViewId[]) => Math.max(...views.map((v) => K_VIEW[v]));

/** Площадь: clamp(1 + slope·(anchor − areaNominal), 0,93, 1,06), без anchor — 1 */
export function kArea(areaNominal: number, anchor?: number, slope?: number): number {
  if (anchor === undefined || slope === undefined) return 1;
  return Math.min(1.06, Math.max(0.93, 1 + slope * (anchor - areaNominal)));
}

/** Шум: стояк ±1 % (u₁ — на стояк) × лот ±0,05 % (u₂) */
export const noise = (u1: number, u2: number) => (0.99 + 0.02 * u1) * (0.9995 + 0.001 * u2);

/**
 * ppm от базы и множителей в порядке [K_floor, K_view, K_layout, K_area, K_section, noise] (10 §10.9).
 * Чистая функция: фикстурам pricing.test.ts лот не нужен.
 */
export const ppmFrom = (base: number, lambda: number, ks: readonly number[]) => round100(ks.reduce((acc, k) => acc * eff(k, lambda), base));

/** Цена: фактическая площадь × ppm */
export const priceOf = (area: number, ppm: number) => Math.round(area * ppm);

/** Акция-процент (10 §10.9): ppm и цена со скидкой, priceOld — по базе; только у лота под активной акцией */
export function discounted(area: number, ppmBase: number, pct: number): { ppm: number; price: number; priceOld: number } {
  const ppm = round100(ppmBase * (1 - pct / 100));
  return { ppm, price: priceOf(area, ppm), priceOld: priceOf(area, ppmBase) };
}

/** База ppm лота: под акцией — из priceOld (round100 восстанавливает точно), иначе ppm */
export const ppmBaseOf = (l: { area: number; ppm: number; priceOld?: number | null }) =>
  l.priceOld ? round100(l.priceOld / l.area) : l.ppm;

/** Опции отделки: цена + round(area · ppmAdd) по каждому апгрейду ЖК */
export function finishOptions(price: number, area: number, upgrades: readonly { id: FinishId; ppmAdd: number }[]) {
  return upgrades.map((u) => ({ id: u.id, ppmAdd: u.ppmAdd, total: price + Math.round(area * u.ppmAdd) }));
}

/** НДС: жильё — 0, коммерция, паркинг, кладовые — 22 % (цены с НДС, 10 §10.13) */
export const VAT_COMMERCIAL = 0.22;
export const priceExVat = (price: number, vatRate: number) => Math.round(price / (1 + vatRate));
