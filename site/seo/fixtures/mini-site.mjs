// Образцовый мини-сайт для тестов гейтов qa-gates (seo-assert, link-graph, uniqueness, feeds-assert): страницы T01, T02,
// T03 и 404, robots.txt, sitemap.xml, llms.txt, OG, фавиконы — всё по 50 §50.6–§50.12 в режиме open. Тест ломает
// одну деталь и ждёт ровно свой код правила. Без зависимостей; пишет во временный каталог.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { cleanParam } from '../../src/lib/query.ts';

export const SITE = 'https://localhost';
const BOTS = ['yandex', 'googlebot', 'bingbot'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Минимальный JPEG: SOI + APP0 + SOF0 с размерами (+ добивка до size байт) */
export function jpeg(w, h, size = 2048) {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const head = Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof]);
  return Buffer.concat([head, Buffer.alloc(Math.max(0, size - head.length - 2)), Buffer.from([0xff, 0xd9])]);
}
/** Минимальный PNG: сигнатура + IHDR */
export function png(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
}

/** Связный «текст» из n слов: разные seed — разные шинглы (тесты уникальности и объёма) */
const VOCAB = 'дом двор берег лес река вода сосны липы холм луг терраса окно вид свет парк сад причал тропа школа сквер'.split(' ');
export function prose(n, seed = 1) {
  const out = [];
  let x = seed * 7919;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) % 2147483648;
    out.push(VOCAB[(x >>> 16) % VOCAB.length] + (i % 9 === 8 ? '.' : ''));
  }
  return out.join(' ');
}

const a = (href, text) => `<a href="${href}">${text}</a>`;
/**
 * Страница сайта: каркас (шапка, футер, #menu в <template>), мета по режиму open
 * @param {{ path: string, ix?: 'i'|'c'|'n', title: string, description?: string, h1: string, h1rest?: string,
 *   canonical?: string | null, ogImage?: string, ld?: object[] | null, main?: string, footer?: string, menu?: string, head?: string,
 *   article?: boolean, published?: string }} o — article: статья (og:type article, article:published_time); по умолчанию — по пути
 */
export function page(o) {
  const is404 = o.path === '/404.html';
  const own = SITE + o.path;
  const ix = o.ix ?? (is404 ? 'n' : 'i');
  const base = o.title.replace(/ · демо$/, '').replace(/ \| Окоём$/, '');
  const h1 = o.h1rest ? `<span class="main">${o.h1}</span> <span class="rest">${o.h1rest}</span>` : o.h1;
  // статья (T22 новость, T23a журнал) — og:type article и article:published_time (50 §50.7)
  const article = o.article ?? /^\/(?:novosti|zhurnal)\/[^/]+\/$/.test(o.path);
  const head = [
    '<meta charset="utf-8">',
    `<title>${esc(o.title)}</title>`,
    o.description !== undefined && `<meta name="description" content="${esc(o.description)}">`,
    !is404 && o.canonical !== null && `<link rel="canonical" href="${o.canonical ?? own}">`,
    ix === 'i' && '<meta name="robots" content="max-image-preview:large">',
    ...(ix === 'n' ? BOTS.map((b) => `<meta name="${b}" content="noindex, follow">`) : []),
    `<meta property="og:type" content="${article ? 'article' : 'website'}">`,
    '<meta property="og:locale" content="ru_RU"><meta property="og:site_name" content="Окоём">',
    '<meta name="twitter:card" content="summary_large_image">',
    article && `<meta property="article:published_time" content="${o.published ?? '2026-10-28'}T00:00:00+03:00">`,
    !is404 && `<meta property="og:url" content="${own}">`,
    `<meta property="og:title" content="${esc(base)}">`,
    o.description !== undefined && `<meta property="og:description" content="${esc(o.description)}">`,
    `<meta property="og:image" content="${SITE}/og/${o.ogImage ?? 'default'}.jpg">`,
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="ИИ-визуализация: дома над долиной">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    o.ld && `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': o.ld })}</script>`,
    o.head ?? '',
  ]
    .filter(Boolean)
    .join('');
  const chrome = o.footer ?? `${a('/', 'Главная')}${a('/zhk/', 'Жилые комплексы')}${a('/zhk/tihiy-zaton/', 'ЖК «Тихий затон»')}`;
  return (
    `<!doctype html><html lang="ru"><head>${head}</head><body>` +
    `<div class="demo-bar"><a class="skip-link" href="#main">К содержанию</a></div>` +
    `<header class="site-header"><nav aria-label="Основное меню">${a('/zhk/', 'Жилые комплексы')}</nav></header>` +
    `<main id="main"><h1>${h1}</h1>${o.main ?? ''}</main>` +
    `<footer class="ftr">${chrome}</footer>` +
    `<template id="tpl-menu"><dialog id="menu">${o.menu ?? a('/zhk/', 'Жилые комплексы')}</dialog></template>` +
    `</body></html>`
  );
}

const crumbs = (u, items) => ({
  '@type': 'BreadcrumbList',
  '@id': `${u}#breadcrumbs`,
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(item ? { item: SITE + item } : {}) })),
});
export const ORG = {
  '@type': 'Organization',
  '@id': `${SITE}/#org`,
  name: 'Окоём',
  alternateName: ['Окоем', 'Okoem'],
  legalName: 'ООО «ГК «Окоём»»',
  url: `${SITE}/`,
  logo: `${SITE}/icon-512.png`,
  foundingDate: '2009',
  address: { '@type': 'PostalAddress', addressLocality: 'Москва' },
  telephone: '+74950000000',
  email: 'sales@example.ru',
  description: 'Вымышленная компания, демонстрационный сайт',
};
export const FAQ = (n = 6) =>
  Array.from({ length: n }, (_, i) => ({
    '@type': 'Question',
    name: `Вопрос о ЖК номер ${i + 1}?`,
    acceptedAnswer: { '@type': 'Answer', text: `Ответ на вопрос ${i + 1}.` },
  }));

/** Description 120–160 графем с «Демо-проект.» */
export const DESC = {
  home: 'Демо-проект. Пять жилых комплексов у леса и воды в Подмосковье: квартиры и таунхаусы бизнес- и премиум-класса, планировки и генпланы.',
  zhk: 'Демо-проект. Сданные и строящиеся жилые комплексы у воды, леса и реки в Подмосковье: классы, сроки сдачи и квартиры в продаже у застройщика.',
  tz: 'Демо-проект. ЖК «Тихий затон» у Пестовского водохранилища в Мытищинском округе: квартиры бизнес-класса, планировки и ход строительства.',
};

/** Файлы образцового сайта: путь от корня dist → содержимое */
export function goodFiles() {
  const home = SITE + '/';
  const tz = `${SITE}/zhk/tihiy-zaton/`;
  /** @type {Record<string, string | Buffer>} */
  const files = {
    'index.html': page({
      path: '/',
      title: 'Окоём — новостройки у леса и воды в Подмосковье · демо',
      description: DESC.home,
      h1: 'Дом с горизонтом',
      h1rest: 'Новостройки бизнес- и премиум-класса в Подмосковье',
      main: `<p>${a('/zhk/tihiy-zaton/', 'ЖК «Тихий затон» у водохранилища')}</p>`,
      ld: [
        { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'Окоём', url: home, publisher: { '@id': `${SITE}/#org` } },
        ORG,
        {
          '@type': 'WebPage',
          '@id': `${home}#webpage`,
          name: 'Дом с горизонтом Новостройки бизнес- и премиум-класса в Подмосковье',
          url: home,
        },
      ],
    }),
    'zhk/index.html': page({
      path: '/zhk/',
      title: 'Новостройки в Подмосковье: 1 ЖК | Окоём · демо',
      description: DESC.zhk,
      h1: 'Жилые комплексы «Окоёма»',
      h1rest: 'Новостройки в Подмосковье — сданные и строящиеся',
      main: `<ul><li>${a('/zhk/tihiy-zaton/', 'ЖК «Тихий затон»')}</li></ul>`,
      ld: [
        {
          '@type': 'CollectionPage',
          '@id': `${SITE}/zhk/#webpage`,
          name: 'Жилые комплексы «Окоёма» Новостройки в Подмосковье — сданные и строящиеся',
          url: `${SITE}/zhk/`,
          breadcrumb: { '@id': `${SITE}/zhk/#breadcrumbs` },
        },
        {
          '@type': 'ItemList',
          '@id': `${SITE}/zhk/#list`,
          itemListElement: [{ '@type': 'ListItem', position: 1, url: tz, name: 'ЖК «Тихий затон»' }],
        },
        crumbs(`${SITE}/zhk/`, [['Главная', '/'], ['Жилые комплексы']]),
      ],
    }),
    'zhk/tihiy-zaton/index.html': page({
      path: '/zhk/tihiy-zaton/',
      title: 'ЖК «Тихий затон» — официальный сайт застройщика · демо',
      description: DESC.tz,
      h1: 'ЖК «Тихий затон»',
      ogImage: 'zhk-tihiy-zaton',
      main: `<p>${prose(950, 1)}</p><p>${a('/zhk/', 'Все жилые комплексы «Окоёма»')}</p>`,
      ld: [
        {
          '@type': 'WebPage',
          '@id': `${tz}#webpage`,
          name: 'ЖК «Тихий затон»',
          url: tz,
          breadcrumb: { '@id': `${tz}#breadcrumbs` },
          about: { '@id': `${tz}#zhk` },
        },
        {
          '@type': 'ApartmentComplex',
          '@id': `${tz}#zhk`,
          name: 'Тихий затон',
          url: tz,
          address: { '@type': 'PostalAddress', addressLocality: 'Мытищи' },
          numberOfAccommodationUnits: 600,
          numberOfAvailableAccommodationUnits: 236,
          image: [`${SITE}/_astro/tz-EXT.jpg`],
        },
        { '@type': 'FAQPage', '@id': `${tz}#faq`, mainEntity: FAQ(6) },
        { '@type': 'Organization', '@id': `${SITE}/#org`, url: home },
        crumbs(tz, [['Главная', '/'], ['Жилые комплексы', '/zhk/'], ['ЖК «Тихий затон»']]),
      ],
    }),
    '404.html': page({
      path: '/404.html',
      title: 'Страница не найдена | Окоём · демо',
      h1: 'Страница не найдена',
      main: `<p>${a('/', 'На главную страницу')}</p>`,
    }),
    'robots.txt': ['User-agent: *', 'Disallow:', ...cleanParam(), '', `Sitemap: ${SITE}/sitemap.xml`, ''].join('\n'),
    'sitemap.xml':
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' +
      ['/', '/zhk/', '/zhk/tihiy-zaton/'].map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('') +
      '</urlset>\n',
    'llms.txt': [
      '# Окоём',
      '> Демо-проект: компания, ЖК и цены вымышлены.',
      '## Жилые комплексы',
      `- [ЖК «Тихий затон»](${tz}): Мытищинский городской округ, 26 км от МКАД; бизнес-класс.`,
      '## Квартиры',
      '## Покупка',
      '## Компания',
      `- [Жилые комплексы](${SITE}/zhk/)`,
      '',
    ].join('\n'),
    'og/default.jpg': jpeg(1200, 630),
    'og/zhk-tihiy-zaton.jpg': jpeg(1200, 630),
    '_astro/tz-EXT.jpg': jpeg(1440, 960),
    'favicon.ico': Buffer.from([0, 0, 1, 0]),
    'favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'favicon-120.png': png(120, 120),
    'apple-touch-icon.png': png(180, 180),
    'icon-192.png': png(192, 192),
    'icon-512.png': png(512, 512),
    'icon-maskable-512.png': png(512, 512),
    'site.webmanifest': '{}',
  };
  return files;
}

/** published() образцового сайта; lots — с T07 и T08 (lotFiles) */
export function goodPubs({ lots = false } = {}) {
  const pub = (path, t, ix = 'i', canonical = path, ctx = {}) => [path, { path, t, ix, canonical, label: path, ctx }];
  return new Map([
    pub('/', 'T01'),
    pub('/zhk/', 'T02'),
    pub('/zhk/tihiy-zaton/', 'T03'),
    ...(lots
      ? [pub(PLAN, 'T07', 'i', PLAN, { zhk: 'tz', plan: 'tz-3e-72m' }), pub(LOT, 'T08', 'c', PLAN, { zhk: 'tz', lot: 'tz-k4-101' })]
      : []),
  ]);
}

export const PLAN = '/zhk/tihiy-zaton/planirovki/3e-72m/';
export const LOT = '/zhk/tihiy-zaton/kvartira/k4-101/';
/**
 * Образцовый сайт с лотом и планировкой (50 §50.9): T07 — RealEstateListing#webpage + FloorPlan#plan, цена диапазоном
 * «от 11,8 до 12,2 млн ₽» (lowPrice — нижняя граница); T08 — студия: Apartment#lot без узла страницы, numberOfRooms 1
 */
export function lotFiles() {
  const files = goodFiles();
  const tz = `${SITE}/zhk/tihiy-zaton/`;
  const plan = SITE + PLAN;
  const lot = SITE + LOT;
  files['zhk/tihiy-zaton/index.html'] = String(files['zhk/tihiy-zaton/index.html']).replace(
    '</main>',
    `<p><a href="${PLAN}">Планировка 3-комнатной 72 м²</a> · <a href="${LOT}">Студия № 101</a></p></main>`,
  );
  files['zhk/tihiy-zaton/planirovki/3e-72m/index.html'] = page({
    path: PLAN,
    title: 'Планировка 3-комнатной 72 м² в ЖК «Тихий затон» · демо',
    description:
      'Демо-проект. Планировка 3-комнатной квартиры 72 м² в ЖК «Тихий затон»: 4 в продаже от 11,8 млн ₽ на 1 ноября 2026, этажи 2–9.',
    h1: 'Планировка 3-комнатной квартиры 72 м²',
    ogImage: 'zhk-tihiy-zaton',
    main: `<p data-price="11767460">от 11,8 до 12,2 млн ₽</p><p>${prose(160, 7)}</p><p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a></p>`,
    ld: [
      {
        '@type': 'RealEstateListing',
        '@id': `${plan}#webpage`,
        name: 'Планировка 3-комнатной квартиры 72 м²',
        url: plan,
        breadcrumb: { '@id': `${plan}#breadcrumbs` },
        about: { '@id': `${plan}#plan` },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: 'RUB',
          lowPrice: 11767460,
          highPrice: 12190000,
          offerCount: 4,
          businessFunction: 'http://purl.org/goodrelations/v1#Sell',
          seller: { '@id': `${SITE}/#org` },
        },
      },
      { '@type': 'Organization', '@id': `${SITE}/#org`, url: `${SITE}/` },
      {
        '@type': 'FloorPlan',
        '@id': `${plan}#plan`,
        name: '3-комнатная 72 м²',
        floorSize: { '@type': 'QuantitativeValue', value: 72, unitCode: 'MTK' },
        numberOfRooms: 3,
        numberOfBedrooms: 2,
        numberOfBathroomsTotal: 2,
        layoutImage: `${SITE}/plans/tz-3e-72m.png`,
      },
      crumbs(plan, [['Главная', '/'], ['Жилые комплексы', '/zhk/'], ['ЖК «Тихий затон»', '/zhk/tihiy-zaton/'], ['Планировка']]),
    ],
  });
  files['zhk/tihiy-zaton/kvartira/k4-101/index.html'] = page({
    path: LOT,
    ix: 'c',
    canonical: plan,
    title: 'Студия № 101, 35,8 м² в ЖК «Тихий затон» · демо',
    description:
      'Демо-проект. Студия № 101, 35,8 м², 1-й этаж из 9, корпус 4, ЖК «Тихий затон». 11 767 460 ₽ на 1 ноября 2026. Сдача — IV кв. 2027.',
    h1: 'Студия № 101',
    ogImage: 'zhk-tihiy-zaton',
    main: `<p data-price>11 767 460 ₽</p><p><a href="${PLAN}">Планировка</a> · <a href="/zhk/tihiy-zaton/">ЖК</a></p>`,
    ld: [
      {
        '@type': 'Apartment',
        '@id': `${lot}#lot`,
        name: 'Студия № 101',
        floorLevel: 1,
        floorSize: { '@type': 'QuantitativeValue', value: 35.8, unitCode: 'MTK' },
        numberOfRooms: 1,
        numberOfBedrooms: 0,
        accommodationFloorPlan: { '@id': `${plan}#plan` },
        containedInPlace: { '@id': `${tz}#zhk` },
      },
      { '@type': 'FloorPlan', '@id': `${plan}#plan`, url: plan },
      { '@type': 'ApartmentComplex', '@id': `${tz}#zhk`, url: tz },
      crumbs(lot, [['Главная', '/'], ['ЖК «Тихий затон»', '/zhk/tihiy-zaton/'], ['Студия № 101']]),
    ],
  });
  files['plans/tz-3e-72m.png'] = png(1600, 1200);
  files['sitemap.xml'] = String(files['sitemap.xml']).replace('</urlset>', `<url><loc>${plan}</loc></url></urlset>`);
  return files;
}

/** Пишет файлы во временный каталог; возвращает его путь */
export function writeSite(files, dir = mkdtempSync(join(tmpdir(), 'okoem-gates-'))) {
  for (const [rel, body] of Object.entries(files)) {
    const f = join(dir, rel);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, body);
  }
  return dir;
}
