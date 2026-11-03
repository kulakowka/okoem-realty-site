// Цена (10 §10.9): 10 фикстур — точное равенство; множители, акция, отделка, НДС.
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from './legend.ts';
import { isUnit, loadCatalog } from './catalog/load.ts';
import {
  discounted,
  eff,
  finishOptions,
  kArea,
  kFloor,
  outdoorPart,
  ppmBaseOf,
  ppmFrom,
  priceExVat,
  priceOf,
  round100,
} from './pricing.ts';

// [base, λ, [K_floor, K_view, K_layout, K_area, K_section, noise], Π eff, ppm, площадь, цена]
const FIXTURES: [string, number, number, number[], number, number, number, number][] = [
  ['ОЯ L03 эт. 7/9, овраг', 290_000, 0.64, [1.024, 1.05, 1, 1.0262, 1.01, 1.0042], 1.0751, 311_800, 43.8, 13_656_840],
  ['ОЯ L03 эт. 8/9', 290_000, 0.64, [1.03, 1.05, 1, 1.0262, 1.01, 1.0038], 1.0789, 312_900, 43.8, 13_705_020],
  ['ОЯ L05 эт. 2/9, двор', 290_000, 0.64, [0.985, 1, 1, 1.0079, 0.99, 0.996], 0.9865, 286_100, 62.1, 17_766_810],
  ['ТЗ L13 эт. 8/9, вода', 328_000, 0.5, [1.03, 1.08, 1, 0.9758, 1.02, 0.996], 1.0511, 344_800, 72.1, 24_860_080],
  ['СГ L24 эт. 5/5, лес', 349_000, 0.55, [1.042, 1.05, 1.08, 1, 0.99, 1.006], 1.0951, 382_200, 148, 56_565_600],
  ['СЛ L30 эт. 6/6, парк', 653_000, 0.58, [1.048, 1.04, 1.22, 1, 1.02, 1.01], 1.2066, 787_900, 318, 250_552_200],
  ['ВЛ L31 эт. 2/4, двор', 465_000, 0.84, [0.985, 1, 1, 1, 0.98, 0.99], 0.9627, 447_600, 64, 28_646_400],
  ['ВЛ T04 торец, луг', 367_000, 0.6, [1, 1.04, 1.12, 1, 1, 1.002], 1.099, 403_300, 284, 114_537_200],
  ['ВЛ L39 ДнК, долина', 595_000, 1.0, [1, 1.08, 1.04, 1, 1.01, 1.003], 1.1378, 677_000, 316, 213_932_000],
  ['ВЛ L37 сити-вилла, эт. 1, луг', 465_000, 0.84, [0.97, 1.04, 1.1, 1, 1, 0.997], 1.0894, 506_600, 240, 121_584_000],
];

describe('ppmFrom — фикстуры 10 §10.9', () => {
  it.each(FIXTURES)('%s', (_, base, lambda, ks, prod, ppm, area, price) => {
    expect(ks.reduce((a, k) => a * eff(k, lambda), 1)).toBeCloseTo(prod, 4);
    expect(ppmFrom(base, lambda, ks)).toBe(ppm);
    expect(priceOf(area, ppm)).toBe(price);
  });
});

describe('множители', () => {
  it('K_floor: 1 — 0,97; 2 — 0,985; ≥ 3 — +0,006/эт., верхний +0,03', () => {
    expect(kFloor(1, 9)).toBe(0.97);
    expect(kFloor(2, 9)).toBe(0.985);
    expect(kFloor(7, 9)).toBeCloseTo(1.024, 10);
    expect(kFloor(9, 9)).toBeCloseTo(1.066, 10);
    expect(kFloor(5, 5)).toBeCloseTo(1.042, 10);
  });
  it('K_area: clamp 0,93–1,06, без anchor — 1', () => {
    expect(kArea(43.8, 70, 0.001)).toBeCloseTo(1.0262, 10);
    expect(kArea(36, 60, 0.002)).toBeCloseTo(1.048, 10);
    expect(kArea(10, 70, 0.01)).toBe(1.06);
    expect(kArea(186, 60, 0.002)).toBe(0.93);
    expect(kArea(100)).toBe(1);
  });
  it('round100 и eff', () => {
    expect(round100(311_785.4)).toBe(311_800);
    expect(eff(1.05, 0.64)).toBeCloseTo(1.032, 10);
  });
});

describe('акция, отделка, НДС (D11)', () => {
  it('акция-процент: ppm = round100(base·(1 − d)), priceOld = area·base; база восстанавливается', () => {
    const d = discounted(76.2, 360_400, 5);
    expect(d).toEqual({ ppm: 342_400, price: priceOf(76.2, 342_400), priceOld: priceOf(76.2, 360_400) });
    expect(ppmBaseOf({ area: 76.2, ...d })).toBe(360_400);
    expect(ppmBaseOf({ area: 76.2, ppm: 342_400 })).toBe(342_400);
  });
  it('отделка — другой товар: цена + round(area · ppmAdd), половина рубля — вверх', () => {
    expect(finishOptions(19_452_300, 64.2, [{ id: 'final', ppmAdd: 30_000 }])).toEqual([
      { id: 'final', ppmAdd: 30_000, total: 21_378_300 },
    ]);
    // 2,5 м² × 3 ₽ = 7,5 → 8 (floor дал бы 7); 2,3 × 3 = 6,9 → 7 (floor — 6)
    expect(finishOptions(100, 2.5, [{ id: 'final', ppmAdd: 3 }])[0]?.total).toBe(108);
    expect(finishOptions(100, 2.3, [{ id: 'design', ppmAdd: 3 }])[0]?.total).toBe(107);
    // у всех лотов каталога с опцией — своим расчётом от планировки ЖК (10 §10.13)
    const cat = loadCatalog(legendAt(ANCHOR));
    const bad = cat.lots.filter(isUnit).flatMap((u) => {
      const ups = cat.projects.find((p) => p.id === u.projectId)!.finish.upgrades;
      const want = ups.map((x) => u.price + Math.round(u.area * x.ppmAdd));
      return u.finishOptions.map((f) => f.total).join() === want.join() ? [] : [u.id];
    });
    expect(bad).toEqual([]);
  });
  it('цена без НДС 22 %', () => {
    expect(priceExVat(24_400_000, 0.22)).toBe(20_000_000);
  });
});

describe('outdoorPart (D90): area·k до сотых, половина — вверх', () => {
  it('сетка 0,50–60,00 м² × k 0,3 · 0,5 · 1 = десятичное округление (целые сотые и десятые, без двоичных дробей)', () => {
    const bad: string[] = [];
    for (const [k, tenths] of [
      [0.3, 3],
      [0.5, 5],
      [1, 10],
    ] as const)
      for (let cents = 50; cents <= 6000; cents++) {
        const want = Math.floor((cents * tenths + 5) / 10) / 100; // area·k·100 = cents·tenths/10 → половина вверх
        const got = outdoorPart({ area: cents / 100, k });
        if (got !== want) bad.push(`${cents / 100} × ${k}: ${got} ≠ ${want}`);
      }
    expect(bad).toEqual([]);
  });
  it('двоичная дробь не роняет половину: 1,65 × 0,3 = 0,495 → 0,50; 2,01 × 0,5 = 1,005 → 1,01', () => {
    expect(outdoorPart({ area: 1.65, k: 0.3 })).toBe(0.5);
    expect(outdoorPart({ area: 2.01, k: 0.5 })).toBe(1.01);
    expect(Math.round(2.01 * 0.5 * 100) / 100).toBe(1); // без поправки — 1,00
  });
});
