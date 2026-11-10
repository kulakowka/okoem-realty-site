// link-graph: образцовый граф чист; битые, параметрические, «Подробнее», сироты, глубина, обязательные ссылки (50 §50.12).
import { rmSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { goodFiles, goodPubs, page, prose, SITE, writeSite } from '../seo/fixtures/mini-site.mjs';
import { baseContext } from './seo-assert.mjs';
import { BANNED, WAIT_T07_T05, chromeLinks, mustLinks, newsDate, run } from './link-graph.mjs';

type Files = Record<string, string | Buffer>;
type Opts = Parameters<typeof baseContext>[0];
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
function gate(mut?: (f: Files) => void, o: Opts = {}) {
  const files = goodFiles();
  mut?.(files);
  const dist = writeSite(files);
  dirs.push(dist);
  return run(baseContext({ dist, pubs: goodPubs(), zhkSlugs: ['tihiy-zaton'], ...o }));
}
const ZHK = 'zhk/index.html';
const pub = (path: string, t: string, ix = 'i') => ({ path, t, ix, canonical: path, label: path, ctx: {} });

describe('link-graph', () => {
  it('образцовый граф: ошибок и предупреждений нет', () => {
    const r = gate();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.maxDepth).toBe(1);
  });
  it('[href] 404, без слэша, rel=nofollow, href="#"; [param-href] «?»', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '</main>',
          '<a href="/net/">Раздел, которого нет</a><a href="/zhk">ЖК без слэша</a><a href="/zhk/" rel="nofollow">ЖК закрыто</a><a href="#">пусто</a><a href="/zhk/?rooms=2">Двушки</a><a href="https://max.ru/?text=1">MAX</a></main>',
        )),
    );
    expect(r.errors).toEqual([
      '[href] /zhk/: цель нет в dist (404): /net/',
      '[href] /zhk/: нет слэша на конце: /zhk',
      '[href] /zhk/: rel=nofollow на внутренней: /zhk/',
      '[href] /zhk/: href="#"',
      '[param-href] /zhk/: ссылка с «?»: /zhk/?rooms=2',
    ]);
  });
  it('[href] ссылка на источник 301', () => {
    const lifecycle = { v: 1, below: [], redirects: [{ from: '/zhk/', to: '/' }] };
    expect(gate(undefined, { lifecycle }).errors).toEqual(['[href] /404.html / /zhk/ и ещё 1: ссылка на 301: /zhk/']);
  });
  it('[link-text] «Подробнее» и «Читать далее…» целиком', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '</main>',
          '<a href="/">Подробнее</a><a href="/zhk/tihiy-zaton/">Читать далее…</a><a href="/">Подробнее о ЖК</a></main>',
        )),
    );
    expect(r.errors).toEqual(['[link-text] /zhk/: анкор «Подробнее»', '[link-text] /zhk/: анкор «Читать далее…»']);
    expect(BANNED).toContain('еще');
  });
  it('[menu-footer] ссылка #menu, которой нет в футере', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK]).replace(
          '<dialog id="menu">',
          '<dialog id="menu"><a href="/zhk/tihiy-zaton/">ЖК</a><a href="/kvartiry/">Квартиры</a>',
        )),
    );
    expect(r.errors).toContain('[menu-footer] /zhk/: ссылки #menu нет в футере: /kvartiry/');
  });
  it('[orphan] [depth]: несвязанная страница; до интеграции — предупреждения', () => {
    const pubs = goodPubs().set('/kak-kupit/', pub('/kak-kupit/', 'T17'));
    const add = (f: Files) =>
      (f['kak-kupit/index.html'] = page({
        path: '/kak-kupit/',
        title: 'Как купить квартиру у застройщика | Окоём · демо',
        h1: 'Как купить квартиру',
      }));
    const r = gate(add, { pubs });
    expect(r.errors).toContain('[orphan] /kak-kupit/: ни одной входящей SSR-ссылки');
    expect(r.errors).toContain('[depth] /kak-kupit/: недостижима от / по SSR-ссылкам');
    const early = gate(add, { pubs, integrated: false });
    expect(early.errors.filter((e) => /^\[(orphan|depth)\]/.test(e))).toEqual([]);
    expect(early.warnings.some((w) => w.startsWith('[orphan] /kak-kupit/'))).toBe(true);
  });
  it('[depth] T03 глубже 1 клика; ссылка только в <template> — не SSR', () => {
    const r = gate((f) => {
      for (const rel of ['index.html', ZHK, 'zhk/tihiy-zaton/index.html', '404.html'])
        f[rel] = String(f[rel]).replace(
          /<footer class="ftr">[\s\S]*?<\/footer>/,
          '<footer class="ftr"><a href="/zhk/">Жилые комплексы</a></footer>',
        );
      f['index.html'] = String(f['index.html']).replace(
        '<p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон» у водохранилища</a></p>',
        '<template><a href="/zhk/tihiy-zaton/">ЖК</a></template>',
      );
    });
    expect(r.errors).toContain('[depth] /zhk/tihiy-zaton/: 2 клика от / (> 1)');
  });
  it('[money-links] у новости одна коммерческая ссылка', () => {
    const pubs = goodPubs().set('/novosti/start-prodazh/', pub('/novosti/start-prodazh/', 'T22'));
    const r = gate(
      (f) => {
        f['novosti/start-prodazh/index.html'] = page({
          path: '/novosti/start-prodazh/',
          title: 'x',
          h1: 'Старт продаж',
          main: `<p>${prose(50)}</p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a><a href="/">Главная</a>`,
        });
        f['index.html'] = String(f['index.html']).replace(
          '</main>',
          '<a href="/novosti/start-prodazh/">Старт продаж «Тихого затона»</a></main>',
        );
      },
      { pubs },
    );
    expect(r.errors).toEqual(['[money-links] /novosti/start-prodazh/: коммерческих ссылок 1 < 2']);
  });
  it('[must-link] каркас без T03; T01 без всех ЖК', () => {
    const r = gate((f) => {
      f['index.html'] = String(f['index.html'])
        .replace('<a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a></footer>', '</footer>')
        .replace('<p><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон» у водохранилища</a></p>', '');
    });
    expect(r.errors).toEqual([
      '[depth] /zhk/tihiy-zaton/: 2 клика от / (> 1)',
      '[must-link] /: каркас без 5 × T03: /zhk/tihiy-zaton/',
      '[must-link] /: 5 × T03: 0 из 1 (/zhk/tihiy-zaton/)',
    ]);
  });
  it('mustLinks: T08 — планировка, T03, T14; только опубликованное', () => {
    const pubs = new Map([
      ['/zhk/tz/', pub('/zhk/tz/', 'T03')],
      ['/zhk/tz/dokumenty/', pub('/zhk/tz/dokumenty/', 'T14')],
      ['/zhk/tz/kvartira/k1-1/', { ...pub('/zhk/tz/kvartira/k1-1/', 'T08', 'c'), canonical: '/zhk/tz/planirovki/2e-44m/' }],
    ]);
    const rules = mustLinks({ t: 'T08', path: '/zhk/tz/kvartira/k1-1/', params: { zhk: 'tz' } } as never, pubs);
    expect(rules.map((x) => [x.what, x.paths])).toEqual([
      ['T03', ['/zhk/tz/']],
      ['T14', ['/zhk/tz/dokumenty/']],
      ['планировка', ['/zhk/tz/planirovki/2e-44m/']],
    ]);
  });
  it('mustLinks (r2): T04 сданного ЖК — все лоты; T07 — лоты планировки и 4 похожих того же рода; T09k — лоты корпуса; T10 — корпуса', () => {
    const lots = Array.from({ length: 30 }, (_, i) => `/zhk/tz/kvartira/k${(i % 2) + 1}-${i + 1}/`);
    const pubs = new Map<string, ReturnType<typeof pub>>([
      ...lots.map((x) => [x, { ...pub(x, 'T08', 'c'), canonical: '/zhk/tz/planirovki/2e-44m/' }] as const),
      ...['2e-44m', '3e-62m', '3e-70m', '4e-90m', '5e-110m', 'taunhaus-172m', 'taunhaus-196m'].map(
        (x) => [`/zhk/tz/planirovki/${x}/`, pub(`/zhk/tz/planirovki/${x}/`, 'T07')] as const,
      ),
      ['/zhk/tz/shahmatka/', pub('/zhk/tz/shahmatka/', 'T09')],
      ['/zhk/tz/shahmatka/k2/', { ...pub('/zhk/tz/shahmatka/k2/', 'T09k', 'n'), ctx: { korpus: 2 } }],
      ['/zhk/tz/genplan/', pub('/zhk/tz/genplan/', 'T10')],
    ]);
    const rule = (t: string, path: string, o = {}) =>
      Object.fromEntries(mustLinks({ t, path, params: { zhk: 'tz' } } as never, pubs as never, o).map((x) => [x.what, x]));
    expect(rule('T04', '/zhk/tz/kvartiry/')['24 лота'].min).toBe(24);
    expect(rule('T04', '/zhk/tz/kvartiry/', { builtZhk: () => true })['все лоты сданного ЖК'].min).toBe(30);
    const t07 = rule('T07', '/zhk/tz/planirovki/2e-44m/');
    expect([t07['свободные лоты планировки (≤ 24)'].min, t07['свободные лоты планировки (≤ 24)'].max]).toEqual([1, 24]);
    expect(t07['4 похожих T07'].paths).toEqual([
      '/zhk/tz/planirovki/3e-62m/',
      '/zhk/tz/planirovki/3e-70m/',
      '/zhk/tz/planirovki/4e-90m/',
      '/zhk/tz/planirovki/5e-110m/',
    ]);
    expect(t07['4 похожих T07'].min).toBe(4);
    expect(rule('T07', '/zhk/tz/planirovki/taunhaus-172m/')['4 похожих T07']).toMatchObject({
      paths: ['/zhk/tz/planirovki/taunhaus-196m/'],
      min: 1,
    });
    const t08 = rule('T08', lots[0]);
    expect([
      t08['«на других этажах» (D90)'].min,
      t08['«на других этажах» (D90)'].max,
      t08['«на других этажах» (D90)'].paths.length,
    ]).toEqual([1, 8, 29]);
    expect(rule('T09k', '/zhk/tz/shahmatka/k2/')['лоты корпуса 2'].paths).toHaveLength(15);
    expect(rule('T09', '/zhk/tz/shahmatka/')['лоты корпусов шахматки'].paths.every((x: string) => /\/k1-/.test(x))).toBe(true);
    expect(rule('T10', '/zhk/tz/genplan/')['корпуса → T09k'].paths).toEqual(['/zhk/tz/shahmatka/k2/']);
  });
  it('chromeLinks (r2): каркас — T24–T28 с T27 (кроме записи на показ — кнопка #lead — и карты сайта отдельной строкой)', () => {
    const pubs = new Map(['/kontakty/', '/faq/', '/zapis-na-prosmotr/', '/karta-sayta/'].map((x) => [x, pub(x, 'T27')]));
    expect(chromeLinks(pubs as never).map((x: { what: string; paths: string[] }) => [x.what, x.paths])).toEqual([
      ['T27', ['/kontakty/', '/faq/']],
      ['карта сайта', ['/karta-sayta/']],
    ]);
  });
  it('[must-link] (r2): таблица «на других этажах» лота — 1–8 ссылок внутри <table>; похожие вне таблицы не в счёт', () => {
    const PLAN = '/zhk/tihiy-zaton/planirovki/3e-72m/';
    const LOT = '/zhk/tihiy-zaton/kvartira/k4-101/';
    const sib = Array.from({ length: 10 }, (_, i) => `/zhk/tihiy-zaton/kvartira/k4-${110 + i}/`);
    const pubs = goodPubs({ lots: true });
    for (const x of sib) pubs.set(x, { path: x, t: 'T08', ix: 'c', canonical: PLAN, label: x, ctx: {} });
    const lotPage = (inner: string) =>
      page({ path: LOT, title: 'Студия № 101 · демо', h1: 'Студия № 101', main: `<p><a href="${PLAN}">Планировка</a></p>${inner}` });
    const run1 = (inner: string) =>
      gate(
        (f) => {
          f['zhk/tihiy-zaton/kvartira/k4-101/index.html'] = lotPage(inner);
          // B07 ЖК ведёт к лотам (D85 п. 4)
          f['zhk/tihiy-zaton/index.html'] = String(f['zhk/tihiy-zaton/index.html']).replace(
            '</main>',
            `<p><a href="${LOT}">Студия № 101</a></p></main>`,
          );
        },
        { pubs },
      ).errors.filter((e) => e.startsWith('[must-link]'));
    const rows = (n: number) =>
      `<table>${sib
        .slice(0, n)
        .map((x) => `<tr><td><a href="${x}">Кв.</a></td></tr>`)
        .join('')}</table>`;
    expect(run1(rows(6))).toEqual([]);
    expect(run1(rows(9))).toEqual([`[must-link] ${LOT}: «на других этажах» (D90): 9 > 8`]);
    expect(
      run1(
        `<ul>${sib
          .slice(0, 4)
          .map((x) => `<li><a href="${x}">Похожая</a></li>`)
          .join('')}</ul>`,
      ),
    ).toEqual([expect.stringMatching(/^\[must-link\] .*: «на других этажах» \(D90\): 0 из 1/)]);
  });
  it('[karta] карта сайта без i-страницы и со ссылкой на лот', () => {
    const pubs = goodPubs().set('/karta-sayta/', pub('/karta-sayta/', 'T27'));
    const r = gate(
      (f) => {
        f['karta-sayta/index.html'] = page({
          path: '/karta-sayta/',
          title: 'x',
          h1: 'Карта сайта',
          main: `<a href="/">Главная</a><a href="/zhk/">Жилые комплексы</a><a href="/zhk/tihiy-zaton/kvartira/k1-1/">Кв. 1</a>`,
        });
        f['index.html'] = String(f['index.html']).replace('</footer>', '<a href="/karta-sayta/">Карта сайта</a></footer>');
      },
      { pubs },
    );
    expect(r.errors.filter((e) => e.startsWith('[karta]'))).toEqual([
      '[karta] /karta-sayta/: нет 1 i-страниц: /zhk/tihiy-zaton/',
      '[karta] /karta-sayta/: ссылка на T08: /zhk/tihiy-zaton/kvartira/k1-1/',
    ]);
    void SITE;
  });
});

describe('link-graph: pending по странице (D112, ревью r1 P0)', () => {
  it('ссылка каркаса на несданную чужую страницу общего шаблона — предупреждение, на сданную — ошибка', () => {
    // T27 делят зоны: /kontakty/ — convert (сдан), /faq/ — content (не сдан); прогон --zone convert
    const delivered = (t: string | null, path?: string) => !(t === 'T27' && path === '/faq/');
    const r = gate(
      (f) => (f[ZHK] = String(f[ZHK]).replace('</footer>', '<a href="/faq/">Вопросы</a><a href="/kontakty/">Контакты</a></footer>')),
      { delivered },
    );
    expect(r.errors).toEqual(['[href] /zhk/: цель нет в dist (404): /kontakty/']);
    expect(r.warnings).toEqual(['[href] /zhk/: цель нет в dist (404): /faq/ (шаблон T27 не сдан)']);
  });
  it('[karta] нет ссылки на несданную чужую страницу — предупреждение; на сданную — ошибка', () => {
    const pubs = goodPubs().set('/karta-sayta/', pub('/karta-sayta/', 'T27')).set('/faq/', pub('/faq/', 'T27'));
    const delivered = (_t: string | null, path?: string) => path !== '/faq/';
    const r = gate(
      (f) => {
        f['karta-sayta/index.html'] = page({
          path: '/karta-sayta/',
          title: 'Карта сайта · демо',
          h1: 'Карта сайта',
          main: '<ul><li><a href="/">Главная</a></li><li><a href="/zhk/">ЖК</a></li></ul>',
        });
        f['index.html'] = String(f['index.html']).replace('</footer>', '<a href="/karta-sayta/">Карта сайта</a></footer>');
      },
      { pubs, delivered },
    );
    expect(r.errors.filter((e) => e.startsWith('[karta]'))).toEqual(['[karta] /karta-sayta/: нет 1 i-страниц: /zhk/tihiy-zaton/']);
    expect(r.warnings.filter((e) => e.startsWith('[karta]'))).toEqual([
      '[karta] /karta-sayta/: нет 1 i-страниц: /faq/ (шаблон T27 не сдан)',
    ]);
  });
  it('ссылки статьи в её <footer> — область main, не каркас: [menu-footer] видит пропуск в футере сайта', () => {
    const r = gate(
      (f) =>
        (f[ZHK] = String(f[ZHK])
          .replace('<a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a></footer>', '</footer>')
          .replace('</main>', '<article><p>Текст</p><footer><a href="/zhk/tihiy-zaton/">ЖК</a></footer></article></main>')
          .replace('<dialog id="menu">', '<dialog id="menu"><a href="/zhk/tihiy-zaton/">ЖК «Тихий затон»</a>')),
    );
    expect(r.errors).toEqual(['[menu-footer] /zhk/: ссылки #menu нет в футере: /zhk/tihiy-zaton/']);
  });
});

describe('link-graph: подправила каркаса', () => {
  it('[must-link] в каркасе T16 > 6', () => {
    const facets = ['studii', '1-komnatnye', '2-komnatnye', '3-komnatnye', '4-komnatnye', 's-terrasoy', 'gotovye'];
    const pubs = goodPubs();
    for (const x of facets) pubs.set(`/kvartiry/${x}/`, pub(`/kvartiry/${x}/`, 'T16'));
    const links = facets.map((x) => `<a href="/kvartiry/${x}/">${x}</a>`).join('');
    const r = gate(
      (f) => {
        for (const x of facets) f[`kvartiry/${x}/index.html`] = page({ path: `/kvartiry/${x}/`, title: x, h1: x });
        f[ZHK] = String(f[ZHK]).replace('</footer>', `${links}</footer>`);
      },
      { pubs },
    );
    expect(r.errors.filter((e) => e.startsWith('[must-link] /zhk/:'))).toEqual(['[must-link] /zhk/: в каркасе T16: 7 > 6']);
  });
});

describe('link-graph: границы глубины 50 §50.12 (мутанты r2)', () => {
  /** Цепочка страниц от главной: / → /zhk/ → … → цель; depth — клики до цели */
  const chain = (target: string, depth: number) => (f: Files) => {
    const hops = Array.from({ length: depth - 1 }, (_, i) => `/kak-kupit/shag-${i + 1}/`);
    const path = ['/', ...hops, target];
    for (let i = 1; i < path.length - 1; i++)
      f[`${path[i].slice(1)}index.html`] = page({
        path: path[i],
        title: `Шаг ${i} · демо`,
        h1: `Шаг ${i}`,
        main: `<p><a href="${path[i + 1]}">Дальше по шагу ${i + 1}</a></p>`,
      });
    f[`${target.slice(1)}index.html`] = page({ path: target, title: 'Цель · демо', h1: 'Цель' });
    f['index.html'] = String(f['index.html']).replace('</main>', `<p><a href="${path[1]}">Первый шаг</a></p></main>`);
  };
  const depthErr = (target: string, d: number) => gate(chain(target, d)).errors.filter((e) => e.startsWith(`[depth] ${target}`));
  it('T09 ≤ 2 клика: 2 — можно, 3 — нет', () => {
    const T = '/zhk/tihiy-zaton/shahmatka/';
    expect(depthErr(T, 2)).toEqual([]);
    expect(depthErr(T, 3)).toEqual([`[depth] ${T}: 3 клика от / (> 2)`]);
  });
  it('лот ≤ 4 клика: 4 — можно, 5 — нет', () => {
    const T = '/zhk/tihiy-zaton/kvartira/k4-101/';
    expect(depthErr(T, 4)).toEqual([]);
    expect(depthErr(T, 5)).toEqual([`[depth] ${T}: 5 клика от / (> 4)`]);
  });
});

describe('link-graph: [must-link] по таблице 50 §50.12 (ревью r1·10.11)', () => {
  const lotsTz = Array.from({ length: 30 }, (_, i) => `/zhk/tz/kvartira/k1-${i + 1}/`);
  const lotsOy = Array.from({ length: 5 }, (_, i) => `/zhk/oy/kvartira/k1-${i + 1}/`);
  const th = ['/zhk/sg/taunhaus/t1-1/', '/zhk/sg/taunhaus/t2-1/'];
  const P = (path: string, t: string, ctx: Record<string, unknown> = {}, ix = 'i') => [path, { ...pub(path, t, ix), ctx }] as const;
  const pubs = new Map<string, { path: string; t: string; ix: string; canonical: string; label: string; ctx: Record<string, unknown> }>([
    P('/zhk/tz/', 'T03', { zhk: 'tz' }),
    P('/zhk/oy/', 'T03', { zhk: 'oy' }),
    P('/zhk/sg/', 'T03', { zhk: 'sg' }),
    P('/zhk/sl/', 'T03', { zhk: 'sl' }),
    P('/zhk/tz/kvartiry/', 'T04', { zhk: 'tz' }),
    P('/zhk/tz/kvartiry/studii/', 'T05', { zhk: 'tz', facet: 'studii' }),
    P('/zhk/tz/kvartiry/2-komnatnye/', 'T05', { zhk: 'tz', facet: '2-komnatnye' }),
    P('/zhk/oy/kvartiry/studii/', 'T05', { zhk: 'oy', facet: 'studii' }),
    P('/zhk/sg/kvartiry/2-komnatnye/', 'T05', { zhk: 'sg', facet: '2-komnatnye' }),
    P('/zhk/tz/planirovki/studiya-36m/', 'T07', { zhk: 'tz', plan: 'tz-studiya-36m' }),
    P('/zhk/tz/planirovki/3e-62m/', 'T07', { zhk: 'tz', plan: 'tz-3e-62m' }),
    P('/kvartiry/', 'T15'),
    P('/kvartiry/studii/', 'T16', { facet: 'studii' }),
    P('/kvartiry/gotovye/', 'T16', { facet: 'gotovye' }),
    P('/kvartiry/sdacha-2027/', 'T16', { facet: 'sdacha-2027' }),
    ...['a', 'b', 'c', 'd', 'e'].map((x) => P(`/novosti/${x}/`, 'T22', { news: x })),
    ...[...lotsTz, ...lotsOy].map((x) => P(x, 'T08', {}, 'c')),
    ...th.map((x) => P(x, 'T08t', {}, 'c')),
  ]);
  const data = {
    // лоты в продаже: студии ТЗ — 10, всего — все опубликованные; sdacha-2027 — 3 (≤ 8 — квиза нет)
    lotPaths: (q: { projectId?: string; facet?: string; kind?: string }) =>
      q.facet === 'studii'
        ? q.projectId === 'tz'
          ? lotsTz.slice(0, 10)
          : [...lotsTz.slice(0, 10), ...lotsOy]
        : q.facet === 'sdacha-2027'
          ? lotsOy.slice(0, 3)
          : q.facet === 'nope'
            ? null
            : [...lotsTz, ...lotsOy, ...th],
    planTip: (id: string) => (id.includes('studiya') ? 'studii' : '2-komnatnye'),
    zhkClass: (slug: string) => ({ tz: 'business_plus', sg: 'business_plus', oy: 'business', sl: 'premium' })[slug] ?? null,
    newsDate: (path: string) =>
      ({
        '/novosti/a/': '2026-10-01',
        '/novosti/b/': '2026-10-28',
        '/novosti/c/': '2026-10-20',
        '/novosti/d/': '2026-10-20',
        '/novosti/e/': '2026-10-30',
      })[path] ?? null,
  };
  const rule = (t: string, path: string, zhk?: string) =>
    Object.fromEntries(
      mustLinks({ t, path, params: zhk ? { zhk, tip: path.split('/')[4] } : {} } as never, pubs as never, data).map((x) => [x.what, x]),
    );
  it('каркас: T16 — хотя бы одна (≤ 6 — отдельной проверкой)', () => {
    expect(chromeLinks(pubs as never).find((x: { what: string }) => x.what === 'T16 (1–6)')).toMatchObject({ min: 1 });
    const r = gate(undefined, { pubs: goodPubs().set('/kvartiry/studii/', pub('/kvartiry/studii/', 'T16')) });
    expect(r.errors.filter((e) => e.includes('T16 (1–6)'))).toEqual(
      ['/', '/zhk/', '/zhk/tihiy-zaton/'].map((x) => `[must-link] ${x}: каркас без T16 (1–6)`),
    );
  });
  it('T01: 3 последние T22 по дате публикации; равные третьей — любые', () => {
    const r = rule('T01', '/');
    expect(r['3 последние T22 (новее третьей)'].paths).toEqual(['/novosti/e/', '/novosti/b/']);
    expect(r['3 последние T22']).toMatchObject({ paths: ['/novosti/e/', '/novosti/b/', '/novosti/c/', '/novosti/d/'], min: 3 });
  });
  it('T03: все T03 того же класса и ≥ 2 других — из <main>; лоты ЖК (B07) — выдача или лот', () => {
    const r = rule('T03', '/zhk/tz/', 'tz');
    expect(r['T03 того же класса']).toMatchObject({ paths: ['/zhk/sg/'], min: 1, areas: new Set(['main']) });
    expect(r['2–3 других T03']).toMatchObject({ min: 2, areas: new Set(['main']) });
    expect(r['лоты ЖК (B07, D85 п. 4)'].paths[0]).toBe('/zhk/tz/kvartiry/');
    expect(rule('T03', '/zhk/oy/', 'oy')['T03 того же класса']).toBeUndefined(); // единственный своего класса
  });
  it('T05: T07 типа, соседние T05 ЖК, T05 типа в других ЖК, 24 лота типа', () => {
    const r = rule('T05', '/zhk/tz/kvartiry/studii/', 'tz');
    expect(r['T07 типа']).toMatchObject({ paths: ['/zhk/tz/planirovki/studiya-36m/'], min: 1 });
    expect(r['соседние T05'].paths).toEqual(['/zhk/tz/kvartiry/2-komnatnye/']);
    expect(r['T05 типа в других ЖК'].paths).toEqual(['/zhk/oy/kvartiry/studii/']);
    expect(r['24 лота типа']).toMatchObject({ min: 10 });
    expect(rule('T05', '/zhk/tz/kvartiry/2-komnatnye/', 'tz')['T05 типа в других ЖК'].paths).toEqual(['/zhk/sg/kvartiry/2-komnatnye/']);
  });
  it('границы r2·10.11: T05 — 24 лота (не 23: квиза на T05 нет); B07 — только из <main>', () => {
    expect(rule('T05', '/zhk/tz/kvartiry/2-komnatnye/', 'tz')['24 лота типа'].min).toBe(24);
    expect(rule('T15', '/kvartiry/')['24 ячейки выдачи (лоты)'].min).toBe(23);
    expect(rule('T03', '/zhk/tz/', 'tz')['лоты ЖК (B07, D85 п. 4)']).toMatchObject({ min: 1, areas: new Set(['main']) });
  });
  it('T07 → T05 типа (50 §50.12): по planTip, △ до буквы ядра (20 §20.9 блока не даёт)', () => {
    expect(rule('T07', '/zhk/tz/planirovki/studiya-36m/', 'tz')['T05 типа']).toEqual({
      what: 'T05 типа',
      paths: ['/zhk/tz/kvartiry/studii/'],
      min: 1,
      wait: WAIT_T07_T05,
    });
    expect(rule('T07', '/zhk/tz/planirovki/3e-62m/', 'tz')['T05 типа'].paths).toEqual(['/zhk/tz/kvartiry/2-komnatnye/']);
  });
  it('T09: T09k корпусов с ≥ 1 свободной (кроме своего); корпус без свободных — не нужен', () => {
    const pubs9 = new Map([
      ...pubs,
      P('/zhk/tz/shahmatka/', 'T09', { zhk: 'tz' }),
      P('/zhk/tz/shahmatka/k1/', 'T09k', { zhk: 'tz', korpus: 1 }),
      P('/zhk/tz/shahmatka/k2/', 'T09k', { zhk: 'tz', korpus: 2 }),
    ]);
    const r9 = (path: string, t: string) =>
      Object.fromEntries(mustLinks({ t, path, params: { zhk: 'tz' } } as never, pubs9 as never, data).map((x) => [x.what, x]));
    // свободные лоты ТЗ — только в корпусе 1 (k1-…): k2 без свободных
    expect(r9('/zhk/tz/shahmatka/', 'T09')['корпуса с ≥ 1 свободной (T09k)']).toMatchObject({ paths: ['/zhk/tz/shahmatka/k1/'], min: 1 });
    expect(r9('/zhk/tz/shahmatka/k1/', 'T09k')['корпуса с ≥ 1 свободной (T09k)']).toBeUndefined(); // свой — не нужен
  });
  it('T01: даты новостей — одна шкала: content у всех, иначе lastmod у всех (без смешения)', () => {
    const lm = new Map(
      [...pubs].map(([k, v]) => [
        k,
        { ...v, lastmod: { a: '2026-09-01', b: '2026-09-05', c: '2026-09-03', d: '2026-09-02', e: '2026-09-04' }[k.split('/')[2]!] },
      ]),
    );
    // у «e» нет даты content: шкала — lastmod (b, e, c), а не смесь (content a — 10-30 обогнал бы всех)
    const part = {
      ...data,
      newsDate: (path: string) => (path === '/novosti/a/' ? '2026-10-30' : path === '/novosti/e/' ? null : '2026-10-01'),
    };
    const r = Object.fromEntries(mustLinks({ t: 'T01', path: '/', params: {} } as never, lm as never, part).map((x) => [x.what, x]));
    expect(r['3 последние T22'].paths).toEqual(['/novosti/b/', '/novosti/e/', '/novosti/c/']);
  });
  it('newsDate: дата по frontmatter slug (не по имени файла), date — не первой строкой', () => {
    const root = writeSite({
      'src/content/news/fasady.md': "---\n# Н3: комментарий\nslug: fasady-pervoy-ocheredi\ntitle: x\ndate: '2026-10-28'\n---\nТекст.\n",
      'src/content/news/krovlya.md': '---\ntitle: y\ndate: 2026-10-20\n---\n',
    });
    dirs.push(root);
    expect(newsDate(root, '/novosti/fasady-pervoy-ocheredi/')).toBe('2026-10-28');
    expect(newsDate(root, '/novosti/fasady/')).toBeNull(); // имя файла ≠ слаг
    expect(newsDate(root, '/novosti/krovlya/')).toBe('2026-10-20');
    expect(newsDate(root, '/zhurnal/krovlya/')).toBeNull();
  });
  it('T08: 4 похожих того же рода вне таблицы; у ТХ пул — таунхаусы', () => {
    const r = rule('T08', lotsTz[0], 'tz');
    expect(r['4 похожих']).toMatchObject({ min: 4 });
    expect(r['4 похожих'].paths).not.toContain(lotsTz[0]);
    expect(r['4 похожих'].paths.some((x: string) => x.includes('/taunhaus/'))).toBe(false);
    expect(rule('T08t', th[0], 'sg')['4 похожих']).toMatchObject({ paths: [th[1]], min: 1 });
  });
  it('T15, T16: 24 ячейки — при > 8 лотах 9-я квиз (лотов 23), иначе все; T16 — T05 фасета по ЖК и соседние T16', () => {
    expect(rule('T15', '/kvartiry/')['24 ячейки выдачи (лоты)'].min).toBe(23);
    const t16 = rule('T16', '/kvartiry/studii/');
    expect(t16['24 ячейки выдачи (лоты)'].min).toBe(15);
    expect(t16['T05 фасета по ЖК'].paths).toEqual(['/zhk/tz/kvartiry/studii/', '/zhk/oy/kvartiry/studii/']);
    expect(t16['соседние T16'].paths).toEqual(['/kvartiry/gotovye/', '/kvartiry/sdacha-2027/']);
    expect(t16.T15).toBeUndefined(); // T15 — крошки, в таблице для T16 его нет
    expect(rule('T16', '/kvartiry/sdacha-2027/')['24 ячейки выдачи (лоты)'].min).toBe(3);
  });
  it('[must-link] по сайту: T03 — другие ЖК только из <main> (каркас не в счёт); похожие лота — вне таблицы', () => {
    const pubs2 = goodPubs().set('/zhk/sg/', { ...pub('/zhk/sg/', 'T03'), ctx: { zhk: 'sg' } });
    const r = gate(
      (f) => {
        f['zhk/sg/index.html'] = page({ path: '/zhk/sg/', title: 'ЖК · демо', h1: 'ЖК «Сосновая гряда»', main: `<p>${prose(50, 3)}</p>` });
        f['zhk/tihiy-zaton/index.html'] = String(f['zhk/tihiy-zaton/index.html']).replace(
          '</footer>',
          '<a href="/zhk/sg/">Сосновая гряда</a></footer>',
        );
      },
      {
        pubs: pubs2,
        data: { zhkClass: (s: string) => (s === 'tihiy-zaton' || s === 'sg' ? 'business_plus' : null), zhk: () => null } as never,
      },
    );
    expect(r.errors.filter((e) => e.startsWith('[must-link] /zhk/tihiy-zaton/'))).toEqual([
      '[must-link] /zhk/tihiy-zaton/: T03 того же класса: 0 из 1 (/zhk/sg/)',
      '[must-link] /zhk/tihiy-zaton/: 2–3 других T03: 0 из 1 (/zhk/sg/)',
    ]);
  });
});

describe('link-graph: [must-link] — якорь и ожидание D в run() (ревью r3·10.11)', () => {
  it('подборка «под семейную ипотеку» → /kak-kupit/semeynaya-ipoteka/#raschet: путь без якоря — ✗ (50 §50.12)', () => {
    const SEM = '/kvartiry/pod-semeynuyu-ipoteku/';
    const WAY = '/kak-kupit/semeynaya-ipoteka/';
    const pubs = goodPubs().set(SEM, pub(SEM, 'T16')).set(WAY, pub(WAY, 'T18'));
    const errs = (href: string) =>
      gate(
        (f) => {
          f['kvartiry/pod-semeynuyu-ipoteku/index.html'] = page({
            path: SEM,
            title: 'Под семейную · демо',
            h1: 'Квартиры под семейную ипотеку',
            main: `<p><a href="${href}">посчитайте</a></p>`,
          });
          f['kak-kupit/semeynaya-ipoteka/index.html'] = page({
            path: WAY,
            title: 'Семейная · демо',
            h1: 'Семейная ипотека',
            main: `<p><a href="${SEM}">Квартиры</a></p>`,
          });
        },
        { pubs },
      ).errors.filter((e) => e.startsWith(`[must-link] ${SEM}: семейная`));
    expect(errs(`${WAY}#raschet`)).toEqual([]);
    expect(errs(WAY)).toEqual([`[must-link] ${SEM}: семейная ипотека #raschet: 0 из 1 (${WAY})`]);
    expect(errs(`${WAY}#usloviya`)).toHaveLength(1);
  });
  it('правило с ожиданием D (T07 → «T05 типа») в run() — △, не ✗ (мутант G5)', () => {
    const PLAN = '/zhk/tihiy-zaton/planirovki/3e-72m/';
    const T05 = '/zhk/tihiy-zaton/kvartiry/2-komnatnye/';
    const pubs = goodPubs({ lots: true }).set(T05, { ...pub(T05, 'T05'), ctx: { zhk: 'tz', facet: '2-komnatnye' } });
    const r = gate(
      (f) => {
        f['zhk/tihiy-zaton/planirovki/3e-72m/index.html'] = page({
          path: PLAN,
          title: 'Планировка · демо',
          h1: 'Планировка',
          main: '<p><a href="/zhk/tihiy-zaton/">ЖК</a></p>',
        });
        f['zhk/tihiy-zaton/kvartiry/2-komnatnye/index.html'] = page({
          path: T05,
          title: '2-комнатные · демо',
          h1: '2-комнатные',
          main: `<p><a href="${PLAN}">План</a></p>`,
        });
        f['zhk/tihiy-zaton/index.html'] = String(f['zhk/tihiy-zaton/index.html']).replace(
          '</main>',
          `<p><a href="${T05}">2-комн.</a></p></main>`,
        );
      },
      { pubs, data: { planTip: () => '2-komnatnye', zhk: () => null } as never },
    );
    const t05 = (xs: string[]) => xs.filter((e) => e.includes('T05 типа'));
    expect(t05(r.errors)).toEqual([]);
    expect(t05(r.warnings)).toEqual([`[must-link] ${PLAN}: T05 типа: 0 из 1 (${T05}) (${WAIT_T07_T05})`]);
  });
});

describe('link-graph: «4 похожих» лота — вне таблицы «на других этажах» (ревью r1·10.11)', () => {
  it('ссылки только в таблице — ✗; блок «Похожие» вне таблицы — ✓', () => {
    const PLAN = '/zhk/tihiy-zaton/planirovki/3e-72m/';
    const LOT = '/zhk/tihiy-zaton/kvartira/k4-101/';
    const sib = Array.from({ length: 6 }, (_, i) => `/zhk/tihiy-zaton/kvartira/k4-${110 + i}/`);
    const pubs = goodPubs({ lots: true });
    for (const x of sib) pubs.set(x, { path: x, t: 'T08', ix: 'c', canonical: PLAN, label: x, ctx: {} });
    const a = (xs: string[]) => xs.map((x) => `<a href="${x}">Кв.</a>`).join('');
    const similar = (inner: string) =>
      gate(
        (f) => {
          f['zhk/tihiy-zaton/kvartira/k4-101/index.html'] = page({
            path: LOT,
            title: 'Студия № 101 · демо',
            h1: 'Студия № 101',
            main: `<p><a href="${PLAN}">Планировка</a></p><table><tr><td>${a(sib.slice(0, 4))}</td></tr></table>${inner}`,
          });
          f['zhk/tihiy-zaton/index.html'] = String(f['zhk/tihiy-zaton/index.html']).replace(
            '</main>',
            `<p><a href="${LOT}">Студия № 101</a></p></main>`,
          );
        },
        { pubs, data: { lotPaths: () => [LOT, ...sib], zhk: () => null } as never },
      ).errors.filter((e) => e.includes('похожих'));
    expect(similar('')).toEqual([`[must-link] ${LOT}: 4 похожих: 0 из 4 (${sib.slice(0, 3).join(' ')} …)`]);
    expect(similar(`<section class="similar">${a(sib.slice(2, 6))}</section>`)).toEqual([]);
  });
});
