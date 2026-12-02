// Реестр published() (D79, 50 §50.3–50.5, §50.11–50.12): гейты, посадочные = landings.json, lastmod (D93),
// lifecycle (below, 301), sitemap и карта сайта
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  NEWS_PAGE,
  applyLifecycle,
  facetsByWeight,
  firstSeen,
  indexable,
  isIndexable,
  landingLots,
  landingMin,
  landingRows,
  pageCtx,
  pageText,
  parseLock,
  published,
  siteMap,
  textDate,
  topFacets,
  type Pub,
} from './published.ts';
import { getCatalog } from './catalog/load.ts';
import { legend } from './legend.ts';
import { match, route } from './routes.ts';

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
  // landings.json — на lock (после re-anchor ≥ 2028-03-16 в нём есть sdacha-{год} без лотов на эпохе тестов, ревью data r4):
  // ждём строки файла с лотами на эпохе сборки, а снятие строки без лотов — отдельно
  it('посадочные T05, T05t, T16 = строки landings.json с лотами на эпохе сборки (D94, 50 §50.3)', () => {
    const mine = pages.filter((p) => ['T05', 'T05t', 'T16'].includes(p.t)).map((p) => p.path);
    const live = landingRows().filter((r) => landingLots(r).length >= landingMin(r)); // D136: порог D94, не только 0
    expect(mine.sort()).toEqual(live.map((r) => r.path).sort());
    expect(live.length).toBeGreaterThan(landings.pages.length / 2); // файл и эпоха не разъехались целиком
  });
  it('строка landings.json без лотов на эпохе сборки не публикуется (sdacha-{год} после эпохи)', () => {
    const gone = { t: 'T16', facet: 'sdacha-2099' } as const;
    expect(landingLots(gone)).toEqual([]);
    for (const r of landingRows().filter((x) => !landingLots(x).length))
      expect(
        pages.some((p) => p.path === r.path),
        r.path,
      ).toBe(false);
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
    // прочие — только updatedDate текста pages/{путь}.md (50 §50.11): нет текста с датой — нет lastmod
    for (const p of pages.filter((x) => ['T01', 'T02', 'T12', 'T17', 'T27', 'T28', 'T28d'].includes(x.t)))
      expect(p.lastmod, p.path).toBe(textDate(pageText(p.path)));
  });
  it('sitemap (D60): только i, self-canonical, без below, без лотов, T09k, T21p, T28d, T29', () => {
    const sm = indexable();
    expect(sm.every((p) => p.ix === 'i' && p.canonical === p.path && !p.below)).toBe(true);
    expect(sm.some((p) => ['T08', 'T08t', 'T09k', 'T21p', 'T28d', 'T29', 'T29e'].includes(p.t))).toBe(false);
    expect(sm.length).toBeGreaterThan(140);
  });
  it('T21p (лента сверх 12 новостей) — i, но вне sitemap: у маршрута нет группы sitemap (50 §50.11)', () => {
    const r = route('T21p');
    const pages21 = Array.from({ length: 3 }, (_, i) => ({ path: `/novosti/stranica-${i + 2}/`, ix: r.ix, sm: r.sm, below: undefined }));
    expect(NEWS_PAGE).toBe(12);
    expect(r.ix).toBe('i');
    for (const p of pages21) expect(isIndexable({ ...p, canonical: p.path })).toBe(false);
    expect(isIndexable({ path: '/novosti/', ix: 'i', sm: route('T21').sm, canonical: '/novosti/' })).toBe(true);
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
    // T22, T23a: frontmatter новости/статьи — в контексте по пути (meta без страницы, гейты)
    for (const p of pages.filter((x) => x.t === 'T22' || x.t === 'T23a').slice(0, 3))
      expect(pageCtx(p.path).entry?.description.length, p.path).toBeGreaterThanOrEqual(107);
    expect(pageCtx('/nesushchestvuet/').t).toBe('T29e');
  });
});

describe('textDate: updatedDate текста для lastmod (50 §50.11, D93)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-text-'));
  mkdirSync(join(dir, 'pages', 'kvartiry'), { recursive: true });
  writeFileSync(join(dir, 'pages', 'o-kompanii.md'), "---\ntitle: О компании\nupdatedDate: '2026-10-20'\n---\nТекст\n");
  writeFileSync(
    join(dir, 'pages', 'kvartiry', 'index.md'),
    '---\ntitle: Квартиры\n---\nupdatedDate: 2026-10-30 — в теле, не во frontmatter\n',
  );
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  it('дата frontmatter — со сдвигом легенды; нет поля или файла — undefined', () => {
    expect(textDate('pages/o-kompanii.md', dir)).toBe(legend().d('2026-10-20'));
    expect(textDate('pages/kvartiry/index.md', dir)).toBeUndefined();
    expect(textDate('pages/nope.md', dir)).toBeUndefined();
  });
  it('путь текста прочих шаблонов — pages/{путь}.md, главная — pages/index.md', () => {
    expect(pageText('/')).toBe('pages/index.md');
    expect(pageText('/o-kompanii/')).toBe('pages/o-kompanii.md');
    expect(pageText('/pravovaya-informaciya/politika/')).toBe('pages/pravovaya-informaciya/politika.md');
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
  it('canonical лота на источник 301 — на его цель (50 §50.7 «планировка или её 301-цель»)', () => {
    const lots = pages.filter((p) => p.t === 'T08').slice(0, 2) as Pub[];
    const plan = lots[0]?.canonical ?? '';
    const to = pages.find((p) => p.t === 'T07' && p.path !== plan)?.path ?? '';
    const out = applyLifecycle([...lots, ...pages.filter((p) => p.path === plan || p.path === to)], {
      below: [],
      redirects: [{ from: plan, to, since: '2026-11-01', why: 'plan-gone' }],
    });
    expect(out.find((p) => p.path === lots[0]?.path)?.canonical).toBe(to);
    expect(out.some((p) => p.path === plan)).toBe(false);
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

describe('подборки T16 в меню и футере (20 §20.2.3 «T16 ≤ 6»)', () => {
  it('комнатность и самые большие подборки, вывод — в порядке KV_FACET, не по алфавиту', () => {
    const top = topFacets(6).map((p) => p.ctx.facet);
    expect(top).toHaveLength(6);
    for (const f of ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye']) expect(top).toContain(f);
    const rest = facetsByWeight().filter((p) => !['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye'].includes(p.ctx.facet ?? ''));
    expect(top).toContain(rest[0]?.ctx.facet); // самая большая из прочих (сдача, семейная) — в меню
    expect(top.indexOf('studii')).toBe(0);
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
    // фаза 2 (D79): lock записан на прибитой эпохе — firstSeen из него; до записи — undefined
    const lock = new URL('../../seo/published-urls.lock', import.meta.url);
    expect(firstSeen('/')).toBe(existsSync(lock) ? parseLock(readFileSync(lock, 'utf8')).get('/') : undefined);
    expect(firstSeen('/net-takogo-puti/')).toBeUndefined();
  });
});
