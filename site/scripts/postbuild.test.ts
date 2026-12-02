import { describe, expect, it } from 'vitest';
import {
  BOOT_MAX,
  fixAnimationTimeline,
  fixHyphens,
  fuseRule,
  LAYER_ORDER,
  injectFuse,
  injectH1Sep,
  injectLayerOrder,
  OPT_CSS,
  hasClass,
  injectOptCss,
  optCss,
  inlineBoot,
  mainJpegs,
  orphans,
  pageHashes,
  rewriteCsp,
  sitemapImages,
  staticImportsOf,
} from './postbuild.mjs';
import { stripPreloadHelper } from './no-preload-helper.mjs';

const page = (head: string, body = '') =>
  `<!doctype html><html lang="ru"${head}><head><meta http-equiv="content-security-policy" content="default-src 'self'; script-src 'self' 'sha256-old='; style-src 'self' 'sha256-old='"><style>a{}</style></head><body>${body}</body></html>`;

describe('postbuild: L1 boot инлайн (шаг 0)', () => {
  const html = '<body><p>x</p><script type="module" src="/_astro/Base.abc.js"></script></body>';
  it('встраивает точку входа и переписывает пути динамических импортов', () => {
    const r = inlineBoot(html, () => 'let f=()=>import(`./frame.x1.js`),g=()=>import("./tab-set.x2.js");');
    expect(r.warn).toBeUndefined();
    expect(r.html).toContain(
      '<script type="module">let f=()=>import(`/_astro/frame.x1.js`),g=()=>import("/_astro/tab-set.x2.js");</script>',
    );
  });
  it('статические импорты или > 0,8 КБ br — остаётся внешним с предупреждением', () => {
    expect(inlineBoot(html, () => 'import"./a.js";').warn).toMatch(/статические/);
    const big = Array.from({ length: 400 }, (_, i) => `v${i}=${Math.sin(i)}`).join(';');
    const r = inlineBoot(html, () => big);
    expect(r.warn).toMatch(String(Math.round(BOOT_MAX * 10) / 10));
    expect(r.html).toBe(html);
  });
  it('размер — того, что ушло в HTML (пути /_astro/…), и имя точки входа для удаления из dist', () => {
    const code = 'let f=()=>import("./frame.x1.js"),g=()=>import("./tab-set.x2.js");';
    const r = inlineBoot(html, () => code);
    expect(r.entry).toBe('Base.abc.js');
    expect(r.size).toBeGreaterThan(0);
    expect(r.size).toBe(inlineBoot(html, () => code.replace(/\.\//g, '/_astro/')).size);
  });
  it('staticImportsOf видит import и from, но не import()', () => {
    expect(staticImportsOf('import"./a.js";export{x}from"./b.js";import("./c.js")')).toEqual(['./a.js', './b.js']);
  });
});

describe('no-preload-helper', () => {
  it('убирает регион хелпера, импорт, экспорт и обёртки вызовов', () => {
    const code = [
      '// \\0vite/preload-helper.js',
      'var __vitePreload = function preload() {};',
      '',
      '// src/components/layout/boot.ts',
      'var a = () => __vitePreload(() => import("./frame.!~{001}~.js"), __VITE_PRELOAD__);',
      'export { __vitePreload as t };',
      '',
    ].join('\n');
    const out = stripPreloadHelper(code) ?? '';
    expect(out).not.toMatch(/__vitePreload|preload-helper|__VITE_PRELOAD__/);
    expect(out).toContain('// src/components/layout/boot.ts\nvar a = () => import("./frame.!~{001}~.js");');
    expect(
      stripPreloadHelper(
        'import { t as __vitePreload } from "./boot.js";\nconst m = () => __vitePreload(() => import("./motion.js"), __VITE_PRELOAD__);\n',
      ),
    ).toBe('const m = () => import("./motion.js");\n');
    expect(stripPreloadHelper('let x = 1;')).toBeNull();
  });
  it('формы Vite 8: __vite__mapDeps, [], void 0, .then и async-фабрика — без хелпера и объявления mapDeps', () => {
    const code = [
      'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/a.css"])))=>i.map(i=>d[i]);',
      'import { t as __vitePreload } from "./boot.js";',
      'const a = () => __vitePreload(() => import("./a.js"), __vite__mapDeps([0]));',
      'const b = () => __vitePreload(() => import("./b.js").then((m) => m.open("x, y")), __VITE_PRELOAD__);',
      'const c = () => __vitePreload(async () => { const { q } = await import(`./c.js`); return { q }; }, []);',
      'const d = () => __vitePreload(() => import("./d.js"), void 0);',
      '',
    ].join('\n');
    expect(stripPreloadHelper(code)).toBe(
      [
        'const a = () => import("./a.js");',
        'const b = () => (() => import("./b.js").then((m) => m.open("x, y")))();',
        'const c = () => (async () => { const { q } = await import(`./c.js`); return { q }; })();',
        'const d = () => import("./d.js");',
        '',
      ].join('\n'),
    );
  });
  it('незнакомая форма вызова — null (чанк остаётся как есть)', () => {
    expect(stripPreloadHelper('const a = __vitePreload(load, __VITE_PRELOAD__);')).toBeNull();
    expect(stripPreloadHelper('const a = __vitePreload(() => import("./a.js"), deps, extra);')).toBeNull();
  });
});

describe('postbuild: дефисы (шаг 1)', () => {
  it('U+2011 в заголовке и ссылке — span.nowrap с обычным дефисом; в title и атрибутах — обычный дефис', () => {
    const out = fixHyphens(
      '<html><head><title>2\u2011комнатная</title></head><body><h1>2\u2011комнатная</h1><img alt="евро\u20112"></body></html>',
    );
    expect(out).toContain('<title>2-комнатная</title>');
    expect(out).toContain('<h1><span class="nowrap">2-комнатная</span></h1>');
    expect(out).toContain('alt="евро-2"');
  });
  it('скрипты и SVG не трогает', () => {
    const src = '<body><script>a-b-c</script><svg><text>2-к</text></svg></body>';
    expect(fixHyphens(src)).toBe(src);
  });
});

describe('postbuild: знак между частями H1 (шаг 1b, ревью r1 seo № 2)', () => {
  const h1 = (main: string, rest: string) =>
    `<main><h1 class="x"> <span class="main">${main}</span> <span class="rest">${rest}</span> </h1></main><h1>второй</h1>`;
  const text = (html: string) =>
    (/<h1[\s\S]*?<\/h1>/.exec(html)?.[0] ?? '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  it('«.» перед прописной, «,» перед цифрой и не предлогом, с предлога — без знака; второй <h1> не трогаем', () => {
    const t01 = injectH1Sep(h1('Дом с горизонтом', '<span>Новостройки <span class="nowrap">бизнес-</span></span>'));
    // знак — в конце .main строчным элементом: innerText = textContent (e2e pages-structure)
    expect(t01).toContain('<span class="main">Дом с горизонтом<span class="h1-sep">.</span></span> <span class="rest">');
    expect(text(t01)).toBe('Дом с горизонтом. Новостройки бизнес-');
    expect(text(injectH1Sep(h1('<span>Квартира № 118</span>', '72,1 м² · 4-й этаж')))).toBe('Квартира № 118, 72,1 м² · 4-й этаж');
    expect(text(injectH1Sep(h1('Шахматка ЖК «Т»', 'корпус 4')))).toBe('Шахматка ЖК «Т», корпус 4');
    const t05 = h1('1-комнатные квартиры', 'в ЖК «Тихий затон»');
    expect(injectH1Sep(t05)).toBe(t05);
    expect(injectH1Sep('<h1>Одна часть</h1>')).toBe('<h1>Одна часть</h1>');
  });
});

describe('postbuild: предохранитель дат (шаг 2, D83)', () => {
  it('правило по data-start и data-end своей <html>', () => {
    const html = page(' data-start="2026-11-14" data-end="2026-12-15 2027-03-01"');
    expect(fuseRule(html)).toBe(
      'html:not(.started-20261114) [data-after="2026-11-14"],.started-20261114 [data-before="2026-11-14"]{display:none}' +
        'html:not(.ended-20261215) [data-after="2026-12-15"],.ended-20261215 [data-before="2026-12-15"],.ended-20261215 [data-end="2026-12-15"]{display:none}' +
        'html:not(.ended-20270301) [data-after="2027-03-01"],.ended-20270301 [data-before="2027-03-01"],.ended-20270301 [data-end="2027-03-01"]{display:none}',
    );
    expect(injectFuse(html)).toContain('<style>html:not(.started-20261114)');
  });
  it('без дат — без правила', () => {
    expect(fuseRule(page(''))).toBe('');
    expect(injectFuse(page(''))).toBe(page(''));
  });
});

describe('postbuild: порядок слоёв (шаг 0b, §7.3 В)', () => {
  it('строка порядка — первым правилом первого инлайн-<style> в <head>, один раз', () => {
    const html =
      '<html><head><style>@layer components{.a{}}</style><style>@layer reset{*{}}</style></head><body><style>x{}</style></body></html>';
    const out = injectLayerOrder(html);
    expect(out).toContain(`<style>${LAYER_ORDER}@layer components{.a{}}</style>`);
    expect(injectLayerOrder(out)).toBe(out);
    expect(injectLayerOrder('<html><head></head><body></body></html>')).toContain(`<style>${LAYER_ORDER}</style></head>`);
  });
});

describe('postbuild: CSS по месту (шаг 2b, ревью core r2 perf п. 5)', () => {
  const head = (body: string) => injectLayerOrder(`<html><head><style>.b{}</style></head><body>${body}</body></html>`);
  const css = (f: string) => `/*${f}*/`;
  it('◀ или фото-hero — hero.css, .site-hero — site-hero.css; сразу за строкой порядка слоёв', () => {
    expect(injectOptCss(head('<a data-hero-cta href="/">x</a>'), css)).toContain(`<style>${LAYER_ORDER}/*hero.css*/.b{}`);
    expect(injectOptCss(head('<header class="site-header site-header--over">'), css)).toContain('/*hero.css*/');
    expect(injectOptCss(head('<div class="site-hero site-hero--map container">'), css)).toContain(`${LAYER_ORDER}/*site-hero.css*/`);
    expect(injectOptCss(head('<section class="site-hero container"><a data-hero-cta>'), css)).toContain('/*hero.css*//*site-hero.css*/');
  });
  it('лот (без ◀ и служебного hero) — без них; site-hero-xxx и text — не совпадение', () => {
    const lot = head('<header class="site-header"><a class="btn hdr__cta hdr__cta--fixed">x</a></header><p>site-hero</p>');
    expect(injectOptCss(lot, css)).toBe(lot);
    expect(injectOptCss(head('<div class="site-hero__eyebrow">'), css)).not.toContain('site-hero.css');
  });
  it('лот с ◀ и фиксированным CTA шапки (T07, T08, T08t) — без hero.css: CTA не переключается (ревью core r3 perf п. 1)', () => {
    const lot = head('<a class="btn btn--secondary hdr__cta hdr__cta--fixed">x</a><a class="btn" data-hero-cta>y</a>');
    expect(injectOptCss(lot, css)).toBe(lot);
    expect(injectOptCss(head('<a class="btn hdr__cta">x</a><a class="btn" data-hero-cta>y</a>'), css)).toContain('/*hero.css*/');
  });
  it('лента чипов и cookie — по разметке; модули зон styles/<зона>/opt/<класс>.css — по классу', () => {
    expect(injectOptCss(head('<ul class="chips" role="list">'), css)).toContain('/*chips.css*/');
    expect(injectOptCss(head('<div class="lot-plan__chips"><label class="chip">'), css)).not.toContain('chips.css');
    expect(injectOptCss(head('<cookie-banner class="cookie" data-load="idle">'), css)).toContain('/*cookie.css*/');
    expect(injectOptCss(head('<p>cookie-banner</p>'), css)).not.toContain('cookie.css');
    expect(hasClass('prose__table')('<table class="prose__table x">')).toBe(true);
    expect(hasClass('prose__table')('<table class="prose__table-wide">')).toBe(false);
    for (const o of OPT_CSS)
      expect(o.url.href, o.file).toMatch(/\/src\/(?:components\/layout\/critical|styles\/[a-z-]+\/opt)\/[\w-]+\.css$/);
  });
  it('модули минифицируются в своих слоях: hero — прозрачная шапка и CTA по hero-passed', () => {
    expect(optCss('hero.css')).toMatch(/^@layer layout\{html:not\(\.hero-passed\) \.site-header--over\{/);
    expect(optCss('site-hero.css')).toMatch(/^@layer layout\{\.site-hero\{/);
    expect(optCss('chips.css')).toMatch(/^@layer base\{\.chips\{/);
    expect(optCss('cookie.css')).toMatch(/^@layer layout\{\.cookie\{/);
    expect(optCss('hero.css')).toMatch(
      /@media \(forced-colors:active\)\{html:not\(\.hero-passed\) \.site-header--over\{background:canvas/i,
    );
  });
});

describe('postbuild: CSP по странице (шаг 3)', () => {
  it('хеши только своих инлайн-скриптов и стилей; ld+json и src не считаются', () => {
    const html = page(
      '',
      '<script>a()</script><script type="application/ld+json">{}</script><script type="speculationrules">{}</script><script src="/x.js"></script>',
    );
    const h = pageHashes(html);
    expect(h.scripts).toHaveLength(2);
    expect(h.styles).toHaveLength(1);
    const csp = /content="([^"]*)"/.exec(rewriteCsp(html))?.[1] ?? '';
    expect(csp).not.toContain('sha256-old=');
    expect(csp.match(/'sha256-/g)).toHaveLength(3);
    expect(csp).toContain("default-src 'self'");
  });
});

describe('postbuild: неиспользуемые оригиналы (шаг 5)', () => {
  it('удаляет только растры, на которые никто не ссылается', () => {
    expect(orphans(['a.1.jpg', 'b.2.avif', 'c.3.jpg'], ['<img src="/_astro/a.1.jpg">', 'srcset="/_astro/b.2.avif 768w"'])).toEqual([
      'c.3.jpg',
    ]);
  });
});

describe('postbuild: картинки sitemap (шаг 6, 50 §50.11)', () => {
  const S = 'https://okoem.demo.antonkulakov.com';
  const html = (imgs: string[]) =>
    `<html><body><header><img src="/_astro/logo.jpg"></header><main>${imgs.map((i) => `<picture><img src="${i}" alt=""></picture>`).join('')}</main></body></html>`;
  it('JPEG <img src> только из <main>, без повторов', () => {
    expect(mainJpegs(html(['/_astro/a.jpg', '/_astro/b.jpeg', '/_astro/a.jpg', '/plans/x.png']))).toEqual([
      '/_astro/a.jpg',
      '/_astro/b.jpeg',
    ]);
  });
  it('T03 и T13 получают кадры страницы (≤ 10), прочие и T07 с PNG — как были', () => {
    const xml = [
      `<url><loc>${S}/zhk/tihiy-zaton/</loc><lastmod>2026-11-01</lastmod></url>`,
      `<url><loc>${S}/zhk/tihiy-zaton/galereya/</loc></url>`,
      `<url><loc>${S}/kvartiry/</loc></url>`,
      `<url><loc>${S}/zhk/tihiy-zaton/planirovki/2e-44m/</loc><image:image><image:loc>${S}/plans/tz-2e-44m.png</image:loc></image:image></url>`,
    ].join('\n');
    const pages: Record<string, string> = {
      '/zhk/tihiy-zaton/': html(['/_astro/tz-EXT.jpg', '/_astro/tz-AER.jpg']),
      '/zhk/tihiy-zaton/galereya/': html(Array.from({ length: 14 }, (_, i) => `/_astro/g${i}.jpg`)),
      '/kvartiry/': html(['/_astro/k.jpg']),
    };
    const out = sitemapImages(xml, (p: string) => pages[p]);
    expect(out).toContain(
      `<url><loc>${S}/zhk/tihiy-zaton/</loc><lastmod>2026-11-01</lastmod><image:image><image:loc>${S}/_astro/tz-EXT.jpg</image:loc></image:image><image:image><image:loc>${S}/_astro/tz-AER.jpg</image:loc></image:image></url>`,
    );
    expect(out.split('\n')[1]?.match(/<image:image>/g)).toHaveLength(10);
    expect(out).toContain(`<url><loc>${S}/kvartiry/</loc></url>`);
    expect(out.split('\n')[3]?.match(/<image:image>/g)).toHaveLength(1);
  });
});

describe('postbuild: scroll-driven анимации (шаг 8, ревью complex r1 design)', () => {
  it('шорткат с scroll()/view() — обратно в animation + animation-timeline', () => {
    expect(fixAnimationTimeline('.h{animation:linear both hero-out scroll(root);animation-range:0 100vh}')).toBe(
      '.h{animation:linear both hero-out;animation-timeline:scroll(root);animation-range:0 100vh}',
    );
    expect(fixAnimationTimeline('.c ol{mask-image:x;animation:linear both crumbs-fade scroll(self inline)}')).toBe(
      '.c ol{mask-image:x;animation:linear both crumbs-fade;animation-timeline:scroll(self inline)}',
    );
    // несколько анимаций: timeline по порядку, без своей — auto; запятые внутри функций не режут
    expect(fixAnimationTimeline('.r{animation:a 1s cubic-bezier(.2,0,0,1),b linear view(block 10px)}')).toBe(
      '.r{animation:a 1s cubic-bezier(.2,0,0,1),b linear;animation-timeline:auto,view(block 10px)}',
    );
  });
  it('именованный timeline (--x, timeline-scope) — тоже в longhand; var(--x) — не timeline (ревью r1 mobile P2-7)', () => {
    expect(fixAnimationTimeline('.crumbs:before{content:"";animation:linear both crumbs-fade --crumbs;position:absolute}')).toBe(
      '.crumbs:before{content:"";animation:linear both crumbs-fade;animation-timeline:--crumbs;position:absolute}',
    );
    expect(fixAnimationTimeline('.x{animation:a var(--dur-3) var(--ease-out),b 1s --t}')).toBe(
      '.x{animation:a var(--dur-3) var(--ease-out),b 1s;animation-timeline:auto,--t}',
    );
    expect(fixAnimationTimeline('.y{animation:fade var(--dur-2) var(--ease-out) both}')).toBe(
      '.y{animation:fade var(--dur-2) var(--ease-out) both}',
    );
  });
  it('без timeline и не-свойство animation — как есть', () => {
    for (const css of [
      '.a{animation:1s x}',
      '.a{-webkit-animation:x scroll(root)}',
      '@keyframes scroll{to{opacity:1}}',
      '.a{animation-name:x}',
    ])
      expect(fixAnimationTimeline(css)).toBe(css);
  });
});
