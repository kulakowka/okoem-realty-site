import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIXTURE_LOTS, FIXTURES, isFixture } from '../../e2e/fixture-data.ts';

interface Lot {
  id: string;
  status: string;
  number: number;
  buildingId: string;
}
/** Значение `fav.v1` / `cmp.v1` (80 §80.12) */
interface Stored {
  readonly v: number;
  readonly items: readonly { readonly id: string; readonly t: number; readonly l?: string }[];
}
const tz = JSON.parse(readFileSync(new URL('../../src/data/catalog/tz.json', import.meta.url), 'utf8')) as { lots: Lot[] };
const templates = JSON.parse(readFileSync(new URL('../../src/data/templates.json', import.meta.url), 'utf8')) as { fixture?: string }[];

describe('e2e/fixture-data: хранилище эталонов (60 §60.15.3)', () => {
  it('лоты фикстур — свободные квартиры каталога (D7: каталог детерминирован)', () => {
    for (const id of FIXTURE_LOTS)
      expect(
        tz.lots.find((l) => l.id === id),
        id,
      ).toMatchObject({ id, status: 'free' });
  });
  it('формат 80 §80.12: {v:1, items:[{id, t}]}, новые первыми; снимок l совпадает с лотом', () => {
    for (const [key, f] of Object.entries(FIXTURES))
      for (const v of Object.values(f.local) as readonly Stored[]) {
        const { items } = v;
        expect(v.v, key).toBe(1);
        expect(
          items.map((x) => x.t),
          key,
        ).toEqual([...items.map((x) => x.t)].sort((a, b) => b - a));
        for (const it of items.filter((x) => x.l)) {
          const lot = tz.lots.find((l) => l.id === it.id)!;
          expect(it.l).toMatch(new RegExp(`^Кв\\. ${lot.number}, корп\\. ${lot.buildingId.split('-k')[1]} · `));
        }
      }
  });
  it('каждый fixture в templates.json объявлен', () => {
    for (const t of templates.filter((x) => x.fixture)) expect(isFixture(t.fixture!), t.fixture).toBe(true);
  });
});
