import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkAssets,
  checkPage,
  FRAME_NO_MAP,
  checkVideo,
  chunkGraph,
  dynamicImports,
  frameShares,
  islandIssues,
  L2_SHARES,
  LAYER_ORDER,
  layerOrder,
  mediaMatches,
  OVER,
  PAGE_BUDGET,
  SITE_SHARES,
  siteShares,
  sourceShares,
  staticImports,
  urlOf,
} from './budget.mjs';

const css = new Map([
  ['/_astro/site.a1.css', 6 * 1024],
  ['/_astro/catalog.b2.css', 5 * 1024],
  ['/_astro/buy.c3.css', 3 * 1024],
]);
const fonts = new Map([
  ['/fonts/onest-400-600.x.woff2', 23 * 1024],
  ['/fonts/ss4-48-400-cyr.y.woff2', 12 * 1024],
]);
const fontBudget = { onest: 24, ss4Cyr: 13.5, ss4Lat: 9 };

/** Страница каркаса: L0 в <head>, L1 инлайн в конце <body>, site.css после hero */
function page(o: { head?: string; main?: string; body?: string; html?: string; links?: string[] } = {}) {
  const links = (o.links ?? ['site.a1']).map((n) => `<link rel="stylesheet" href="/_astro/${n}.css">`).join('');
  return (
    `<!doctype html><html lang="ru"${o.html ?? ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
    `<script>document.documentElement.classList.add('js')</script>` +
    `<style>@font-face{src:url("/fonts/onest-400-600.x.woff2")}@font-face{src:url("/fonts/ss4-48-400-cyr.y.woff2")}</style>${o.head ?? ''}</head>` +
    `<body><div class="demo-bar"><a class="skip-link" href="#main">к содержанию</a></div><header><svg class="icon"><use href="#i-x"/></svg></header>` +
    `<main id="main"><h1>Заголовок</h1>${links}${o.main ?? ''}</main><footer><p>подвал</p></footer>${o.body ?? ''}` +
    `<script type="module">import('/_astro/frame.js')</script></body></html>`
  );
}
const check = (t: string, html: string) => checkPage({ url: '/x/', html, t, css, fonts, fontBudget });

describe('budget: страница каркаса', () => {
  it('чистая страница — без ошибок', () => {
    const r = check('T02', page());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.chrome).toBeGreaterThan(0);
  });
  it('[css-set]: catalog.css на T08 обязателен, buy.css — при #raschet', () => {
    expect(check('T08', page()).errors).toEqual(['[css-set] нет catalog.css']);
    expect(
      check('T08', page({ links: ['site.a1', 'catalog.b2'], main: '<section id="raschet" data-ad="mortgage"></section>' })).errors,
    ).toEqual(['[css-set] нет buy.css']);
    expect(check('T02', page({ links: ['site.a1', 'buy.c3'] })).errors).toEqual(['[css-set] лишний buy.css']);
    expect(check('T29', page({ links: ['site.a1', 'catalog.b2'] })).errors).toEqual([]);
    expect(check('T02', page({ links: ['site.a1', 'other.d4'] })).errors).toEqual(['[css-set] посторонний CSS /_astro/other.d4.css']);
  });
  it('[css-set] D129: lot.css — только T06–T10; catalog.css разрешён на T18, T20, T23a; buy.css — на T01, T03, T14', () => {
    const lotCss = new Map([...css, ['/_astro/lot.e5.css', 2.5 * 1024]]);
    const chk = (t: string, html: string) => checkPage({ url: '/x/', html, t, css: lotCss, fonts, fontBudget });
    expect(chk('T07', page({ links: ['site.a1', 'catalog.b2', 'lot.e5'] })).errors).toEqual([]);
    expect(chk('T07', page({ links: ['site.a1', 'catalog.b2'] })).errors).toEqual([]); // разрешён, не обязателен
    expect(chk('T04', page({ links: ['site.a1', 'catalog.b2', 'lot.e5'] })).errors).toEqual(['[css-set] лишний lot.css']);
    expect(check('T20', page({ links: ['site.a1', 'catalog.b2', 'buy.c3'] })).errors).toEqual([]);
    expect(check('T18', page({ links: ['site.a1', 'catalog.b2', 'buy.c3'] })).errors).toEqual([]);
    expect(check('T23a', page({ links: ['site.a1', 'catalog.b2'] })).errors).toEqual([]); // «Подходящие квартиры» — LotCard
    expect(check('T23', page({ links: ['site.a1', 'catalog.b2'] })).errors).toEqual(['[css-set] лишний catalog.css']);
    for (const t of ['T01', 'T03', 'T14']) expect(check(t, page({ links: ['site.a1', 'buy.c3'] })).errors).toEqual([]);
    expect(check('T13', page({ links: ['site.a1', 'buy.c3'] })).errors).toEqual(['[css-set] лишний buy.css']);
  });
  it('[css] D129: на странице ≤ 25, на T06–T10 ≤ 28', () => {
    const big = new Map([
      ['/_astro/site.a1.css', 12 * 1024],
      ['/_astro/catalog.b2.css', 8 * 1024],
      ['/_astro/lot.e5.css', 3 * 1024],
      ['/_astro/buy.c3.css', 4.5 * 1024],
    ]);
    const chk = (t: string, links: string[]) =>
      checkPage({
        url: '/x/',
        html: page({ links, main: '<section id="raschet" data-ad="mortgage"></section>' }),
        t,
        css: big,
        fonts,
        fontBudget,
      }).errors;
    expect(chk('T08', ['site.a1', 'catalog.b2', 'lot.e5', 'buy.c3'])).toEqual([]); // 27,5
    expect(chk('T18', ['site.a1', 'catalog.b2', 'buy.c3'])).toEqual([]); // 24,5
    big.set('/_astro/buy.c3.css', 5.5 * 1024);
    expect(chk('T18', ['site.a1', 'catalog.b2', 'buy.c3'])).toEqual(['[css] buy.css 5.5 КБ > 5', '[css] на странице 25.5 КБ > 25']);
  });
  it('HTML D130: T07 ≤ 28; T22, T23a с #raschet ≤ 28, без него — 25', () => {
    expect(PAGE_BUDGET.T07[0]).toBe(28);
    const fat = `<p>${Array.from({ length: 6250 }, (_, i) => (i * 2654435761) % 1e9).join(' ')}</p>`;
    const kb = check('T23a', page({ main: fat })).html / 1024;
    expect(kb).toBeGreaterThan(25);
    expect(kb).toBeLessThan(28);
    expect(check('T23a', page({ main: fat })).warnings.some((w) => w.startsWith('[html]'))).toBe(true);
    const withRaschet = page({ links: ['site.a1', 'buy.c3'], main: `${fat}<section id="raschet" data-ad="mortgage"></section>` });
    expect(check('T23a', withRaschet).warnings.filter((w) => w.startsWith('[html]'))).toEqual([]);
  });
  it('[preload]: ≤ 2 шрифтов на вьюпорт; media не пересекаются', () => {
    const font = (m = '') => `<link rel="preload" as="font" href="/fonts/a.woff2"${m ? ` media="${m}"` : ''}>`;
    expect(check('T02', page({ head: font() + font('(min-width: 64em)') })).errors).toEqual([]);
    expect(check('T02', page({ head: font() + font() + font('(min-width: 64em)') })).errors[0]).toMatch(/^\[preload\] 1024px: шрифтов 3/);
  });
  it('[frame] и [boot-inline]: L1 файлом, второй скрипт в <head>', () => {
    const ext = page().replace(
      `<script type="module">import('/_astro/frame.js')</script>`,
      '<script type="module" src="/_astro/Base.astro_astro_type_script_index_0_lang.X.js"></script>',
    );
    expect(check('T02', ext).errors).toEqual(['[boot-inline] L1 подключён файлом']);
    expect(check('T02', page({ head: '<script>var b</script>' })).errors).toEqual(['[frame] в <head> больше одного скрипта (только L0)']);
  });
  it('[charset-1024]', () => {
    const late = page().replace('<meta charset="utf-8">', `<meta name="x" content="${'x'.repeat(1100)}"><meta charset="utf-8">`);
    expect(check('T02', late).errors).toEqual(['[charset-1024] <meta charset> не в первых 1024 байтах']);
  });
  it('[svg-inline]: иконка с <use>, спрайт ≤ 5 иконок, корни plan-* по шаблону', () => {
    const plan = '<svg class="plan plan--inline" viewBox="0 0 10 10"><title>План</title><path d="M0 0"/><text>Кухня</text></svg>';
    expect(check('T12', page({ main: plan })).errors).toEqual([]);
    expect(check('T02', page({ main: plan })).errors).toEqual(['[svg-inline] корней plan-*: 1 > 0']);
    // уровни и «Зеркально» одного плана — один корень (T07 ТХ: 3 уровня × 2 стороны), чужой план — второй
    const lvl = (id: string) => `<svg class="plan" aria-labelledby="plan-${id}-t"><title id="plan-${id}-t">П</title><path d="M0 0"/></svg>`;
    const th = ['t02-1', 't02-1m', 't02-2', 't02-2m', 't02-3', 't02-3m'].map(lvl).join('');
    const svgErr = (html: string) => check('T07', page({ main: html })).errors.filter((e) => e.startsWith('[svg-inline]'));
    expect(svgErr(th)).toEqual([]);
    expect(svgErr(th + lvl('l04-1'))).toEqual(['[svg-inline] корней plan-*: 2 > 1']);
    expect(svgErr(plan + plan)).toEqual(['[svg-inline] корней plan-*: 2 > 1']);
    // шкала HorizonMeter scale — исключение (D114); прочий инлайн-SVG — ошибка
    expect(check('T02', page({ main: '<svg class="hm__bar"><rect/><rect/></svg>' })).errors).toEqual([]);
    expect(check('T02', page({ main: '<svg class="chart"><rect/></svg>' })).errors).toEqual([
      '[svg-inline] <svg class="chart"> — не иконка, не спрайт, не план',
    ]);
    const sprite = (n: number) =>
      `<svg class="sprite">${Array.from({ length: n }, (_, i) => `<symbol id="i-${i}"></symbol>`).join('')}<symbol id="brand-wordmark"></symbol></svg>`;
    expect(check('T02', page({ body: sprite(5) })).errors).toEqual([]);
    expect(check('T02', page({ body: sprite(6) })).errors).toEqual(['[svg-inline] спрайт: 6 символов > 5']);
  });
  it('[layer-order]: фактический порядок слоёв ⊂ reset.css, оператор порядка не обязателен', () => {
    expect(LAYER_ORDER).toEqual(['reset', 'tokens', 'base', 'layout', 'components', 'utilities']);
    expect(layerOrder(['@layer reset, tokens, base, layout, components, utilities;@layer components{.a{}}'])).toEqual([]);
    // минификатор убрал оператор — блоки идут по порядку
    expect(layerOrder(['@layer reset{*{}}@layer tokens{:root{}}', '@layer layout{}@layer components.card{}'])).toEqual([]);
    // критический CSS зоны до Base: components первым слоем (просьба complex)
    expect(layerOrder(['@layer components{.hero{}}', '@layer reset, tokens, base, layout, components, utilities;'])).toEqual([
      '[layer-order] components → reset → tokens → base → layout → utilities ≠ reset → tokens → base → layout → components → utilities',
    ]);
    // внешний CSS добавил пропущенный слой позже — тоже нарушение
    expect(layerOrder(['@layer reset{}@layer components{}', '/* @layer x{} */@layer layout{}'])[0]).toMatch(
      /^\[layer-order\] reset → components → layout/,
    );
    expect(layerOrder(['@layer reset{}@layer zhk{}'])).toEqual([
      '[layer-order] слой «zhk» вне reset, tokens, base, layout, components, utilities',
    ]);
    expect(check('T02', page({ head: '<style>@layer components{.x{}}@layer reset{}</style>' })).errors).toContain(
      '[layer-order] components → reset ≠ reset → tokens → base → layout → components → utilities',
    );
  });
  it('[chrome-dom]: каркас вне <main> ≤ 450, <template> не считается', () => {
    const many = (n: number) => `<div data-nosnippet>${'<span></span>'.repeat(n)}</div>`;
    expect(check('T02', page({ body: many(400) + `<template>${'<i></i>'.repeat(500)}</template>` })).errors).toEqual([]);
    expect(check('T02', page({ body: many(450) })).errors[0]).toMatch(/^\[chrome-dom\] \d+ > 450$/);
  });
  it('[fuse]: data-before/after — среди дат <html>', () => {
    const main =
      '<span data-before="2026-11-14">скоро</span><span data-after="2026-11-14">открыты</span><span data-after="2027-01-01">x</span>';
    expect(check('T02', page({ html: ' data-start="2026-11-14"', main })).errors).toEqual([
      '[fuse] data-before/after=2027-01-01 нет в <html data-start/data-end>',
    ]);
  });
  it('HTML и DOM: предупреждение на бюджете, ошибка при ≥ 15 % (D76)', () => {
    const [, dom] = PAGE_BUDGET.T07;
    const nodes = (n: number) => `<ul>${'<li></li>'.repeat(n)}</ul>`;
    const base = check('T07', page()).dom;
    expect(check('T07', page({ main: nodes(dom - base + 9) })).warnings).toEqual([`[dom] ${dom + 10} > ${dom}`]);
    const over = Math.ceil(dom * OVER) - base + 10;
    expect(check('T07', page({ main: nodes(over) })).errors[0]).toMatch(/^\[dom\] \d+ > 1200 \+ 15 %$/);
  });
  it('[fonts]: файл сверх порога tokens.json', () => {
    const r = checkPage({
      url: '/x/',
      html: page(),
      t: 'T02',
      css,
      fonts: new Map([...fonts, ['/fonts/ss4-48-400-cyr.y.woff2', 14 * 1024]]),
      fontBudget,
    });
    expect(r.errors).toEqual(['[fonts] ss4-48-400-cyr.y.woff2 14.0 КБ > 13.5']);
  });
});

describe('mediaMatches', () => {
  it.each([
    ['(min-width: 64em)', 1024, true],
    ['(min-width: 64em)', 1023, false],
    ['(width >= 37.5em)', 600, true],
    ['(width < 64em)', 1024, false],
    ['(max-width: 600px)', 600, true],
    ['(min-width: 37.5em) and (width < 64em)', 768, true],
    ['(width < 37.5em), (min-width: 80em)', 1440, true],
    ['', 360, true],
    // диапазон пресетов lib/images.ts (просьба complex): три preload картинки не пересекаются
    ['(37.5em <= width < 64em)', 600, true],
    ['(37.5em <= width < 64em)', 599, false],
    ['(37.5em <= width < 64em)', 1024, false],
    ['(64em <= width)', 1024, true],
    ['(prefers-reduced-motion: reduce)', 360, true],
  ])('%s @ %d → %s', (m, w, ok) => expect(mediaMatches(m, w)).toBe(ok));
});

it('urlOf: файл dist → URL', () => {
  expect(urlOf('/d', '/d/index.html')).toBe('/');
  expect(urlOf('/d', '/d/zhk/tz/index.html')).toBe('/zhk/tz/');
  expect(urlOf('/d', '/d/404.html')).toBe('/404.html');
});

describe('budget: острова §7.3 Ж с import() (ревью qa r1 P1-4, P1-21)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'okoem-astro-'));
  const put = (name: string, body: string) => writeFileSync(join(dir, name), body);
  // оболочка грузит движок и chess через import(`…`) (Rolldown — бэктики), у движка — свои статические зависимости
  put('lot-filter.A.js', 'const m=()=>import(`./chess.B.js`),e=()=>import("./engine.C.js");export{m,e}');
  put('engine.C.js', `import{a}from"./data.D.js";import {b} from './frame.F.js';const x=()=>import('./extra.E.js');${'q'.repeat(10)}`);
  put('chess.B.js', 'import{a}from"./data.D.js";');
  put('data.D.js', 'export const a=1;');
  put('extra.E.js', 'export const z=2;');
  put('frame.F.js', 'export const b=3;');
  it('staticImports / dynamicImports: любые кавычки и бэктики', () => {
    expect(dynamicImports('import(`./a.js`);import("./b.js");import( \'./c.js\' )')).toEqual(['a.js', 'b.js', 'c.js']);
    expect(staticImports('import{a}from"./x.js";export*from`./y.js`;import "./z.js"')).toEqual(['x.js', 'y.js', 'z.js']);
  });
  it('граф: оболочка — статика, режимы — import() со всем достижимым; чанки каркаса L2 не считаются', () => {
    const g = chunkGraph(dir, 'lot-filter.A.js', new Map(), new Set(['frame.F.js']));
    expect(g.static.files).toEqual(['lot-filter.A.js']);
    expect(Object.keys(g.modes).sort()).toEqual(['chess', 'engine']);
    expect(g.modes.engine.files.sort()).toEqual(['data.D.js', 'engine.C.js', 'extra.E.js']);
    expect(g.modes.chess.files.sort()).toEqual(['chess.B.js', 'data.D.js']);
    expect(g.files).not.toContain('frame.F.js');
    expect(Object.keys(g.fileBr).sort()).toEqual(['chess.B.js', 'data.D.js', 'engine.C.js', 'extra.E.js', 'lot-filter.A.js']);
  });
  it('граф движка lot-filter — уникальные файлы режимов: общий чанк один раз (ревью catalog r3 perf)', () => {
    const fileBr = { 'shell.js': 1024, 'a.js': 4096, 'b.js': 4096, 'shared.js': 8192 };
    const mode = (files: string[]) => ({ files, br: files.reduce((x, f) => x + fileBr[f as keyof typeof fileBr], 0) });
    const g = {
      files: [],
      br: 0,
      static: { files: ['shell.js'], br: 1024 },
      modes: { a: mode(['a.js', 'shared.js']), b: mode(['b.js', 'shared.js']) },
      fileBr,
    };
    expect(islandIssues('lot-filter', g, 8)).toEqual([]); // 4 + 4 + 8 = 16 ≤ 18, а сумма режимов — 24
    fileBr['shared.js'] = 11 * 1024;
    const g2 = { ...g, modes: { a: mode(['a.js', 'shared.js']), b: mode(['b.js', 'shared.js']) } };
    expect(islandIssues('lot-filter', g2, 8)).toEqual(['[island] lot-filter: граф движка 19.00 КБ > 18 (a 15.00 + b 15.00)']);
  });
  it('[island]: lot-filter — оболочка ≤ 3, граф движка ≤ 18, chess ≤ 4,5; прочие — оболочка + худший режим ≤ бюджета', () => {
    const g = (shell: number, modes: Record<string, number>) => ({
      files: [],
      br: 0,
      static: { files: [], br: shell * 1024 },
      modes: Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, { files: [], br: v * 1024 }])),
    });
    expect(islandIssues('lot-filter', g(0.3, { engine: 4.9, chess: 4.1 }), 8)).toEqual([]);
    // D127: граф движка 16,9 (замер catalog r3) — в пределе 18
    expect(islandIssues('lot-filter', g(1.25, { engine: 10.2, view: 6.7, chess: 2.52 }), 8)).toEqual([]);
    expect(islandIssues('lot-filter', g(3.1, { engine: 13.42, more: 5, chess: 9.21 }), 8)).toEqual([
      '[island] lot-filter: оболочка 3.10 КБ > 3',
      '[island] lot-filter: граф движка 18.42 КБ > 18 (engine 13.42 + more 5.00)',
      '[island] lot-filter mode="chess": 12.31 КБ > 4.5 (оболочка 3.10 + chess 9.21)',
    ]);
    // ревью convert r1: lead-form 5,65 + payload 1,70 — в отчёте было 5,65
    expect(islandIssues('lead-form', g(5.65, { payload: 1.7 }), 6)).toEqual([
      '[island] lead-form: 7.35 КБ > 6 (оболочка 5.65 + import() payload 1.70; режимы: payload 1.70)',
    ]);
    expect(islandIssues('mortgage-calc', g(3.33, {}), 3.4)).toEqual([]);
    // D127: ступенями — оболочка и каждый режим порознь (quiz-flow 5,00 + result 5,78; fav-list 0,32 + вид 9,2)
    expect(islandIssues('quiz-flow', g(5, { result: 5.78 }), 6)).toEqual([]);
    expect(islandIssues('fav-list', g(0.32, { view: 9.2, compare: 8 }), 3)).toEqual([]);
    expect(islandIssues('quiz-flow', g(6.2, { result: 6.5 }), 6)).toEqual([
      '[island] quiz-flow: оболочка 6.20 КБ > 6',
      '[island] quiz-flow: режим result 6.50 КБ > 6 (D127)',
    ]);
    expect(islandIssues('fav-list', g(0.32, { view: 10.4 }), 3)).toEqual(['[island] fav-list: режим view 10.40 КБ > 10 (D127)']);
  });
});

describe('budget [video]: файлы V1 в dist по §6.1 (ревью qa r2 P2-9)', () => {
  it('h264-1080 ≤ 1,5 МБ, av1-1080 ≤ 0,9 МБ; чужой кодек — ошибка; нет каталога — нечего проверять', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-video-'));
    try {
      const v = join(dir, 'video');
      mkdirSync(v);
      const mb = (n: number) => Buffer.alloc(Math.round(n * 1024 * 1024));
      writeFileSync(join(v, 'v1.0123abcd.h264-1080.mp4'), mb(1.4));
      writeFileSync(join(v, 'v1.0123abcd.av1-1080.mp4'), mb(0.95));
      writeFileSync(join(v, 'v1.0123abcd.vp9-720.mp4'), mb(0.1));
      expect(checkVideo(v).sort()).toEqual([
        '[video] /video/v1.0123abcd.av1-1080.mp4: 0.95 МБ > 0.9 (§6.1)',
        '[video] /video/v1.0123abcd.vp9-720.mp4: кодек вне h264-1080 · av1-1080',
      ]);
      expect(checkVideo(join(dir, 'нет'))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('budget [frame] по долям D107 (ревью core r1 perf)', () => {
  // VLQ: «AAAA» — col 0, src 0; «GCAA» — col +3, src +1; «ADAA» — col 0, src −1; «EAAA» — col +2
  const map = { sources: ['src/lib/a.ts', 'src/components/forms/frame.ts'], mappings: 'AAAA,GCAA;ADAA;EAAA' };
  it('sourceShares: знаки строки — источнику сегмента до следующего, до первого сегмента — «?»', () => {
    expect(Object.fromEntries(sourceShares('abcdef\nxyz\n12345', map))).toEqual({
      'src/lib/a.ts': 3 + 3 + 3,
      'src/components/forms/frame.ts': 3,
      '?': 2,
    });
  });
  it('frameShares: br доли пропорционально знакам; без .map — null (доли не меряются)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-frame-'));
    try {
      writeFileSync(join(dir, 'frame.A.js'), 'abcdef\nxyz');
      expect(frameShares(dir, ['frame.A.js'], 900)).toBeNull();
      writeFileSync(join(dir, 'frame.A.js.map'), JSON.stringify({ ...map, mappings: 'AAAA,GCAA;ADAA' }));
      expect(frameShares(dir, ['frame.A.js'], 900)).toEqual({ forms: 300, core: 600 });
      expect(L2_SHARES.core + L2_SHARES.forms).toBeCloseTo(3.4, 5);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('checkAssets: L2 без sourcemap — предупреждение «доли не меряны» (ревью core r2 perf); пустой чанк — предупреждение', () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-frame-'));
    try {
      writeFileSync(join(dir, 'frame.A.js'), 'console.log(1)');
      writeFileSync(join(dir, 'fmt-inst.d.B.js'), 'export{};\n//# sourceMappingURL=fmt-inst.d.B.js.map');
      const r = checkAssets(dir, {});
      expect(r.warnings).toEqual([FRAME_NO_MAP, '[island] пустой чанк _astro/fmt-inst.d.B.js (лишний файл в islands/? — D121)']);
      writeFileSync(join(dir, 'frame.A.js.map'), JSON.stringify({ sources: ['src/lib/a.ts'], mappings: 'AAAA' }));
      expect(checkAssets(dir, {}).warnings).not.toContain(FRAME_NO_MAP);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('budget [css-share]: доли site.css по D129 (просьба core 25.11)', () => {
  it('склейка src/styles/site.css: четыре зоны с квотами, доля — маржинальный br, в пределах сборки', async () => {
    const r = await siteShares();
    expect(Object.keys(r.shares).sort()).toEqual(Object.keys(SITE_SHARES).sort());
    for (const b of Object.values(r.shares)) expect(b).toBeGreaterThan(0);
    // маржинальные доли меньше суммы (общий словарь brotli), но не больше склейки
    expect(Object.values(r.shares).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(r.total);
  }, 60_000);
  it('доля сверх квоты — ошибка, импорт без владельца — ошибка, склейка > 95 % — предупреждение', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'okoem-share-'));
    try {
      // вне src/ — владельца нет: «без квоты D129»
      writeFileSync(join(dir, 'a.css'), '.a{color:red}');
      writeFileSync(join(dir, 'site.css'), "@import './a.css';\n.b{color:blue}");
      const r = await siteShares(join(dir, 'site.css'));
      expect(r.errors).toEqual([expect.stringMatching(/^\[css-share\] site\.css: доля зоны \? [\d.]+ КБ — без квоты D129$/)]);
      expect(r.warnings).toEqual([]);
      // ≈ 16 КБ случайных байтов (base64 brotli не сжимает) — склейка > 95 % от 12
      const noise = `.n{--x:"${randomBytes(16_000).toString('base64')}"}`;
      writeFileSync(join(dir, 'site.css'), `${noise}`);
      expect((await siteShares(join(dir, 'site.css'))).warnings).toEqual([
        expect.stringMatching(/^\[css-share\] site\.css [\d.]+ КБ > 95 % квоты 12 \(D129\)$/),
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
