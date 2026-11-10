// Скрипт prebuild client.mjs (ревью data r3 adversary P2-3, Q10): пока convert не зовёт quizBuckets() в SSR, это
// единственная точка, где самопроверка корзин квиза роняет сборку. Каталог подменяется, запись файла — тоже.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { isUnit, loadCatalog, type Catalog } from '../../src/lib/catalog/load.ts';

const state = vi.hoisted(() => ({ cat: undefined as Catalog | undefined, written: [] as string[] }));
vi.mock('../../src/lib/catalog/load.ts', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/catalog/load.ts')>()),
  getCatalog: () => state.cat,
}));
vi.mock('node:fs', async (orig) => ({
  ...(await orig<typeof import('node:fs')>()),
  mkdirSync: () => undefined,
  writeFileSync: (file: string) => void state.written.push(String(file)),
}));

const demo = loadCatalog(legendAt(ANCHOR));
/** Запуск скрипта на каталоге: заново, как отдельный процесс prebuild */
async function run(cat: Catalog): Promise<string[]> {
  state.cat = cat;
  state.written = [];
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.resetModules();
  try {
    await import('./client.mjs');
    return log.mock.calls.map((c) => String(c[0]));
  } finally {
    log.mockRestore();
  }
}
afterEach(() => vi.resetModules());

describe('client.mjs — самопроверка квиза в prebuild', () => {
  it('демо: catalog.json записан, в логе — корзины квиза', async () => {
    const log = await run(demo);
    expect(state.written).toEqual([expect.stringMatching(/\/src\/\.generated\/catalog\.json$/)]);
    expect(log.at(-1)).toBe('[catalog] квиз: 7 корзин, границы 14 · 18 · 21 · 25 · 50 · 80 млн, VIP с 80');
  });
  it('корзины с нарушением — исключение (ненулевой код prebuild), файл не записан', async () => {
    // в [50; 80) млн остаются 2 свободных лота (остальные 5 — сняты с продажи): квантили те же, одно нарушение
    const mid = demo.lots.filter(isUnit).filter((u) => u.inSale && u.price >= 50e6 && u.price < 80e6);
    const drop = new Set(
      mid
        .sort((a, b) => a.price - b.price)
        .slice(2)
        .map((u) => u.id),
    );
    const bad = { ...demo, lots: demo.lots.map((l) => (isUnit(l) && drop.has(l.id) ? { ...l, inSale: false } : l)) };
    await expect(run(bad)).rejects.toThrow(
      /^\[quiz\] корзины бюджета на 2026-11-01 \(80 §80\.10\.2\): \[50; 80\) млн — 2 лота, в не-VIP нужно ≥ 3$/,
    );
    expect(state.written).toEqual([]);
  });
});
