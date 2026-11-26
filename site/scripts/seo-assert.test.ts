// seo-assert: образцовый мини-сайт чист; каждая поломка даёт свой код правила (50 §50.14, SPEC §6.4).
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { DESC, LOT, PLAN, goodFiles, goodPubs, jpeg, lotFiles, png, page, SITE, writeSite } from '../seo/fixtures/mini-site.mjs';
import { loadZones } from './zone-guard.mjs';
import { contentHits } from './lint-content.mjs';
import { cleanParam } from '../src/lib/query.ts';
import {
  AI_BOTS,
  CODES,
  asOfWords,
  Report,
  STUDIO_ROOMS,
  loadData,
  checkRobots,
  schemaIssues,
  INN_RE,
  adHits,
  areaOf,
  onlyGuard,
  pageFiles,
  pageOwnerFn,
  siteDemo,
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
  lastmodRule,
  loadContext,
  morphIssue,
  parseHtml,
  parsePage,
  parseRobots,
  parseXml,
  priceMatches,
  priceOfText,
  countFrom,
  countFromMissed,
  countOf,
  lotFactIssues,
  pairOf,
  priceDates,
  ppmOfText,
  stubOfHtml,
  zoneOfEnv,
  loadStubs,
  foldHomoglyphs,
  STUB_ROOTS,
  normalize,
  repeatedNgram,
  run,
  textOf,
  find as findNode,
} from './seo-assert.mjs';

const SITE_DIR_TEST = fileURLToPath(new URL('..', import.meta.url));
/** Узел по id */
const findIn = (doc: unknown, id: string) => findNode(doc, (n: { attrs: Record<string, string> }) => n.attrs.id === id);
/** [d37] на строке — правая граница RB общей библиотеки (lint-content берёт B/E отсюда) */
const D37_HIT = (s: string) => contentHits(s, { full: true }).some((h: { rule: string }) => h.rule === 'd37');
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
  it('[mode] номер ИНН в тексте — только в #rekvizity; слово в подписи поля и в тексте — можно (D32)', () => {
    expect(gate((f) => edit(f, ZHK, '</main>', '<p>ИНН 0000000000</p></main>')).errors).toEqual([
      '[mode] /zhk/: номер ИНН в тексте вне #rekvizity и юр. документов (D32): «ИНН 0000000000»',
    ]);
    expect(gate((f) => edit(f, ZHK, '</main>', '<section id="rekvizity"><p>ИНН 0000000000</p></section></main>')).errors).toEqual([]);
    expect(
      gate((f) =>
        edit(
          f,
          ZHK,
          '</main>',
          '<p>ИНН, ОГРН и номера документов — нули и образцы.</p><form><label>ИНН агентства <input name="inn"></label><p>ИНН — 10 или 12 цифр</p></form></main>',
        ),
      ).errors,
    ).toEqual([]);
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
      gate((f) => edit(f, ZHK, /Новостройки в Подмосковье: 1 ЖК \| Окоём · демо/, 'Новостройки: 6 % | Окоём · демо')).errors,
    ).toContain(
      '[ad-meta] /zhk/: title: «%», ₽/мес, ставка, взнос или срок в мете (50 §50.8 п. 3) /\\d\\s?%/ — «Новостройки: 6 % | Окоём · демо»',
    );
  });
  it('[ad-meta]: % в title, og и H1 — ошибка; в JSON-LD и description — AD_RE с белым списком 70 §70.8', () => {
    expect(
      gate((f) => edit(f, ZHK, 'Новостройки в Подмосковье — сданные и строящиеся</span>', 'Новостройки со скидкой 5 %</span>')).errors,
    ).toEqual([
      '[ad-meta] /zhk/: H1: «%», ₽/мес, ставка, взнос или срок в мете (50 §50.8 п. 3) /\\d\\s?%/ — «Жилые комплексы «Окоёма» Новостройки со скидкой 5 %»',
      expect.stringMatching(/^\[jsonld-visible\] \/zhk\/: name/),
    ]);
    const faq =
      '{"@type":"Question","name":"Вычет?","acceptedAnswer":{"@type":"Answer","text":"НДФЛ к возврату — 13–22 %, неустойка — 1/300 ключевой ставки; при отклонении больше 5 % — расторгнуть."}}';
    expect(gate((f) => edit(f, 'zhk/tihiy-zaton/index.html', '"mainEntity":[', `"mainEntity":[${faq},`)).errors).toEqual([]);
    const ad = '{"@type":"Question","name":"Ставка?","acceptedAnswer":{"@type":"Answer","text":"Ставка от 6 % годовых."}}';
    expect(gate((f) => edit(f, 'zhk/tihiy-zaton/index.html', '"mainEntity":[', `"mainEntity":[${ad},`)).errors).toEqual([
      '[ad-meta] /zhk/tihiy-zaton/: JSON-LD text: «от 6 %» — AD_RE в мете (70 §70.8, 50 §50.14) — «Ставка от 6 % годовых.»',
    ]);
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

describe('seo-assert: лот и планировка (T07, T08 — 50 §50.9)', () => {
  const data = (rooms: { lot?: number | null; plan?: number }) =>
    ({
      zhks: [],
      statsFor: () => null,
      zhk: () => null,
      roomsOf: (p: { ctx?: Record<string, string> }) => (p?.ctx?.lot ? rooms.lot : p?.ctx?.plan ? rooms.plan : undefined),
    }) as never;
  const lots = (mut?: (f: Files) => void, o: Opts = {}) => {
    const files = lotFiles();
    mut?.(files);
    const dist = writeSite(files);
    dirs.push(dist);
    return run(baseContext({ dist, pubs: goodPubs({ lots: true }), zhkSlugs: ['tihiy-zaton'], data: data({ lot: 1, plan: 3 }), ...o }));
  };
  const PF = 'zhk/tihiy-zaton/planirovki/3e-72m/index.html';
  const LF = 'zhk/tihiy-zaton/kvartira/k4-101/index.html';
  it('чисты: у лота нет узла страницы, «от X до Y» — нижняя граница, студия — numberOfRooms 1', () => {
    const r = lots();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
  it('[jsonld-visible] lowPrice ≠ нижней границе диапазона', () => {
    expect(lots((f) => edit(f, PF, 'от 11,8 до 12,2 млн ₽', 'от 12,2 до 12,9 млн ₽')).errors).toEqual([
      `[jsonld-visible] ${PLAN}: lowPrice 11767460 ≠ первому [data-price] «от 12,2 до 12,9 млн ₽»`,
    ]);
  });
  it('[price-sync] numberOfRooms ≠ roomsLegal; студия — 1 (STUDIO_ROOMS)', () => {
    expect(lots((f) => edit(f, LF, '"numberOfRooms":1', '"numberOfRooms":0')).errors).toEqual([
      `[price-sync] ${LOT}: numberOfRooms 0 ≠ roomsLegal 1 (D21)`,
    ]);
    expect(lots((f) => edit(f, PF, '"numberOfRooms":3', '"numberOfRooms":4')).errors).toEqual([
      `[price-sync] ${PLAN}: numberOfRooms 4 ≠ roomsLegal 3 (D21)`,
    ]);
  });
  it('[schema-req] T07: узел страницы обязателен, FloorPlan — MTK и PNG; T08 — поля Apartment', () => {
    expect(lots((f) => edit(f, PF, /\{"@type":"RealEstateListing"[\s\S]*?"seller":\{[^}]*\}\}\},/, '')).errors).toContain(
      `[schema-req] ${PLAN}: нет узла страницы (WebPage)`,
    );
    expect(lots((f) => edit(f, PF, '"unitCode":"MTK"', '"unitCode":"M2"')).errors).toEqual([
      `[schema-req] ${PLAN}: FloorPlan.floorSize.unitCode ≠ MTK`,
    ]);
    expect(lots((f) => edit(f, PF, '/plans/tz-3e-72m.png', '/plans/tz-3e-72m.svg')).errors).toEqual([
      `[schema-req] ${PLAN}: FloorPlan.layoutImage не /plans/…png`,
    ]);
    expect(lots((f) => edit(f, LF, '"floorLevel":1,', '')).errors).toEqual([`[schema-req] ${LOT}: Apartment без floorLevel`]);
  });
  it('[schema-ban] offers на лоте', () => {
    expect(lots((f) => edit(f, LF, '"floorLevel":1,', '"floorLevel":1,"offers":{"@type":"Offer","price":1},')).errors).toEqual([
      `[schema-ban] ${LOT}: offers на лоте`,
    ]);
  });
});

describe('seo-assert: подправила сайта (мутанты ревью r1)', () => {
  it('[canonical] с «?» и не абсолютный; [og] og:url ≠ своему', () => {
    expect(gate((f) => edit(f, ZHK, `href="${SITE}/zhk/"`, `href="${SITE}/zhk/?a=1"`)).errors).toContain(
      `[canonical] /zhk/: не абсолютный https на ${SITE} со слэшем без query: ${SITE}/zhk/?a=1`,
    );
    expect(gate((f) => edit(f, ZHK, `og:url" content="${SITE}/zhk/"`, `og:url" content="${SITE}/"`)).errors).toEqual([
      `[og] /zhk/: og:url ${SITE}/ ≠ ${SITE}/zhk/`,
    ]);
  });
  it('[mode] общий robots noindex — одно подправило', () => {
    expect(
      gate((f) => edit(f, ZHK, '<meta name="robots" content="max-image-preview:large">', '<meta name="robots" content="noindex">')).errors,
    ).toEqual(['[mode] /zhk/: общий <meta name="robots"> «noindex» (только bot-meta, 50 §50.6)']);
  });
  it('[sitemap]: changefreq, повтор, noindex-страница; [imgloc] > 10', () => {
    expect(
      gate((f) =>
        edit(f, 'sitemap.xml', `<url><loc>${SITE}/zhk/</loc></url>`, `<url><loc>${SITE}/zhk/</loc><changefreq>daily</changefreq></url>`),
      ).errors,
    ).toEqual(['[sitemap] /zhk/: changefreq/priority запрещены']);
    expect(
      gate((f) =>
        edit(
          f,
          'sitemap.xml',
          `<url><loc>${SITE}/zhk/</loc></url>`,
          `<url><loc>${SITE}/zhk/</loc></url><url><loc>${SITE}/zhk/</loc></url>`,
        ),
      ).errors,
    ).toEqual(['[sitemap] /zhk/: повтор в sitemap']);
    const nb = gate((f) =>
      edit(
        f,
        ZHK,
        '<meta name="robots" content="max-image-preview:large">',
        '<meta name="robots" content="max-image-preview:large"><meta name="yandex" content="noindex, follow">',
      ),
    );
    expect(nb.errors).toContain('[sitemap] /zhk/: страница с noindex');
    const imgs = Array.from({ length: 11 }, () => `<image:image><image:loc>${SITE}/_astro/tz-EXT.jpg</image:loc></image:image>`).join('');
    expect(
      gate((f) =>
        edit(f, 'sitemap.xml', `<url><loc>${SITE}/zhk/tihiy-zaton/</loc></url>`, `<url><loc>${SITE}/zhk/tihiy-zaton/</loc>${imgs}</url>`),
      ).errors,
    ).toContain('[imgloc] /zhk/tihiy-zaton/: <image:image> 11 > 10');
  });
  it('[llms] > 8 КБ — байты UTF-8 (D140)', () => {
    expect(gate((f) => edit(f, 'llms.txt', '## Компания\n', `## Компания\n${'ж'.repeat(2100)}\n`)).errors).toEqual([]);
    expect(gate((f) => edit(f, 'llms.txt', '## Компания\n', `## Компания\n${'ж'.repeat(4200)}\n`)).errors).toEqual([
      expect.stringMatching(/^\[llms\] \/llms\.txt: 8\.\d КБ > 8$/),
    ]);
  });
  it('[redirect-chain] цепочка — своим сообщением', () => {
    const lifecycle = {
      v: 1,
      below: [],
      redirects: [
        { from: '/a/', to: '/b/' },
        { from: '/b/', to: '/zhk/' },
      ],
    };
    expect(gate(undefined, { lifecycle }).errors).toEqual([
      '[redirect-chain] /a/: цепочка: /b/ сам перенаправлен',
      '[redirect-chain] /a/: цель /b/ не опубликована',
    ]);
  });
  it('[schema-req] крошки: последняя с item, без BreadcrumbList', () => {
    expect(
      gate((f) =>
        edit(
          f,
          ZHK,
          '{"@type":"ListItem","position":2,"name":"Жилые комплексы"}',
          '{"@type":"ListItem","position":2,"name":"Жилые комплексы","item":"https://localhost/zhk/"}',
        ),
      ).errors,
    ).toEqual(['[schema-req] /zhk/: последняя крошка с item']);
  });
  it('[xml] запрещённые в XML 1.0 символы — ошибка разбора', () => {
    expect(parseXml('<a>x\u000by</a>').errors).toEqual(['строка 1: запрещённый в XML 1.0 символ U+000B']);
    expect(parseXml('<a>&#11;</a>').errors).toEqual(['строка 1: ссылка &#11; на запрещённый в XML 1.0 символ']);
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
    expect(priceOfText('от 11,8 до 12,2 млн ₽')).toEqual({ mln: 11.8 });
    expect(priceOfText('11,8–12,2 млн ₽')).toEqual({ mln: 11.8 });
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
    expect([d('T01'), d('T29e'), d('T21p'), d(null)]).toEqual([false, true, false, true]);
    const zones = { complex: { templates: ['T01'] } };
    expect(deliveredFn(t, { zone: 'complex', zones })('T21p')).toBe(true);
    expect(deliveredFn(t, { zone: 'complex', zones })('T01', '/')).toBe(true);
  });
  it('deliveredFn: T27 делят две зоны — сдана своя страница, чужая — нет (pending по странице, D112)', () => {
    const t = [
      { t: 'T27', url: '/kontakty/', variant: 'kontakty', lcp: 'h1', pending: true, key: 'T27:kontakty' },
      { t: 'T27', url: '/faq/', variant: 'faq', lcp: 'h1', pending: true, key: 'T27:faq' },
      { t: 'T27', url: '/karta-sayta/', variant: 'karta-sayta', lcp: 'h1', pending: true, key: 'T27:karta-sayta' },
    ];
    const zones = loadZones();
    const o = { zones, ownerOf: pageOwnerFn(zones) };
    const convert = deliveredFn(t, { ...o, zone: 'convert' });
    expect([convert('T27', '/kontakty/'), convert('T27', '/faq/'), convert('T27', '/karta-sayta/')]).toEqual([true, false, false]);
    // страница без записи — по зоне-владельцу: /partneram/ — convert, /o-kompanii/ — content
    expect([convert('T27', '/partneram/'), convert('T27', '/o-kompanii/')]).toEqual([true, false]);
    const core = deliveredFn(t, { ...o, zone: 'core' });
    expect([core('T27', '/karta-sayta/'), core('T27', '/kontakty/'), core('T27', '/faq/')]).toEqual([true, false, false]);
    expect(core('T27'), 'без пути — сданы все записи шаблона').toBe(false);
    // чужая зона сдала свою запись — её страницы без записи сданы, прочих зон — нет
    const done = deliveredFn([{ ...t[0], pending: false }, t[1], t[2]], { ...o, zone: 'core' });
    expect([done('T27', '/kontakty/'), done('T27', '/partneram/'), done('T27', '/o-kompanii/')]).toEqual([true, true, false]);
  });
  it('pageFiles и pageOwnerFn: файл страницы по маршруту, владелец — по глобам src/pages/** zones.json', () => {
    expect(pageFiles('/faq/')).toEqual(['src/pages/faq.astro', 'src/pages/faq/index.astro']);
    expect(pageFiles('/zhk/tihiy-zaton/kvartira/k4-22/')).toEqual([
      'src/pages/zhk/[zhk]/kvartira/[korpus].astro',
      'src/pages/zhk/[zhk]/kvartira/[korpus]/index.astro',
    ]);
    expect(pageFiles('/pravovaya-informaciya/politika/')[0]).toBe('src/pages/pravovaya-informaciya/politika.astro');
    expect(pageFiles('/')).toEqual(['src/pages/index.astro']);
    expect(pageFiles('/404.html')).toEqual(['src/pages/404.astro']);
    const own = pageOwnerFn(loadZones());
    expect(['/', '/faq/', '/kontakty/', '/karta-sayta/', '/dokumenty/', '/izbrannoe/', '/spasibo/', '/zhk/tihiy-zaton/kvartira/k4-22/', '/kvartiry/2-komnatnye/', '/kak-kupit/ipoteka/', '/404.html'].map(own)).toEqual([
      'complex', 'content', 'convert', 'core', 'complex', 'catalog', 'convert', 'lot', 'catalog', 'buy', 'core',
    ]); // prettier-ignore
  });
  it('areaOf: каркас по разметке core — header и footer статьи, бар — не каркас', () => {
    const p = parsePage(
      '<body><header class="site-header"><a id="h" href="/">x</a></header><nav class="crumbs"><a id="n" href="/">x</a></nav><main><article><header><a id="ah" href="/">x</a></header><footer><a id="af" href="/">x</a></footer></article></main><nav class="mobile-bar"><a id="b" href="/">x</a></nav><footer class="ftr"><a id="f" href="/">x</a></footer><template id="tpl-menu"><a id="m" href="/">x</a></template></body>',
      '/',
    );
    expect(p.anchors.map((a) => `${a.node.attrs.id}:${a.area}`)).toEqual([
      'h:header',
      'n:nav',
      'ah:main',
      'af:main',
      'b:bar',
      'f:footer',
      'm:menu',
    ]);
    expect(areaOf(p.anchors[0].node)).toBe('header');
  });
  it('siteDemo: --demo, SITE_DEMO, константа каркаса', () => {
    expect([siteDemo('false'), siteDemo('true'), siteDemo(true), siteDemo('0')]).toEqual([false, true, true, false]);
    const env = process.env.SITE_DEMO;
    process.env.SITE_DEMO = 'false';
    try {
      expect(siteDemo(undefined)).toBe(false);
    } finally {
      if (env === undefined) delete process.env.SITE_DEMO;
      else process.env.SITE_DEMO = env;
    }
    expect(siteDemo(undefined, '/nonexistent')).toBe(true);
  });
  it('onlyGuard: неизвестный код --only — exit 2; известный — молча', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      onlyGuard('g', ['h1'], CODES);
      expect(exit).not.toHaveBeenCalled();
      onlyGuard('g', ['legal-zkh'], CODES);
      expect(exit).toHaveBeenCalledWith(2);
      expect(log.mock.calls[0]?.[0]).toMatch(/^✗ \[g\] --only: неизвестные коды legal-zkh/);
    } finally {
      exit.mockRestore();
      log.mockRestore();
    }
  });
  it('INN_RE: номер ИНН/ОГРН — да; слово в подписи и правиле — нет', () => {
    expect(INN_RE.exec('ИНН 0000000000')?.[2]).toBe('0000000000');
    expect(INN_RE.exec('ОГРН: 1 027 700 000 000')?.[1]).toBe('ОГРН');
    expect(INN_RE.test('ИНН агентства')).toBe(false);
    expect(INN_RE.test('ИНН — 10 или 12 цифр')).toBe(false);
    expect(INN_RE.test('ИНН, ОГРН и номера документов — нули и образцы')).toBe(false);
  });
});

describe('seo-assert: контекст репозитория', () => {
  it('loadData.roomsOf: numberOfRooms лота — roomsLegal, у студии — STUDIO_ROOMS', async () => {
    const data = await loadData();
    const { cat, idx } = data as unknown as {
      cat: { lots: { id: string; kind: string; studio?: boolean; roomsLegal: number | null }[] };
      idx: unknown;
    };
    const studio = cat.lots.find((l) => l.kind === 'apartment' && l.studio);
    const two = cat.lots.find((l) => l.kind === 'apartment' && !l.studio && l.roomsLegal === 2);
    expect(idx).toBeTruthy();
    expect(data.roomsOf({ ctx: { lot: studio!.id } })).toBe(STUDIO_ROOMS);
    expect(STUDIO_ROOMS).toBe(1);
    expect(data.roomsOf({ ctx: { lot: two!.id } })).toBe(2);
    expect(data.roomsOf({ ctx: {} })).toBeUndefined();
  });
  it('deliveredFn: своя страница без записи шаблона — сдана, даже если у зоны нет записей этого шаблона', () => {
    const zones = loadZones();
    const t = [{ t: 'T27', url: '/kontakty/', variant: 'kontakty', lcp: 'h1', pending: true, key: 'T27:kontakty' }];
    const d = deliveredFn(t, { zone: 'lot', zones, ownerOf: pageOwnerFn(zones) });
    expect([d('T08', '/zhk/tihiy-zaton/kvartira/k4-22/'), d('T03', '/zhk/tihiy-zaton/')]).toEqual([true, false]);
  });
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

// Мутационный прогон (seo/fixtures/mutate.mjs): каждое подправило — свой случай и точный текст сообщения.
describe('seo-assert: подправила схем (schemaIssues)', () => {
  const doc = (path: string, ld: object[], h1 = 'Заголовок') =>
    parsePage(
      `<html><head><script type="application/ld+json">${JSON.stringify({ '@graph': ld })}</script></head><body><main><h1>${h1}</h1></main></body></html>`,
      path,
    );
  const sch = (path: string, ld: object[], o: Opts = {}) => schemaIssues(doc(path, ld), baseContext({ ...o }));
  const U = (path: string) => `${SITE}${path}`;
  const page = (path: string, type = 'WebPage', extra = {}) => ({ '@type': type, '@id': `${U(path)}#webpage`, name: 'x', url: U(path), breadcrumb: { '@id': `${U(path)}#breadcrumbs` }, ...extra }); // prettier-ignore
  const bc = (path: string, items = [{ '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'x' }]) => ({ '@type': 'BreadcrumbList', '@id': `${U(path)}#breadcrumbs`, itemListElement: items }); // prettier-ignore
  const ok = (path: string, type?: string, extra = {}) => [page(path, type, extra), bc(path)];
  it.each([
    ['нет BreadcrumbList', '/kak-kupit/', [page('/kak-kupit/')], ['нет BreadcrumbList']],
    ['BreadcrumbList пуст', '/kak-kupit/', [page('/kak-kupit/'), bc('/kak-kupit/', [])], ['BreadcrumbList пуст']],
    [
      'крошка без item',
      '/kak-kupit/',
      [
        page('/kak-kupit/'),
        bc('/kak-kupit/', [
          { '@type': 'ListItem', position: 1, name: 'Главная' },
          { '@type': 'ListItem', position: 2, name: 'x' },
        ]),
      ],
      ['крошка 1 без item'],
    ],
    [
      'тип страницы',
      '/zhk/',
      ok('/zhk/', 'WebPage').concat([{ '@type': 'ItemList', '@id': `${U('/zhk/')}#list`, itemListElement: [] }]),
      ['узел страницы WebPage ≠ CollectionPage'],
    ],
    [
      'url страницы',
      '/kak-kupit/',
      [page('/kak-kupit/', 'WebPage', { url: `${SITE}/` }), bc('/kak-kupit/')],
      [`url страницы ${SITE}/ ≠ ${SITE}/kak-kupit/`],
    ],
    [
      'ItemList без #list',
      '/zhk/',
      [...ok('/zhk/', 'CollectionPage'), { '@type': 'ItemList', '@id': `${U('/zhk/')}#x`, itemListElement: [] }],
      ['ItemList без @id …#list'],
    ],
    [
      'ItemList > 3 КБ',
      '/zhk/',
      [
        ...ok('/zhk/', 'CollectionPage'),
        {
          '@type': 'ItemList',
          '@id': `${U('/zhk/')}#list`,
          itemListElement: Array.from({ length: 40 }, (_, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE}/zhk/x-${i}/`,
            name: `ЖК номер ${i}`,
          })),
        },
      ],
      [expect.stringMatching(/^ItemList \d\.\d КБ > 3$/)],
    ],
    [
      'ItemList на выдаче',
      '/zhk/tihiy-zaton/kvartiry/',
      [...ok('/zhk/tihiy-zaton/kvartiry/', 'CollectionPage'), { '@type': 'ItemList', '@id': 'x' }],
      ['ItemList на выдаче (на странице — лоты)'],
    ],
    [
      'T07 без FloorPlan',
      '/zhk/tihiy-zaton/planirovki/3e-72m/',
      ok('/zhk/tihiy-zaton/planirovki/3e-72m/'),
      [`нет FloorPlan ${U('/zhk/tihiy-zaton/planirovki/3e-72m/')}#plan`],
    ],
    [
      'T08t без участка',
      '/zhk/sosnovaya-gryada/taunhaus/t2-1/',
      [
        {
          '@type': 'SingleFamilyResidence',
          '@id': `${U('/zhk/sosnovaya-gryada/taunhaus/t2-1/')}#lot`,
          floorLevel: 1,
          floorSize: 1,
          numberOfRooms: 4,
          numberOfBedrooms: 3,
          accommodationFloorPlan: 1,
          containedInPlace: 1,
        },
        bc('/zhk/sosnovaya-gryada/taunhaus/t2-1/'),
      ],
      ['SingleFamilyResidence без additionalProperty «Участок, сот.»'],
    ],
    [
      'T08 без Apartment',
      '/zhk/tihiy-zaton/kvartira/k4-22/',
      [bc('/zhk/tihiy-zaton/kvartira/k4-22/')],
      [`нет Apartment ${U('/zhk/tihiy-zaton/kvartira/k4-22/')}#lot`],
    ],
    [
      'статья: 3 JPEG',
      '/novosti/x/',
      [
        ...ok('/novosti/x/'),
        {
          '@type': 'NewsArticle',
          '@id': 'a',
          headline: 'x',
          datePublished: '2026-10-01',
          dateModified: '2026-10-01',
          author: { '@id': `${SITE}/#org` },
          publisher: { '@id': `${SITE}/#org` },
          image: ['a.jpg'],
        },
      ],
      ['NewsArticle.image: нужно 3 JPEG (обложка, ~4x3, ~1x1)'],
    ],
    [
      'статья: автор не #org',
      '/novosti/x/',
      [
        ...ok('/novosti/x/'),
        {
          '@type': 'NewsArticle',
          '@id': 'a',
          headline: 'x',
          datePublished: '2026-10-01',
          dateModified: '2026-10-01',
          author: { '@id': 'p' },
          publisher: { '@id': `${SITE}/#org` },
          image: ['a.jpg', 'b.jpg', 'c.jpg'],
        },
      ],
      ['NewsArticle.author ≠ #org'],
    ],
    [
      'контакты без офиса',
      '/kontakty/',
      ok('/kontakty/', 'ContactPage'),
      [`нет полного Organization ${SITE}/#org (T27)`, 'нет WebSite', 'нет RealEstateAgent#office'],
    ],
    ['FAQ без вопросов', '/faq/', [...ok('/faq/'), { '@type': 'FAQPage', '@id': 'f', mainEntity: [] }], ['FAQPage без вопросов']],
  ] as const)('%s', (_, path, ld, want) => expect(sch(path, ld as object[])).toEqual([...want]));
  it('T03 sale: ApartmentComplex 1–3 JPEG, СЗ, AggregateOffer и seller #sz (D81)', () => {
    const P = '/zhk/tihiy-zaton/';
    const data = { zhk: () => ({ saleState: 'sale' }) } as never;
    const zhk = { '@type': 'ApartmentComplex', '@id': `${U(P)}#zhk`, name: 'x', url: U(P), address: 'a', numberOfAccommodationUnits: 1, numberOfAvailableAccommodationUnits: 1, image: ['a.jpg'] }; // prettier-ignore
    const sz = { '@type': 'Organization', '@id': `${SITE}/#sz-tihiy-zaton`, parentOrganization: { '@id': `${SITE}/#org` } };
    const ao = { '@type': 'AggregateOffer', priceCurrency: 'RUB', lowPrice: 1, highPrice: 2, offerCount: 1, businessFunction: 'Sell', seller: { '@id': `${SITE}/#sz-tihiy-zaton` } }; // prettier-ignore
    const faq = {
      '@type': 'FAQPage',
      '@id': 'f',
      mainEntity: Array.from({ length: 6 }, (_, i) => ({ '@type': 'Question', name: `q${i}` })),
    };
    const base = [
      page(P, 'RealEstateListing', { datePosted: '2026-01-01', about: { '@id': `${U(P)}#zhk` }, offers: ao }),
      bc(P),
      zhk,
      sz,
      faq,
    ];
    expect(sch(P, base, { data })).toEqual([]);
    expect(
      sch(
        P,
        base.filter((n) => n !== zhk),
        { data },
      ),
    ).toEqual([`нет ApartmentComplex ${U(P)}#zhk`]);
    expect(
      sch(
        P,
        base.map((n) => (n === zhk ? { ...zhk, image: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'] } : n)),
        { data },
      ),
    ).toEqual(['ApartmentComplex.image: 4 (1–3)']);
    expect(
      sch(
        P,
        base.filter((n) => n !== sz),
        { data },
      ),
    ).toEqual([`нет Organization ${SITE}/#sz-tihiy-zaton`]);
    expect(
      sch(
        P,
        base.map((n) => (n === base[0] ? { ...base[0], offers: undefined } : n)),
        { data },
      ),
    ).toEqual(['нет AggregateOffer']);
    expect(
      sch(
        P,
        base.map((n) => (n === base[0] ? { ...base[0], offers: { ...ao, seller: { '@id': `${SITE}/#org` } } } : n)),
        { data },
      ),
    ).toEqual(['AggregateOffer.seller ≠ #sz-{slug} (D81)']);
  });
  it('Organization на T01: alternateName, logo, описание демо', () => {
    const org = (o: object) => [{ '@type': 'WebSite', '@id': `${SITE}/#website` }, { ...ORG_FULL, ...o }, page('/', 'WebPage')];
    expect(sch('/', org({}))).toEqual([]);
    expect(sch('/', org({ alternateName: ['Окоем'] }))).toEqual(['Organization.alternateName ≠ ["Окоем","Okoem"]']);
    expect(sch('/', org({ logo: `${SITE}/logo.png` }))).toEqual([`Organization.logo ${SITE}/logo.png ≠ /icon-512.png`]);
    expect(sch('/', org({ description: 'Застройщик' }))).toEqual([
      'Organization.description в демо ≠ «Вымышленная компания, демонстрационный сайт»',
    ]);
  });
});

const ORG_FULL = {
  '@type': 'Organization',
  '@id': `${SITE}/#org`,
  name: 'Окоём',
  alternateName: ['Окоем', 'Okoem'],
  legalName: 'ООО',
  url: `${SITE}/`,
  logo: `${SITE}/icon-512.png`,
  foundingDate: '2009',
  address: 'a',
  telephone: 't',
  email: 'e',
  description: 'Вымышленная компания, демонстрационный сайт',
};

describe('seo-assert: подправила страницы', () => {
  const ZT = 'zhk/tihiy-zaton/index.html';
  it.each([
    ['пустой H1', (f: Files) => edit(f, '404.html', '<h1>Страница не найдена</h1>', '<h1></h1>'), '[h1] /404.html: пустой <h1>'],
    ['нет title', (f: Files) => edit(f, ZHK, /<title>[^<]*<\/title>/, ''), '[len] /zhk/: нет <title>'],
    ['нет description', (f: Files) => edit(f, ZHK, /<meta name="description"[^>]*>/, ''), '[desc-all] /zhk/: нет description'],
    [
      'og:description ≠ description',
      (f: Files) => edit(f, ZHK, /<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="Другое">'),
      '[desc-all] /zhk/: og:description ≠ description',
    ],
    [
      'H1 без ключа интента',
      (f: Files) =>
        edit(
          f,
          ZHK,
          '<span class="rest">Новостройки в Подмосковье — сданные и строящиеся</span>',
          '<span class="rest">Дома в Подмосковье</span>',
        ),
      '[intent-kw] /zhk/: H1 без ключа /новостройк/: «Жилые комплексы «Окоёма» Дома в Подмосковье»',
    ],
    [
      '\\u00a0 в JSON-LD',
      (f: Files) => edit(f, ZHK, '"name":"Жилые комплексы', '"name":"Жилые\\u00a0комплексы'),
      '[nbsp] /zhk/: U+00A0/U+2011 в JSON-LD (tpMeta)',
    ],
    ['нет og:image', (f: Files) => edit(f, ZHK, /<meta property="og:image" content="[^"]*">/, ''), '[og] /zhk/: нет og:image'],
    [
      'og:image не /og/',
      (f: Files) => edit(f, ZHK, `${SITE}/og/default.jpg`, `${SITE}/img/x.jpg`),
      `[og] /zhk/: og:image не /og/*.jpg на ${SITE}: ${SITE}/img/x.jpg`,
    ],
    [
      'og:image размеры',
      (f: Files) => edit(f, ZHK, 'og:image:width" content="1200"', 'og:image:width" content="800"'),
      '[og] /zhk/: og:image:width/height ≠ 1200×630',
    ],
    ['нет og:image:alt', (f: Files) => edit(f, ZHK, /<meta property="og:image:alt"[^>]*>/, ''), '[og] /zhk/: нет og:image:alt'],
    [
      'robots у i',
      (f: Files) => edit(f, ZHK, '<meta name="robots" content="max-image-preview:large">', ''),
      '[mode] /zhk/: <meta name="robots"> «—» ≠ «max-image-preview:large»',
    ],
    [
      'headline ≠ H1',
      (f: Files) => edit(f, ZT, '"name":"ЖК «Тихий затон»","url"', '"name":"ЖК «Тихий затон»","headline":"Другое","@type":"Article","url"'),
      '[jsonld-visible] /zhk/tihiy-zaton/: headline «Другое» ≠ H1 «ЖК «Тихий затон»»',
    ],
  ] as const)('%s', (_, mut, msg) => expect(gate(mut).errors).toContain(msg));
  it('без site.demo — «Демо-проект» в description — ошибка; в closed « · демо» — ошибка; verification в closed', () => {
    expect(gate(undefined, { demo: false }).errors).toContain('[desc-all] /zhk/: «Демо-проект» в description без site.demo');
    const closed = gate(
      (f) => edit(f, ZHK, '<meta charset="utf-8">', '<meta charset="utf-8"><meta name="yandex-verification" content="x">'),
      { mode: 'closed' },
    );
    expect(closed.errors).toContain('[mode] /zhk/: « · демо» в title вне open: «Новостройки в Подмосковье: 1 ЖК | Окоём · демо»');
    expect(closed.errors).toContain('[mode] /zhk/: verification в closed');
    expect(closed.errors).toContain('[mode] /llms.txt: в closed не публикуется');
    expect(closed.errors).toContain('[mode] /sitemap.xml: в closed не публикуется');
  });
  it('цифры в мете T19; offers у presale; datePublished ≠ <time>', () => {
    const t19 = (f: Files) =>
      (f['akcii/index.html'] = page({
        path: '/akcii/',
        title: 'Акции 2026 | Окоём · демо',
        description: DESC.zhk,
        h1: 'Акции и специальные условия',
      }));
    const pubs = goodPubs().set('/akcii/', { path: '/akcii/', t: 'T19', ix: 'i', canonical: '/akcii/', label: '', ctx: {} });
    expect(gate(t19, { pubs }).errors).toContain('[ad-meta] /akcii/: title: цифры в мете акций (§6.5) — «Акции 2026 | Окоём · демо»');
    const presale = gate(
      (f) => edit(f, 'zhk/tihiy-zaton/index.html', '"about":{', '"offers":{"@type":"AggregateOffer","lowPrice":1},"about":{'),
      {
        data: { zhks: [], statsFor: () => null, zhk: () => ({ saleState: 'presale' }), roomsOf: () => undefined } as never,
      },
    );
    expect(presale.errors).toContain('[schema-ban] /zhk/tihiy-zaton/: offers у presale');
    const art = gate((f) =>
      edit(
        f,
        'zhk/tihiy-zaton/index.html',
        '"name":"ЖК «Тихий затон»","url"',
        '"name":"ЖК «Тихий затон»","datePublished":"2026-10-01","@type":"Article","url"',
      ),
    );
    expect(art.errors).toContain('[jsonld-visible] /zhk/tihiy-zaton/: datePublished 2026-10-01 ≠ <time datetime> —');
  });
  it('AggregateOffer ↔ видимое и данные: нет [data-price], offerCount ≠ [data-count], «от X» и счётчик ≠ данным', () => {
    const offer =
      '"offers":{"@type":"AggregateOffer","priceCurrency":"RUB","lowPrice":11800000,"highPrice":40000000,"offerCount":236,"businessFunction":"Sell","seller":{"@id":"https://localhost/#org"}},';
    const data = (min: number, count: number) =>
      ({ zhks: [], statsFor: (t: string) => (t === 'T03' ? { min, count } : null), zhk: () => null, roomsOf: () => undefined }) as never;
    const put = (main: string) => (f: Files) => {
      edit(f, 'zhk/tihiy-zaton/index.html', '"about":{', `${offer}"about":{`);
      edit(f, 'zhk/tihiy-zaton/index.html', '<main id="main">', `<main id="main">${main}`);
    };
    const T = '/zhk/tihiy-zaton/';
    expect(gate(put(''), { data: data(11_800_000, 236) }).errors).toEqual([
      `[jsonld-visible] ${T}: AggregateOffer есть, [data-price] в <main> нет`,
    ]);
    expect(gate(put('<p data-price>от 11,8 млн ₽</p><p data-count>235 в продаже</p>'), { data: data(11_800_000, 236) }).errors).toEqual([
      `[jsonld-visible] ${T}: offerCount 236 ≠ [data-count] 235`,
      `[count-sync] ${T}: [data-count] 235 ≠ в продаже 236`,
    ]);
    expect(gate(put('<p data-price>от 11,8 млн ₽</p><p data-count>236 в продаже</p>'), { data: data(11_700_000, 230) }).errors).toEqual([
      `[price-sync] ${T}: lowPrice 11800000 ≠ минимум свободных 11700000`,
      `[count-sync] ${T}: offerCount 236 ≠ в продаже 230`,
      `[price-sync] ${T}: первый [data-price] «от 11,8 млн ₽» ≠ минимум свободных 11700000`,
      `[count-sync] ${T}: [data-count] 236 ≠ в продаже 230`,
    ]);
  });
  it('лот (c): canonical на себя и ≠ published().canonical', () => {
    const lots = (mut: (f: Files) => void) => {
      const files = lotFiles();
      mut(files);
      const dist = writeSite(files);
      dirs.push(dist);
      return run(baseContext({ dist, pubs: goodPubs({ lots: true }), zhkSlugs: ['tihiy-zaton'] })).errors;
    };
    const LF = 'zhk/tihiy-zaton/kvartira/k4-101/index.html';
    // одна поломка — одна ошибка (r2): цель в published() есть — только сверка с ней
    expect(
      lots((f) => edit(f, LF, `rel="canonical" href="${SITE}${PLAN}"`, `rel="canonical" href="${SITE}${LOT}"`)).filter((e) =>
        e.startsWith('[canonical]'),
      ),
    ).toEqual([`[canonical] ${LOT}: canonical ${SITE}${LOT} ≠ published().canonical ${PLAN}`]);
    const noTarget = (mut: (f: Files) => void) => {
      const files = lotFiles();
      mut(files);
      const dist = writeSite(files);
      dirs.push(dist);
      const pubs = new Map([...goodPubs({ lots: true })].map(([k, x]) => [k, k === LOT ? { ...x, canonical: undefined } : x]));
      return run(baseContext({ dist, pubs: pubs as never, zhkSlugs: ['tihiy-zaton'] })).errors.filter((e) => e.startsWith('[canonical]'));
    };
    expect(noTarget((f) => edit(f, LF, `rel="canonical" href="${SITE}${PLAN}"`, `rel="canonical" href="${SITE}${LOT}"`))).toEqual([
      `[canonical] ${LOT}: у c canonical на себя`,
    ]);
    expect(lots((f) => edit(f, LF, `rel="canonical" href="${SITE}${PLAN}"`, `rel="canonical" href="${SITE}/zhk/tihiy-zaton/"`))).toContain(
      `[canonical] ${LOT}: canonical ${SITE}/zhk/tihiy-zaton/ ≠ published().canonical ${PLAN}`,
    );
  });
});

describe('seo-assert: подправила сайта', () => {
  it('[redirect-chain] источник 301 — всё ещё страница; [canonical-target] цель не self, не i, источник 301', () => {
    expect(gate(undefined, { lifecycle: { v: 1, below: [], redirects: [{ from: '/zhk/', to: '/' }] } }).errors).toContain(
      '[redirect-chain] /zhk/: источник 301 всё ещё страница',
    );
    const pubs = goodPubs().set('/zhk/tihiy-zaton/kvartira/k1-1/', {
      path: '/zhk/tihiy-zaton/kvartira/k1-1/',
      t: 'T08',
      ix: 'c',
      canonical: '/zhk/',
      label: '',
      ctx: {},
    });
    const lot = (f: Files) =>
      (f['zhk/tihiy-zaton/kvartira/k1-1/index.html'] = page({
        path: '/zhk/tihiy-zaton/kvartira/k1-1/',
        ix: 'c',
        title: 'x',
        h1: 'x',
        canonical: `${SITE}/zhk/`,
      }));
    const L = '/zhk/tihiy-zaton/kvartira/k1-1/';
    expect(
      gate((f) => (lot(f), edit(f, ZHK, `rel="canonical" href="${SITE}/zhk/"`, `rel="canonical" href="${SITE}/"`)), { pubs }).errors,
    ).toContain(`[canonical-target] ${L}: цель /zhk/ не self-canonical`);
    expect(
      gate((f) => (lot(f), edit(f, ZHK, '<meta name="robots" content="max-image-preview:large">', '')), {
        pubs,
        lifecycle: { v: 1, below: [], redirects: [{ from: '/zhk/', to: '/' }] },
      }).errors,
    ).toContain(`[canonical-target] ${L}: цель /zhk/ — источник 301`);
    const izb = gate(
      (f) => {
        lot(f);
        edit(
          f,
          'zhk/tihiy-zaton/kvartira/k1-1/index.html',
          `rel="canonical" href="${SITE}/zhk/"`,
          `rel="canonical" href="${SITE}/izbrannoe/"`,
        );
        f['izbrannoe/index.html'] = page({ path: '/izbrannoe/', ix: 'n', title: 'Избранные квартиры | Окоём · демо', h1: 'Избранное' });
      },
      {
        pubs: new Map([...pubs, ['/izbrannoe/', { path: '/izbrannoe/', t: 'T29', ix: 'n', canonical: '/izbrannoe/', label: '', ctx: {} }]]),
      },
    );
    expect(izb.errors).toContain(`[canonical-target] ${L}: цель /izbrannoe/ не индексируемая (n)`);
  });
  it('[og] файл не из 10 D62; [jsonld-id] @id не «site/…#…», заглушка без url', () => {
    expect(
      gate((f) => (edit(f, ZHK, `${SITE}/og/default.jpg`, `${SITE}/og/razdel-x.jpg`), (f['og/razdel-x.jpg'] = jpeg(1200, 630)))).errors,
    ).toContain('[og] /og/razdel-x.jpg: не из 10 файлов D62');
    expect(gate((f) => edit(f, ZHK, '"@id":"https://localhost/zhk/#list"', '"@id":"list"')).errors).toContain(
      '[jsonld-id] /zhk/: @id не «https://localhost/…#…»: list',
    );
    expect(
      gate((f) =>
        edit(
          f,
          'zhk/tihiy-zaton/index.html',
          '{"@type":"Organization","@id":"https://localhost/#org","url":"https://localhost/"}',
          '{"@type":"Organization","@id":"https://localhost/#org"}',
        ),
      ).errors,
    ).toContain('[jsonld-id] /zhk/tihiy-zaton/: заглушка https://localhost/#org без url');
  });
  it('[asset-noindex]: X-Robots-Tag на HTML, нет у файла ix:a, лишний у ix:f', () => {
    const conf = (rules: { source: string; headers: { key: string; value: string }[] }[]) => ({ headers: rules });
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex' }];
    const base = [{ source: '/og/*.jpg', headers: noindex }];
    expect(gate(undefined, { hosting: conf(base) }).errors.filter((e) => e.startsWith('[asset-noindex]'))).toEqual([]);
    expect(gate(undefined, { hosting: conf([...base, { source: '/zhk/', headers: noindex }]) }).errors).toContain(
      '[asset-noindex] /zhk/: X-Robots-Tag «noindex» на HTML',
    );
    expect(gate(undefined, { hosting: conf([]) }).errors).toContain('[asset-noindex] /og/default.jpg: нет X-Robots-Tag: noindex');
    expect(gate(undefined, { hosting: conf([...base, { source: '/robots.txt', headers: noindex }]) }).errors).toContain(
      '[asset-noindex] /robots.txt: лишний X-Robots-Tag «noindex»',
    );
  });
  it('[llms]: нет файла, первая строка, демо-строка, ссылки, AD_RE; строки ЖК — feedDescription()', () => {
    expect(gate((f) => delete f['llms.txt']).errors).toEqual(['[llms] /llms.txt: нет в dist']);
    expect(gate((f) => edit(f, 'llms.txt', '# Окоём\n', '# Okoem\n')).errors).toEqual(['[llms] /llms.txt: первая строка ≠ «# Окоём»']);
    expect(gate((f) => edit(f, 'llms.txt', '> Демо-проект: компания, ЖК и цены вымышлены.\n', '')).errors).toEqual([
      '[llms] /llms.txt: нет «> Демо-проект: компания, ЖК и цены вымышлены.»',
    ]);
    expect(gate((f) => edit(f, 'llms.txt', `(${SITE}/zhk/)`, '(https://example.ru/zhk/)')).errors).toEqual([
      '[llms] /llms.txt: ссылка не на https://localhost: https://example.ru/zhk/',
    ]);
    expect(gate((f) => void delete f[ZHK]).errors).toContain('[llms] /llms.txt: ссылка на /zhk/: нет в dist');
    expect(gate((f) => edit(f, 'llms.txt', 'бизнес-класс.', 'ипотека от 6 %.')).errors).toEqual([
      '[ad-meta] /llms.txt: условия кредита «от 6 %» (AD_RE): «- [ЖК «Тихий затон»](https://localhost/zhk/tihiy-zaton/): Мытищинский городской »',
    ]);
    const data = {
      zhks: [
        { id: 'tz', slug: 'tihiy-zaton' },
        { id: 'oy', slug: 'olhovyy-yar' },
      ],
      idx: { feedDescription: () => 'бизнес-класс.' },
      cat: {},
      statsFor: () => null,
      zhk: () => null,
      roomsOf: () => undefined,
    } as never;
    expect(gate(undefined, { data }).errors).toEqual(['[llms] /llms.txt: нет строки ЖК olhovyy-yar']);
    const data2 = {
      ...(data as object),
      zhks: [{ id: 'tz', slug: 'tihiy-zaton' }],
      idx: { feedDescription: () => 'Демо-проект.' },
    } as never;
    expect(gate(undefined, { data: data2 }).errors).toEqual(['[llms] /llms.txt: строка tihiy-zaton не кончается feedDescription() (D92)']);
  });
  it('[robots]: нет группы *, Disallow, лишние правила; closed — ИИ-боты, Sitemap; open — ИИ-группа; Clean-param', () => {
    const rob = (txt: string, mode = 'open') => {
      const r = new Report();
      checkRobots(txt, baseContext({ mode }), r);
      return r.errors;
    };
    const cp = cleanParam().join('\n');
    const ok = `User-agent: *\nDisallow:\n${cp}\nSitemap: ${SITE}/sitemap.xml\n`;
    expect(rob(ok)).toEqual([]);
    expect(rob(`User-agent: Googlebot\nDisallow:\n${cp}\nSitemap: ${SITE}/sitemap.xml\n`)).toContain(
      '[robots] /robots.txt: нет группы User-agent: *',
    );
    expect(rob(ok.replace('Disallow:\n', 'Disallow: /x/\n'))).toEqual([
      '[robots] /robots.txt: у * должно быть одно пустое «Disallow:», есть: Disallow: /x/',
    ]);
    expect(rob(ok.replace('Disallow:\n', 'Disallow:\nCrawl-delay: 1\n'))).toEqual(['[robots] /robots.txt: лишние правила у *']);
    expect(rob(`User-agent: GPTBot\nDisallow: /\n\n${ok}`)).toEqual(['[mode] /robots.txt: ИИ-группа вне closed: GPTBot']);
    const ai = `User-agent: ${AI_BOTS.join('\nUser-agent: ')}\nDisallow: /\n\nUser-agent: *\nDisallow:\n${cp}\n`;
    expect(rob(ai, 'closed')).toEqual([]);
    expect(rob(ai.replace('Disallow: /\n', 'Disallow: /x/\n'), 'closed')).toEqual([
      `[robots] /robots.txt: closed: ${AI_BOTS.join(', ')} без «Disallow: /»`,
    ]);
    expect(rob(`${ai}Sitemap: ${SITE}/sitemap.xml\n`, 'closed')).toEqual(['[mode] /robots.txt: Sitemap в closed']);
    expect(rob(ok.replace(cp, cp.split('\n').reverse().join('\n')))).toEqual([
      '[clean-param-sync] /robots.txt: Clean-param ≠ cleanParam(): 3 строк'.replace('3', String(cleanParam().length)),
    ]);
    expect(rob(ok.replace(cp, `${cp}\nClean-param: foo /`)).filter((e) => e.includes('ключи'))).toEqual([
      '[clean-param-sync] /robots.txt: ключи ≠ QUERY_KEYS ∪ AD_KEYS: нет —, лишние foo',
    ]);
  });
  it('[sitemap]: лишний файл, корень, страница не i, не self-canonical; [lastmod] формат, источник; [imgloc]', () => {
    expect(gate((f) => (f['sitemap-2.xml'] = '<urlset/>')).errors).toContain('[sitemap] /: лишние sitemap (D60 — один): sitemap-2.xml');
    expect(gate((f) => edit(f, 'sitemap.xml', 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"', 'xmlns="x"')).errors).toEqual([
      '[sitemap] /sitemap.xml: корень ≠ urlset sitemaps.org 0.9',
    ]);
    expect(gate((f) => edit(f, 'sitemap.xml', '</urlset>', `<url><loc>${SITE}/404.html</loc></url></urlset>`)).errors).toContain(
      '[sitemap] /404.html: в sitemap, но не i из published() (лот, n, T21p, below или 301)',
    );
    expect(gate((f) => edit(f, ZHK, `rel="canonical" href="${SITE}/zhk/"`, `rel="canonical" href="${SITE}/"`)).errors).toContain(
      '[sitemap] /zhk/: не self-canonical',
    );
    const lm = (v: string, pubLastmod?: string) =>
      gate(
        (f) =>
          edit(
            f,
            'sitemap.xml',
            `<url><loc>${SITE}/zhk/</loc></url>`,
            `<url><loc>${SITE}/zhk/</loc>${v ? `<lastmod>${v}</lastmod>` : ''}</url>`,
          ),
        {
          pubs: new Map([...goodPubs()].map(([k, x]) => [k, k === '/zhk/' ? { ...x, lastmod: pubLastmod } : x])),
        },
      ).errors.filter((e) => e.startsWith('[lastmod]'));
    expect(lm('1 ноября', '2026-10-01')).toEqual([
      '[lastmod] /zhk/: lastmod «1 ноября» не ISO',
      '[lastmod] /zhk/: lastmod 1 ноября ≠ 2026-10-01 по D93 (published())',
    ]);
    expect(lm('2026-10-01')).toEqual(['[lastmod] /zhk/: lastmod 2026-10-01 без даты источника (D93)']);
    expect(lm('2026-09-01', '2026-10-01')).toEqual(['[lastmod] /zhk/: lastmod 2026-09-01 ≠ 2026-10-01 по D93 (published())']);
    expect(lm('', '2026-10-01')).toEqual(['[lastmod] /zhk/: нет lastmod (по D93 2026-10-01, published())']);
    const img = (loc: string, mut?: (f: Files) => void) =>
      gate((f) => {
        edit(
          f,
          'sitemap.xml',
          `<url><loc>${SITE}/zhk/tihiy-zaton/</loc></url>`,
          `<url><loc>${SITE}/zhk/tihiy-zaton/</loc><image:image><image:loc>${SITE}${loc}</image:loc></image:image></url>`,
        );
        mut?.(f);
      }).errors.filter((e) => e.startsWith('[imgloc]'));
    expect(img('/_astro/tz-EXT.jpg')).toEqual(['[imgloc] /zhk/tihiy-zaton/: tz-EXT.jpg нет в <img>/<source> страницы']);
    expect(img('/_astro/tz.webp', (f) => (f['_astro/tz.webp'] = 'x'))).toEqual([
      '[imgloc] /zhk/tihiy-zaton/: image:loc не JPEG/PNG: /_astro/tz.webp',
    ]);
    expect(img('/_astro/tz.png', (f) => (f['_astro/tz.png'] = png(10, 10)))).toEqual([
      '[imgloc] /zhk/tihiy-zaton/: PNG вне /plans/: /_astro/tz.png',
    ]);
    expect(img('/_astro/none.jpg')).toEqual(['[imgloc] /zhk/tihiy-zaton/: /_astro/none.jpg нет в dist']);
  });
  it('[facet-min]: посадочная вне landings.json; пороги T16 и T05 (D94) по данным', () => {
    expect(
      gate(
        (f) => (f['zhk/tihiy-zaton/kvartiry/studii/index.html'] = page({ path: '/zhk/tihiy-zaton/kvartiry/studii/', title: 'x', h1: 'x' })),
      ).errors,
    ).toContain('[facet-min] /zhk/tihiy-zaton/kvartiry/studii/: посадочной нет в landings.json');
    const row = { path: '/kvartiry/s-terrasoy/', t: 'T16' as const, facet: 's-terrasoy', count: 4, share: 0.9, zhkShare: 0.9 };
    const pubs = goodPubs().set(row.path, { path: row.path, t: 'T16', ix: 'i', canonical: row.path, label: '', ctx: {} });
    const facet = (s: object) =>
      ({ zhks: [], statsFor: () => null, zhk: () => null, roomsOf: () => undefined, facetStats: () => s }) as never;
    const fm = (s: object, r: object = row) =>
      gate(undefined, { pubs, landings: [r as never], data: facet(s) }).errors.filter((e) => e.startsWith('[facet-min]'));
    expect(fm({ count: 4, share: 0.9, zhkShare: 0.9, zhks: 1, buildings: 1 })).toEqual([
      '[facet-min] /kvartiry/s-terrasoy/: лотов 4 < 5',
      '[facet-min] /kvartiry/s-terrasoy/: доля 0.900 > 0,8',
      '[facet-min] /kvartiry/s-terrasoy/: доля одного ЖК 0.900 > 0,8',
      '[facet-min] /kvartiry/s-terrasoy/: ЖК 1 < 2',
    ]);
    expect(
      fm(
        { count: 9, share: 0.2, zhkShare: 0.5, zhks: 2, buildings: 1 },
        { ...row, path: '/kvartiry/gotovye/', facet: 'gotovye', count: 9 },
      ),
    ).toEqual([
      '[facet-min] /kvartiry/gotovye/: строка landings.json не в published()',
      '[facet-min] /kvartiry/gotovye/: gotovye/sdacha: лотов 9 (≥ 10), корпусов 1 (≥ 2)',
    ]);
    expect(fm({ count: 6, share: 0.2, zhkShare: 0.5, zhks: 2, buildings: 3 })).toEqual([
      '[facet-min] /kvartiry/s-terrasoy/: в landings.json 4, по данным 6',
    ]);
    const t05 = {
      path: '/zhk/tihiy-zaton/kvartiry/s-patio/',
      t: 'T05' as const,
      zhk: 'tz',
      facet: 's-patio',
      count: 5,
      share: 0.01,
      parentShare: 0.9,
    };
    expect(
      gate(undefined, {
        landings: [t05],
        pubs: goodPubs().set(t05.path, { path: t05.path, t: 'T05', ix: 'i', canonical: t05.path, label: '', ctx: {} }),
      }).errors.filter((e) => e.startsWith('[facet-min]')),
    ).toEqual(['[facet-min] /zhk/tihiy-zaton/kvartiry/s-patio/: доля от T04 0.900 > 0,8']);
  });
  it('parseXml: пустой документ — нет корневого элемента', () => {
    expect(parseXml('').errors).toEqual(['нет корневого элемента']);
  });
});

describe('seo-assert: ревью r2 — [og] 50 §50.7, lastmod по D93, --zone', () => {
  it('[og]: og:type (article на T22/T23a), og:locale, og:site_name, twitter:card; article:*_time только у статей', () => {
    const og = (mut: (f: Files) => void) => gate(mut).errors.filter((e) => e.startsWith('[og]'));
    expect(og((f) => edit(f, ZHK, '<meta property="og:type" content="website">', '<meta property="og:type" content="article">'))).toEqual([
      '[og] /zhk/: og:type «article» ≠ «website»',
    ]);
    expect(og((f) => edit(f, ZHK, '<meta property="og:locale" content="ru_RU">', '<meta property="og:locale" content="en_US">'))).toEqual([
      '[og] /zhk/: og:locale «en_US» ≠ «ru_RU»',
    ]);
    expect(og((f) => edit(f, ZHK, '<meta property="og:site_name" content="Окоём">', ''))).toEqual([
      '[og] /zhk/: og:site_name «—» ≠ «Окоём»',
    ]);
    expect(og((f) => edit(f, ZHK, 'content="summary_large_image"', 'content="summary"'))).toEqual([
      '[og] /zhk/: twitter:card «summary» ≠ «summary_large_image»',
    ]);
    expect(
      og((f) => edit(f, ZHK, '</head>', '<meta property="article:published_time" content="2026-10-28T00:00:00+03:00"></head>')),
    ).toEqual(['[og] /zhk/: article:published_time вне статьи (T22, T23a)']);
  });
  it('[og]: статья — og:type article, article:published_time ISO со смещением, modified ≥ published', () => {
    const N = '/novosti/fasady/';
    const news = (head = '') =>
      gate((f) => {
        f['novosti/fasady/index.html'] = page({
          path: N,
          title: 'Фасады первой очереди · демо',
          h1: 'Фасады',
          main: '<p>Текст.</p>',
          head,
          ogImage: 'razdel-novosti',
        });
      }).errors.filter((e) => e.startsWith('[og]') && e.includes(N));
    expect(news()).toEqual([]);
    expect(news('<meta property="article:modified_time" content="2026-10-27T00:00:00+03:00">')).toEqual([
      `[og] ${N}: article:modified_time 2026-10-27T00:00:00+03:00 раньше published_time 2026-10-28T00:00:00+03:00`,
    ]);
    expect(news('<meta property="article:modified_time" content="28.10.2026">')).toEqual([
      `[og] ${N}: article:modified_time «28.10.2026» не ISO 8601 со смещением`,
    ]);
    const bare = gate((f) => {
      f['novosti/fasady/index.html'] = page({
        path: N,
        title: 'Фасады · демо',
        h1: 'Фасады',
        main: '<p>Текст.</p>',
        article: false,
        ogImage: 'razdel-novosti',
      });
    }).errors.filter((e) => e.startsWith('[og]') && e.includes(N));
    expect(bare).toEqual([`[og] ${N}: og:type «website» ≠ «article»`, `[og] ${N}: статья без article:published_time`]);
  });
  it('lastmodRule: своя копия D93 — максимум источников, будущие — до эпохи, легенда сдвигает даты content', () => {
    const root = writeSite({
      'src/content/zhk/tihiy-zaton.md': "---\nupdatedDate: '2026-10-29'\n---\nТекст\n",
      'src/content/news/fasady.md': "---\ndate: '2026-10-28'\n---\n",
      'src/data/mortgage-programs.json': '{"asOf":"2026-10-30"}',
    });
    dirs.push(root);
    const lots = [
      { projectId: 'tz', updatedAt: '2026-10-20', floorPlanId: 'p1', saleState: 'sale' },
      { projectId: 'tz', updatedAt: '2026-12-01', floorPlanId: 'p1', saleState: 'sale' }, // будущее — до эпохи
    ];
    const idx = {
      lotsOf: (q: { projectId?: string }) => lots.filter((l) => !q.projectId || l.projectId === q.projectId),
      publishedOffers: () => [{ id: 'a', start: '2026-10-25' }],
    };
    const cat = {
      projects: [{ id: 'tz', slug: 'tihiy-zaton', construction: [{ date: '2026-10-10' }] }],
      documents: [{ projectId: 'tz', date: '2026-09-01' }],
    };
    const at = (epoch: string) => lastmodRule({ idx, cat, root, epoch } as never);
    const lm = at('2026-11-01');
    expect(lm({ path: '/zhk/tihiy-zaton/', t: 'T03' })).toEqual({ date: '2026-11-01', src: 'лоты, стройка, документы, текст ЖК' });
    expect(lm({ path: '/zhk/tihiy-zaton/hod-stroitelstva/', t: 'T11' })?.date).toBe('2026-10-10');
    expect(lm({ path: '/kak-kupit/ipoteka/', t: 'T18' })?.date).toBe('2026-10-30');
    expect(lm({ path: '/akcii/a/', t: 'T20', ctx: { offer: 'a' } })?.date).toBe('2026-10-25');
    expect(lm({ path: '/novosti/fasady/', t: 'T22' })?.date).toBe('2026-10-28');
    expect(lm({ path: '/kontakty/', t: 'T27' })).toBeNull();
    // эпоха +10 дней: даты content сдвигаются (D7), asOf программ — нет
    const later = at('2026-11-11');
    expect(later({ path: '/novosti/fasady/', t: 'T22' })?.date).toBe('2026-11-07');
    expect(later({ path: '/kak-kupit/ipoteka/', t: 'T18' })?.date).toBe('2026-10-30');
  });
  it('--zone с опечаткой — exit 2 по zones.json; --only с опечаткой — exit 2', () => {
    const cli = (args: string[]) =>
      spawnSync(process.execPath, ['scripts/seo-assert.mjs', '--dist', 'dist-nope', ...args], { cwd: SITE_DIR_TEST, encoding: 'utf8' });
    const bad = cli(['--zone', 'convrt']);
    expect(bad.status).toBe(2);
    expect(bad.stdout).toMatch(/✗ --zone «convrt»: нет в scripts\/zones\.json/);
    expect(cli(['--only', 'canonicl']).status).toBe(2);
    expect(cli(['--zone', 'convert']).status).toBe(1); // зона есть — дальше: нет сборки
  });
});

describe('seo-assert: границы чисел и регулярок спецификации (мутанты r2)', () => {
  const only = (rule: string, list: string[]) => list.filter((e) => e.startsWith(`[${rule}]`));
  it('[len] title ≤ 60 графем: 60 — можно, 61 — нет', () => {
    const title = (n: number) => {
      const head = 'Новостройки в Подмосковье: ';
      const tail = ' | Окоём · демо';
      return `${head}${'ж'.repeat(n - head.length - tail.length)}${tail}`;
    };
    const run1 = (n: number) =>
      only(
        'len',
        gate((f) => {
          const t = title(n);
          edit(f, ZHK, /<title>[^<]*<\/title>/, `<title>${t}</title>`);
          edit(f, ZHK, /og:title" content="[^"]*"/, `og:title" content="${t.replace(' | Окоём · демо', '')}"`);
        }).errors,
      );
    expect(run1(60)).toEqual([]);
    expect(run1(61)).toEqual([expect.stringMatching(/^\[len\] \/zhk\/: title 61 > 60/)]);
  });
  it('[len] description 120–160 графем: 120 и 160 — можно, 119 и 161 — нет', () => {
    const run1 = (n: number) =>
      only(
        'len',
        gate((f) => {
          const d = `Демо-проект. ${'а'.repeat(n - 13)}`;
          edit(f, ZHK, `name="description" content="${DESC.zhk}"`, `name="description" content="${d}"`);
          edit(f, ZHK, `og:description" content="${DESC.zhk}"`, `og:description" content="${d}"`);
        }).errors,
      );
    expect([run1(120), run1(160)]).toEqual([[], []]);
    expect(run1(119)).toEqual([expect.stringMatching(/description 119 знаков \(120–160\)/)]);
    expect(run1(161)).toEqual([expect.stringMatching(/description 161 знаков \(120–160\)/)]);
  });
  it('[og] вес OG ≤ 120 КБ: ровно 120 КБ — можно, на байт больше — нет', () => {
    expect(only('og', gate((f) => (f['og/zhk-tihiy-zaton.jpg'] = jpeg(1200, 630, 120 * 1024))).errors)).toEqual([]);
    expect(only('og', gate((f) => (f['og/zhk-tihiy-zaton.jpg'] = jpeg(1200, 630, 120 * 1024 + 1))).errors)).toEqual([
      '[og] /og/zhk-tihiy-zaton.jpg: 120 КБ > 120',
    ]);
  });
  it('deliveredFn: T15q (url с «?») не перекрывает запись T15 того же пути', () => {
    const t = [
      { t: 'T15', url: '/kvartiry/', variant: 'base', lcp: 'h1', pending: false, key: 'T15' },
      { t: 'T15q', url: '/kvartiry/?rooms=2', variant: 'q', lcp: 'h1', pending: true, key: 'T15q' },
    ];
    expect(deliveredFn(t)('T15', '/kvartiry/')).toBe(true);
    expect(deliveredFn([t[1], t[0]])('T15', '/kvartiry/')).toBe(true);
  });
  it('areaOf: футер сайта — footer.ftr или ребёнок body; footer статьи — main', () => {
    const doc = parseHtml(
      '<html><body><main><article><footer><p id="a">x</p></footer></article></main><footer><p id="b">y</p></footer></body></html>',
    );
    const by = (id: string) => areaOf(findIn(doc, id));
    expect([by('a'), by('b')]).toEqual(['main', 'footer']);
  });
  it('AD_RE: «₽ / мес» с пробелами и без; правая граница RB — буква после слова (лоббирование ≠ лобби)', () => {
    for (const s of ['45 000 ₽ / мес', '45 000 ₽/мес', '45 000 ₽ /мес']) expect(adHits(s).length, s).toBe(1);
    expect(D37_HIT('лоббирование интересов')).toBe(false);
    expect(D37_HIT('просторное лобби')).toBe(true);
  });
});

describe('seo-assert: «одна правда» §6.4 сверх сводки выдачи (ревью r1·10.11)', () => {
  const Z = '/zhk/tihiy-zaton/';
  /** Данные-заглушка: ТЗ — 236 от 11 767 460; планировка — 4 свободных от 11 767 460; лот — 11 767 460 */
  const D = (o: Record<string, unknown> = {}) =>
    ({
      zhks: [{ id: 'tz', slug: 'tihiy-zaton' }],
      asOfText: '1 ноября 2026',
      statsFor: (t: string, p: { zhk?: string }) => (t === 'T03' && p.zhk === 'tihiy-zaton' ? { min: 11_767_460, count: 236 } : null),
      planStats: () => ({ state: 'sale', min: 11_767_460, count: 4 }),
      lotPrice: () => ({ price: 11_767_460, old: null }),
      idx: { feedDescription: () => 'бизнес-класс.' },
      cat: {},
      zhk: () => null,
      roomsOf: () => undefined,
      ...o,
    }) as never;
  const sync = (mut?: (f: Files) => void, o: Record<string, unknown> = {}, c: Opts = {}, all = false) => {
    const files = lotFiles();
    // T03: сводка «одной правды» в description; llms — строка ЖК со сводкой
    edit(
      files,
      'zhk/tihiy-zaton/index.html',
      /content="Демо-проект\. ЖК «Тихий затон»[^"]*"/,
      `content="${DESC.tz.replace('квартиры бизнес-класса', '236 квартир от 11,8 млн ₽ на 1 ноября 2026, бизнес-класс')}"`,
    );
    edit(files, 'llms.txt', 'бизнес-класс.', '236 квартир в продаже от 11,8 млн ₽; бизнес-класс.');
    mut?.(files);
    const dist = writeSite(files);
    dirs.push(dist);
    const r = run(baseContext({ dist, pubs: goodPubs({ lots: true }), zhkSlugs: ['tihiy-zaton'], data: D(o), ...c }));
    const sync = (xs: string[]) => xs.filter((e) => /^\[(?:price|count)-sync\]/.test(e));
    return all ? [...sync(r.errors), ...sync(r.warnings).map((w) => `△ ${w}`)] : sync(r.errors);
  };
  const zhkCard = (price = 'от 11,8 млн ₽', count = '236 в продаже', attrs = 'data-price="11767460"', cattrs = 'data-count="236"') =>
    `<article class="zhk-card"><h3><a class="zhk-card__link" href="${Z}">ЖК «Тихий затон»</a></h3><p><span ${attrs} data-queue="tz-1">${price}</span> · <span ${cattrs} data-queue="tz-1">${count}</span></p></article>`;
  const planCard = (price = 'от 11,8 млн ₽', free = '4 свободно') =>
    `<article class="plan-card"><h3><a class="u-stretch" href="${PLAN}">3-комн. · 72 м²</a></h3><p><span class="plan-card__price" data-price data-queue="tz-1">${price}</span><span class="plan-card__free"> · ${free}</span></p></article>`;
  it('образец чист: description T03/T07, llms, hero T07/T08, ZhkCard, PlanCard', () => {
    expect(
      sync((f) => {
        edit(f, ZHK, '</main>', `${zhkCard()}</main>`);
        edit(f, 'zhk/tihiy-zaton/index.html', '</main>', `${planCard()}</main>`);
      }),
    ).toEqual([]);
  });
  it('asOf одинаков: Dz price «Цены на …», «на {asOf}» в description и строке llms.txt', () => {
    expect(
      sync((f) => {
        edit(
          f,
          'zhk/tihiy-zaton/planirovki/3e-72m/index.html',
          '</main>',
          '<p class="disclaimer" data-disclaimer="price">Цены на 2&nbsp;ноября 2026, не оферта.</p></main>',
        );
        edit(f, 'zhk/tihiy-zaton/kvartira/k4-101/index.html', '11 767 460 ₽ на 1 ноября 2026', '11 767 460 ₽ на 31 октября 2026');
        edit(f, 'llms.txt', 'бизнес-класс.', 'бизнес-класс. Цена на 1 октября 2026, не оферта.');
      }),
    ).toEqual([
      `[price-sync] ${LOT}: description «на 31 октября 2026» ≠ asOf «1 ноября 2026»`,
      `[price-sync] ${PLAN}: Dz price «Цены на 2 ноября 2026» ≠ asOf «1 ноября 2026»`,
      '[price-sync] /llms.txt: строка tihiy-zaton: «на 1 октября 2026» ≠ asOf «1 ноября 2026»',
    ]);
    // без цены в description дата — не asOf (новость, план событий): не сверяется
    expect(sync((f) => edit(f, ZHK, DESC.zhk, `${DESC.zhk} Старт продаж запланирован на 14 ноября 2026.`))).toEqual([]);
  });
  it('description «{count} от {min} млн ₽»: T03 — сводка ЖК, T07 — свободные планировки', () => {
    expect(
      sync((f) => {
        edit(f, 'zhk/tihiy-zaton/index.html', '236 квартир от 11,8 млн ₽', '235 квартир от 11,9 млн ₽');
        edit(f, 'zhk/tihiy-zaton/planirovki/3e-72m/index.html', '4 в продаже от 11,8 млн ₽', '5 в продаже от 11,8 млн ₽');
      }),
    ).toEqual([
      `[price-sync] ${Z}: description «от 11,9 млн ₽» ≠ минимум свободных 11767460`,
      `[count-sync] ${Z}: description «235 …» ≠ в продаже 236`,
      `[count-sync] ${PLAN}: description «5 …» ≠ в продаже 4`,
    ]);
    // «11 квартир и 2 таунхауса» — 13
    expect(sync((f) => edit(f, 'zhk/tihiy-zaton/index.html', '236 квартир от', '230 квартир и 6 таунхаусов в продаже от'))).toEqual([]);
  });
  it('цена hero: T07 — минимум свободных планировки (soldout не сверяется), T08 — price лота', () => {
    expect(
      sync((f) => {
        edit(f, 'zhk/tihiy-zaton/planirovki/3e-72m/index.html', '>от 11,8 до 12,2 млн ₽<', '>от 11,9 до 12,2 млн ₽<');
        edit(f, 'zhk/tihiy-zaton/kvartira/k4-101/index.html', '<p data-price>11 767 460 ₽</p>', '<p data-price>11 767 461 ₽</p>');
      }),
    ).toEqual([
      `[price-sync] ${LOT}: hero: «11 767 461 ₽» ≠ price 11767460 (lotView)`,
      `[price-sync] ${PLAN}: цена планировки «от 11,9 до 12,2 млн ₽» ≠ минимум свободных 11767460`,
    ]);
    const soldout = sync(
      (f) => edit(f, 'zhk/tihiy-zaton/planirovki/3e-72m/index.html', '>от 11,8 до 12,2 млн ₽<', '>от 11,9 до 12,2 млн ₽<'),
      { planStats: () => ({ state: 'soldout', min: 11_767_460, count: 0 }) },
    );
    expect(soldout).toEqual([]);
  });
  it('ZhkCard T02: «от X», data-price, «N в продаже», data-count — по сводке ЖК', () => {
    expect(
      sync((f) =>
        edit(f, ZHK, '</main>', `${zhkCard('от 11,9 млн ₽', '235 в продаже', 'data-price="11767461"', 'data-count="237"')}</main>`),
      ),
    ).toEqual([
      '[price-sync] /zhk/: ZhkCard tihiy-zaton: «от 11,9 млн ₽» ≠ минимум свободных 11767460',
      '[price-sync] /zhk/: ZhkCard tihiy-zaton: data-price=11767461 ≠ минимум свободных 11767460',
      '[count-sync] /zhk/: ZhkCard tihiy-zaton: счётчик «235 в продаже» ≠ в продаже 236',
      '[count-sync] /zhk/: ZhkCard tihiy-zaton: data-count=237 ≠ в продаже 236',
    ]);
    // «230 квартир и 6 таунхаусов в продаже» — сумма 236; presale-ЖК (statsFor — null) не сверяется
    expect(sync((f) => edit(f, ZHK, '</main>', `${zhkCard(undefined, '230 квартир и 6 таунхаусов в продаже')}</main>`))).toEqual([]);
    expect(sync((f) => edit(f, ZHK, '</main>', `${zhkCard('от 1 млн ₽')}</main>`), { statsFor: () => null })).toEqual([]);
  });
  it('PlanCard где угодно: «от X» и «{freeCount} свободно» — по planView; presale не сверяется', () => {
    const K = 'zhk/tihiy-zaton/kvartira/k4-101/index.html'; // карточка после цены лота: «первый [data-price]» — не она
    expect(sync((f) => edit(f, K, '</main>', `${planCard('от 12 млн ₽', '3 свободно')}</main>`))).toEqual([
      `[price-sync] ${LOT}: PlanCard tz-3e-72m: «от 12 млн ₽» ≠ минимум свободных 11767460`,
      `[count-sync] ${LOT}: PlanCard tz-3e-72m: «3 свободно» ≠ freeCount 4`,
    ]);
    expect(
      sync((f) => edit(f, K, '</main>', `${planCard('от 12 млн ₽', '')}</main>`), {
        planStats: () => ({ state: 'presale', min: 11_767_460, count: 0 }),
      }),
    ).toEqual([]);
  });
  it('PlanCard — заглушка lot до интеграции (D125): △ «заглушка lot»; на интеграции — ✗', () => {
    const K = 'zhk/tihiy-zaton/kvartira/k4-101/index.html';
    const stubs = STUB_ROOTS.filter((x: { file: string }) => x.file.endsWith('PlanCard.astro')).map((x: object) => ({
      ...x,
      owner: 'lot',
    }));
    const bad = (f: Files) => edit(f, K, '</main>', `${planCard('от 12 млн ₽', '')}</main>`);
    expect(sync(bad, {}, { stubs, integrated: false }, true)).toEqual([
      `△ [price-sync] ${LOT}: PlanCard tz-3e-72m: «от 12 млн ₽» ≠ минимум свободных 11767460 (заглушка lot (D125, lot/PlanCard.astro))`,
      `△ [count-sync] ${LOT}: PlanCard tz-3e-72m: «—» ≠ freeCount 4 (заглушка lot (D125, lot/PlanCard.astro))`,
    ]);
    expect(sync(bad, {}, { stubs, integrated: true })).toHaveLength(2);
  });
  it('llms.txt: строка ЖК — «{count} … в продаже от {min} млн ₽» по сводке ЖК; нет сводки — ✗', () => {
    expect(sync((f) => edit(f, 'llms.txt', '236 квартир в продаже от 11,8 млн ₽', '230 квартир в продаже от 11,9 млн ₽'))).toEqual([
      '[price-sync] /llms.txt: строка tihiy-zaton: «от 11,9 млн ₽» ≠ минимум свободных 11767460',
      '[count-sync] /llms.txt: строка tihiy-zaton: 230 ≠ в продаже 236',
    ]);
    expect(sync((f) => edit(f, 'llms.txt', '236 квартир в продаже от 11,8 млн ₽; ', ''))).toEqual([
      '[count-sync] /llms.txt: строка tihiy-zaton: нет «{count} … от {min} млн ₽» (50 §50.11)',
    ]);
  });
  // ── ревью r2·10.11: каждая цена лота, бар, Dz asOf положительно, счётчики, ZhkCard везде, сравнение ЖК, портфель ──
  const K2 = '/zhk/tihiy-zaton/kvartira/k4-102/';
  /** Лоты-заглушки: k4-101 — со старой ценой и опцией отделки; k4-102 — из таблицы «на других этажах» и B20 */
  type Lot = { price: number; old: number | null; ppm: number; upgrades: number[] } & Partial<
    Record<'number' | 'area' | 'floor' | 'floors' | 'korpus' | 'plot', number>
  >;
  const LOTS: Record<string, Lot> = {
    // факты описания T08 (№, площадь, этаж из, корпус) — как в образце lotFiles()
    'tz-k4-101': {
      price: 11_767_460,
      old: 12_000_000,
      ppm: 328_700,
      upgrades: [12_500_000],
      number: 101,
      area: 35.8,
      floor: 1,
      floors: 9,
      korpus: 4,
    },
    'tz-k4-102': { price: 11_900_000, old: null, ppm: 330_000, upgrades: [] },
  };
  const lotPubs = () =>
    new Map([
      ...goodPubs({ lots: true }),
      [K2, { path: K2, t: 'T08', ix: 'c', canonical: PLAN, label: K2, ctx: { zhk: 'tz', lot: 'tz-k4-102' } }],
    ]);
  const LOT_HTML = 'zhk/tihiy-zaton/kvartira/k4-101/index.html';
  /** T08 с баром (вне <main>), hero (цена, старая, ₽/м², опция отделки), таблицей и B20 */
  const lotPage = (f: Files, o: Partial<Record<'bar' | 'barPpm' | 'old' | 'ppm' | 'upg' | 'row' | 'card', string>> = {}) => {
    edit(
      f,
      LOT_HTML,
      '<main id="main">',
      `<nav class="mobile-bar bar--lot"><p class="lot-bar"><span data-price>${o.bar ?? '11 767 460 ₽'}</span> <span data-price>${o.barPpm ?? '329 тыс. ₽/м²'}</span></p></nav><main id="main">`,
    );
    edit(
      f,
      LOT_HTML,
      '<p data-price>11 767 460 ₽</p>',
      `<section class="lot-top"><p data-price>11 767 460 ₽</p><p><del data-price>${o.old ?? '12 000 000 ₽'}</del></p>` +
        `<p data-price>${o.ppm ?? '329 тыс. ₽/м²'}</p><p class="lot-price__upg" data-price>${o.upg ?? '12 500 000 ₽'}</p></section>` +
        `<table><tr><th><a href="${K2}">Кв. 102</a></th><td data-price>${o.row ?? '11 900 000 ₽'}</td><td data-price>330 тыс. ₽/м²</td></tr></table>` +
        `<article class="lot-card" data-lot="tz-k4-102"><p data-price>${o.card ?? '11 900 000 ₽'}</p></article>`,
    );
  };
  const lotSync = (o: Parameters<typeof lotPage>[1] = {}, more?: (f: Files) => void) =>
    sync(
      (f) => {
        lotPage(f, o);
        more?.(f);
      },
      { lotPrice: (id: string) => LOTS[id] ?? null },
      { pubs: lotPubs() },
    );
  it('лот: бар, hero, старая цена, ₽/м², опция отделки, таблица «на других этажах», B20 — по lotView; образец чист', () => {
    expect(lotSync()).toEqual([]);
    expect(
      lotSync({
        bar: '11 767 461 ₽',
        barPpm: '330 тыс. ₽/м²',
        old: '12 100 000 ₽',
        ppm: '328 тыс. ₽/м²',
        upg: '12 600 000 ₽',
        row: '11 900 001 ₽',
        card: '11 900 100 ₽',
      }),
    ).toEqual([
      `[price-sync] ${LOT}: бар: «11 767 461 ₽» ≠ price 11767460 (lotView)`,
      `[price-sync] ${LOT}: бар: «330 тыс. ₽/м²» ≠ ppm 328700`,
      `[price-sync] ${LOT}: hero: «12 100 000 ₽» ≠ priceOld 12000000 (lotView)`,
      `[price-sync] ${LOT}: hero: «328 тыс. ₽/м²» ≠ ppm 328700`,
      `[price-sync] ${LOT}: hero: «12 600 000 ₽» ≠ price 11767460 (lotView)`,
      `[price-sync] ${LOT}: лот tz-k4-102: «11 900 001 ₽» ≠ price 11900000 (lotView)`,
      `[price-sync] ${LOT}: лот tz-k4-102: «11 900 100 ₽» ≠ price 11900000 (lotView)`,
    ]);
    // первая цена бара — сама цена: опция отделки там не проходит
    expect(lotSync({ bar: '12 500 000 ₽' })).toEqual([`[price-sync] ${LOT}: бар: «12 500 000 ₽» ≠ price 11767460 (lotView)`]);
  });
  it('лот: суммы ₽ в description — цена лота (или старая)', () => {
    expect(lotSync({}, (f) => edit(f, LOT_HTML, /11 767 460 ₽ на 1 ноября/g, '11 767 470 ₽ на 1 ноября'))).toEqual([
      `[price-sync] ${LOT}: description: «11767470 ₽» ≠ price 11767460 (lotView)`,
    ]);
  });
  it('hero T07 — первая цена вне карточек: карточка до hero не подменяет его', () => {
    const P = 'zhk/tihiy-zaton/planirovki/3e-72m/index.html';
    const card = '<article class="plan-card"><p data-price>от 99 млн ₽</p></article>';
    expect(sync((f) => edit(f, P, '<p data-price="11767460">', `${card}<p data-price="11767460">`))).toEqual([]);
  });
  it('asOf: Dz price — положительная проверка (формы мимо asOf — ✗), <template> — нет; счётчик и «По данным на …»', () => {
    const P = 'zhk/tihiy-zaton/planirovki/3e-72m/index.html';
    const dz = (v: string) => sync((f) => edit(f, P, '</main>', `<p class="disclaimer" data-disclaimer="price">${v}</p></main>`));
    expect(dz('Цены на 1&nbsp;ноября 2026, не оферта.')).toEqual([]);
    // дата цен — сразу после «Цены [слово] [на]», с границей числа (ревью r3·10.11): не по формату — ✗ с фразой
    for (const [v, at] of [
      ['Цены на 01.11.2025, не оферта.', 'Цены на 01.11.2025'],
      ['Цены на 1 ноября, не оферта.', 'Цены на 1 ноября'],
      ['Цены на ноябрь 2026.', 'Цены на ноябрь 2026'],
    ])
      expect(dz(v), v).toEqual([`[price-sync] ${PLAN}: Dz price «${at}» ≠ asOf «1 ноября 2026»`]);
    expect(dz('Не оферта.')).toEqual([`[price-sync] ${PLAN}: Dz price без даты цен «1 ноября 2026» (asOf): «Не оферта.»`]);
    // дата вида той же Dz и «11 ноября» ⊃ «1 ноября» — не дата цен (ревью r3·10.11, мутант S3)
    const VIEW = 'Вид из окон — оценка по рельефу на 1 ноября 2026, не гарантия.';
    expect(dz(`Цены на 1 ноября 2026. ${VIEW}`)).toEqual([]);
    expect(dz(`Цены на 01.11.2025. ${VIEW}`)).toEqual([`[price-sync] ${PLAN}: Dz price «Цены на 01.11.2025» ≠ asOf «1 ноября 2026»`]);
    expect(dz(`Цены на ноябрь 2025. ${VIEW}`)).toEqual([`[price-sync] ${PLAN}: Dz price «Цены на ноябрь 2025» ≠ asOf «1 ноября 2026»`]);
    expect(dz('Цены 11 ноября 2026, не оферта.')).toEqual([`[price-sync] ${PLAN}: Dz price «Цены 11 ноября 2026» ≠ asOf «1 ноября 2026»`]);
    expect(dz(`${VIEW} Не оферта.`)).toEqual([
      `[price-sync] ${PLAN}: Dz price без даты цен «1 ноября 2026» (asOf): «${`${VIEW} Не оферта.`.slice(0, 60)}»`,
    ]);
    // «цена может измениться» — не дата цен; дата цен рядом — проверяется
    expect(dz('Цены на 1 ноября 2026, цена может измениться.')).toEqual([]);
    expect(dz('Цены актуальны на 1 ноября 2025.')).toEqual([
      `[price-sync] ${PLAN}: Dz price «Цены актуальны на 1 ноября 2025» ≠ asOf «1 ноября 2026»`,
    ]);
    expect(dz('Цена на 1 ноября 2025. Вид — на 1 ноября 2026.')).toEqual([
      `[price-sync] ${PLAN}: Dz price «Цена на 1 ноября 2025» ≠ asOf «1 ноября 2026»`,
    ]);
    expect(sync((f) => edit(f, P, '</main>', '<template><p data-disclaimer="price">Цены на 2 ноября 2026</p></template></main>'))).toEqual(
      [],
    );
    expect(
      sync((f) => {
        edit(f, 'zhk/tihiy-zaton/index.html', '</main>', '<p><span data-count>236 в продаже</span> · цены на 2 ноября 2026</p></main>');
        edit(f, LOT_HTML, '</main>', '<p>По данным на 2 ноября 2026 квартира забронирована.</p></main>');
      }),
    ).toEqual([
      `[price-sync] ${Z}: счётчик «236 в продаже · цены на 2 ноября 2026»: «на 2 ноября 2026» ≠ asOf «1 ноября 2026»`,
      `[price-sync] ${LOT}: «По данным на 2 ноября 2026» ≠ asOf «1 ноября 2026» (70 §70.14.6)`,
    ]);
  });
  it('description «{count} в N ЖК до X млн ₽»: счётчик и число ЖК — по выдаче, цена «до» — нет', () => {
    const T03 = 'zhk/tihiy-zaton/index.html';
    const stats = { statsFor: (t: string) => (t === 'T03' ? { min: 11_767_460, count: 236, zhks: 1 } : null) };
    const desc = (v: string) => sync((f) => edit(f, T03, '236 квартир от 11,8 млн ₽', v), stats);
    expect(desc('236 квартир в 1 ЖК до 18,75 млн ₽')).toEqual([]);
    expect(desc('235 квартир в 2 ЖК до 18,75 млн ₽')).toEqual([
      `[count-sync] ${Z}: description «235 …» ≠ в продаже 236`,
      `[count-sync] ${Z}: description «в 2 ЖК» ≠ ЖК выдачи 1`,
    ]);
  });
  it('ZhkCard на любой странице (T08 — «О ЖК»), не только T01/T02', () => {
    expect(sync((f) => edit(f, LOT_HTML, '</main>', `${zhkCard('от 11,9 млн ₽')}</main>`))).toEqual([
      `[price-sync] ${LOT}: ZhkCard tihiy-zaton: «от 11,9 млн ₽» ≠ минимум свободных 11767460`,
    ]);
  });
  it('«Сравнение ЖК» (cat-table--zhk) T02: квартиры, «от X», data-price строки — по ЖК × фасет страницы', () => {
    const row = (n = '236', price = 'от 11,8 млн ₽', attr = '11767460') =>
      `<div class="cat-table cat-table--zhk"><table><tr><th><a href="${Z}kvartiry/">«Тихий затон»</a></th>` +
      `<td class="cat-zk__n">${n}</td><td data-price="${attr}">${price}</td></tr></table></div>`;
    const o = {
      zhkFacetStats: (slug: string, facet: string | null) => (slug === 'tihiy-zaton' && !facet ? { count: 236, min: 11_767_460 } : null),
    };
    expect(sync((f) => edit(f, ZHK, '</main>', `${row()}</main>`), o)).toEqual([]);
    expect(sync((f) => edit(f, ZHK, '</main>', `${row('237', 'от 10,8 млн ₽', '11767461')}</main>`), o)).toEqual([
      '[count-sync] /zhk/: «Сравнение ЖК» tihiy-zaton: квартир «237» ≠ в продаже 236',
      '[price-sync] /zhk/: «Сравнение ЖК» tihiy-zaton: «от 10,8 млн ₽» ≠ минимум свободных 11767460',
      '[price-sync] /zhk/: «Сравнение ЖК» tihiy-zaton: data-price=11767461 ≠ минимум свободных 11767460',
    ]);
  });
  it('сводка портфеля T02: [data-count] со всеми очередями в продаже — все лоты; пара «квартир и таунхаусов» — тоже', () => {
    const o = {
      saleQueues: ['tz-1', 'tz-2'],
      statsFor: (t: string, p: { zhk?: string }) =>
        t === 'T15' ? { min: 9_800_000, count: 627 } : t === 'T03' && p.zhk === 'tihiy-zaton' ? { min: 11_767_460, count: 236 } : null,
    };
    /** Сводка в hero (секция с H1, 20 §20.6) или ниже — счётчиком со всеми очередями */
    const hero = (f: Files, html: string) => {
      edit(f, ZHK, '<main id="main"><h1>', '<main id="main"><section class="hero"><h1>');
      edit(f, ZHK, '</h1>', `</h1>${html}</section>`);
    };
    const span = (text: string, attr = '627', q = 'tz-1 tz-2') => `<p><span data-count="${attr}" data-queue="${q}">${text}</span></p>`;
    const cnt = (text: string, attr = '627', q = 'tz-1 tz-2') => sync((f) => hero(f, span(text, attr, q)), o);
    expect(cnt('627 в продаже: 625 квартир и 2 таунхауса')).toEqual([]);
    expect(cnt('672 в продаже: 625 квартир и 3 таунхауса', '628')).toEqual([
      '[count-sync] /zhk/: сводка портфеля: счётчик «672 в продаже: 625 квартир и 3 таунхауса» ≠ в продаже 627',
      '[count-sync] /zhk/: сводка портфеля: «625 квартир и 3 таунхауса» ≠ в продаже 627',
      '[count-sync] /zhk/: сводка портфеля: data-count=628 ≠ в продаже 627',
    ]);
    // сводка hero — по hero, а не по полноте data-queue (ревью r3·10.11: без очереди 627 → 614 молчало)
    expect(cnt('614 в продаже', '614', 'tz-1')).toEqual([
      '[count-sync] /zhk/: сводка портфеля: счётчик «614 в продаже» ≠ в продаже 627',
      '[count-sync] /zhk/: сводка портфеля: data-count=614 ≠ в продаже 627',
    ]);
    // вне hero: счётчик со всеми очередями — портфель, очереди одного ЖК — нет
    const below = (html: string) =>
      sync((f) => {
        hero(f, span('627 в продаже'));
        edit(f, ZHK, '</main>', `${html}</main>`);
      }, o);
    expect(below(span('236 в продаже', '236', 'tz-1'))).toEqual([]);
    expect(below(span('600 в продаже', '601'))).toEqual([
      '[count-sync] /zhk/: сводка портфеля: счётчик «600 в продаже» ≠ в продаже 627',
      '[count-sync] /zhk/: сводка портфеля: data-count=601 ≠ в продаже 627',
    ]);
    // T02 без сводки в hero — ✗ (20 §20.6); пара — по видам, если данные их знают
    expect(sync((f) => edit(f, ZHK, '</main>', `${span('627 в продаже')}</main>`), o)).toEqual([
      '[count-sync] /zhk/: сводка портфеля «{n} квартир в продаже» в hero не найдена (20 §20.6)',
    ]);
    const kinds = { ...o, statsFor: (t: string) => (t === 'T15' ? { min: 9_800_000, count: 627, flats: 625, th: 2 } : null) };
    expect(sync((f) => hero(f, span('627 в продаже: 624 квартиры и 3 таунхауса')), kinds)).toEqual([
      '[count-sync] /zhk/: сводка портфеля: «624 квартиры и 3 таунхауса» ≠ 625 квартир и 2 таунхаусов',
    ]);
  });
  // ── ревью r3·10.11: сверки «по разметке» не выключаются молча, границы каждой ветки (живые мутанты S2–S16) ──
  it('лот: старая цена в <s> и в карточке без data-lot (по её ссылке на лот) — по lotView (S9)', () => {
    const card = (html: string) => lotSync({}, (f) => edit(f, LOT_HTML, '</main>', `${html}</main>`));
    // <s> — старая цена: первой в карточке она не «цена лота» (мутант «только <del>» её ловит как price)
    expect(
      card('<article class="lot-card" data-lot="tz-k4-101"><s data-price>12 000 000 ₽</s> <p data-price>11 767 460 ₽</p></article>'),
    ).toEqual([]);
    expect(card('<article class="lot-card" data-lot="tz-k4-101"><s data-price>12 100 000 ₽</s></article>')).toEqual([
      `[price-sync] ${LOT}: лот tz-k4-101: «12 100 000 ₽» ≠ priceOld 12000000 (lotView)`,
    ]);
    // карточка без data-lot — лот по её ссылке (ревью r3·10.11: цена −400 ₽ молчала); две ссылки на разные лоты — не сверяем
    expect(card(`<article class="lot-card"><a href="${K2}">Кв. 102</a><p data-price>11 899 600 ₽</p></article>`)).toEqual([
      `[price-sync] ${LOT}: лот tz-k4-102: «11 899 600 ₽» ≠ price 11900000 (lotView)`,
    ]);
    expect(card(`<li><a href="${K2}">Кв. 102</a> <span data-price>11 900 000 ₽</span></li>`)).toEqual([]);
    expect(card(`<li><a href="${K2}">102</a> <a href="${LOT}">101</a> <span data-price>1 ₽</span></li>`)).toEqual([]);
  });
  it('лот: факты description и title T08 — №, площадь, этаж из, корпус, «млн ₽» — по lotView; старая цена — можно (S7)', () => {
    const desc = (from: string, to: string) => lotSync({}, (f) => edit(f, LOT_HTML, from, to));
    expect(desc('35,8 м², 1-й этаж из 9, корпус 4', '35,8 м², 1-й этаж из 9, корпус 4')).toEqual([]);
    expect(desc('Студия № 101, 35,8 м², 1-й этаж из 9, корпус 4', 'Студия № 102, 89,5 м², 4-й этаж из 7, корпус 2')).toEqual([
      `[price-sync] ${LOT}: description: «№ 102» ≠ № 101 (lotView)`,
      `[price-sync] ${LOT}: description: «89,5 м²» ≠ площадь 35.8 (lotView)`,
      `[price-sync] ${LOT}: description: «4-й этаж» ≠ этаж 1 (lotView)`,
      `[price-sync] ${LOT}: description: «этаж из 7» ≠ этажей 9 (lotView)`,
      `[price-sync] ${LOT}: description: «корпус 2» ≠ корпус 4 (lotView)`,
    ]);
    expect(desc('11 767 460 ₽ на 1 ноября', '11,8 млн ₽ на 1 ноября')).toEqual([]);
    expect(desc('11 767 460 ₽ на 1 ноября', '29,7 млн ₽ на 1 ноября')).toEqual([
      `[price-sync] ${LOT}: description: «29,7 млн ₽» ≠ price 11767460 (lotView)`,
    ]);
    // старая цена в description — цена лота до скидки, не ошибка
    expect(desc('11 767 460 ₽ на 1 ноября', '11 767 460 ₽ (было 12 000 000 ₽) на 1 ноября')).toEqual([]);
    expect(desc('<title>Студия № 101, 35,8 м²', '<title>Студия № 101, 36,8 м²')).toEqual([
      `[price-sync] ${LOT}: title: «36,8 м²» ≠ площадь 35.8 (lotView)`,
    ]);
  });
  it('lotFactIssues: таунхаус — блок и участок; площадь с допуском округления', () => {
    const th = { price: 50_000_000, old: null, ppm: 1, upgrades: [], number: 7, area: 182.24, korpus: 3, plot: 312 };
    expect(lotFactIssues('Таунхаус № 7, 182,2 м², участок 3,1 сот., блок 3. 50 000 000 ₽', th)).toEqual([]);
    expect(lotFactIssues('Таунхаус № 7, 182,3 м², участок 3,2 сот., блок 4. 50 000 001 ₽', th)).toEqual([
      '«182,3 м²» ≠ площадь 182.24',
      '«блок 4» ≠ корпус 3',
      '«участок 3,2 сот.» ≠ 3.1',
      '«50000001 ₽» ≠ price 50000000',
    ]);
  });
  it('ZhkCard presale: квартиры и ТХ очередей — zhkView (ревью r3·10.11: «90 квартир и 21 таунхаус» вместо 102 молчало)', () => {
    const o = {
      statsFor: () => null,
      presaleOf: (slug: string) => (slug === 'tihiy-zaton' ? { count: 102, flats: 90, th: 12, min: 28_569_640 } : null),
    };
    const card = (count: string, attr = '102') =>
      sync((f) => edit(f, ZHK, '</main>', `${zhkCard('от 28,6 млн ₽', count, 'data-price="28569640"', `data-count="${attr}"`)}</main>`), o);
    expect(card('90 квартир и 12 таунхаусов со старта продаж')).toEqual([]);
    expect(card('90 квартир и 21 таунхаус со старта продаж', '111')).toEqual([
      '[count-sync] /zhk/: ZhkCard tihiy-zaton: счётчик «90 квартир и 21 таунхаус со старта продаж» ≠ в продаже 102',
      '[count-sync] /zhk/: ZhkCard tihiy-zaton: «90 квартир и 21 таунхаус» ≠ 90 квартир и 12 таунхаусов',
      '[count-sync] /zhk/: ZhkCard tihiy-zaton: data-count=111 ≠ в продаже 102',
    ]);
  });
  it('счётчик без существительного и с несколькими числами — △ «не разобран», не ✗ и не тишина', () => {
    const all = sync((f) => edit(f, ZHK, '</main>', `${zhkCard(undefined, '45 · 2')}</main>`), {}, {}, true);
    expect(all).toEqual(['△ [count-sync] /zhk/: ZhkCard tihiy-zaton: счётчик «45 · 2» не разобран']);
    // «Корпус 2 · 236 в продаже» — число при существительном, не первое
    expect(sync((f) => edit(f, ZHK, '</main>', `${zhkCard(undefined, 'Корпус 2 · 236 в продаже')}</main>`))).toEqual([]);
  });
  it('description: счёт и цена, которые countFrom не разобрал, — △ (ревью r3·10.11: «, от», «по цене от» молчали)', () => {
    const T03 = 'zhk/tihiy-zaton/index.html';
    const desc = (v: string) => sync((f) => edit(f, T03, '236 квартир от 11,8 млн ₽', v), {}, {}, true);
    expect(desc('236 квартир, от 11,8 млн ₽')).toEqual([]);
    expect(desc('236 квартир — от 11,8 млн руб.')).toEqual([]);
    expect(desc('236 квартир по цене от 11,8 млн рублей')).toEqual([]);
    expect(desc('235 квартир, по цене от 11,8 млн ₽')).toEqual([`[count-sync] ${Z}: description «235 …» ≠ в продаже 236`]);
    expect(desc('236 квартир; цены начинаются с 11,8 млн ₽')[0]).toMatch(
      /^△ \[count-sync\] \/zhk\/tihiy-zaton\/: description: счёт и цена не разобраны — «/,
    );
  });
  /** T16 /kvartiry/1-komnatnye/ с «Сравнением ЖК»: ЖК × фасет — 48 от 14,4 млн; весь ЖК — 236 от 11,8 */
  const T16 = 'kvartiry/1-komnatnye/index.html';
  const t16 = (main: string) => (f: Files) => {
    f[T16] = page({
      path: '/kvartiry/1-komnatnye/',
      title: '1-комнатные квартиры в новостройках · демо',
      h1: '1-комнатные квартиры',
      main,
    });
  };
  const facetStats = {
    zhkFacetStats: (slug: string, facet: string | null) =>
      slug !== 'tihiy-zaton' ? null : facet === '1-komnatnye' ? { count: 48, min: 14_360_000 } : { count: 236, min: 11_767_460 },
  };
  const cmpRow = (n = '48', price = 'от 14,4 млн ₽', cls = 'cat-table__n', href = `${Z}kvartiry/1-komnatnye/`) =>
    `<tr><th><a href="${href}">«Тихий затон»</a></th><td class="${cls}">${n}</td><td data-price>${price}</td></tr>`;
  it('«Сравнение ЖК» T16: без класса — по строке ЖК; ячейка без cat-zk__n; ЖК × фасет страницы (S14, S15)', () => {
    const cmp = (rows: string) => sync(t16(`<table>${rows}</table>`), facetStats);
    expect(cmp(cmpRow())).toEqual([]);
    expect(cmp(cmpRow('47', 'от 14,5 млн ₽'))).toEqual([
      '[count-sync] /kvartiry/1-komnatnye/: «Сравнение ЖК» tihiy-zaton: квартир «47» ≠ в продаже 48',
      '[price-sync] /kvartiry/1-komnatnye/: «Сравнение ЖК» tihiy-zaton: «от 14,5 млн ₽» ≠ минимум свободных 14360000',
    ]);
    // строка без числа и без цены — ✗ по каждой ячейке, а не тишина
    expect(cmp(`<tr><th><a href="${Z}kvartiry/1-komnatnye/">ТЗ</a></th><td>—</td><td data-price>от 14,4 млн ₽</td></tr>`)).toEqual([
      '[count-sync] /kvartiry/1-komnatnye/: «Сравнение ЖК» tihiy-zaton: нет ячейки с числом квартир',
    ]);
  });
  it('«Сравнение ЖК» T16 обязательно (20 §20.8.1 блок 6): нет строк ЖК — ✗; строка лота со ссылкой на ЖК — не она', () => {
    const NONE =
      '[count-sync] /kvartiry/1-komnatnye/: «Сравнение ЖК» не распознано: нет строки ЖК со ссылкой, числом квартир и [data-price] (20 §20.8.1 блок 6)';
    expect(sync(t16('<p>Текст.</p>'), facetStats)).toEqual([NONE]);
    const lotRow = `<tr><td><a href="${LOT}">Студия № 101</a> · <a href="${Z}">ЖК</a></td><td>1</td><td data-price>11 767 460 ₽</td></tr>`;
    expect(sync(t16(`<table>${lotRow}</table>`), facetStats)).toEqual([NONE]);
    // с классом cat-table--zhk — и на T02 (там строк без класса не ищем: «Сравнение проектов» complex — другие столбцы)
    expect(sync((f) => edit(f, ZHK, '</main>', `<table>${cmpRow('612', '11,8')}</table></main>`), facetStats)).toEqual([]);
  });
  it('PlanCard: «1 234 свободно» — число с разрядами целиком (S16)', () => {
    const K = 'zhk/tihiy-zaton/kvartira/k4-101/index.html';
    const o = { planStats: () => ({ state: 'sale', min: 11_767_460, count: 1234 }) };
    const card = (free: string) =>
      sync((f) => edit(f, K, '</main>', `${planCard(undefined, free)}</main>`), o).filter((e) => e.includes('PlanCard'));
    expect(card('1 234 свободно')).toEqual([]);
    expect(card('234 свободно')).toEqual([`[count-sync] ${LOT}: PlanCard tz-3e-72m: «234 свободно» ≠ freeCount 1234`]);
  });
});

describe('seo-assert: границы правил r2 (живые мутанты ревью r1·10.11)', () => {
  it('normalize: U+3000 — пробел; foldHomoglyphs: каждая латинская буква HOMO в смешанном слове → кириллица', () => {
    expect(normalize('ипотека\u3000от 6\u3000%')).toBe('ипотека от 6 %');
    const lat = 'aceopxykmthbABCEHKMOPTXY';
    const cyr = 'асеорхукмтнвАВСЕНКМОРТХУ';
    expect([...lat].map((c) => foldHomoglyphs(`ж${c}`))).toEqual([...cyr].map((c) => `ж${c}`));
    expect(foldHomoglyphs('price')).toBe('price'); // слово одной латиницы не трогаем
    expect(adHits('Ставка пpоцента 6 % годовых').length).toBeGreaterThan(0);
  });
  it('countFrom: «N квартир», «N квартир и M таунхаусов», «N квартир в K ЖК», «N в продаже» + «от X млн ₽»', () => {
    expect(countFrom('236 квартир от 11,8 млн ₽ на 1 ноября 2026')).toEqual({
      count: 236,
      zhks: undefined,
      dir: 'от',
      price: { mln: 11.8 },
      mln: '11,8',
    });
    expect(countFrom('11 квартир и 2 таунхауса в продаже от 15,8 млн ₽')?.count).toBe(13);
    expect(countFrom('2 таунхауса и 11 квартир от 15,8 млн ₽')?.count).toBe(13); // любой порядок (ревью r2·10.11)
    expect(countFrom('4 ЖК, 625 квартир и 2 таунхауса от 9,8 млн ₽')?.count).toBe(627);
    expect(countFrom('1 236 квартир от 9,8 млн ₽')?.count).toBe(1236); // разряды — одно число
    expect(countFrom('52 квартиры в 2 ЖК от 9,8 млн ₽')).toMatchObject({ count: 52, zhks: 2 });
    expect(countFrom('4 в продаже от 11,8 млн ₽')?.count).toBe(4);
    // лимит программы «до X»: сверяется счётчик и «в N ЖК», цена — нет
    expect(countFrom('261 квартира в 3 ЖК до 18,75 млн ₽')).toEqual({ count: 261, zhks: 3, dir: 'до', price: null, mln: '18,75' });
    expect(countFrom('старт продаж — 14 ноября 2026, цены от 28,6 млн ₽')).toBeNull();
    // разделители и рубли словом (ревью r3·10.11)
    for (const v of [
      '236 квартир, от 11,8 млн ₽',
      '236 квартир — от 11,8 млн ₽',
      '236 квартир по цене от 11,8 млн ₽',
      '236 квартир от 11,8 млн руб.',
      '236 в продаже: от 11,8 млн рублей',
    ])
      expect(countFrom(v), v).toMatchObject({ count: 236, dir: 'от', mln: '11,8' });
    expect(countFromMissed('236 квартир; цены с 11,8 млн ₽')).toBe(true);
    expect(countFromMissed('236 квартир от 11,8 млн ₽')).toBe(false);
    expect(countFromMissed('старт продаж — 14 ноября, цены от 28,6 млн ₽')).toBe(false); // счёта нет
  });
  it('countOf: первое число с разрядами; «N квартир и M таунхаусов» в любом порядке — сумма (ревью r2·10.11)', () => {
    expect(countOf('236 в продаже · 2 очереди')).toBe(236);
    expect(countOf('1 236 в продаже')).toBe(1236);
    expect(countOf('1\u202f236 в продаже')).toBe(1236);
    expect(countOf('627 в продаже: 625 квартир и 2 таунхауса')).toBe(627);
    expect(countOf('230 квартир и 6 таунхаусов в продаже')).toBe(236);
    expect(countOf('2 таунхауса и 11 квартир')).toBe(13);
    expect(countOf('11 квартир и 2 квартиры')).toBe(11); // одно слово дважды — не пара
    expect(countOf('свободных нет')).toBeUndefined();
    // число при существительном, а не первое число строки (ревью r3·10.11)
    expect(countOf('Корпус 2 · 45 в продаже')).toBe(45);
    expect(countOf('в 3 ЖК 261 квартира')).toBe(261);
    expect(countOf('2026 год: 236 квартир')).toBe(236);
    expect(countOf('4 свободно')).toBe(4);
    expect(countOf('Очередь 2: 12 лотов')).toBe(12);
    expect(countOf(' 627 ')).toBe(627); // одно число без существительного
    expect(countOf('45 · 2')).toBeUndefined(); // несколько чисел без существительного — не разобрано
    // пара — только если она первая из счётных выражений (S2)
    expect(countOf('627 в продаже: 625 квартир и 3 таунхауса')).toBe(627); // пара 628 — не первая
    expect(countOf('Корпус 1: 230 квартир и 6 таунхаусов')).toBe(236);
  });
  it('pairOf: виды по словам в любом порядке; одно слово дважды — null', () => {
    expect(pairOf('90 квартир и 12 таунхаусов со старта')).toMatchObject({ flats: 90, th: 12, text: '90 квартир и 12 таунхаусов' });
    expect(pairOf('12 таунхаусов и 90 квартир')).toMatchObject({ flats: 90, th: 12 });
    expect(pairOf('11 квартир и 2 квартиры')).toBeNull();
    expect(pairOf('236 в продаже')).toBeNull();
  });
  it('priceDates: дата сразу после «Цены [слово] [на]», граница числа; дата вида и «цена может …» — не она', () => {
    expect(priceDates('Цены на 1 ноября 2026. Вид из окон — оценка по рельефу на 1 ноября 2026')).toEqual([
      { date: '1 ноября 2026', text: 'Цены на 1 ноября 2026' },
    ]);
    expect(priceDates('Цены на 11 ноября 2026')).toEqual([{ date: '11 ноября 2026', text: 'Цены на 11 ноября 2026' }]);
    expect(priceDates('Цены актуальны на 1 ноября 2025')).toEqual([{ date: '1 ноября 2025', text: 'Цены актуальны на 1 ноября 2025' }]);
    expect(priceDates('Цены на 01.11.2025, не оферта')).toEqual([{ date: null, text: 'Цены на 01.11.2025' }]);
    expect(priceDates('Цены на 1 ноября 20261')).toEqual([{ date: null, text: 'Цены на 1 ноября 20261' }]); // граница года
    expect(priceDates('Цена может измениться. Ценность — в виде.')).toEqual([]);
    expect(priceDates('Вид — на 1 ноября 2026')).toEqual([]);
  });
  it('[og] article:*_time: смещение обязательно; modified = published — можно; modified в день эпохи — можно, позже — нет', () => {
    const N = '/novosti/fasady/';
    const news = (mt: string) =>
      gate((f) => {
        f['novosti/fasady/index.html'] = page({
          path: N,
          title: 'Фасады первой очереди · демо',
          h1: 'Фасады',
          main: '<p>Текст.</p>',
          head: `<meta property="article:modified_time" content="${mt}">`,
          ogImage: 'razdel-novosti',
        });
      }).errors.filter((e) => e.startsWith('[og]') && e.includes(N));
    expect(news('2026-10-29T10:00:00')).toEqual([`[og] ${N}: article:modified_time «2026-10-29T10:00:00» не ISO 8601 со смещением`]);
    expect(news('2026-10-28T00:00:00+03:00')).toEqual([]);
    expect(news('2026-11-01T09:00:00+03:00')).toEqual([]);
    expect(news('2026-11-02T09:00:00+03:00')).toEqual([
      `[og] ${N}: article:modified_time 2026-11-02T09:00:00+03:00 позже эпохи 2026-11-01`,
    ]);
  });
  it('lastmodRule: ветка на шаблон — свой источник побеждает (T03 документы, T07 без concept, T16 sdacha.md, T22/T23a updatedDate)', () => {
    const root = writeSite({
      'src/content/pages/kvartiry/sdacha.md': "---\nupdatedDate: '2026-10-27'\n---\n",
      'src/content/pages/kvartiry/index.md': "---\nupdatedDate: '2026-10-08'\n---\n",
      'src/content/pages/kontakty.md': "---\nupdatedDate: '2026-10-09'\n---\n",
      'src/content/news/a.md': "---\ndate: '2026-10-01'\nupdatedDate: '2026-10-21'\n---\n",
      'src/content/guides/b.md': "---\ndate: '2026-10-02'\nupdatedDate: '2026-10-22'\n---\n",
    });
    dirs.push(root);
    type Lot = { projectId: string; floorPlanId: string; saleState: string; kind: string; facets: string[]; updatedAt: string };
    const lots: Lot[] = [
      { projectId: 'tz', floorPlanId: 'p1', saleState: 'sale', kind: 'apartment', facets: ['studii'], updatedAt: '2026-10-05' },
      { projectId: 'tz', floorPlanId: 'p1', saleState: 'concept', kind: 'apartment', facets: [], updatedAt: '2026-10-25' },
      { projectId: 'tz', floorPlanId: 'p2', saleState: 'sale', kind: 'townhouse', facets: ['sdacha-2027'], updatedAt: '2026-10-06' },
    ];
    const idx = {
      lotsOf: (q: { projectId?: string; floorPlanId?: string; facet?: string; kind?: string; scope?: string }) =>
        lots.filter(
          (l) =>
            (q.scope === 'all' || l.saleState !== 'concept') &&
            (!q.projectId || l.projectId === q.projectId) &&
            (!q.floorPlanId || l.floorPlanId === q.floorPlanId) &&
            (!q.kind || l.kind === q.kind) &&
            (!q.facet || l.facets.includes(q.facet)),
        ),
      publishedOffers: () => [
        { id: 'a', start: '2026-10-11' },
        { id: 'b', start: '2026-10-12' },
      ],
    };
    const cat = {
      projects: [{ id: 'tz', slug: 'tihiy-zaton', construction: [{ date: '2026-10-10' }] }],
      documents: [{ projectId: 'tz', date: '2026-10-28' }],
    };
    const lm = lastmodRule({ idx, cat, root, epoch: '2026-11-01' } as never);
    const at = (path: string, t: string, ctx: Record<string, string> = {}) => lm({ path, t, ctx })?.date ?? null;
    expect({
      T03: at('/zhk/tihiy-zaton/', 'T03'),
      T04: at('/zhk/tihiy-zaton/kvartiry/', 'T04'),
      T05: at('/zhk/tihiy-zaton/kvartiry/studii/', 'T05', { facet: 'studii' }),
      T05t: at('/zhk/tihiy-zaton/taunhausy/', 'T05t'),
      T07: at('/zhk/tihiy-zaton/planirovki/p1/', 'T07', { plan: 'p1' }),
      T15: at('/kvartiry/', 'T15'),
      T16: at('/kvartiry/sdacha-2027/', 'T16', { facet: 'sdacha-2027' }),
      T11: at('/zhk/tihiy-zaton/hod-stroitelstva/', 'T11'),
      T24: at('/hod-stroitelstva/', 'T24'),
      T19: at('/akcii/', 'T19'),
      T22: at('/novosti/a/', 'T22'),
      T23a: at('/zhurnal/b/', 'T23a'),
      T27: at('/kontakty/', 'T27'),
    }).toEqual({
      T03: '2026-10-28', // документы
      T04: '2026-10-06',
      T05: '2026-10-05',
      T05t: '2026-10-06',
      T07: '2026-10-05', // concept-лот (10-25) не в счёт
      T15: '2026-10-08', // текст подборки свежее лотов
      T16: '2026-10-27', // sdacha-YYYY → sdacha.md
      T11: '2026-10-10',
      T24: '2026-10-10',
      T19: '2026-10-12',
      T22: '2026-10-21', // updatedDate раньше date
      T23a: '2026-10-22',
      T27: '2026-10-09',
    });
  });
});

describe('seo-assert: заглушки D125 для e2e (ревью r2·10.11 P1-1)', () => {
  const TODO = ['TODO', '('].join(''); // метка §7.4 из частей: zone-guard считает их в файлах зоны
  /** Корень рабочей копии с Raschet.astro: с меткой buy — заглушка, без неё — настоящий компонент */
  const rootWith = (raschet: string) => {
    const root = writeSite({ 'src/components/buy/Raschet.astro': raschet });
    dirs.push(root);
    return root;
  };
  const AD = (n: { attrs: Record<string, string> }) => n.attrs['data-ad'] === 'mortgage';
  const html = (body: string) => `<!doctype html><html><body><main>${body}</main></body></html>`;
  const STUB = html('<section id="raschet" data-ad="mortgage"><p>Калькулятор появится вместе с зоной buy.</p></section>');
  it('Raschet.astro с меткой buy — skip «заглушка buy (D125)»; без метки, на интеграции, вне заглушки — проверка', () => {
    const stubs = loadStubs(rootWith(`---\n// ${TODO}buy): заглушка <Raschet>\n---`), 'lot');
    expect(stubOfHtml(STUB, AD, stubs)).toBe('заглушка buy (D125, buy/Raschet.astro)');
    expect(stubOfHtml(STUB, AD, loadStubs(rootWith('---\n// Raschet buy\n---'), 'lot'))).toBeNull();
    expect(stubOfHtml(STUB, AD, stubs, true)).toBeNull(); // интеграция: заглушка — ✗
    expect(stubOfHtml(STUB, AD, loadStubs(rootWith(`---\n// ${TODO}buy): заглушка\n---`), 'buy'))).toBeNull(); // своя метка
    // свой блок раскрытия рядом с заглушкой (Г1 content) — проверяется
    const mixed = html('<section id="raschet" data-ad="mortgage"></section><aside data-ad="mortgage"><p>6 %</p></aside>');
    expect(stubOfHtml(mixed, AD, stubs)).toBeNull();
    expect(stubOfHtml(html('<p>нет блока</p>'), AD, stubs)).toBeNull();
    // клон в <template> не в счёт
    expect(stubOfHtml(`${STUB}<template><aside data-ad="mortgage"></aside></template>`, AD, stubs)).not.toBeNull();
  });
  it('источник заглушки — по шаблону страницы (ревью r3·10.11): <Raschet> — T07/T08; Г1 — content/GuideRaschet вместо buy', () => {
    const lotStub = loadStubs(rootWith(`---\n// ${TODO}buy): заглушка <Raschet>\n---`), 'content');
    // section#raschet на Г1 (T23a) рисует не <Raschet>: эта запись к ней не относится
    expect(stubOfHtml(STUB, AD, lotStub, false, 'T23a')).toBeNull();
    expect(stubOfHtml(STUB, AD, lotStub, false, 'T08')).toBe('заглушка buy (D125, buy/Raschet.astro)');
    const guide = (src: string, zone: string) => {
      const root = writeSite({ 'src/components/content/GuideRaschet.astro': src });
      dirs.push(root);
      return loadStubs(root, zone);
    };
    const WHY = 'заглушка buy (D125, content/GuideRaschet.astro вместо buy/MortgageSection.astro)';
    // файл content с меткой buy — заглушка buy при любой зоне прогона (content и buy его не исправят), на Г1 — по факту
    expect(stubOfHtml(STUB, AD, guide(`---\n// ${TODO}buy): заглушка\n---`, 'content'), false, 'T23a')).toBe(WHY);
    expect(stubOfHtml(STUB, AD, guide(`---\n// ${TODO}buy): заглушка\n---`, 'buy'), false, 'T23a')).toBe(WHY);
    expect(stubOfHtml(STUB, AD, guide(`---\n// ${TODO}buy): заглушка\n---`, 'content'), false, 'T08')).toBeNull();
    // без метки (buy влит: MortgageSection на месте) и на интеграции — проверка
    expect(stubOfHtml(STUB, AD, guide('---\n// блок расчёта Г1\n---', 'content'), false, 'T23a')).toBeNull();
    expect(stubOfHtml(STUB, AD, guide(`---\n// ${TODO}buy): заглушка\n---`, 'content'), true, 'T23a')).toBeNull();
  });
  it('zoneOfEnv: QA_ZONE; иначе зона, чьи эталоны — ровно QA_DELIVERED; без сдачи — null', () => {
    const zones = loadZones(JSON.parse(readFileSync(join(SITE_DIR_TEST, 'scripts/zones.json'), 'utf8'))) as Record<
      string,
      { templates: string[] }
    >;
    expect(zoneOfEnv({ QA_ZONE: 'lot', QA_DELIVERED: 'T01' })).toBe('lot');
    expect(zoneOfEnv({ QA_DELIVERED: zones.lot!.templates.join(',') })).toBe('lot');
    expect(zoneOfEnv({ QA_DELIVERED: [...zones.catalog!.templates].reverse().join(', ') })).toBe('catalog');
    expect(zoneOfEnv({ QA_DELIVERED: zones.lot!.templates.slice(1).join(',') })).toBeNull();
    expect(zoneOfEnv({ QA_DELIVERED: '' })).toBeNull();
    expect(zoneOfEnv({})).toBeNull();
  });
  it('ppmOfText: «323 тыс. ₽/м²» — тысячи, «323 456 ₽/м²» — рубли; без ₽/м² — null', () => {
    expect(ppmOfText('323 тыс. ₽/м²')).toEqual({ k: 323 });
    expect(ppmOfText('323 456 ₽ / м²')).toEqual({ rub: 323456 });
    expect(ppmOfText('27 737 110 ₽')).toBeNull();
  });
});

describe('seo-assert: asOf словами без « года» (D135, письмо core — интеграция r1)', () => {
  it('dateText() с «года» и без — одна дата для «на {d}»; NBSP типографа — пробел', () => {
    expect(asOfWords('1\u00a0ноября 2026\u00a0года')).toBe('1 ноября 2026');
    expect(asOfWords('1 ноября 2026')).toBe('1 ноября 2026');
    // «года» — только хвост: середина строки не трогается
    expect(asOfWords('года 1 ноября 2026')).toBe('года 1 ноября 2026');
  });
});

describe('seo-assert: выход гейта после слива вывода (accept qa-gates, интеграция r1)', () => {
  it('exitFlushed: 20 000 строк в трубу, читатель отстаёт — итоговая строка на месте, код выхода сохранён', async () => {
    const lib = join(fileURLToPath(new URL('.', import.meta.url)), 'seo-assert.mjs');
    // строки — в трубу, которую родитель пока не читает (буфер полон, остаток — в очереди процесса); «готово» — в stderr
    const code = `import { exitFlushed } from ${JSON.stringify(lib)};
for (let i = 0; i < 20000; i++) console.log('✗ [x] строка ' + i + ' ' + 'x'.repeat(100));
console.log('ИТОГ');
process.stderr.write('READY\\n');
exitFlushed(3);`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
    const closed = new Promise<number | null>((r) => child.on('close', r));
    let err = '';
    await new Promise<void>((r) => {
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (d: string) => {
        err += d;
        if (err.includes('READY')) r();
      });
      child.on('close', () => r());
    });
    // читатель отстаёт: process.exit() здесь потерял бы всё, что не влезло в буфер трубы
    await new Promise((r) => setTimeout(r, 200));
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d: string) => (out += d));
    expect(await closed).toBe(3);
    const lines = out.trim().split('\n');
    expect(lines.length).toBe(20001);
    expect(lines.at(-1)).toBe('ИТОГ');
  });
});
