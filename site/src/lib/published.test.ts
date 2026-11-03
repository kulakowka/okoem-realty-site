// Реестр published() (D79, 50 §50.3–50.5, §50.11–50.12): гейты, посадочные = landings.json, lastmod (D93),
// lifecycle (below, 301), sitemap и карта сайта
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyLifecycle, firstSeen, indexable, pageCtx, parseLock, published, siteMap, type Pub } from './published.ts';
import { getCatalog } from './catalog/load.ts';
import { match } from './routes.ts';

const pages = published();
const asOf = getCatalog().asOf;
const landings = JSON.parse(readFileSync(new URL('../../seo/landings.json', import.meta.url), 'utf8')) as {
  pages: { path: string; t: string }[];
};

describe('published(): реестр', () => {
  it('пути уникальны, матчатся на свой T, отсортированы', () => {
    const paths = pages.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort()).toEqual(paths);
    for (const p of pages) expect(match(p.path)?.route.t, p.path).toBe(p.t === 'T16' && p.path === '/taunhausy/' ? 'T16' : p.t);
  });
  it('посадочные T05, T05t, T16 = landings.json pages (D94)', () => {
    const mine = pages.filter((p) => ['T05', 'T05t', 'T16'].includes(p.t)).map((p) => p.path);
    expect(mine.sort()).toEqual(landings.pages.map((r) => r.path).sort());
  });
  it('лоты — c с canonical на планировку; T09k — n; масштаб §5', () => {
    const lots = pages.filter((p) => p.t === 'T08' || p.t === 'T08t');
    expect(lots).toHaveLength(670);
    expect(lots.every((p) => p.ix === 'c' && p.canonical !== p.path && pages.some((x) => x.path === p.canonical && x.t === 'T07'))).toBe(
      true,
    );
    expect(pages.filter((p) => p.t === 'T07')).toHaveLength(50);
    expect(pages.filter((p) => p.t === 'T09k').every((p) => p.ix === 'n')).toBe(true);
    expect(pages.filter((p) => p.t === 'T03')).toHaveLength(5);
  });
  it('lastmod (D93): ≤ эпохи, только у страниц с источниками дат', () => {
    for (const p of pages) if (p.lastmod) expect(p.lastmod <= asOf && /^\d{4}-\d{2}-\d{2}$/.test(p.lastmod), p.path).toBe(true);
    for (const t of ['T03', 'T04', 'T07', 'T15', 'T19', 'T20', 'T24'])
      expect(
        pages.filter((p) => p.t === t).every((p) => p.lastmod),
        t,
      ).toBe(true);
    for (const t of ['T01', 'T02', 'T12', 'T17', 'T27'])
      expect(
        pages.filter((p) => p.t === t).some((p) => p.lastmod),
        t,
      ).toBe(false);
  });
  it('sitemap (D60): только i, self-canonical, без below, без лотов, T09k, T21p, T28d, T29', () => {
    const sm = indexable();
    expect(sm.every((p) => p.ix === 'i' && p.canonical === p.path && !p.below)).toBe(true);
    expect(sm.some((p) => ['T08', 'T08t', 'T09k', 'T21p', 'T28d', 'T29', 'T29e'].includes(p.t))).toBe(false);
    expect(sm.length).toBeGreaterThan(140);
  });
  it('pageCtx: проекции и сводка выдачи по подписи', () => {
    const c = pageCtx('/zhk/tihiy-zaton/kvartiry/1-komnatnye/');
    expect(c).toMatchObject({ t: 'T05', facet: '1-komnatnye', zhk: { id: 'tz' }, euro: true, zhkCount: 1 });
    expect(c.stats?.count).toBeGreaterThanOrEqual(3);
    expect(pageCtx('/zhk/tihiy-zaton/kvartira/k4-118/')).toMatchObject({ t: 'T08', lot: { number: 118 }, zhk: { id: 'tz' } });
    expect(pageCtx('/akcii/tz-terrasy-5/')).toMatchObject({
      t: 'T20',
      offer: { id: 'tz-terrasy-5' },
      organizerName: 'ООО «СЗ „Окоём Затон“»',
    });
    expect(pageCtx('/kak-kupit/eskrou/').way).toBe('eskrou');
    expect(pageCtx('/nesushchestvuet/').t).toBe('T29e');
  });
});

describe('applyLifecycle (50 §50.5)', () => {
  const base = pages.filter((p) => p.t === 'T16' || p.t === 'T15') as Pub[];
  it('источник 301 уходит из реестра; below остаётся в 200 с пометкой', () => {
    const [a, b] = base.filter((p) => p.t === 'T16');
    const out = applyLifecycle(base, {
      below: [{ path: b?.path ?? '', since: '2026-11-01' }],
      redirects: [{ from: a?.path ?? '', to: '/kvartiry/', since: '2026-11-01', why: 'below+60' }],
    });
    expect(out.some((p) => p.path === a?.path)).toBe(false);
    expect(out.find((p) => p.path === b?.path)?.below).toBe('2026-11-01');
  });
  it('below без страницы в реестре добавляется по маршруту; чужой путь — ошибка', () => {
    const out = applyLifecycle(base, { below: [{ path: '/kvartiry/s-otdelkoy/', since: '2026-11-01' }], redirects: [] });
    expect(out.find((p) => p.path === '/kvartiry/s-otdelkoy/')).toMatchObject({
      t: 'T16',
      ix: 'i',
      below: '2026-11-01',
      ctx: { facet: 's-otdelkoy' },
    });
    expect(() => applyLifecycle(base, { below: [{ path: '/vladeltsam/', since: '2026-11-01' }], redirects: [] })).toThrow(/lifecycle/);
  });
});

describe('siteMap() — /karta-sayta/ (50 §50.12)', () => {
  const map = siteMap();
  const links = [
    ...map.sections,
    ...map.facets,
    ...map.ways,
    ...map.offers,
    ...map.media,
    ...map.company,
    ...map.zhk.flatMap((z) => [z.overview, ...z.sections, ...z.facets, ...z.plans]),
  ];
  it('все i, кроме T21p и самой карты; без лотов и T09k; планировки — под ЖК', () => {
    const want = indexable()
      .filter((p) => p.t !== 'T21p' && p.path !== '/karta-sayta/')
      .map((p) => p.path)
      .sort();
    expect(links.map((l) => l.path).sort()).toEqual(want);
    expect(map.total).toBe(links.length);
    expect(map.zhk.map((z) => z.zhk.id)).toEqual(['tz', 'oy', 'vl', 'sl', 'sg']);
    expect(map.zhk.reduce((s, z) => s + z.plans.length, 0)).toBe(50);
    expect(map.zhk[0]?.plans[0]?.label.replace(/ /g, ' ')).toMatch(/^(Студия|Евродвушка|\d-комнатная) \d/);
  });
});

describe('published-urls.lock (D79, D93)', () => {
  it('путь<TAB>первая публикация; комментарии и пустые строки — мимо; без lock — undefined', () => {
    const m = parseLock('# lock\n/\t2026-11-01\n\n/zhk/tihiy-zaton/kvartira/k4-118/\t2026-11-14\n');
    expect([...m]).toEqual([
      ['/', '2026-11-01'],
      ['/zhk/tihiy-zaton/kvartira/k4-118/', '2026-11-14'],
    ]);
    expect(firstSeen('/')).toBeUndefined();
  });
});
