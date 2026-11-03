// seo-assert: образцовый мини-сайт чист; каждая поломка даёт свой код правила (50 §50.14, SPEC §6.4).
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, jpeg, png, page, SITE, writeSite } from '../seo/fixtures/mini-site.mjs';
import {
  baseContext,
  cliArgs,
  deliveredFn,
  finish,
  expectedOg,
  facetKw,
  graphemes,
  headersFor,
  imageSize,
  intentOf,
  loadContext,
  morphIssue,
  parseHtml,
  parseRobots,
  parseXml,
  priceMatches,
  priceOfText,
  repeatedNgram,
  run,
  textOf,
} from './seo-assert.mjs';

type Files = Record<string, string | Buffer>;
type Opts = Parameters<typeof baseContext>[0];
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Прогон гейта на образцовом сайте после правки mut */
function gate(mut?: (f: Files) => void, o: Opts = {}) {
  const files = goodFiles();
  mut?.(files);
  const dist = writeSite(files);
  dirs.push(dist);
  return run(baseContext({ dist, pubs: goodPubs(), zhkSlugs: ['tihiy-zaton'], ...o }));
}
const codes = (list: string[]) => [...new Set(list.map((e) => e.slice(1, e.indexOf(']'))))].sort();
/** Замена в файле с проверкой, что образец есть */
function edit(f: Files, rel: string, from: string | RegExp, to: string) {
  const s = String(f[rel]);
  if (!(typeof from === 'string' ? s.includes(from) : from.test(s))) throw new Error(`нет «${from}» в ${rel}`);
  f[rel] = s.replace(from, to);
}
const ZHK = 'zhk/index.html';

describe('seo-assert: образцовый сайт', () => {
  it('чист: ни ошибок, ни предупреждений', () => {
    const r = gate();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.pages).toBe(4);
  });
});

describe('seo-assert: страница', () => {
  it('[h1] два H1 и пустой', () => {
    expect(codes(gate((f) => edit(f, ZHK, '</main>', '<h1>Ещё</h1></main>')).errors)).toContain('h1');
  });
  it('[len] title > 60 и description < 120', () => {
    const r = gate((f) => {
      edit(
        f,
        ZHK,
        'Новостройки в Подмосковье: 1 ЖК | Окоём · демо',
        'Новостройки в Подмосковье от застройщика рядом с лесом и водой | Окоём · демо',
      );
      edit(f, 'index.html', /content="Демо-проект\. Пять[^"]*"/g, 'content="Демо-проект. Коротко про новостройки."');
    });
    expect(r.errors.filter((e) => e.startsWith('[len]'))).toHaveLength(2);
  });
  it('[desc-all] без префикса и с двойным префиксом', () => {
    const r1 = gate((f) => edit(f, 'index.html', /Демо-проект\. Пять/g, 'Пять демонстрационных'));
    expect(codes(r1.errors)).toContain('desc-all');
    const r2 = gate((f) => edit(f, 'index.html', /Демо-проект\. Пять/g, 'Демо-проект. Демо-проект. Пять'));
    expect(r2.errors.some((e) => e.startsWith('[desc-all] /:'))).toBe(true);
  });
  it('[mode] в open title без « · демо»; в closed — bot-meta и файлы open', () => {
    expect(gate((f) => edit(f, ZHK, '1 ЖК | Окоём · демо', '1 ЖК | Окоём')).errors).toContain(
      '[mode] /zhk/: в open title без « · демо»: «Новостройки в Подмосковье: 1 ЖК | Окоём»',
    );
    const closed = gate(undefined, { mode: 'closed' });
    expect(codes(closed.errors)).toEqual(['mode', 'robots']);
    expect(closed.errors).toContain('[mode] /sitemap.xml: файл только для open/prod');
    expect(closed.errors.some((e) => e.includes('<meta name="yandex"> «—» ≠ «noindex, nofollow»'))).toBe(true);
  });
  it('[mode] общий robots noindex запрещён; taxID и sameAs вне prod', () => {
    const r = gate((f) => {
      edit(f, ZHK, '<meta name="robots" content="max-image-preview:large">', '<meta name="robots" content="noindex">');
      edit(f, 'index.html', '"legalName"', '"taxID":"0000000000","sameAs":["https://vk.com/x"],"legalName"');
    });
    expect(r.errors.filter((e) => e.startsWith('[mode]'))).toHaveLength(3);
  });
  it('[mode] ИНН в тексте только в #rekvizity', () => {
    expect(codes(gate((f) => edit(f, ZHK, '</main>', '<p>ИНН 0000000000</p></main>')).errors)).toContain('mode');
    expect(gate((f) => edit(f, ZHK, '</main>', '<section id="rekvizity"><p>ИНН 0000000000</p></section></main>')).errors).toEqual([]);
  });
  it('[intent-kw] [h1-title] title без ключа и title = H1', () => {
    expect(codes(gate((f) => edit(f, ZHK, 'Новостройки в Подмосковье: 1 ЖК', 'Жилые комплексы и дома: 1 ЖК')).errors)).toContain(
      'intent-kw',
    );
    const same = gate((f) =>
      edit(
        f,
        ZHK,
        'Новостройки в Подмосковье: 1 ЖК | Окоём · демо',
        'Жилые комплексы «Окоёма» Новостройки в Подмосковье — сданные и строящиеся',
      ),
    );
    expect(codes(same.errors)).toContain('h1-title');
  });
  it('[nbsp] U+00A0 и мнемоника в мете', () => {
    expect(gate((f) => edit(f, ZHK, /Новостройки в Подмосковье: 1 ЖК/g, 'Новостройки в\u00a0Подмосковье: 1 ЖК')).errors).toContain(
      '[nbsp] /zhk/: U+00A0/U+202F/U+2011/U+00AD в title, og:title (tpMeta)',
    );
    expect(codes(gate((f) => edit(f, ZHK, '<title>Новостройки в ', '<title>Новостройки в&nbsp;')).errors)).toContain('nbsp');
  });
  it('[repeat] [morph] [ad-meta]', () => {
    expect(
      codes(gate((f) => edit(f, ZHK, 'Новостройки в Подмосковье: 1 ЖК', 'Новостройки новостройки в Подмосковье: 1 ЖК')).errors),
    ).toContain('repeat');
    expect(codes(gate((f) => edit(f, ZHK, 'Новостройки в Подмосковье: 1 ЖК', 'Новостройки в Подмосковье: undefined ЖК')).errors)).toContain(
      'morph',
    );
    expect(
      codes(gate((f) => edit(f, ZHK, 'Новостройки в Подмосковье: 1 ЖК', 'Новостройки в Подмосковье: ставка от 6 %')).errors),
    ).toContain('ad-meta');
  });
  it('[canonical] не self и без canonical; [404] canonical и og:url на 404', () => {
    expect(codes(gate((f) => edit(f, ZHK, `href="${SITE}/zhk/"`, `href="${SITE}/zhk/tihiy-zaton/"`)).errors)).toContain('canonical');
    expect(gate((f) => edit(f, ZHK, /<link rel="canonical"[^>]*>/, '')).errors).toContain('[canonical] /zhk/: нет canonical');
    const r = gate((f) =>
      edit(
        f,
        '404.html',
        '<meta property="og:type"',
        `<link rel="canonical" href="${SITE}/404.html"><meta property="og:url" content="${SITE}/404.html"><meta property="og:type"`,
      ),
    );
    expect(r.errors.filter((e) => e.startsWith('[404]'))).toHaveLength(2);
  });
  it('[og] чужая привязка, размер и вес файла', () => {
    expect(gate((f) => edit(f, 'zhk/tihiy-zaton/index.html', '/og/zhk-tihiy-zaton.jpg', '/og/default.jpg')).errors).toContain(
      '[og] /zhk/tihiy-zaton/: og:image default.jpg ≠ zhk-tihiy-zaton.jpg (D62)',
    );
    const r = gate((f) => {
      f['og/default.jpg'] = jpeg(1200, 600);
      f['og/zhk-tihiy-zaton.jpg'] = jpeg(1200, 630, 130 * 1024);
    });
    expect(r.errors).toEqual(['[og] /og/default.jpg: jpeg 1200×600 ≠ JPEG 1200×630', '[og] /og/zhk-tihiy-zaton.jpg: 130 КБ > 120']);
  });
  it('[og] og:title с брендом — ошибка ядра (баг Head на 404)', () => {
    expect(
      gate((f) => edit(f, '404.html', 'og:title" content="Страница не найдена"', 'og:title" content="Страница не найдена | Окоём"')).errors,
    ).toEqual(['[og] /404.html: og:title «Страница не найдена | Окоём» ≠ «Страница не найдена»']);
  });
});

describe('seo-assert: JSON-LD', () => {
  it('[jsonld] не разбирается; [jsonld-id] ссылка без узла', () => {
    expect(codes(gate((f) => edit(f, ZHK, '"@graph":[', '"@graph":[,')).errors)).toContain('jsonld');
    expect(
      gate((f) =>
        edit(f, ZHK, '"breadcrumb":{"@id":"https://localhost/zhk/#breadcrumbs"}', '"breadcrumb":{"@id":"https://localhost/zhk/#nope"}'),
      ).errors,
    ).toContain('[jsonld-id] /zhk/: ссылка https://localhost/zhk/#nope без узла в @graph');
  });
  it('[jsonld-id] заглушка без полного узла на своей странице', () => {
    const r = gate((f) =>
      edit(
        f,
        'zhk/tihiy-zaton/index.html',
        '{"@type":"Organization","@id":"https://localhost/#org"',
        '{"@type":"Organization","@id":"https://localhost/#sz"',
      ),
    );
    expect(r.errors).toContain('[jsonld-id] /zhk/tihiy-zaton/: заглушка https://localhost/#sz: на / нет полного узла');
  });
  it('[schema-req] нет ItemList; [schema-ban] Product и FAQPage вне T03', () => {
    expect(gate((f) => edit(f, ZHK, /\{"@type":"ItemList"[^\]]*\]\},/, '')).errors).toContain('[schema-req] /zhk/: нет ItemList#list');
    const r = gate((f) =>
      edit(
        f,
        ZHK,
        '"@graph":[',
        '"@graph":[{"@type":"Product","@id":"https://localhost/zhk/#p","name":"x"},{"@type":"FAQPage","@id":"https://localhost/zhk/#faq","mainEntity":[]},',
      ),
    );
    expect(r.errors.filter((e) => e.startsWith('[schema-ban]'))).toEqual([
      '[schema-ban] /zhk/: @type Product',
      '[schema-ban] /zhk/: FAQPage вне /faq/ и T03 (D89)',
    ]);
  });
  it('[schema-req] FAQ ЖК 6–8 вопросов; Organization полный на T01', () => {
    expect(
      gate((f) => edit(f, 'zhk/tihiy-zaton/index.html', /,\{"@type":"Question","name":"Вопрос о ЖК номер 6\?"[^}]*\}\}/, '')).errors,
    ).toContain('[schema-req] /zhk/tihiy-zaton/: FAQPage: вопросов 5 (6–8, D89)');
    expect(gate((f) => edit(f, 'index.html', '"foundingDate":"2009",', '')).errors).toContain(
      '[schema-req] /: Organization без foundingDate',
    );
  });
  it('[jsonld-visible] name ≠ H1; [question] вопрос дважды', () => {
    expect(
      codes(gate((f) => edit(f, ZHK, '"name":"Жилые комплексы «Окоёма» Новостройки', '"name":"Комплексы Новостройки')).errors),
    ).toContain('jsonld-visible');
    expect(codes(gate((f) => edit(f, 'zhk/tihiy-zaton/index.html', 'Вопрос о ЖК номер 2?', 'Вопрос о ЖК номер 1?')).errors)).toContain(
      'question',
    );
  });
  it('[price-sync] [count-sync] [jsonld-visible]: «от X» = lowPrice = минимум данных', () => {
    const offer =
      '"offers":{"@type":"AggregateOffer","priceCurrency":"RUB","lowPrice":12000000,"highPrice":40000000,"offerCount":236,"businessFunction":"http://purl.org/goodrelations/v1#Sell","seller":{"@id":"https://localhost/#org"}},';
    const data = {
      zhks: [],
      statsFor: (t: string) => (t === 'T03' ? { min: 11_800_000, count: 236 } : null),
      zhk: () => null,
      roomsOf: () => undefined,
    } as never;
    const r = gate(
      (f) => {
        edit(f, 'zhk/tihiy-zaton/index.html', '"about":{', `${offer}"about":{`);
        edit(
          f,
          'zhk/tihiy-zaton/index.html',
          '<main id="main">',
          '<main id="main"><p data-price>от 11,8 млн ₽</p><p data-count>236 квартир в продаже</p>',
        );
      },
      { data },
    );
    expect(r.errors).toEqual([
      '[jsonld-visible] /zhk/tihiy-zaton/: lowPrice 12000000 ≠ первому [data-price] «от 11,8 млн ₽»',
      '[price-sync] /zhk/tihiy-zaton/: lowPrice 12000000 ≠ минимум свободных 11800000',
    ]);
  });
});

describe('seo-assert: сайт', () => {
  it('[robots] [clean-param-sync]: Sitemap и строки Clean-param', () => {
    expect(gate((f) => edit(f, 'robots.txt', /Sitemap: .*\n/, '')).errors).toEqual([
      '[robots] /robots.txt: Sitemap: — ≠ https://localhost/sitemap.xml',
    ]);
    expect(codes(gate((f) => edit(f, 'robots.txt', /Clean-param: utm_source[^\n]*\n/, '')).errors)).toEqual(['clean-param-sync']);
  });
  it('[llms] раздел и ссылка на неопубликованное', () => {
    const r = gate((f) => {
      edit(f, 'llms.txt', '## Покупка\n', '');
      edit(f, 'llms.txt', '/zhk/)', '/kak-kupit/)');
    });
    expect(r.errors).toEqual([
      '[llms] /llms.txt: нет раздела «## Покупка»',
      '[llms] /llms.txt: ссылка на неопубликованное или не i: /kak-kupit/',
    ]);
  });
  it('[favicon] иконка из <link> без файла', () => {
    expect(gate((f) => delete f['favicon.svg']).errors).toEqual([
      '[favicon] /favicon.svg: иконка из <link> нет в dist',
      '[favicon] /favicon.svg: нет в dist (30 §30.16.2)',
    ]);
  });
  it('[route-contract]: страница вне ROUTES, вне published(), файл вне FILES, published() без страницы', () => {
    const r = gate((f) => {
      f['foo/index.html'] = page({ path: '/foo/', title: 'x', h1: 'x' });
      f['kak-kupit/index.html'] = page({ path: '/kak-kupit/', title: 'x', h1: 'x' });
      f['data.json'] = '{}';
      delete f[ZHK];
    });
    const rc = r.errors.filter((e) => e.startsWith('[route-contract]'));
    expect(rc).toEqual([
      '[route-contract] /foo/: страница вне ROUTES',
      '[route-contract] /kak-kupit/: страница вне published()',
      '[route-contract] /data.json: файл вне FILES (routes.ts, D92)',
      '[route-contract] /zhk/: в published(), нет в dist',
    ]);
  });
  it('[redirect-chain] цепочка и цель вне published(); [canonical-target]', () => {
    const lifecycle = {
      v: 1,
      below: [],
      redirects: [
        { from: '/a/', to: '/b/' },
        { from: '/b/', to: '/zhk/' },
      ],
    };
    expect(codes(gate(undefined, { lifecycle }).errors)).toEqual(['redirect-chain']);
    const pubs = goodPubs();
    pubs.set('/zhk/tihiy-zaton/kvartira/k1-1/', {
      path: '/zhk/tihiy-zaton/kvartira/k1-1/',
      t: 'T08',
      ix: 'c',
      canonical: '/zhk/tihiy-zaton/planirovki/2e-44m/',
      label: '',
      ctx: {},
    });
    const r = gate(
      (f) => {
        f['zhk/tihiy-zaton/kvartira/k1-1/index.html'] = page({
          path: '/zhk/tihiy-zaton/kvartira/k1-1/',
          ix: 'c',
          title: 'x',
          h1: 'x',
          canonical: `${SITE}/zhk/tihiy-zaton/planirovki/2e-44m/`,
        });
      },
      { pubs },
    );
    expect(r.errors).toContain('[canonical-target] /zhk/tihiy-zaton/kvartira/k1-1/: цель /zhk/tihiy-zaton/planirovki/2e-44m/ нет в dist');
  });
  it('[sitemap] [lastmod]: нет i-страницы, лишняя, changefreq, lastmod после эпохи', () => {
    const r = gate((f) => {
      edit(
        f,
        'sitemap.xml',
        `<url><loc>${SITE}/zhk/</loc></url>`,
        `<url><loc>${SITE}/zhk/</loc><changefreq>daily</changefreq><lastmod>2027-01-01</lastmod></url><url><loc>${SITE}/404.html</loc></url>`,
      );
      edit(f, 'sitemap.xml', `<url><loc>${SITE}/zhk/tihiy-zaton/</loc></url>`, '');
    });
    expect(codes(r.errors)).toEqual(['lastmod', 'sitemap']);
    expect(r.errors).toContain('[sitemap] /zhk/tihiy-zaton/: i из published() нет в sitemap');
    expect(r.errors).toContain('[lastmod] /zhk/: lastmod 2027-01-01 позже эпохи 2026-11-01');
  });
  it('[sitemap] битый XML', () => {
    expect(gate((f) => edit(f, 'sitemap.xml', '</urlset>', '')).errors).toEqual([
      '[sitemap] /sitemap.xml: XML: строка 3: не закрыт <urlset> (строка 2)',
    ]);
  });
  it('[dup] одинаковый title у двух i', () => {
    const r = gate((f) =>
      edit(f, ZHK, 'Новостройки в Подмосковье: 1 ЖК | Окоём · демо', 'Окоём — новостройки у леса и воды в Подмосковье · демо'),
    );
    expect(r.errors).toContain('[dup] / /zhk/: одинаковый title: «окоем — новостройки у леса и воды в подмосковье · демо»');
  });
  it('[facet-min]: строка ниже порога и посадочная вне landings.json', () => {
    const landings = [
      {
        path: '/zhk/tihiy-zaton/kvartiry/s-patio/',
        t: 'T05' as const,
        zhk: 'tz',
        facet: 's-patio',
        count: 2,
        share: 0.003,
        parentShare: 0.01,
      },
    ];
    const r = gate(undefined, { landings });
    expect(r.errors).toEqual([
      '[facet-min] /zhk/tihiy-zaton/kvartiry/s-patio/: строка landings.json не в published()',
      '[facet-min] /zhk/tihiy-zaton/kvartiry/s-patio/: лотов 2 < 3',
    ]);
  });
  it('pending: ошибки несданного шаблона и чужих файлов — предупреждения', () => {
    const r = gate(
      (f) => {
        edit(f, ZHK, '<h1>', '<h1>Лишний</h1><h1>');
        delete f['robots.txt'];
      },
      { delivered: (t: string | null) => t !== 'T02', ready: { robots: false } },
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toContain('[h1] /zhk/: <h1> на странице: 2 (шаблон T02 не сдан)');
    expect(r.warnings).toContain('[robots] /robots.txt: нет в dist (core ещё не сдала robots)');
  });
});

describe('seo-assert: функции', () => {
  it('parseXml: well-formed и ошибки', () => {
    expect(parseXml('<?xml version="1.0"?><a x="1"><b>t&amp;</b><c/></a>').errors).toEqual([]);
    expect(parseXml('<a><b></a>').errors[0]).toMatch(/<\/a> закрывает <b>/);
    expect(parseXml('<a>R&D</a>').errors[0]).toMatch(/«&» без «;»/);
    expect(parseXml('<a/><b/>').errors[0]).toMatch(/второй корневой/);
    expect(parseXml('<a x=1/>').errors[0]).toMatch(/не разобран атрибут/);
    expect(parseXml('<a x="1" x="2"/>').errors[0]).toMatch(/повтор атрибута/);
    expect(parseXml('<a>&foo;</a>').errors[0]).toMatch(/неизвестная сущность/);
  });
  it('parseHtml + textOf: строчные без пробела, блоки с пробелом, template и hidden — прочь', () => {
    const doc = parseHtml('<div><p>Дом<span>а</span></p><p>с&nbsp;видом</p><template><p>нет</p></template><p hidden>нет</p></div>');
    expect(textOf(doc)).toBe('Дома с видом');
  });
  it('intentOf: T18 по способу, T05 и T16 по фасету, первое слово H1', () => {
    expect(intentOf('T18', { way: 'eskrou' }, '')?.re.source).toBe('эскроу');
    expect(intentOf('T05', { tip: '2-komnatnye' }, '')).toMatchObject({ h1: true });
    expect(intentOf('T16', { facet: 'sdacha-2027' }, '')?.re.test('квартиры со сдачей в 2027 году')).toBe(true);
    expect(intentOf('T11', {}, 'Ход строительства ЖК')?.re.test('ход строительства жк «тихий затон»')).toBe(true);
    expect(intentOf('T22', {}, 'Новость')).toBeNull();
    expect(facetKw('pod-semeynuyu-ipoteku')?.test('квартиры под семейную ипотеку')).toBe(true);
    expect(facetKw('unknown')).toBeNull();
  });
  it('morphIssue, repeatedNgram, graphemes', () => {
    expect(morphIssue('Квартиры в Мытищах, г. о. Мытищи')).toBe('«г. о.»');
    expect(morphIssue('ЖК {Z}')).toBe('фигурная скобка');
    expect(morphIssue('Квартира NaN м²')).toBe('undefined/NaN/null');
    expect(morphIssue('Квартира Penthouse')).toBe('латиница');
    expect(morphIssue('Квартира № 118')).toBeNull();
    expect(morphIssue('Сдача — II кв. 2027, файлы cookie')).toBeNull();
    expect(morphIssue('Сдача — IIкв')).toBe('латиница');
    expect(repeatedNgram('Квартиры в ЖК квартиры в ЖК')).toBe('квартиры в жк');
    expect(repeatedNgram('Корпус 2 2 этаж')).toBeUndefined();
    expect(graphemes('Окоём · демо')).toBe(12);
  });
  it('expectedOg (D62)', () => {
    expect(expectedOg('T08t', { zhk: 'sosnovaya-gryada' })).toBe('zhk-sosnovaya-gryada');
    expect(expectedOg('T22', {})).toBe('razdel-novosti');
    expect(expectedOg('T20', {})).toBe('razdel-kak-kupit');
    expect(expectedOg('T29', {})).toBe('default');
    expect(expectedOg('T16', {})).toBe('razdel-kvartiry');
  });
  it('priceOfText и priceMatches: млн по ceil(min/1e5)/10, рубли точно', () => {
    expect(priceOfText('от 11,8 млн ₽')).toEqual({ mln: 11.8 });
    expect(priceOfText('19 452 300 ₽')).toEqual({ rub: 19452300 });
    expect(priceMatches({ mln: 11.8 }, 11_710_000)).toBe(true);
    expect(priceMatches({ mln: 11.8 }, 11_810_000)).toBe(false);
    expect(priceMatches({ rub: 19452300 }, 19452300)).toBe(true);
  });
  it('parseRobots: группы с несколькими агентами', () => {
    const r = parseRobots(
      'User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nDisallow:\nSitemap: https://x/sitemap.xml\n',
    );
    expect(r.groups).toEqual([
      { agents: ['GPTBot', 'CCBot'], lines: ['Disallow: /'] },
      { agents: ['*'], lines: ['Disallow:'] },
    ]);
    expect(r.sitemaps).toEqual(['https://x/sitemap.xml']);
  });
  it('imageSize: JPEG и PNG по заголовку', () => {
    expect(imageSize(jpeg(1200, 630))).toEqual({ w: 1200, h: 630, type: 'jpeg' });
    expect(imageSize(png(2000, 1400))).toEqual({ w: 2000, h: 1400, type: 'png' });
    expect(imageSize(Buffer.from('GIF89a'))).toBeNull();
  });
  it('headersFor: правила Firebase складываются, regex и glob', () => {
    const conf = {
      headers: [
        { source: '**', headers: [{ key: 'X-A', value: '1' }] },
        { source: '/feeds/*.xml', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
        { regex: '^(?:.*/|.*\\.html)$', headers: [{ key: 'Cache-Control', value: 'no' }] },
      ],
    };
    expect(headersFor(conf, '/feeds/a.xml')).toEqual({ 'x-a': '1', 'x-robots-tag': 'noindex' });
    expect(headersFor(conf, '/zhk/')).toEqual({ 'x-a': '1', 'cache-control': 'no' });
  });
  it('deliveredFn: запись без pending, своя зона, шаблон без записи — после всех', () => {
    const t = [
      { t: 'T01', url: '/', variant: 'main', lcp: 'h1', pending: true, key: 'T01' },
      { t: 'T29e', url: '/404.html', variant: 'e', lcp: 'h1', key: 'T29e' },
    ];
    const d = deliveredFn(t);
    expect([d('T01'), d('T29e'), d('T21p')]).toEqual([false, true, false]);
    expect(deliveredFn(t, ['T01'])('T21p')).toBe(true);
  });
});

describe('seo-assert: контекст репозитория', () => {
  it('loadContext: published(), landings.json, эталоны', async () => {
    const ctx = await loadContext({ dist: 'dist-audit', data: false });
    expect(ctx.pubs?.size).toBeGreaterThan(800);
    expect(ctx.landings.length).toBeGreaterThan(20);
    expect(ctx.zhkSlugs).toHaveLength(5);
    expect(ctx.delivered('T29e')).toBe(true);
  });
});

describe('seo-assert: CLI', () => {
  it('cliArgs: --k v, --k=v, флаги', () => {
    expect(cliArgs(['--dist', 'd', '--mode=closed', '--quiet', '--only', 'h1,og'])).toEqual({
      _: [],
      dist: 'd',
      mode: 'closed',
      quiet: true,
      only: 'h1,og',
    });
  });
  it('finish: ✗ — ошибки для verify, △ — предупреждения, код 1 при ошибках', () => {
    const out: string[] = [];
    const log = console.log;
    console.log = (s: string) => out.push(s);
    try {
      expect(finish('g', { errors: ['[h1] /: x'], warnings: ['[og] /: y'] }, {}, '1 страница')).toBe(1);
      expect(finish('g', { errors: [], warnings: [] }, { quiet: true })).toBe(0);
    } finally {
      console.log = log;
    }
    expect(out).toEqual(['△ [og] /: y', '✗ [h1] /: x', 'g: 1 страница · ошибок 1, предупреждений 1', '✓ g: ошибок 0, предупреждений 0']);
  });
});
