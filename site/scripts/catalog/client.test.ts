// Клиентский catalog.<hash>.json v3 (D18, 10 §10.14): 670 строк, 627 свободных, поля = LotView, слоты = SSR, ≤ 16 КБ br.
import { brotliCompressSync, constants } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { ANCHOR, legendAt } from '../../src/lib/legend.ts';
import { familyLimitPrice, lotView, zhkView } from '../../src/lib/catalog/indexes.ts';
import { loadCatalog } from '../../src/lib/catalog/load.ts';
import { lotSlots, slotLotOf, slotLotOfRow } from '../../src/lib/catalog/status.ts';
import { CLIENT_COLS, FEATURES, FINISH_IDS, VIEW_IDS } from '../../src/types/catalog.ts';
import { clientCatalog } from './client-json.ts';

// clientCatalog(cat) — только переданный каталог: второй getCatalog() на эпохе из env — ошибка (ревью r1 10.11)
vi.mock('../../src/lib/catalog/load.ts', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/catalog/load.ts')>()),
  getCatalog: () => {
    throw new Error('getCatalog() в clientCatalog — нужен переданный cat');
  },
}));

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
  it('каждая строка = LotView SSR по всем колонкам и словарям (10 §10.14)', () => {
    const byUrl = new Map(cat.lots.filter((l) => l.hasPage).map((l) => [lotView(l.id, cat).url, lotView(l.id, cat)]));
    const zhks = new Map(c.dict.zk.map((z) => [z[0], zhkView(z[0], cat)]));
    const set = <T>(dict: readonly T[], m: number) => dict.filter((_, k) => m & (1 << k));
    for (const { i, url } of views) {
      const v = byUrl.get(url);
      const r = c.rows[i] ?? [];
      expect(v, url).toBeDefined();
      if (!v) continue;
      const b = c.dict.b[col(r, 'b') ?? -1];
      const fp = c.dict.fp[col(r, 'fp') ?? -1];
      const pm = col(r, 'pm') ?? 0;
      // строка, раскрытая через словари; тип держит полноту: колонка без проверки — ошибка astro check
      const got: Record<(typeof CLIENT_COLS)[number], unknown> = {
        b: b && [b[0], c.dict.zk[b[1]]?.[0], b[2], b[3], b[4], b[5], b[6], b[7]],
        n: col(r, 'n'),
        f: col(r, 'f'),
        fp: fp && [...fp],
        m: col(r, 'm'),
        a10: col(r, 'a10'),
        price: col(r, 'price'),
        po: col(r, 'po'),
        st: col(r, 'st'),
        fin: c.dict.fin[col(r, 'fin') ?? -1],
        vw: set(c.dict.vw, col(r, 'vw') ?? 0),
        vs: c.dict.vw[col(r, 'vs') ?? -1],
        hz: col(r, 'hz'),
        sec: col(r, 'sec'),
        sun: col(r, 'sun'),
        ft: set(c.dict.ft, col(r, 'ft') ?? 0),
        // ровно один бит, его номер — строка словаря pm с id, чипом и сроком этой акции
        pm: pm === 0 ? null : Number.isInteger(Math.log2(pm)) ? c.dict.pm[Math.log2(pm)] : `биты ${pm}`,
        pl: col(r, 'pl'),
      };
      const want: typeof got = {
        b: [
          v.building.id,
          v.zhk.id,
          v.building.n,
          v.readyQuarter,
          v.queue.saleState,
          v.kind === 'townhouse' ? 't' : 'k',
          v.building.floors,
          v.keysByDdu,
        ],
        n: v.number,
        f: v.floor,
        fp: [v.plan.floorPlanId, v.plan.layoutId, v.rooms, v.euro ? 1 : 0, v.bedrooms, v.levels, v.roomsLegal ?? 0],
        m: v.plan.mirrored ? 1 : 0,
        a10: Math.round(v.area * 10),
        price: v.price,
        po: v.priceOld ?? 0,
        st: v.status === 'reserved' ? 1 : 0,
        fin: v.finish,
        vw: VIEW_IDS.filter((x) => v.views.includes(x)),
        vs: v.view.side,
        hz: Math.round(v.view.horizonKm * 10),
        sec: Math.round(v.view.openSectorDeg / 5),
        sun: Math.round(v.view.sunHoursMarch * 10),
        ft: FEATURES.filter((x) => v.features.includes(x)),
        pm: v.promo && [v.promo.slug, v.promo.chip, v.promo.end],
        pl: v.plotArea ?? 0,
      };
      expect(got, url).toEqual(want);
      expect(v.status === 'free' || v.status === 'reserved', url).toBe(true);
      const z = zhks.get(v.zhk.id);
      expect(c.dict.zk[b?.[1] ?? -1], url).toEqual(z && [z.id, z.slug, z.finishUpgrades.map((x) => FINISH_IDS.indexOf(x)), z.name]);
    }
    // b и fp — без лишних строк; pm — все идущие акции (и не жилья: «−30 % на машино-место» ОЯ), номер бита = порядок
    expect(new Set(c.rows.map((r) => col(r, 'b'))).size).toBe(c.dict.b.length);
    expect(new Set(c.rows.map((r) => col(r, 'fp'))).size).toBe(c.dict.fp.length);
    expect(c.dict.pm.map((x) => x[0])).toEqual(cat.offers.filter((o) => o.start <= cat.asOf && cat.asOf <= o.end).map((o) => o.id));
    expect([c.dict.fin, c.dict.vw, c.dict.ft]).toEqual([FINISH_IDS, VIEW_IDS, FEATURES]);
  });
  it('fam = familyLimitPrice(cat) того же каталога: clientCatalog() чистая, getCatalog() не зовёт (мок бросает)', () => {
    expect(c.fam).toBe(familyLimitPrice(cat));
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
