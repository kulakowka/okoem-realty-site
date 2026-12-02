// JSON-LD сайта (50 §50.9, D79): graph(t, ctx) → Graph schema-dts для <Head jsonld>. Контракт D120: страницы зон
// передают результат в Head с первого дня. Узлы — по таблице шаблонов 50 §50.9; = видимому тексту: name и headline —
// полный H1 из meta(), lowPrice и offerCount — те же проекции, что «от» и «N в продаже» страницы ([price-sync]).
// Не ставим (`[schema-ban]`): Product, Offer на лотах, Review, AggregateRating, Person, SearchAction, Event,
// FinancialProduct, LoanOrCredit; у presale — без offers, у concept — без Offer. FAQPage — только /faq/ и T03 (D89).
import type { Graph, Thing } from 'schema-dts';
import { getCatalog } from '../catalog/load.ts';
import { lotsOf, plansOf } from '../catalog/indexes.ts';
import { isoMsk } from '../format.ts';
import { tpMeta } from '../typograf.ts';
import { SITE_DEMO, ZHK } from '../../components/layout/chrome-data.ts';
import { NEWS_PAGE, guideItems, newsItems, pageCtx, pubOf, type PageCtx } from '../published.ts';
import { url } from '../routes.ts';
import { crumbs, h1Text, indexingMode, meta, siteUrl } from '../seo.ts';
import {
  ID,
  abs,
  aggregateOffer,
  apartmentComplex,
  breadcrumbs,
  developerOrg,
  faqPage,
  floorPlan,
  itemList,
  m2,
  office,
  organization,
  ref,
  webPage,
  website,
  type PageType,
} from './nodes.ts';

export type SchemaCtx = PageCtx & {
  /** Сайт без слэша (по умолчанию — PUBLIC_SITE_URL сборки) */
  site?: string;
  mode?: import('../routes.ts').IndexingMode;
};

/** Типы, которых в графе сайта быть не должно (`[schema-ban]`, 50 §50.9 п. 3) */
export const BANNED = [
  'Product',
  'Offer',
  'Review',
  'AggregateRating',
  'Person',
  'SearchAction',
  'Event',
  'FinancialProduct',
  'LoanOrCredit',
];

/** Тип страницы «прочих» шаблонов (T13 — галерея, о компании и о проекте — AboutPage) */
function pageType(t: string, page?: string): PageType {
  if (['T02', 'T04', 'T05', 'T05t', 'T06', 'T15', 'T16', 'T21', 'T21p', 'T23'].includes(t)) return 'CollectionPage';
  if (t === 'T13') return 'ImageGallery';
  if (t === 'T27' && (page === 'o-kompanii' || page === 'o-proekte')) return 'AboutPage';
  if (t === 'T27' && page === 'kontakty') return 'ContactPage';
  return 'WebPage';
}

/** Пункты ItemList: ЖК (T02), планировки (T06), новости (T21), статьи (T23) */
function listItems(t: string, c: PageCtx): { url: string; name: string }[] {
  if (c.items) return c.items;
  if (t === 'T02') return portfolio().map((z) => ({ url: z.url, name: `ЖК «${z.name}»` }));
  if (t === 'T06' && c.zhk) return plansOf(c.zhk.id).map((p) => ({ url: p.url, name: p.titleShort }));
  if (t === 'T21')
    return newsItems()
      .slice(0, NEWS_PAGE)
      .map((n) => ({ url: url.newsItem(n.slug), name: n.title }));
  if (t === 'T23') return guideItems().map((g) => ({ url: url.article(g.slug), name: g.title }));
  return [];
}

/**
 * Порядок карточек T01/T02 (20 §20.5 блок 2): presale → sale (класс ↓) → built (новее первым) = vl, tz, oy, sl, sg.
 * ItemList T02 = видимый порядок ([jsonld-visible]); страница может передать свой `items`.
 */
const CLASS_RANK = { premium: 0, business_plus: 1, business: 2 } as const;
const STATE_RANK = { presale: 0, sale: 1, built: 2, concept: 3 } as const;
const builtAt = (id: string) =>
  getCatalog()
    .phases.filter((p) => p.projectId === id && p.rve)
    .map((p) => p.rve?.date ?? '')
    .sort()
    .at(-1) ?? '';
export const portfolio = () =>
  [...ZHK].sort(
    (a, b) =>
      STATE_RANK[a.saleState] - STATE_RANK[b.saleState] ||
      (a.saleState === 'built' ? builtAt(b.id).localeCompare(builtAt(a.id)) : CLASS_RANK[a.class] - CLASS_RANK[b.class]),
  );

/** Первая публикация ЖК: минимум salesStart очередей на сайте (datePosted T03) */
function datePosted(zhk: string): string | undefined {
  const dates = getCatalog()
    .phases.filter((p) => p.projectId === zhk && p.saleState !== 'concept' && p.salesStart)
    .map((p) => p.salesStart as string)
    .sort();
  return dates[0];
}

/**
 * Граф шаблона t: узлы по 50 §50.9 + BreadcrumbList (кроме T01 и 404). ctx — pageCtx(path) или его часть;
 * недостающее достаётся по пути. Страница дополняет `faq` (T03, /faq/), `images` (T03, T22, T23a), `entry`.
 */
export function graph(t: string, ctx: SchemaCtx = {}): Graph {
  const c: SchemaCtx & { t: string } = ctx.path ? { ...pageCtx(ctx.path), ...ctx, t } : { ...ctx, t };
  const s = (c.site ?? siteUrl()).replace(/\/$/, '');
  const mode = c.mode ?? indexingMode();
  const nodes: Thing[] = [];
  if (t === 'T29e' || !c.path) return wrap(nodes);
  const u = abs(s, c.path);
  const m = meta(t, c);
  const name = h1Text(m.h1);
  const items = crumbs(c.path);
  const withCrumbs = t !== 'T01' && items.length > 1;
  const lastmod = pubOf(c.path)?.lastmod;
  const fullOrg = t === 'T01' || (t === 'T27' && (c.page === 'o-kompanii' || c.page === 'kontakty'));
  let orgUsed = fullOrg;
  const z = c.zhk;

  switch (t) {
    case 'T01':
      nodes.push(webPage('WebPage', s, u, name, { crumbs: false, extra: { about: ref(ID.org(s)) } }));
      break;
    case 'T03': {
      if (!z) break;
      const sale = z.saleState !== 'presale' && z.priceFrom !== null && z.priceTo !== null && z.counts.free > 0;
      if (sale) {
        const posted = datePosted(z.id);
        nodes.push(
          webPage('RealEstateListing', s, u, name, {
            crumbs: withCrumbs,
            lastmod,
            extra: {
              ...(posted ? { datePosted: isoMsk(posted) } : {}),
              about: ref(ID.zhk(s, z.slug)),
              offers: aggregateOffer(s, z, { low: z.priceFrom as number, high: z.priceTo as number, count: z.counts.free }),
            },
          }),
          developerOrg(s, z),
        );
        orgUsed = true;
      } else nodes.push(webPage('WebPage', s, u, name, { crumbs: withCrumbs, lastmod, extra: { about: ref(ID.zhk(s, z.slug)) } }));
      nodes.push(apartmentComplex(s, z, c.images));
      if (c.faq?.length) nodes.push(faqPage(s, u, name, c.faq, false));
      break;
    }
    case 'T07': {
      const p = c.plan;
      if (!z || !p) break;
      const free = lotsOf({ floorPlanId: p.id });
      const offer =
        p.state === 'sale' && free.length
          ? {
              offers: aggregateOffer(s, z, {
                low: Math.min(...free.map((x) => x.price)),
                high: Math.max(...free.map((x) => x.price)),
                count: free.length,
              }),
            }
          : {};
      nodes.push(
        webPage(offer.offers ? 'RealEstateListing' : 'WebPage', s, u, name, {
          crumbs: withCrumbs,
          lastmod,
          extra: { about: ref(ID.plan(s, p.url)), ...offer },
        }),
        floorPlan(s, p, name),
      );
      if (offer.offers) {
        nodes.push(developerOrg(s, z));
        orgUsed = true;
      }
      break;
    }
    case 'T08':
    case 'T08t': {
      const l = c.lot;
      if (!z || !l) break;
      const th = l.kind === 'townhouse';
      nodes.push(
        {
          '@type': th ? 'SingleFamilyResidence' : 'Apartment',
          '@id': ID.page(u, 'lot'),
          url: u,
          name: tpMeta(name),
          floorLevel: String(l.floor),
          floorSize: m2(l.area),
          numberOfRooms: l.roomsLegal ?? 1,
          numberOfBedrooms: l.bedrooms,
          numberOfBathroomsTotal: l.bathrooms,
          accommodationFloorPlan: ref(ID.plan(s, l.plan.url)),
          containedInPlace: ref(ID.zhk(s, z.slug)),
          ...(th
            ? {
                additionalProperty: {
                  '@type': 'PropertyValue',
                  name: 'Участок, сот.',
                  value: Math.round((l.plotArea ?? 0) / 10) / 10,
                },
              }
            : {}),
        } as Thing,
        { '@type': 'FloorPlan', '@id': ID.plan(s, l.plan.url), url: abs(s, l.plan.url) },
        { '@type': 'ApartmentComplex', '@id': ID.zhk(s, z.slug), url: abs(s, z.url) },
      );
      break;
    }
    case 'T22':
    case 'T23a': {
      const e = c.entry;
      nodes.push(webPage('WebPage', s, u, name, { crumbs: withCrumbs, lastmod }));
      if (e?.date) {
        nodes.push({
          '@type': t === 'T22' ? 'NewsArticle' : 'Article',
          '@id': ID.page(u, 'article'),
          headline: tpMeta(name),
          datePublished: isoMsk(e.date),
          dateModified: isoMsk(e.updatedDate ?? e.date),
          author: ref(ID.org(s)),
          publisher: ref(ID.org(s)),
          mainEntityOfPage: ref(ID.page(u, 'webpage')),
          inLanguage: 'ru-RU',
          ...(c.images?.length ? { image: c.images.map((i) => (i.startsWith('http') ? i : abs(s, i))) } : {}),
        } as Thing);
        orgUsed = true;
      }
      break;
    }
    case 'T27':
      if (c.page === 'faq' && c.faq?.length) nodes.push(faqPage(s, u, name, c.faq, true));
      else nodes.push(webPage(pageType(t, c.page), s, u, name, { crumbs: withCrumbs, lastmod }));
      if (c.page === 'kontakty') nodes.push(office(s, mode));
      break;
    default: {
      const list = ['T02', 'T06', 'T21', 'T23'].includes(t) ? listItems(t, c) : [];
      // T13: кадры галереи — ImageObject с подписью и пометкой ИИ (ревью r1 seo № 11; кадры передаёт страница complex)
      const gallery = t === 'T13' && c.gallery?.length ? { image: c.gallery.map((g) => imageObject(s, g)) } : {};
      nodes.push(
        webPage(pageType(t, c.page), s, u, name, {
          crumbs: withCrumbs,
          lastmod,
          extra: { ...(list.length ? { mainEntity: ref(ID.page(u, 'list')) } : {}), ...gallery },
        }),
      );
      if (list.length) nodes.push(itemList(s, u, list));
    }
  }
  if (withCrumbs) nodes.push(breadcrumbs(s, u, items));
  // T01 и T27 — полные Organization и WebSite; прочие — заглушки узлов, на которые ссылаются (isPartOf, seller, author)
  nodes.push(website(s, fullOrg));
  if (orgUsed || fullOrg) nodes.push(organization(s, { full: fullOrg, mode, demo: SITE_DEMO }));
  return wrap(nodes);
}

const wrap = (nodes: Thing[]): Graph => ({ '@context': 'https://schema.org', '@graph': nodes });

/** Кадр ИИ для JSON-LD: contentUrl, caption = alt кадра, creditText «ИИ-визуализация» (D80) */
const imageObject = (s: string, g: { url: string; caption: string }): Thing =>
  ({
    '@type': 'ImageObject',
    contentUrl: g.url.startsWith('http') ? g.url : abs(s, g.url),
    caption: tpMeta(g.caption),
    creditText: 'ИИ-визуализация',
  }) as Thing;
