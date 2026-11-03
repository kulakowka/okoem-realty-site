import picomatch from 'picomatch';
import { describe, expect, it } from 'vitest';
import { COMPANY, FILES, KV_FACET, LEGAL, ROUTES, SERVICE, TIP, WAYS, build, compile, lotPath, match, route, url } from './routes.ts';

const tz = { slug: 'tihiy-zaton' };
const vl = { slug: 'vysokiy-lug' };

describe('routes: таблица §4.1', () => {
  it('все шаблоны MVP на месте, порядок строк — как в 50 §50.1', () => {
    const ts = ROUTES.filter((r) => r.prio !== 'P1').map((r) => r.t);
    for (let n = 1; n <= 29; n++) expect(ts).toContain(`T${String(n).padStart(2, '0')}`);
    for (const t of ['T05t', 'T08t', 'T09k', 'T21p', 'T23a', 'T28d', 'T29e']) expect(ts).toContain(t);
    expect(ts.indexOf('T21p')).toBeLessThan(ts.indexOf('T22')); // «stranica-2» тоже слаг
    expect(ts.indexOf('T02')).toBeLessThan(ts.indexOf('T03'));
  });
  it('у каждого маршрута с родителем родитель существует', () => {
    const ts = new Set(ROUTES.map((r) => r.t));
    for (const r of ROUTES) if (r.parent) expect(ts.has(r.parent), `${r.t} → ${r.parent}`).toBe(true);
  });
  it('индексация по §4: лоты — c, k{n} шахматки, юр. документы и служебные — n', () => {
    expect(route('T08').ix).toBe('c');
    expect(route('T08t').ix).toBe('c');
    expect(route('T09k').ix).toBe('n');
    expect(route('T28d').ix).toBe('n');
    expect(route('T29').ix).toBe('n');
    expect(route('T03').ix).toBe('i');
  });
  it('словари §4.1', () => {
    expect(TIP).toHaveLength(10);
    expect(KV_FACET).toEqual([...TIP, 'gotovye', 'sdacha-{yyyy}', 'pod-semeynuyu-ipoteku', 's-vysokimi-potolkami']);
    expect(WAYS).toHaveLength(7);
    expect(COMPANY).toContain('vladelcam'); // D101: не «vladeltsam»
    expect(LEGAL).toHaveLength(5);
    expect(SERVICE).toEqual(['izbrannoe', 'sravnenie', 'spasibo']);
  });
});

describe('routes: match()', () => {
  it.each([
    ['/', 'T01'],
    ['/zhk/', 'T02'],
    ['/zhk/tihiy-zaton/', 'T03'],
    ['/zhk/tihiy-zaton/kvartiry/', 'T04'],
    ['/zhk/tihiy-zaton/kvartiry/2-komnatnye/', 'T05'],
    ['/zhk/sosnovaya-gryada/taunhausy/', 'T05t'],
    ['/zhk/olhovyy-yar/planirovki/', 'T06'],
    ['/zhk/olhovyy-yar/planirovki/2e-44m/', 'T07'],
    ['/zhk/olhovyy-yar/planirovki/dom-na-kryshe-212m-2/', 'T07'],
    ['/zhk/tihiy-zaton/kvartira/k4-118/', 'T08'],
    ['/zhk/sosnovaya-gryada/taunhaus/t3-2/', 'T08t'],
    ['/zhk/tihiy-zaton/shahmatka/', 'T09'],
    ['/zhk/tihiy-zaton/shahmatka/k4/', 'T09k'],
    ['/zhk/vysokiy-lug/genplan/', 'T10'],
    ['/zhk/tihiy-zaton/hod-stroitelstva/', 'T11'],
    ['/zhk/tihiy-zaton/lokaciya/', 'T12'],
    ['/zhk/tihiy-zaton/galereya/', 'T13'],
    ['/zhk/tihiy-zaton/dokumenty/', 'T14'],
    ['/kvartiry/', 'T15'],
    ['/kvartiry/sdacha-2027/', 'T16'],
    ['/kvartiry/pod-semeynuyu-ipoteku/', 'T16'],
    ['/taunhausy/', 'T16'],
    ['/kak-kupit/', 'T17'],
    ['/kak-kupit/semeynaya-ipoteka/', 'T18'],
    ['/akcii/', 'T19'],
    ['/akcii/start-prodazh/', 'T20'],
    ['/novosti/stranica-2/', 'T21p'],
    ['/novosti/', 'T21'],
    ['/novosti/zapusk-pirsa/', 'T22'],
    ['/zhurnal/', 'T23'],
    ['/zhurnal/kak-vybrat-etazh/', 'T23a'],
    ['/hod-stroitelstva/', 'T24'],
    ['/kommercheskaya-nedvizhimost/', 'T25'],
    ['/parking-i-kladovye/', 'T26'],
    ['/o-kompanii/', 'T27'],
    ['/karta-sayta/', 'T27'],
    ['/pravovaya-informaciya/', 'T28'],
    ['/pravovaya-informaciya/politika/', 'T28d'],
    ['/izbrannoe/', 'T29'],
    ['/404.html', 'T29e'],
  ])('%s → %s', (path, t) => {
    expect(match(path)?.route.t).toBe(t);
  });

  it('параметры', () => {
    expect(match('/zhk/tihiy-zaton/kvartira/k4-118/')?.params).toEqual({ zhk: 'tihiy-zaton', korpus: '4', nomer: '118' });
    expect(match('/zhk/tihiy-zaton/shahmatka/k12/')?.params).toMatchObject({ k2: '12' });
  });

  it.each([
    '/zhk',
    '/zhk/Tihiy/',
    '/zhk/tihiy-zaton/kvartiry/6-komnatnye/',
    '/zhk/tihiy-zaton/shahmatka/k1/',
    '/zhk/tihiy-zaton/planirovki/2e-44/',
    '/kvartiry/sdacha-1999/',
    '/kak-kupit/it-ipoteka/',
    '/vladeltsam/',
    '/pravovaya-informaciya/oferta/',
  ])('нет маршрута: %s', (path) => {
    expect(match(path)).toBeNull();
  });

  it('P1 — только с withP1; query и hash не мешают', () => {
    expect(match('/kak-kupit/it-ipoteka/', { withP1: true })?.route.prio).toBe('P1');
    expect(match('/zhk/tihiy-zaton/hod-stroitelstva/2026-10/', { withP1: true })?.route.t).toBe('P1');
    expect(match('/kvartiry/?zhk=tz&rooms=2')?.route.t).toBe('T15');
    expect(match('/zhk/tihiy-zaton/genplan/#k2-e7')?.route.t).toBe('T10');
  });
});

describe('routes: lotPath (клиентский URL лота без таблицы)', () => {
  it('= build(route(T08 | T08t)) на сетке корпусов, блоков и номеров, и это url.lot', () => {
    expect(url.lot).toBe(lotPath);
    for (const zhk of ['tihiy-zaton', 'olhovyy-yar', 'sosnovaya-gryada'])
      for (const korpus of [1, 2, 9, 12])
        for (const number of [1, 7, 42, 118, 1024]) {
          expect(lotPath({ zhk, kind: 'apartment', korpus, number })).toBe(build(route('T08').p, { zhk, korpus, nomer: number }));
          expect(lotPath({ zhk, kind: 'townhouse', korpus, number })).toBe(build(route('T08t').p, { zhk, blok: korpus, nomer: number }));
        }
  });
});

describe('routes: url.*', () => {
  it('строит пути по паттернам и проверяет их', () => {
    expect(url.zhk(tz)).toBe('/zhk/tihiy-zaton/');
    expect(url.catalog(tz)).toBe('/zhk/tihiy-zaton/kvartiry/');
    expect(url.tip(tz, 'studii')).toBe('/zhk/tihiy-zaton/kvartiry/studii/');
    expect(url.plan({ zhk: 'olhovyy-yar', slug: '2e-44m' })).toBe('/zhk/olhovyy-yar/planirovki/2e-44m/');
    expect(url.lot({ zhk: 'tihiy-zaton', kind: 'apartment', korpus: 4, number: 118 })).toBe('/zhk/tihiy-zaton/kvartira/k4-118/');
    expect(url.lot({ zhk: 'sosnovaya-gryada', kind: 'townhouse', korpus: 3, number: 2 })).toBe('/zhk/sosnovaya-gryada/taunhaus/t3-2/');
    expect(url.chess(tz)).toBe('/zhk/tihiy-zaton/shahmatka/');
    expect(url.chess(tz, 1)).toBe('/zhk/tihiy-zaton/shahmatka/');
    expect(url.chess(tz, 4)).toBe('/zhk/tihiy-zaton/shahmatka/k4/');
    expect(url.genplan(vl)).toBe('/zhk/vysokiy-lug/genplan/');
    expect(url.news()).toBe('/novosti/');
    expect(url.news(3)).toBe('/novosti/stranica-3/');
    expect(url.facet('taunhausy')).toBe('/taunhausy/');
    expect(url.facet('sdacha-2027')).toBe('/kvartiry/sdacha-2027/');
    expect(url.way('rassrochka')).toBe('/kak-kupit/rassrochka/');
    expect(url.company('vladelcam')).toBe('/vladelcam/');
    expect(url.legalDoc('cookies')).toBe('/pravovaya-informaciya/cookies/');
    expect(url.service('izbrannoe')).toBe('/izbrannoe/');
  });
  it('шаблонные строки = build(route(T).p) по всем словарям (без ROUTES в клиенте, ревью r2 perf п. 4)', () => {
    const zs = ['tihiy-zaton', 'olhovyy-yar', 'vysokiy-lug', 'starye-lipy', 'sosnovaya-gryada'];
    const eq = (got: string, t: string, params: Record<string, string | number> = {}) =>
      expect(got, `${t} ${JSON.stringify(params)}`).toBe(build(route(t).p, params));
    for (const zhk of zs) {
      const r = { slug: zhk };
      for (const [f, t] of [
        [url.zhk, 'T03'],
        [url.catalog, 'T04'],
        [url.townhouses, 'T05t'],
        [url.plans, 'T06'],
        [url.chess, 'T09'],
        [url.genplan, 'T10'],
        [url.hod, 'T11'],
        [url.location, 'T12'],
        [url.gallery, 'T13'],
        [url.docs, 'T14'],
      ] as const)
        eq(f(r), t, { zhk });
      for (const tip of TIP) eq(url.tip(r, tip), 'T05', { zhk, tip });
      for (const k2 of [2, 4, 12]) eq(url.chess(r, k2), 'T09k', { zhk, k2 });
      for (const plan of ['studiya-24m', '2e-44m', 'taunhaus-284m-2']) eq(url.plan({ zhk, slug: plan }), 'T07', { zhk, plan });
    }
    for (const facet of [...KV_FACET.filter((f) => !f.includes('{')), 'sdacha-2027']) eq(url.facet(facet), 'T16', { facet });
    for (const way of WAYS) eq(url.way(way), 'T18', { way });
    for (const s of COMPANY) eq(url.company(s), 'T27', { s });
    for (const doc of LEGAL) eq(url.legalDoc(doc), 'T28d', { doc });
    for (const s of SERVICE) eq(url.service(s), 'T29', { s });
    for (const n of [2, 10]) eq(url.news(n), 'T21p', { n });
    for (const [got, t] of [
      [url.zhkList(), 'T02'],
      [url.kvartiry(), 'T15'],
      [url.kakKupit(), 'T17'],
      [url.akcii(), 'T19'],
      [url.news(), 'T21'],
      [url.journal(), 'T23'],
      [url.hodHub(), 'T24'],
      [url.commercial(), 'T25'],
      [url.parking(), 'T26'],
      [url.legal(), 'T28'],
    ] as const)
      eq(got, t);
    eq(url.offer('osen-5'), 'T20', { slug: 'osen-5' });
    eq(url.newsItem('pirs'), 'T22', { slug: 'pirs' });
    eq(url.article('etazh'), 'T23a', { slug: 'etazh' });
  });
  it('каждый построенный путь матчится на свой шаблон', () => {
    const cases: [string, string][] = [
      [url.zhkList(), 'T02'],
      [url.plans(tz), 'T06'],
      [url.hod(tz), 'T11'],
      [url.location(tz), 'T12'],
      [url.gallery(tz), 'T13'],
      [url.docs(tz), 'T14'],
      [url.townhouses(tz), 'T05t'],
      [url.kvartiry(), 'T15'],
      [url.kakKupit(), 'T17'],
      [url.akcii(), 'T19'],
      [url.offer('osen'), 'T20'],
      [url.newsItem('pirs'), 'T22'],
      [url.journal(), 'T23'],
      [url.article('etazh'), 'T23a'],
      [url.hodHub(), 'T24'],
      [url.commercial(), 'T25'],
      [url.parking(), 'T26'],
      [url.legal(), 'T28'],
    ];
    for (const [p, t] of cases) expect(match(p)?.route.t, p).toBe(t);
  });
  it('compile: неизвестный параметр — ошибка', () => {
    expect(() => compile('/x/:nope/')).toThrow();
  });
});

describe('routes: FILES', () => {
  const hit = (p: string) => FILES.filter((f) => picomatch(f.p, { dot: true })(p)).map((f) => f.p);
  it('глобы picomatch покрывают файлы §4.1', () => {
    for (const p of [
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/feeds/yml-realty.xml',
      '/files/dokumenty/tz/rns.pdf',
      '/og/default.jpg',
      '/_astro/catalog.abc123.json',
      '/plans/tz-2e-44m-m.svg',
      '/video/v1.abcd1234.av1-1080.mp4',
      '/_astro/vl-EXT.abc.avif',
      '/_astro/frame.abc.js',
      '/fonts/onest-400-600.abcd1234.woff2',
      '/favicon.ico',
      '/apple-touch-icon.png',
      '/icon-192.png',
      '/site.webmanifest',
    ])
      expect(hit(p).length, p).toBeGreaterThan(0);
  });
  it('у каждого пути Cache-Control задаёт ровно одна строка', () => {
    for (const p of ['/_astro/catalog.abc.json', '/_astro/x.avif', '/_astro/x.js', '/plans/a.svg', '/og/a.jpg', '/feeds/a.xml']) {
      const withCache = FILES.filter((f) => f.cache && picomatch(f.p, { dot: true })(p));
      expect(withCache.length, p).toBe(1);
    }
  });
});
