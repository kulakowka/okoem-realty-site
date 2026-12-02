// Узлы JSON-LD (50 §50.9, schema-dts 2.1): один @graph из тех же данных, что текст страницы. @id — `{s}/#org`,
// `#website`, `#sz-{slug}`, `/kontakty/#office`, `/zhk/{slug}/#zhk`, `{planUrl}#plan`, `{u}#webpage|lot|breadcrumbs|list|faq|article`.
// Чужой узел — заглушка {@type, @id, url} ([jsonld-id]). Строки — через tpMeta: обычные пробелы и дефисы ([nbsp]).
import type {
  AggregateOffer,
  GeoCoordinates,
  ApartmentComplex,
  BreadcrumbList,
  BusinessFunction,
  FAQPage,
  FloorPlan,
  ItemList,
  Organization,
  PostalAddress,
  QuantitativeValue,
  RealEstateAgent,
  Thing,
  WebSite,
} from 'schema-dts';
import { tpMeta } from '../typograf.ts';
import { isoMsk } from '../format.ts';
import { company } from '../../components/layout/chrome-data.ts';
import type { FaqItem } from '../published.ts';
import type { Crumb } from '../../types/contracts.ts';
import type { IndexingMode } from '../routes.ts';
import type { ZhkView } from '../../types/catalog.ts';

/** Ссылка на узел */
export const ref = (id: string) => ({ '@id': id });
/** Абсолютные адреса: s — сайт без слэша, u — страница */
export const abs = (s: string, path: string) => `${s}${path}`;
export const ID = {
  org: (s: string) => `${s}/#org`,
  website: (s: string) => `${s}/#website`,
  sz: (s: string, slug: string) => `${s}/#sz-${slug}`,
  office: (s: string) => `${s}/kontakty/#office`,
  zhk: (s: string, slug: string) => `${s}/zhk/${slug}/#zhk`,
  plan: (s: string, planPath: string) => `${s}${planPath}#plan`,
  page: (u: string, part: 'webpage' | 'lot' | 'breadcrumbs' | 'list' | 'faq' | 'article') => `${u}#${part}`,
};

/** Адрес «123000, Москва, Ольшаный бульвар, 12» → PostalAddress; у ЖК — улица и округ из проекции (без «г. о.») */
export function postal(address: string, o: { locality?: string; region?: string } = {}): PostalAddress {
  const parts = address.split(', ');
  const postalCode = /^\d{6}$/.test(parts[0] ?? '') ? parts.shift() : undefined;
  const locality = o.locality ?? (parts.length > 2 ? parts.shift() : undefined);
  return {
    '@type': 'PostalAddress',
    ...(postalCode ? { postalCode } : {}),
    ...(o.region ? { addressRegion: o.region } : {}),
    ...(locality ? { addressLocality: tpMeta(locality) } : {}),
    streetAddress: tpMeta(parts.join(', ')),
    addressCountry: 'RU',
  };
}

/** Площадь в м² (UN/CEFACT MTK) */
export const m2 = (value: number): QuantitativeValue => ({ '@type': 'QuantitativeValue', value, unitCode: 'MTK' });

/** Профили компании для sameAs (prod, 50 §50.9 п. 4): только внешние https-адреса каналов; в демо каналы ведут
 *  на /o-proekte/#messendzhery (D84) — их нет */
export const sameAs = (channels: Record<string, { url?: string; enabled?: boolean }>): string[] =>
  Object.values(channels)
    .filter((c) => c.enabled !== false && /^https:\/\//.test(c.url ?? ''))
    .map((c) => c.url as string);
/** Точка офиса (prod, 50 §50.6): координат в данных демо нет (D64 — «точка только prod») — без geo */
export const geo = (point?: { lat: number; lng: number }): { geo?: GeoCoordinates } =>
  point ? { geo: { '@type': 'GeoCoordinates', latitude: point.lat, longitude: point.lng } } : {};

/** Организация «Окоём»: полная — T01 и T27 (o-kompanii, kontakty), иначе заглушка (50 §50.9 п. 1) */
export function organization(s: string, o: { full: boolean; mode: IndexingMode; demo: boolean }): Organization {
  // заглушка (author, publisher, seller): с name и logo — Google не связывает @id между страницами, без name
  // «Article: нет name у author/publisher» (ревью r1 seo № 6)
  if (!o.full) return { '@type': 'Organization', '@id': ID.org(s), url: `${s}/`, name: company.brand, logo: `${s}/icon-512.png` };
  const c = company;
  return {
    '@type': 'Organization',
    '@id': ID.org(s),
    name: c.brand,
    alternateName: [...c.alternateName],
    legalName: tpMeta(c.legal.name),
    url: `${s}/`,
    logo: `${s}/icon-512.png`,
    foundingDate: String(c.founded),
    address: postal(c.legal.address),
    telephone: c.phone,
    email: c.email.sales,
    // при site.demo — «Вымышленная компания, демонстрационный сайт» (50 §50.9 п. 4); taxID — только без демо (D32)
    description: o.demo ? 'Вымышленная компания, демонстрационный сайт' : tpMeta(c.idea),
    ...(o.mode === 'prod'
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            telephone: c.phone,
            email: c.email.sales,
            contactType: 'sales',
            areaServed: ['RU-MOW', 'RU-MOS'],
            availableLanguage: 'ru',
          },
          ...(sameAs(c.channels).length ? { sameAs: sameAs(c.channels) } : {}),
        }
      : {}),
    ...(o.mode === 'prod' && !o.demo ? { taxID: c.legal.inn } : {}),
  };
}

export function website(s: string, full: boolean): WebSite {
  if (!full) return { '@type': 'WebSite', '@id': ID.website(s), url: `${s}/` };
  return { '@type': 'WebSite', '@id': ID.website(s), url: `${s}/`, name: company.brand, inLanguage: 'ru-RU', publisher: ref(ID.org(s)) };
}

export type PageType = 'WebPage' | 'CollectionPage' | 'AboutPage' | 'ContactPage' | 'ImageGallery' | 'RealEstateListing';
/** Страница: name = полный H1 ([jsonld-visible]), isPartOf → #website, breadcrumb → #breadcrumbs */
export function webPage(
  type: PageType,
  s: string,
  u: string,
  name: string,
  o: { crumbs: boolean; lastmod?: string; extra?: Record<string, unknown> } = { crumbs: true },
): Thing {
  return {
    '@type': type,
    '@id': ID.page(u, 'webpage'),
    url: u,
    name: tpMeta(name),
    inLanguage: 'ru-RU',
    isPartOf: ref(ID.website(s)),
    ...(o.crumbs ? { breadcrumb: ref(ID.page(u, 'breadcrumbs')) } : {}),
    ...(o.lastmod ? { dateModified: isoMsk(o.lastmod) } : {}),
    ...o.extra,
  } as Thing;
}

/** BreadcrumbList = видимые крошки; последний элемент — без item (50 §50.9) */
export function breadcrumbs(s: string, u: string, items: readonly Crumb[]): BreadcrumbList {
  return {
    '@type': 'BreadcrumbList',
    '@id': ID.page(u, 'breadcrumbs'),
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: tpMeta(c.label),
      ...(c.href && i < items.length - 1 ? { item: abs(s, c.href) } : {}),
    })),
  };
}

/** ItemList (T02, T06, T21, T23) ≤ 3 КБ: position, url, name */
export function itemList(s: string, u: string, items: readonly { url: string; name: string }[]): ItemList {
  return {
    '@type': 'ItemList',
    '@id': ID.page(u, 'list'),
    numberOfItems: items.length,
    itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(s, x.url), name: tpMeta(x.name) })),
  };
}

/** FAQPage — только /faq/ и T03 (D89 п. 5); вопросы = видимые <details> */
export function faqPage(s: string, u: string, name: string, faq: readonly FaqItem[], asPage: boolean): FAQPage {
  return {
    '@type': 'FAQPage',
    '@id': ID.page(u, 'faq'),
    ...(asPage ? { url: u, name: tpMeta(name), isPartOf: ref(ID.website(s)), breadcrumb: ref(ID.page(u, 'breadcrumbs')) } : {}),
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: tpMeta(f.q),
      acceptedAnswer: { '@type': 'Answer', text: tpMeta(f.a) },
    })),
  };
}

/** СЗ очереди: Organization#sz-{slug} → parentOrganization #org (D81) */
export const developerOrg = (s: string, z: Pick<ZhkView, 'slug' | 'developerName'>): Organization => ({
  '@type': 'Organization',
  '@id': ID.sz(s, z.slug),
  name: tpMeta(z.developerName),
  parentOrganization: ref(ID.org(s)),
});

/** GoodRelations Sell — строкой, как в образце 06 §5 (schema-dts типизирует перечисление узлом) */
const SELL = 'http://purl.org/goodrelations/v1#Sell' as unknown as BusinessFunction;
/** Число как QuantitativeValue (numberOf*AccommodationUnits) */
const qty = (value: number): QuantitativeValue => ({ '@type': 'QuantitativeValue', value });

/** AggregateOffer продажи (D81): seller — СЗ; lowPrice = «от» в <main>, offerCount = «N в продаже» ([price-sync]) */
export const aggregateOffer = (s: string, z: Pick<ZhkView, 'slug'>, o: { low: number; high: number; count: number }): AggregateOffer => ({
  '@type': 'AggregateOffer',
  priceCurrency: 'RUB',
  lowPrice: o.low,
  highPrice: o.high,
  offerCount: o.count,
  businessFunction: SELL,
  seller: ref(ID.sz(s, z.slug)),
});

/** ApartmentComplex#zhk: числа — проекции ЖК (ВЛ — vl-1, D82), image — 1–3 JPEG 1440w кадров страницы */
export function apartmentComplex(s: string, z: ZhkView, images: readonly string[] = []): ApartmentComplex {
  return {
    '@type': 'ApartmentComplex',
    '@id': ID.zhk(s, z.slug),
    name: tpMeta(`ЖК «${z.name}»`),
    url: abs(s, z.url),
    address: postal(z.address, { locality: z.seo.okrug, region: 'Московская область' }),
    numberOfAccommodationUnits: qty(z.counts.units + z.counts.townhouses),
    numberOfAvailableAccommodationUnits: qty(z.counts.free),
    ...(images.length ? { image: images.slice(0, 3).map((i) => (i.startsWith('http') ? i : abs(s, i))) } : {}),
  };
}

/** FloorPlan#plan: floorSize MTK, комнаты — roomsLegal (D21), layoutImage — PNG плана */
export function floorPlan(
  s: string,
  p: { url: string; png: string; areaNominal: number; roomsLegal: number | null; bedrooms: number; bathrooms: number },
  name: string,
): FloorPlan {
  return {
    '@type': 'FloorPlan',
    '@id': ID.plan(s, p.url),
    url: abs(s, p.url),
    name: tpMeta(name),
    floorSize: m2(p.areaNominal),
    numberOfRooms: p.roomsLegal ?? 1,
    numberOfBedrooms: p.bedrooms,
    numberOfBathroomsTotal: p.bathrooms,
    layoutImage: abs(s, p.png),
  };
}

/** Офис продаж: RealEstateAgent#office (T27 kontakty) */
export function office(s: string, mode: IndexingMode): RealEstateAgent {
  const c = company;
  const main = c.salesOffices.find((o) => o.id === 'office-main') ?? c.salesOffices[0];
  return {
    '@type': 'RealEstateAgent',
    '@id': ID.office(s),
    name: tpMeta(`${main?.name ?? 'Офис продаж'} «${c.brand}»`),
    url: `${s}/kontakty/`,
    address: postal(main?.address ?? c.legal.address),
    telephone: c.phone,
    email: c.email.sales,
    openingHours: `Mo-Su ${c.hours.from}-${c.hours.to}`,
    parentOrganization: ref(ID.org(s)),
    // точка офиса — salesOffices[].geo (data r3): только prod, в демо координат нет (D64)
    ...(mode === 'prod' ? { areaServed: ['RU-MOW', 'RU-MOS'], ...geo(main?.geo) } : {}),
  };
}
