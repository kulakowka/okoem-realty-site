// JSON-LD по шаблонам 50 §50.9: [jsonld-id], [schema-req], [schema-ban], [jsonld-visible], [question], [nbsp]
import { describe, expect, it } from 'vitest';
import { BANNED, graph } from './index.ts';
import { geo, sameAs } from './nodes.ts';
import { published } from '../published.ts';
import { h1Text, meta } from '../seo.ts';
import { zhkBySlug } from '../../components/layout/chrome-data.ts';

const S = 'https://okoem.demo.antonkulakov.com';
type Node = Record<string, unknown> & { '@type': string; '@id'?: string };
const pages = published();
const nodes = (path: string, extra: object = {}) => {
  const p = pages.find((x) => x.path === path);
  if (!p) throw new Error(path);
  return graph(p.t, { path, site: S, mode: 'open', ...extra })['@graph'] as unknown as Node[];
};
const byType = (ns: Node[], type: string) => ns.find((n) => n['@type'] === type);
const plainJson = (v: unknown) => JSON.stringify(v);

describe('graph(): все страницы (50 §50.9)', () => {
  const all = pages.map((p) => ({ p, g: graph(p.t, { path: p.path, site: S, mode: 'open' }) }));
  it('каждая ссылка {"@id"} разрешается узлом того же @graph ([jsonld-id]); @id — на нашем домене', () => {
    for (const { p, g } of all) {
      const json = plainJson(g);
      const ids = new Set((g['@graph'] as unknown as Node[]).map((n) => n['@id']));
      for (const [, id] of json.matchAll(/\{"@id":"([^"]+)"\}/g)) expect(ids.has(id), `${p.path}: ${id}`).toBe(true);
      for (const id of ids) expect(id?.startsWith(`${S}/`), `${p.path}: ${id}`).toBe(true);
    }
  });
  it('нет Product, Offer, Review, AggregateRating, Person, SearchAction, Event… ([schema-ban]), нет U+00A0 и мусора', () => {
    for (const { p, g } of all) {
      const json = plainJson(g);
      for (const t of BANNED) expect(json, `${p.path}: ${t}`).not.toContain(`"@type":"${t}"`);
      expect(json, p.path).not.toMatch(/undefined|NaN|null|[  ‑⁠]/);
    }
  });
  it('BreadcrumbList — везде, кроме T01 и 404; последний элемент без item; = видимым крошкам', () => {
    for (const { p, g } of all) {
      const list = byType(g['@graph'] as unknown as Node[], 'BreadcrumbList') as
        { itemListElement: { item?: string; position: number }[] } | undefined;
      if (p.t === 'T01') {
        expect(list).toBeUndefined();
        continue;
      }
      expect(list, p.path).toBeDefined();
      const items = list?.itemListElement ?? [];
      expect(items.at(-1)?.item, p.path).toBeUndefined();
      expect(
        items.slice(0, -1).every((x) => x.item?.startsWith(S)),
        p.path,
      ).toBe(true);
      expect(items.map((x) => x.position)).toEqual(items.map((_, i) => i + 1));
    }
    expect(graph('T29e', { path: '/404.html' })['@graph']).toEqual([]);
  });
  it('name страницы = полный H1 ([jsonld-visible]); FAQPage без вопросов не ставится', () => {
    for (const { p, g } of all.filter(({ p }) => !['T08', 'T08t'].includes(p.t))) {
      const page = (g['@graph'] as unknown as Node[]).find((n) => String(n['@id']).endsWith('#webpage'));
      expect(page?.name, p.path).toBe(
        h1Text(meta(p.t, { path: p.path }).h1)
          .replace(/[  ]/g, ' ')
          .replace(/‑/g, '-'),
      );
      expect(plainJson(g)).not.toContain('"FAQPage"');
    }
  });
  it('ItemList ≤ 3 КБ (50 §50.9), граф страницы ≤ 4 КБ — бюджет HTML', () => {
    for (const { p, g } of all) {
      expect(plainJson(g).length, p.path).toBeLessThanOrEqual(4 * 1024);
      const list = byType(g['@graph'] as unknown as Node[], 'ItemList');
      if (list) expect(plainJson(list).length, p.path).toBeLessThanOrEqual(3 * 1024);
    }
  });
});

describe('graph(): шаблоны ([schema-req])', () => {
  it('T01: полные WebSite и Organization (name, alternateName, legalName, url, logo, foundingDate, address, telephone, email, description)', () => {
    const ns = nodes('/');
    const org = byType(ns, 'Organization');
    for (const k of ['name', 'alternateName', 'legalName', 'url', 'logo', 'foundingDate', 'address', 'telephone', 'email', 'description'])
      expect(org?.[k], k).toBeDefined();
    expect(org?.alternateName).toEqual(['Окоем', 'Okoem']);
    expect(org?.description).toBe('Вымышленная компания, демонстрационный сайт');
    expect(org).not.toHaveProperty('taxID');
    expect(byType(ns, 'WebSite')).toMatchObject({ name: 'Окоём', publisher: { '@id': `${S}/#org` } });
  });
  it('prod: contactPoint RU-MOW и RU-MOS; taxID — нет, пока демо (D32)', () => {
    const org = byType(graph('T01', { path: '/', site: S, mode: 'prod' })['@graph'] as unknown as Node[], 'Organization');
    expect(org?.contactPoint).toMatchObject({ areaServed: ['RU-MOW', 'RU-MOS'] });
    expect(org).not.toHaveProperty('taxID');
    expect(org).not.toHaveProperty('sameAs'); // в демо каналы — /o-proekte/#messendzhery (D84)
  });
  it('prod: sameAs — только внешние https-профили включённых каналов; geo — по точке офиса', () => {
    expect(
      sameAs({
        max: { enabled: true, url: 'https://max.ru/okoem' },
        vk: { enabled: false, url: 'https://vk.com/okoem' },
        telegram: { url: 'https://t.me/okoem' },
        demo: { enabled: true, url: '/o-proekte/#messendzhery' },
      }),
    ).toEqual(['https://max.ru/okoem', 'https://t.me/okoem']);
    expect(geo({ lat: 55.75, lng: 37.62 })).toEqual({ geo: { '@type': 'GeoCoordinates', latitude: 55.75, longitude: 37.62 } });
    expect(geo()).toEqual({});
  });
  it('T03 sale: RealEstateListing + AggregateOffer = «от» и «N в продаже» ЖК, seller — СЗ, ApartmentComplex, СЗ → #org', () => {
    const z = zhkBySlug('tihiy-zaton');
    const ns = nodes('/zhk/tihiy-zaton/', { images: ['/_astro/tz-ext.jpg', '/_astro/tz-aer.jpg'] });
    const page = byType(ns, 'RealEstateListing');
    expect(page).toMatchObject({
      about: { '@id': `${S}/zhk/tihiy-zaton/#zhk` },
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'RUB',
        lowPrice: z?.priceFrom,
        highPrice: z?.priceTo,
        offerCount: z?.counts.free,
        businessFunction: 'http://purl.org/goodrelations/v1#Sell',
        seller: { '@id': `${S}/#sz-tihiy-zaton` },
      },
    });
    expect(page?.datePosted).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\+03:00$/);
    expect(byType(ns, 'ApartmentComplex')).toMatchObject({
      name: 'ЖК «Тихий затон»',
      url: `${S}/zhk/tihiy-zaton/`,
      address: { addressRegion: 'Московская область', addressLocality: 'городской округ Мытищи' },
      numberOfAvailableAccommodationUnits: { value: z?.counts.free },
      image: [`${S}/_astro/tz-ext.jpg`, `${S}/_astro/tz-aer.jpg`],
    });
    expect(ns.find((n) => n['@id'] === `${S}/#sz-tihiy-zaton`)).toMatchObject({ parentOrganization: { '@id': `${S}/#org` } });
  });
  it('T03 presale: без offers, ApartmentComplex vl-1; FAQPage — только переданные вопросы', () => {
    const ns = nodes('/zhk/vysokiy-lug/', {
      faq: [{ q: 'Когда сдача ЖК «Высокий луг»?', a: 'Ввод первой очереди — IV кв. 2028 по проектной декларации.' }],
    });
    expect(plainJson(ns)).not.toContain('offers');
    expect(byType(ns, 'WebPage')?.about).toEqual({ '@id': `${S}/zhk/vysokiy-lug/#zhk` });
    expect(byType(ns, 'FAQPage')).toMatchObject({ mainEntity: [{ '@type': 'Question', acceptedAnswer: { '@type': 'Answer' } }] });
  });
  it('T02, T06: CollectionPage + ItemList (position, url, name); T04, T05, T15, T16 — без ItemList', () => {
    const list = byType(nodes('/zhk/'), 'ItemList') as { itemListElement: { position: number; url: string; name: string }[] } | undefined;
    expect(list?.itemListElement).toHaveLength(5);
    expect(list?.itemListElement.map((x) => x.url.split('/')[4])).toEqual([
      'vysokiy-lug',
      'tihiy-zaton',
      'olhovyy-yar',
      'starye-lipy',
      'sosnovaya-gryada',
    ]);
    expect(list?.itemListElement[1]).toMatchObject({ position: 2, url: `${S}/zhk/tihiy-zaton/`, name: 'ЖК «Тихий затон»' });
    expect(byType(nodes('/zhk/tihiy-zaton/planirovki/'), 'ItemList')).toBeDefined();
    for (const path of ['/zhk/tihiy-zaton/kvartiry/', '/zhk/tihiy-zaton/kvartiry/studii/', '/kvartiry/', '/kvartiry/s-terrasoy/']) {
      const ns = nodes(path);
      expect(byType(ns, 'CollectionPage'), path).toMatchObject({ url: `${S}${path}`, breadcrumb: { '@id': `${S}${path}#breadcrumbs` } });
      expect(byType(ns, 'ItemList'), path).toBeUndefined();
    }
  });
  it('T07: FloorPlan (floorSize MTK, комнаты по roomsLegal, санузлы, PNG), AggregateOffer по свободным; presale — WebPage', () => {
    const ns = nodes('/zhk/tihiy-zaton/planirovki/2e-44m/');
    expect(byType(ns, 'FloorPlan')).toMatchObject({
      '@id': `${S}/zhk/tihiy-zaton/planirovki/2e-44m/#plan`,
      floorSize: { value: 43.8, unitCode: 'MTK' },
      numberOfRooms: 1,
      numberOfBedrooms: 1,
      numberOfBathroomsTotal: 1,
      layoutImage: `${S}/plans/tz-2e-44m.png`,
    });
    expect(byType(ns, 'RealEstateListing')?.offers).toMatchObject({ '@type': 'AggregateOffer', seller: { '@id': `${S}/#sz-tihiy-zaton` } });
    const vl = nodes('/zhk/vysokiy-lug/planirovki/3e-64m/');
    expect(byType(vl, 'RealEstateListing')).toBeUndefined();
    expect(plainJson(vl)).not.toContain('offers');
  });
  it('T08, T08t: Apartment / SingleFamilyResidence без offers, заглушки #plan и #zhk, участок у ТХ', () => {
    const ns = nodes('/zhk/tihiy-zaton/kvartira/k4-118/');
    const lot = byType(ns, 'Apartment');
    expect(lot).toMatchObject({
      floorLevel: '4',
      floorSize: { unitCode: 'MTK' },
      numberOfRooms: 2,
      accommodationFloorPlan: { '@id': `${S}/zhk/tihiy-zaton/planirovki/3e-72m/#plan` },
      containedInPlace: { '@id': `${S}/zhk/tihiy-zaton/#zhk` },
    });
    expect(lot).not.toHaveProperty('offers');
    expect(byType(ns, 'FloorPlan')).toEqual({
      '@type': 'FloorPlan',
      '@id': `${S}/zhk/tihiy-zaton/planirovki/3e-72m/#plan`,
      url: `${S}/zhk/tihiy-zaton/planirovki/3e-72m/`,
    });
    const th = byType(nodes('/zhk/sosnovaya-gryada/taunhaus/t2-1/'), 'SingleFamilyResidence');
    expect(th?.additionalProperty).toMatchObject({ '@type': 'PropertyValue', name: 'Участок, сот.' });
  });
  it('T27: kontakty — ContactPage + RealEstateAgent#office, faq — FAQPage(39), o-kompanii — AboutPage + полная Organization; T13 — ImageGallery', () => {
    const k = nodes('/kontakty/');
    expect(byType(k, 'ContactPage')).toBeDefined();
    expect(byType(k, 'RealEstateAgent')).toMatchObject({
      '@id': `${S}/kontakty/#office`,
      openingHours: 'Mo-Su 10:00-21:00',
      parentOrganization: { '@id': `${S}/#org` },
    });
    expect(byType(k, 'Organization')?.legalName).toBeDefined();
    expect(byType(nodes('/o-kompanii/'), 'AboutPage')).toBeDefined();
    const faq = Array.from({ length: 39 }, (_, i) => ({ q: `Вопрос ${i + 1}?`, a: `Ответ ${i + 1}.` }));
    expect((byType(nodes('/faq/', { faq }), 'FAQPage')?.mainEntity as unknown[]).length).toBe(39);
    expect(byType(nodes('/zhk/tihiy-zaton/galereya/'), 'ImageGallery')).toBeDefined();
  });
  it('T22, T23a: NewsArticle / Article — headline = H1, даты, author и publisher → #org', () => {
    const g = graph('T22', {
      path: '/novosti/start-prodazh-vysokiy-lug/',
      site: S,
      entry: {
        title: 'Старт продаж «Высокого луга»',
        h1: 'Продажи «Высокого луга» начинаются',
        description: 'x'.repeat(110),
        date: '2026-10-30',
      },
      images: ['/_astro/vl.jpg'],
    })['@graph'] as unknown as Node[];
    expect(byType(g, 'NewsArticle')).toMatchObject({
      headline: 'Продажи «Высокого луга» начинаются',
      datePublished: '2026-10-30T00:00:00+03:00',
      dateModified: '2026-10-30T00:00:00+03:00',
      author: { '@id': `${S}/#org` },
      publisher: { '@id': `${S}/#org` },
      image: [`${S}/_astro/vl.jpg`],
    });
    // заглушка #org — с name и logo (ревью r1 seo № 6: Google не связывает @id между страницами)
    expect(byType(g, 'Organization')).toEqual({
      '@type': 'Organization',
      '@id': `${S}/#org`,
      url: `${S}/`,
      name: 'Окоём',
      logo: `${S}/icon-512.png`,
    });
  });
  it('T13: ImageGallery.image — ImageObject с подписью и «ИИ-визуализация» (ревью r1 seo № 11)', () => {
    const g = graph('T13', {
      path: '/zhk/tihiy-zaton/galereya/',
      site: S,
      mode: 'open',
      gallery: [{ url: '/_astro/tz-EXT.jpg', caption: 'ИИ-визуализация: двор' }],
    })['@graph'] as unknown as Node[];
    expect(byType(g, 'ImageGallery')).toMatchObject({
      image: [
        { '@type': 'ImageObject', contentUrl: `${S}/_astro/tz-EXT.jpg`, caption: 'ИИ-визуализация: двор', creditText: 'ИИ-визуализация' },
      ],
    });
  });
});
