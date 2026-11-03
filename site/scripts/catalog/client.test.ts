// Клиентский catalog.<hash>.json v3 (D18, 10 §10.14): 670 строк, 627 свободных, поля = LotView, слоты = SSR, ≤ 16 КБ br.
import { brotliCompressSync, constants } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { lotView } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { lotSlots, slotLotOf, slotLotOfRow } from '../../src/lib/catalog/status.ts';
import { CLIENT_COLS, FEATURES, VIEW_IDS } from '../../src/types/catalog.ts';
import { clientCatalog } from './client-json.ts';

const cat = loadCatalog(legendAt(ANCHOR));
const c = clientCatalog(cat);
const json = JSON.stringify(c);
const col = (row: number[], name: (typeof CLIENT_COLS)[number]) => row[CLIENT_COLS.indexOf(name)];
const views = c.rows.map((_, i) => {
  const b = c.dict.b[col(c.rows[i] ?? [], 'b') ?? 0];
  const kind = b?.[5] === 't' ? 'taunhaus' : 'kvartira';
  const zk = c.dict.zk[b?.[1] ?? 0];
  return { i, url: `/zhk/${zk?.[1]}/${kind}/${kind === 'taunhaus' ? 't' : 'k'}${b?.[2]}-${col(c.rows[i] ?? [], 'n')}/` };
});

describe('catalog.json v3', () => {
  it('670 строк (D6), 627 свободных, 3 ТХ; порядок sg, sl, tz, oy → корпус → номер', () => {
    expect(c.rows).toHaveLength(670);
    expect(c.rows.filter((r) => col(r, 'st') === 0)).toHaveLength(627);
    expect(c.dict.b.filter((b) => b[5] === 't').length).toBeGreaterThan(0);
    expect(c.dict.zk.map((z) => z[0])).toEqual(['sg', 'sl', 'tz', 'oy']);
    expect(c.fam).toBe(18_750_000);
    expect([c.v, c.asOf, c.cols]).toEqual([3, '2026-11-01', CLIENT_COLS]);
  });
  it('≤ 16 КБ br (ориентир ≈ 8,5), парсинг быстрый', () => {
    const br = brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
    expect(br).toBeLessThanOrEqual(16 * 1024);
    const t = performance.now();
    JSON.parse(json);
    expect(performance.now() - t).toBeLessThan(20);
  });
  it('каждая строка = LotView SSR: URL, цена, площадь, вид, признаки, акция', () => {
    const byUrl = new Map(cat.lots.filter((l) => l.hasPage).map((l) => [lotView(l.id, cat).url, lotView(l.id, cat)]));
    for (const { i, url } of views) {
      const v = byUrl.get(url);
      const r = c.rows[i] ?? [];
      expect(v, url).toBeDefined();
      if (!v) continue;
      expect(col(r, 'price')).toBe(v.price);
      expect(col(r, 'po')).toBe(v.priceOld ?? 0);
      expect(col(r, 'a10')).toBe(Math.round(v.area * 10));
      expect(col(r, 'f')).toBe(v.floor);
      expect(c.dict.fp[col(r, 'fp') ?? 0]?.[0]).toBe(v.plan.floorPlanId);
      expect(col(r, 'm')).toBe(v.plan.mirrored ? 1 : 0);
      expect(VIEW_IDS[col(r, 'vs') ?? 0]).toBe(v.view.side);
      expect(col(r, 'sun')).toBe(Math.round(v.view.sunHoursMarch * 10));
      expect(col(r, 'ft')).toBe(v.features.reduce((m, f) => m | (1 << FEATURES.indexOf(f)), 0));
      expect((col(r, 'pm') ?? 0) > 0).toBe(v.promo !== null);
      expect(col(r, 'pl')).toBe(v.plotArea ?? 0);
    }
  });
  it('lotSlots клиента = SSR побайтно на всех 670 строках (D18)', () => {
    const byUrl = new Map(cat.lots.filter((l) => l.hasPage).map((l) => [lotView(l.id, cat).url, lotView(l.id, cat)]));
    for (const { i, url } of views) {
      const v = byUrl.get(url);
      if (!v) throw new Error(url);
      expect(lotSlots(slotLotOfRow(c, i)), url).toEqual(lotSlots(slotLotOf(v)));
    }
  });
  it('на другой эпохе — та же форма, asOf сдвинут', () => {
    const later = clientCatalog(loadCatalog(legendAt('2027-02-01')));
    expect([later.asOf, later.rows.length, later.dict.b.find((b) => b[0] === 'tz-k1')?.[3]]).toEqual(['2027-02-01', 670, '2027-Q3']);
  });
});
