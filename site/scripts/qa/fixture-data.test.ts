import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIXTURE_LOTS, FIXTURES, isFixture } from '../../e2e/fixture-data.ts';

interface Lot {
  id: string;
  status: string;
  number: number;
  buildingId: string;
  price: number;
}
/** Значение `fav.v1` / `cmp.v1` (80 §80.12) */
interface Stored {
  readonly v: number;
  readonly items: readonly { readonly id: string; readonly t: number; readonly p?: number; readonly l?: string }[];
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
  it('формат 80 §80.12: fav.v1 — {id, t, p, l}, cmp.v1 — {id, t}; новые первыми; снимки p и l = лот каталога', () => {
    for (const [key, f] of Object.entries(FIXTURES))
      for (const [store, v] of Object.entries(f.local) as [string, Stored][]) {
        const { items } = v;
        const fields = store === 'fav.v1' ? ['id', 'l', 'p', 't'] : ['id', 't'];
        for (const it of items) expect(Object.keys(it).sort(), `${key} ${store}`).toEqual(fields);
        for (const it of items.filter((x) => x.p !== undefined))
          expect(it.p, `${key} ${it.id}: p — цена при добавлении`).toBe(tz.lots.find((l) => l.id === it.id)!.price);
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
  it('каждый fixture в templates.json объявлен; T29 избранное и сравнение — с фикстурой (§6.1)', () => {
    for (const t of templates.filter((x) => x.fixture)) expect(isFixture(t.fixture!), t.fixture).toBe(true);
    const by = (url: string) => (templates as { url?: string; fixture?: string }[]).find((x) => x.url === url)?.fixture;
    expect(by('/izbrannoe/')).toBe('fav-2');
    expect(by('/sravnenie/')).toBe('cmp-2');
  });
});
